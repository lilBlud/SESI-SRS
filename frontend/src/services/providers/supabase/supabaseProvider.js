import { supabase } from '../../../services/apiConfig';
import { calculateStreakFromDates } from '../../../utils/rbac';
import { supabaseGlossary } from './supabaseGlossary';
import { supabaseQuiz } from './supabaseQuiz';
import { supabaseUsers } from './supabaseUsers';
import { supabaseVisitors } from './supabaseVisitors';

export { calculateStreakFromDates };

export const supabaseProvider = {
  name: 'Supabase Cloud (Production)',

  async checkHealth() {
    try {
      const { error } = await supabase.from('GlossaryTerms').select('Id').limit(1);
      return !error;
    } catch {
      return false;
    }
  },

  ...supabaseGlossary,
  ...supabaseQuiz,
  ...supabaseUsers,
  ...supabaseVisitors,
};
