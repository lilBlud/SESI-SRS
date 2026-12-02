import { describe, it, expect, vi, beforeEach } from 'vitest';

const providerMock = vi.hoisted(() => ({
  getInfographics: vi.fn(),
  saveInfographic: vi.fn(),
  deleteInfographic: vi.fn(),
}));

vi.mock('../services/dataProvider', () => ({
  dataProvider: providerMock,
}));

import {
  getInfographics,
  saveInfographic,
  deleteInfographic,
  clearInfographicsCache,
} from '../features/glossary/glossaryService';

describe('glossaryService infographics in-memory cache', () => {
  beforeEach(() => {
    clearInfographicsCache();
    providerMock.getInfographics.mockReset();
    providerMock.saveInfographic.mockReset();
    providerMock.deleteInfographic.mockReset();
  });

  it('caches results across repeat & concurrent calls and bypasses on force: true', async () => {
    providerMock.getInfographics.mockResolvedValue([{ id: 1, title: 'Poster 1' }]);

    const [a, b] = await Promise.all([getInfographics(), getInfographics()]);
    const c = await getInfographics();

    expect(providerMock.getInfographics).toHaveBeenCalledTimes(1);
    expect(a).toEqual([{ id: 1, title: 'Poster 1' }]);
    expect(b).toBe(a);
    expect(c).toBe(a);

    providerMock.getInfographics.mockResolvedValue([{ id: 1, title: 'Poster 1 Updated' }]);
    const fresh = await getInfographics({ force: true });

    expect(providerMock.getInfographics).toHaveBeenCalledTimes(2);
    expect(fresh).toEqual([{ id: 1, title: 'Poster 1 Updated' }]);
  });

  it('invalidates cache after saveInfographic and deleteInfographic', async () => {
    providerMock.getInfographics.mockResolvedValue([{ id: 1, title: 'Initial' }]);
    providerMock.saveInfographic.mockResolvedValue({ success: true });
    providerMock.deleteInfographic.mockResolvedValue({ success: true });

    await getInfographics();
    await saveInfographic({ title: 'New' });
    await getInfographics();
    expect(providerMock.getInfographics).toHaveBeenCalledTimes(2);

    await deleteInfographic(1);
    await getInfographics();
    expect(providerMock.getInfographics).toHaveBeenCalledTimes(3);
  });
});
