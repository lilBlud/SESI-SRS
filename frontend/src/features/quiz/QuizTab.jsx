import React, { useState, useEffect, useCallback } from 'react';
import { currentMonth, formatMonthName } from '../../utils/constants';
import {
  getQuizQuestionsDirect,
  getAvailableQuizzesWithStatusDirect,
  recordUserActivityDirect,
  recordQuizAnswerDirect,
  verifyQuizOptionDirect,
  extractUserTargets
} from '../../utils/supabaseClient';
import { isDemoUser as checkIsDemoUser } from '../../utils/rbac';
import { QuizIdleView, QuizActiveView, QuizReviewView } from './components';

export function QuizTab({ user, streak, onStreakUpdate }) {
  const [state, setState] = useState('idle'); // 'idle' | 'loading' | 'active' | 'review'
  const [quizzes, setQuizzes] = useState([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState('All');

  // Active quiz state
  const [questions, setQuestions] = useState([]);
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState(null);
  const [answered, setAnswered] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [answers, setAnswers] = useState([]);
  const [score, setScore] = useState(0);
  const [qStartTime, setQStartTime] = useState(0);
  const [quizStatus, setQuizStatus] = useState({
    hasAttempted: false,
    recordedScore: 0,
    answersCount: 0,
    answeredQuestionIds: []
  });
  const [isPracticeMode, setIsPracticeMode] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState(null);

  const showToast = useCallback((message, type = 'alert-warning') => {
    setFeedbackToast({ message, type });
    setTimeout(() => setFeedbackToast(null), 4000);
  }, []);

  const USERNAME = user?.fullName || user?.preferredName || user?.username || user?.email || "User";
  const DIVISION = user?.division || "Information & Digital";
  const isDemoUser = !user || checkIsDemoUser(user);

  // Load all available monthly quizzes and completion status
  const loadQuizzes = useCallback(async () => {
    try {
      const identifiers = extractUserTargets(user || USERNAME);
      const data = await getAvailableQuizzesWithStatusDirect(identifiers);
      setQuizzes(data || []);
    } catch (err) {
      console.warn("Could not load monthly quizzes:", err);
    } finally {
      setLoadingQuizzes(false);
    }
  }, [user, USERNAME]);

  useEffect(() => {
    let cancelled = false;
    const identifiers = extractUserTargets(user || USERNAME);
    getAvailableQuizzesWithStatusDirect(identifiers)
      .then((data) => {
        if (!cancelled) setQuizzes(data || []);
      })
      .catch((err) => {
        console.warn("Could not load monthly quizzes:", err);
      })
      .finally(() => {
        if (!cancelled) setLoadingQuizzes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, USERNAME]);

  // Start selected monthly quiz
  const handleStartQuiz = async (quizItem) => {
    const targetMonth = quizItem?.month || currentMonth;
    if (targetMonth > currentMonth) {
      showToast(`This quiz opens in ${formatMonthName(targetMonth) || targetMonth}.`, 'alert-info');
      return;
    }

    setState('loading');
    setSelectedMonth(targetMonth);

    try {
      const isAlreadyDone = Boolean(quizItem?.hasAttempted);
      setQuizStatus({
        hasAttempted: isAlreadyDone,
        recordedScore: quizItem?.score || 0,
        answersCount: quizItem?.answeredCount || 0,
        answeredQuestionIds: quizItem?.answeredQuestionIds || []
      });
      setIsPracticeMode(isAlreadyDone);

      const data = await getQuizQuestionsDirect(targetMonth).catch(() => null);
      if (!data || data.length === 0) {
        showToast("No questions available for this month yet.", "alert-warning");
        setState('idle');
        return;
      }

      const normalized = data.map(q => ({
        id: q.id ?? q.Id,
        question: q.question ?? q.Question ?? q.QuestionText ?? '',
        options: q.options ?? q.Options ?? [q.OptionA, q.OptionB, q.OptionC, q.OptionD].filter(Boolean),
        correctIndex: q.correctIndex ?? q.CorrectIndex ?? null
      }));

      setQuestions(normalized.sort(() => Math.random() - 0.5));
      setState('active');
      setCurrentQ(0);
      setSelected(null);
      setAnswered(false);
      setIsSubmitting(false);
      setAnswers([]);
      setScore(0);
      setQStartTime(Date.now());
    } catch (e) {
      console.error(e);
      showToast("Network Error: " + e.message + ". Make sure database is accessible.", "alert-error");
      setState('idle');
    }
  };

  const handleSelectAnswer = async (idx) => {
    if (answered || isSubmitting) return;

    const timeTakenMs = Date.now() - qStartTime;
    const timeTakenSeconds = Math.floor(timeTakenMs / 1000);

    setSelected(idx);
    setIsSubmitting(true);
    const q = questions[currentQ];
    const selectedText = (q.options || [])[idx] || '';

    const answeredSet = new Set(quizStatus.answeredQuestionIds || []);
    const isFirstTime = !isPracticeMode && !answeredSet.has(Number(q.id));

    let resolvedCorrectIndex = q.correctIndex ?? null;
    let isCorrect = resolvedCorrectIndex != null ? idx === resolvedCorrectIndex : false;
    let pointsAwarded = 0;

    try {
      let verifiedBySubmit = false;
      if (!isDemoUser && isFirstTime) {
        try {
          const res = await recordQuizAnswerDirect({
            Username: USERNAME,
            PreferredName: user?.preferredName || '',
            Division: DIVISION,
            Month: selectedMonth,
            QuestionId: q.id || 0,
            QuestionText: q.question || '',
            SelectedOption: selectedText,
            TimeTakenSeconds: timeTakenSeconds,
            staff_id: user?.id || null
          });
          if (res && typeof (res.isCorrect ?? res.IsCorrect) === 'boolean') {
            isCorrect = Boolean(res.isCorrect ?? res.IsCorrect);
            pointsAwarded = Number(res.pointsAwarded ?? res.PointsAwarded ?? 0);
            if (res.correctIndex !== undefined || res.CorrectIndex !== undefined) {
              resolvedCorrectIndex = res.correctIndex ?? res.CorrectIndex;
            }
            verifiedBySubmit = true;
          }
        } catch (err) {
          console.warn('Failed to submit quiz answer:', err);
        }
      }

      if (!verifiedBySubmit && resolvedCorrectIndex == null) {
        try {
          const checkRes = await verifyQuizOptionDirect(q.id || 0, selectedText);
          if (checkRes) {
            isCorrect = Boolean(checkRes.isCorrect ?? checkRes.IsCorrect);
            resolvedCorrectIndex = checkRes.correctIndex ?? checkRes.CorrectIndex ?? null;
          }
        } catch (err) {
          console.warn('Failed to verify quiz option:', err);
        }
      }

      if (pointsAwarded > 0) {
        setScore(s => s + pointsAwarded);
      }

      setAnswers(prev => [
        ...prev,
        {
          questionId: q.id,
          selected: idx,
          correct: resolvedCorrectIndex,
          isCorrect,
          points: pointsAwarded,
          isFirstTime
        }
      ]);
      setAnswered(true);
    } finally {
      setIsSubmitting(false);
    }

    if (isDemoUser) return;

    recordUserActivityDirect(user || USERNAME)
      .then(res => {
        if (res && onStreakUpdate) onStreakUpdate(res.streak, res.recorded);
      })
      .catch(err => {
        console.warn('Direct Supabase recordUserActivityDirect failed:', err);
      });
  };

  const handleNextQuestion = () => {
    if (currentQ < questions.length - 1) {
      setCurrentQ(c => c + 1);
      setSelected(null);
      setAnswered(false);
      setIsSubmitting(false);
      setQStartTime(Date.now());
    } else {
      setState('review');
    }
  };

  const handleBackToHub = () => {
    setState('idle');
    loadQuizzes();
  };

  if (state === 'loading') {
    return (
      <div className="flex flex-col items-center justify-center py-20 animate-slideUp">
        <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-slate-500 text-sm">Loading quiz...</p>
      </div>
    );
  }

  if (state === 'active') {
    return (
      <QuizActiveView
        selectedMonth={selectedMonth}
        isPracticeMode={isPracticeMode}
        questions={questions}
        currentQ={currentQ}
        selected={selected}
        answered={answered}
        isSubmitting={isSubmitting}
        answers={answers}
        onSelectAnswer={handleSelectAnswer}
        onNextQuestion={handleNextQuestion}
        onExit={handleBackToHub}
      />
    );
  }

  if (state === 'review') {
    return (
      <QuizReviewView
        answers={answers}
        questions={questions}
        isPracticeMode={isPracticeMode}
        score={score}
        streak={streak}
        selectedMonth={selectedMonth}
        recordedScore={quizStatus.recordedScore}
        onBackToHub={handleBackToHub}
      />
    );
  }

  return (
    <>
      {feedbackToast && (
        <div className="toast toast-top toast-center z-[100]" role="alert">
          <button
            type="button"
            onClick={() => setFeedbackToast(null)}
            className={`alert ${feedbackToast.type} shadow-xl rounded-2xl text-xs sm:text-sm font-bold cursor-pointer`}
          >
            <span>{feedbackToast.message}</span>
          </button>
        </div>
      )}
      <QuizIdleView
        streak={streak}
        quizzes={quizzes}
        loadingQuizzes={loadingQuizzes}
        selectedYear={selectedYear}
        onSelectYear={setSelectedYear}
        onStartQuiz={handleStartQuiz}
        currentMonth={currentMonth}
      />
    </>
  );
}
