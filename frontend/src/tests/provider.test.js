import { describe, it, expect } from 'vitest';
import { getActiveProvider, IS_LOCAL_SSMS } from '../services/dataProvider';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../services/apiConfig';
import { ssmsProvider } from '../services/providers/ssms/ssmsProvider';
import { supabaseProvider } from '../services/providers/supabase/supabaseProvider';

describe('Dual-Database Provider Architecture', () => {
  it('identifies the active provider based on environment', () => {
    const active = getActiveProvider();
    if (IS_LOCAL_SSMS) {
      expect(active.name).toBe(ssmsProvider.name);
      expect(active).toBe(ssmsProvider);
    } else {
      expect(active.name).toBe(supabaseProvider.name);
      expect(active).toBe(supabaseProvider);
    }
  });

  it('both providers implement required domain & admin CRUD interface methods', () => {
    const requiredMethods = [
      'checkHealth',
      'getInfographics',
      'saveInfographic',
      'deleteInfographic',
      'getGlossary',
      'saveGlossaryTerm',
      'deleteGlossaryTerm',
      'getQuizQuestions',
      'getAdminQuizQuestions',
      'addQuizQuestion',
      'updateQuizQuestion',
      'deleteQuizQuestion',
      'getQuizSummary',
      'getLeaderboard',
      'submitQuizAnswer',
      'verifyQuizOption',
      'getUserRecentAnswers',
      'getUserActiveMonths',
      'getUserStreak',
      'recordUserActivity',
      'getAllUsers',
      'getUserProfile',
      'syncUserProfile',
      'updateProfilePicture',
      'updatePreferredName',
      'updateUserRole',
      'deleteUser',
      'login',
      'signup',
      'getVisitorStats',
      'recordVisitor'
    ];

    for (const method of requiredMethods) {
      expect(typeof ssmsProvider[method]).toBe('function');
      expect(typeof supabaseProvider[method]).toBe('function');
    }
  });

  const hasSupabaseEnv = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

  it.skipIf(!hasSupabaseEnv)('supabaseProvider executes query methods without ReferenceError', async () => {
    const summary = await supabaseProvider.getQuizSummary();
    expect(Array.isArray(summary)).toBe(true);

    const streakResult = await supabaseProvider.getUserStreak('non_existent_test_user');
    expect(streakResult).toHaveProperty('streak');
    expect(streakResult).toHaveProperty('dates');

    const users = await supabaseProvider.getAllUsers();
    expect(Array.isArray(users)).toBe(true);
    expect(users.length).toBeGreaterThan(0);
  });

  it.skipIf(!hasSupabaseEnv)('getUserRecentAnswers executes and returns an array for user identifier', async () => {
    const answers = await supabaseProvider.getUserRecentAnswers('developer', '');
    expect(Array.isArray(answers)).toBe(true);
    if (answers.length > 0) {
      expect(answers[0]).toHaveProperty('questionText');
    }
  });
});
