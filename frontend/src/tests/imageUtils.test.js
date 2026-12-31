import { describe, it, expect, vi, beforeEach } from 'vitest';
import { dataUrlToBlob, formatStaffWatermark, formatUserIdWatermark } from '../utils/imageUtils';

const mockRpc = vi.fn();
const mockFrom = vi.fn();

vi.mock('../services/apiConfig', () => ({
  supabase: {
    rpc: (...args) => mockRpc(...args),
    from: (...args) => mockFrom(...args),
  },
}));

import { supabaseQuiz } from '../services/providers/supabase/supabaseQuiz';

describe('imageUtils', () => {
  it('converts a base64 data URL into a Blob without calling fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
    const blob = dataUrlToBlob(dataUrl);

    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBeGreaterThan(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('throws on invalid data URL', () => {
    expect(() => dataUrlToBlob('not-a-data-url')).toThrow();
  });

  it('formats Staff ID watermark consistently', () => {
    expect(formatStaffWatermark({ staffId: '90004128', email: 'a@sesb.com.my' })).toBe('90004128 • SE Internal');
    expect(formatStaffWatermark({ email: 'a@sesb.com.my' })).toBe('a@sesb.com.my • SE Internal');
    expect(formatStaffWatermark(null)).toBe('SE Staff • SE Internal');
  });

  it('formats PDF user ID watermark without the SE Internal suffix', () => {
    expect(formatUserIdWatermark({ staffId: '90004128', email: 'a@sesb.com.my', fullName: 'Ali' })).toBe('90004128');
    expect(formatUserIdWatermark({ email: 'a@sesb.com.my', fullName: 'Ali' })).toBe('a@sesb.com.my');
    expect(formatUserIdWatermark({ fullName: 'Ali' })).toBe('Ali');
    expect(formatUserIdWatermark(null)).toBe('SE Staff');
  });
});

describe('supabaseQuiz.submitQuizAnswer non-RPC fallback', () => {
  beforeEach(() => {
    mockRpc.mockReset();
    mockFrom.mockReset();
  });

  it('verifies correctness and awards points when RPC is missing', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'function not found' } });

    const insertSpy = vi.fn().mockResolvedValue({ error: null });
    mockFrom.mockImplementation((table) => {
      if (table === 'QuizQuestions') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  OptionA: 'Regulatory Period',
                  OptionB: 'Other',
                  OptionC: 'Wrong',
                  OptionD: 'None',
                  CorrectOption: 'A',
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'UserAnswers') {
        return { insert: insertSpy };
      }
      return {};
    });

    const res = await supabaseQuiz.submitQuizAnswer({
      QuestionId: 101,
      SelectedOption: 'Regulatory Period',
      TimeTakenSeconds: 10,
      Username: 'Tester',
    });

    expect(res).toEqual({ isCorrect: true, correctIndex: 0, pointsAwarded: 900 });
    expect(insertSpy).toHaveBeenCalledTimes(1);
    expect(insertSpy.mock.calls[0][0][0]).toMatchObject({
      IsCorrect: true,
      PointsAwarded: 900,
    });
  });
});
