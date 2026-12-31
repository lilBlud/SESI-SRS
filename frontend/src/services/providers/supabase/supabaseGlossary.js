import { supabase } from '../../../services/apiConfig';
import { fetchEdgeJson, isEdgeCacheEnabled } from '../../edgePublicClient';
import { mapGlossaryTermDto, mapInfographicDto } from '../dtoMappers';

export const supabaseGlossary = {
  async getInfographics({ force = false, raw = false } = {}) {
    if (!raw && isEdgeCacheEnabled()) {
      const edgeRows = await fetchEdgeJson('/api/public/infographics', { force });
      if (Array.isArray(edgeRows)) {
        return edgeRows.map(mapInfographicDto);
      }
    }

    const { data, error } = await supabase
      .from('Infographics')
      .select('*')
      .order('PostedAt', { ascending: false });

    if (error) throw error;
    return (data || []).map(mapInfographicDto);
  },

  async saveInfographic(payload, editId = null) {
    const row = {
      Title: payload.title,
      Description: payload.description || '',
      ImageUrl: payload.imageUrl || '',
      AdditionalImages: payload.additionalImages || '',
      Category: payload.category || 'General',
      Division: (payload.division || '').trim(),
      PostedAt: payload.postedAt || new Date().toISOString(),
    };
    const q = editId
      ? supabase.from('Infographics').update(row).eq('Id', editId)
      : supabase.from('Infographics').insert([row]);
    const { error } = await q;
    if (error) {
      if (error.code === '42703' || String(error.message || '').includes('Division')) {
        throw new Error('Cannot save Division: run ALTER TABLE "Infographics" ADD COLUMN IF NOT EXISTS "Division" text NOT NULL DEFAULT \'\'; in Supabase SQL Editor first.');
      }
      throw error;
    }
    return { success: true };
  },

  async deleteInfographic(id) {
    const { error } = await supabase.from('Infographics').delete().eq('Id', id);
    if (error) throw error;
    return { success: true };
  },

  async getGlossary({ force = false, raw = false } = {}) {
    if (!raw && isEdgeCacheEnabled()) {
      const edgeRows = await fetchEdgeJson('/api/public/glossary', { force });
      if (Array.isArray(edgeRows)) {
        return edgeRows.map(mapGlossaryTermDto);
      }
    }

    const { data, error } = await supabase
      .from('GlossaryTerms')
      .select('*')
      .order('Term', { ascending: true });

    if (error) throw error;
    return (data || []).map(mapGlossaryTermDto);
  },

  async saveGlossaryTerm(payload, editId = null) {
    const row = {
      Term: payload.term,
      FullName: payload.fullName || '',
      Description: payload.description || '',
      Formula: payload.formula || '',
      FormulaNotations: payload.formulaNotations || '',
      FormulaTermMeanings: payload.formulaTermMeanings || '',
      Category: payload.category || 'General',
      ChartData: payload.chartData || '',
      ...(editId ? {} : { CreatedAt: new Date().toISOString() }),
    };
    const q = editId
      ? supabase.from('GlossaryTerms').update(row).eq('Id', editId)
      : supabase.from('GlossaryTerms').insert([row]);
    const { error } = await q;
    if (error) throw error;
    return { success: true };
  },

  async deleteGlossaryTerm(id) {
    const { error } = await supabase.from('GlossaryTerms').delete().eq('Id', id);
    if (error) throw error;
    return { success: true };
  },
};
