import { supabase } from '../../../services/apiConfig';
import { fetchEdgeJson, isEdgeCacheEnabled } from '../../edgePublicClient';
import {
  extractUserTargets,
  isExcludedLeaderboardAccount,
  buildStaffIndex,
} from '../../../utils/rbac';
import { mapQuizQuestionDto, mapUserAnswerDto } from '../dtoMappers';
import { buildTargetOrClause, isMissingRpcError } from './supabaseHelpers';

const USER_ANSWER_FILTER_COLS = ['Username', 'PreferredName'];

export const supabaseQuiz = {
  async getQuizQuestions(month) {
    if (isEdgeCacheEnabled() && month) {
      const edgeRows = await fetchEdgeJson(`/api/public/quiz?type=questions&month=${encodeURIComponent(month)}`);
      if (Array.isArray(edgeRows)) {
        return edgeRows.map(mapQuizQuestionDto);
      }
    }

    if (typeof supabase.rpc === 'function') {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('sesi_get_quiz_questions', { p_month: month });
      if (!rpcErr && Array.isArray(rpcData)) {
        return rpcData.map(mapQuizQuestionDto);
      }
      if (rpcErr && !isMissingRpcError(rpcErr)) {
        throw rpcErr;
      }
    }

    const { data, error } = await supabase
      .from('QuizQuestions')
      .select('*')
      .eq('Month', month);

    if (error) throw error;
    return (data || []).map(mapQuizQuestionDto);
  },

  async getAdminQuizQuestions(month, resolveLatest = false) {
    let resolvedMonth = month;
    let { data, error } = await supabase
      .from('QuizQuestions')
      .select('*')
      .eq('Month', resolvedMonth);
    if (error) throw error;

    if ((!data || data.length === 0) && resolveLatest) {
      const { data: latest } = await supabase
        .from('QuizQuestions')
        .select('Month')
        .order('Month', { ascending: false })
        .limit(1);
      const latestMonth = latest?.[0]?.Month ?? latest?.[0]?.month;
      if (latestMonth && latestMonth !== resolvedMonth) {
        resolvedMonth = latestMonth;
        const { data: fallbackData, error: fallbackErr } = await supabase
          .from('QuizQuestions')
          .select('*')
          .eq('Month', latestMonth);
        if (!fallbackErr && fallbackData) data = fallbackData;
      }
    }

    const formatted = (data || []).map(mapQuizQuestionDto);
    return { month: resolvedMonth, questions: formatted, count: formatted.length };
  },

  async addQuizQuestion(payload) {
    const { error } = await supabase.from('QuizQuestions').insert([
      {
        Month: payload.month,
        QuestionText: payload.questionText,
        OptionA: payload.optionA,
        OptionB: payload.optionB,
        OptionC: payload.optionC,
        OptionD: payload.optionD,
        CorrectOption: payload.correctOption,
      },
    ]);
    if (error) throw error;
    return { success: true };
  },

  async updateQuizQuestion(id, payload) {
    const { error } = await supabase
      .from('QuizQuestions')
      .update({
        Month: payload.month,
        QuestionText: payload.questionText,
        OptionA: payload.optionA,
        OptionB: payload.optionB,
        OptionC: payload.optionC,
        OptionD: payload.optionD,
        CorrectOption: payload.correctOption,
      })
      .eq('Id', id);
    if (error) throw error;
    return { success: true };
  },

  async deleteQuizQuestion(id) {
    const { error } = await supabase.from('QuizQuestions').delete().eq('Id', id);
    if (error) throw error;
    return { success: true };
  },

  async getQuizSummary() {
    if (isEdgeCacheEnabled()) {
      const edgeRows = await fetchEdgeJson('/api/public/quiz?type=summary');
      if (Array.isArray(edgeRows)) {
        return edgeRows;
      }
    }

    const { data, error } = await supabase
      .from('QuizQuestions')
      .select('Id, Month');
    if (error) throw error;
    return (data || []).map(q => ({ id: q.Id, month: q.Month }));
  },

  async getLeaderboard(month) {
    if (isEdgeCacheEnabled() && month) {
      const edgeRows = await fetchEdgeJson(`/api/public/leaderboard?month=${encodeURIComponent(month)}`);
      if (Array.isArray(edgeRows)) {
        return edgeRows;
      }
    }

    const [ansRes, staffRes] = await Promise.all([
      supabase.from('UserAnswers').select('*').eq('Month', month),
      supabase.from('StaffUsers').select('Id, FullName, PreferredName, Email, StaffId, Division'),
    ]);

    if (ansRes.error) throw ansRes.error;

    const raw = ansRes.data || [];
    if (raw.length === 0) return [];

    const staffIndex = buildStaffIndex(staffRes.data || []);
    const groups = {};

    for (const a of raw) {
      const u = (a.Username ?? a.username ?? '').trim();
      const p = (a.PreferredName ?? a.preferredName ?? '').trim();
      const sid = a.staff_id ?? a.Staff_Id;

      const staff = staffIndex.find(u, sid) || staffIndex.find(p);
      if (isExcludedLeaderboardAccount(u, p, staff, sid)) continue;

      const key = staff ? `staff_${staff.Id ?? staff.id}` : (u || p || 'Anonymous');
      const currentDisplayName =
        staff?.PreferredName?.trim() ||
        staff?.preferredName?.trim() ||
        p ||
        staff?.FullName?.trim() ||
        staff?.fullName?.trim() ||
        u ||
        'Anonymous';
      const realFullName = staff?.FullName?.trim() || staff?.fullName?.trim() || u || currentDisplayName;

      if (!groups[key]) {
        groups[key] = {
          key,
          username: realFullName,
          displayName: currentDisplayName,
          score: 0,
          division: staff?.Division?.trim() || (a.Division ?? a.division ?? 'General'),
          dateTaken: a.DateAnswered ?? a.dateAnswered ?? '',
          streak: 0,
          profilePicture: null,
          staffId: staff?.Id ?? staff?.id ?? sid ?? null,
        };
      }
      groups[key].score += Number(a.PointsAwarded ?? a.pointsAwarded ?? 0);
    }

    const top10 = Object.values(groups)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);

    const topStaffIds = [
      ...new Set(
        top10
          .map(e => Number(e.staffId))
          .filter(id => Number.isInteger(id) && id > 0)
      ),
    ];

    if (topStaffIds.length > 0) {
      const { data: pics } = await supabase
        .from('StaffUsers')
        .select('Id, ProfilePicture')
        .in('Id', topStaffIds);

      if (Array.isArray(pics) && pics.length > 0) {
        const picMap = new Map(pics.map(p => [Number(p.Id ?? p.id), p.ProfilePicture || null]));
        for (const entry of top10) {
          const numId = Number(entry.staffId);
          if (Number.isInteger(numId) && picMap.has(numId)) {
            entry.profilePicture = picMap.get(numId);
          }
        }
      }
    }

    return top10;
  },

  async verifyQuizOption(questionId, selectedOption) {
    if (typeof supabase.rpc === 'function') {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('sesi_verify_quiz_option', {
        p_question_id: Number(questionId) || 0,
        p_selected_option: String(selectedOption || ''),
      });
      if (!rpcErr && rpcRes) {
        return rpcRes;
      }
      if (rpcErr && !isMissingRpcError(rpcErr)) {
        throw rpcErr;
      }
    }

    const { data, error } = await supabase
      .from('QuizQuestions')
      .select('OptionA, OptionB, OptionC, OptionD, CorrectOption')
      .eq('Id', Number(questionId) || 0)
      .maybeSingle();
    if (error || !data) return null;

    const optKey = String(data.CorrectOption || 'A').trim().toUpperCase();
    const correctIndex = { A: 0, B: 1, C: 2, D: 3 }[optKey] ?? 0;
    const correctText = [data.OptionA, data.OptionB, data.OptionC, data.OptionD][correctIndex] || '';
    const chosen = String(selectedOption || '').trim();
    const isCorrect = chosen.toLowerCase() === String(correctText).trim().toLowerCase() || chosen.toUpperCase() === optKey;
    return { isCorrect, correctIndex };
  },

  async submitQuizAnswer(payload) {
    if (typeof supabase.rpc === 'function') {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('sesi_submit_quiz_answer', {
        p_username: String(payload?.Username || payload?.username || ''),
        p_preferred_name: String(payload?.PreferredName || payload?.preferredName || ''),
        p_division: String(payload?.Division || payload?.division || ''),
        p_month: String(payload?.Month || payload?.month || ''),
        p_question_id: Number(payload?.QuestionId || payload?.questionId || 0),
        p_question_text: String(payload?.QuestionText || payload?.questionText || ''),
        p_selected_option: String(payload?.SelectedOption || payload?.selectedOption || ''),
        p_time_taken_seconds: Number(payload?.TimeTakenSeconds ?? payload?.timeTakenSeconds ?? 0),
        p_staff_id: payload?.staff_id != null && /^\d+$/.test(String(payload.staff_id)) ? Number(payload.staff_id) : null,
      });
      if (!rpcErr && rpcRes) {
        return rpcRes;
      }
      if (rpcErr && !isMissingRpcError(rpcErr)) {
        throw rpcErr;
      }
    }

    const questionId = Number(payload?.QuestionId ?? payload?.questionId ?? 0);
    const selectedOption = String(payload?.SelectedOption ?? payload?.selectedOption ?? '');
    const timeTakenSeconds = Number(payload?.TimeTakenSeconds ?? payload?.timeTakenSeconds ?? 0);
    const verified = await this.verifyQuizOption(questionId, selectedOption);
    const isCorrect = Boolean(verified?.isCorrect ?? verified?.IsCorrect);
    const correctIndex = verified?.correctIndex ?? verified?.CorrectIndex ?? null;
    const pointsAwarded = isCorrect ? Math.max(500, 1000 - (timeTakenSeconds * 10)) : 0;

    const { error } = await supabase.from('UserAnswers').insert([
      {
        ...payload,
        IsCorrect: isCorrect,
        PointsAwarded: pointsAwarded,
        DateAnswered: new Date().toISOString(),
      },
    ]);
    if (error) throw error;
    return { isCorrect, correctIndex, pointsAwarded };
  },

  async getUserQuizStatus(month, usernameOrTargets) {
    const targets = extractUserTargets(usernameOrTargets);
    if (!targets.length) return [];

    let q = supabase.from('UserAnswers').select('*').eq('Month', month);
    const clauses = buildTargetOrClause(targets, USER_ANSWER_FILTER_COLS);
    if (clauses) q = q.or(clauses);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  },

  async getUserRecentAnswers(userOrTarget, month) {
    const targets = extractUserTargets(userOrTarget);
    if (!targets.length) return [];

    let q = supabase
      .from('UserAnswers')
      .select('*')
      .order('DateAnswered', { ascending: false });

    const clauses = buildTargetOrClause(targets, USER_ANSWER_FILTER_COLS);
    if (clauses) q = q.or(clauses);
    if (month) q = q.eq('Month', month);

    const { data, error } = await q.limit(200);
    if (error) throw error;
    return (data || []).map(mapUserAnswerDto);
  },

  async getUserActiveMonths(userOrTarget) {
    const targets = extractUserTargets(userOrTarget);
    if (!targets.length) return [];

    let q = supabase.from('UserAnswers').select('Month');
    const clauses = buildTargetOrClause(targets, USER_ANSWER_FILTER_COLS);
    if (clauses) q = q.or(clauses);

    const { data, error } = await q.limit(500);
    if (error) throw error;
    const months = new Set((data || []).map(d => d.Month).filter(Boolean));
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  },
};
