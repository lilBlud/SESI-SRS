import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockState = vi.hoisted(() => ({
  findByTargetResult: { data: null, error: null },
  findByIdResult: { data: null, error: null },
  findByEmailResult: { data: null, error: null },
  insertResult: { data: null, error: null },
  updateResult: { data: null, error: null },
  visitorLogsResult: { data: [], error: null },
  staffListResult: { data: [], error: null },
  userAnswersResult: { data: [], error: null },
  staffPicsResult: { data: [], error: null },
  staffSelectCalls: [],
  infoInsertResult: { error: null },
  infoUpdateResult: { error: null },
  insertSpy: vi.fn(),
  updateSpy: vi.fn(),
  infoInsertSpy: vi.fn(),
  staffPicsInSpy: vi.fn(),
}));

vi.mock('../services/apiConfig', () => {
  const from = vi.fn((table) => {
    if (table === 'UserAnswers') {
      return {
        select: () => ({
          eq: async () => mockState.userAnswersResult,
        }),
      };
    }

    if (table === 'VisitorLogs') {
      return {
        select: () => ({
          order: () => ({
            limit: async () => mockState.visitorLogsResult,
          }),
        }),
      };
    }

    if (table === 'StaffUsers') {
      return {
        select: (cols) => {
          mockState.staffSelectCalls.push(cols);
          return {
            in: async (col, vals) => {
              mockState.staffPicsInSpy(col, vals);
              return mockState.staffPicsResult;
            },
            or: () => ({
              limit: () => ({
                maybeSingle: async () => mockState.findByTargetResult,
              }),
            }),
            ilike: () => ({
              limit: () => ({
                maybeSingle: async () => mockState.findByEmailResult,
              }),
            }),
            eq: () => ({
              maybeSingle: async () => mockState.findByIdResult,
            }),
            then: (resolve, reject) => Promise.resolve(mockState.staffListResult).then(resolve, reject),
          };
        },
        insert: (rows) => {
          mockState.insertSpy(rows);
          return {
            select: () => ({
              single: async () => mockState.insertResult,
            }),
          };
        },
        update: (patch) => {
          mockState.updateSpy(patch);
          return {
            eq: () => ({
              select: () => ({
                single: async () => mockState.updateResult,
              }),
            }),
          };
        },
      };
    }

    if (table === 'Infographics') {
      return {
        insert: async (rows) => {
          mockState.infoInsertSpy(rows);
          return mockState.infoInsertResult;
        },
        update: (row) => ({
          eq: async () => {
            mockState.infoInsertSpy([row]);
            return mockState.infoUpdateResult;
          },
        }),
      };
    }

    throw new Error(`Unexpected table mock: ${table}`);
  });

  return { supabase: { from }, IS_LOCAL_SSMS: false };
});

import { supabaseProvider } from '../services/providers/supabase/supabaseProvider';

describe('supabaseProvider.syncUserProfile & getVisitorStats', () => {
  beforeEach(() => {
    mockState.findByTargetResult = { data: null, error: null };
    mockState.findByIdResult = { data: null, error: null };
    mockState.findByEmailResult = { data: null, error: null };
    mockState.insertResult = { data: null, error: null };
    mockState.updateResult = { data: null, error: null };
    mockState.visitorLogsResult = { data: [], error: null };
    mockState.staffListResult = { data: [], error: null };
    mockState.userAnswersResult = { data: [], error: null };
    mockState.staffPicsResult = { data: [], error: null };
    mockState.staffSelectCalls = [];
    mockState.infoInsertResult = { error: null };
    mockState.infoUpdateResult = { error: null };
    mockState.insertSpy.mockClear();
    mockState.updateSpy.mockClear();
    mockState.infoInsertSpy.mockClear();
    mockState.staffPicsInSpy.mockClear();
  });

  it('returns existing active staff row without inserting', async () => {
    mockState.findByTargetResult = {
      data: {
        Id: 12,
        FullName: 'Norain Jailani',
        PreferredName: 'Norain',
        Email: 'norain.jailani@sesb.com.my',
        Division: 'Strategy & Sustainability',
        StaffId: '',
        ProfilePicture: '',
        CreatedAt: '2026-10-28T03:28:28.854+00:00',
      },
      error: null,
    };

    const res = await supabaseProvider.syncUserProfile({
      id: 7,
      fullName: 'Norain Jailani',
      email: 'norain.jailani@sesb.com.my',
      division: 'Strategy & Sustainability',
    });

    expect(mockState.insertSpy).not.toHaveBeenCalled();
    expect(res).toMatchObject({
      id: 12,
      fullName: 'Norain Jailani',
      email: 'norain.jailani@sesb.com.my',
      division: 'Strategy & Sustainability',
      role: 'Staff',
    });
  });

  it('re-creates missing StaffUsers row with __AD_AUTH__ sentinel for valid cached staff', async () => {
    mockState.insertResult = {
      data: {
        Id: 15,
        FullName: 'Norain Jailani',
        PreferredName: 'NorainJail',
        Email: 'norain.jailani@sesb.com.my',
        Division: 'Strategy & Sustainability',
        StaffId: '90009999',
        ProfilePicture: '',
        CreatedAt: '2026-10-28T03:28:28.854+00:00',
      },
      error: null,
    };

    const res = await supabaseProvider.syncUserProfile({
      id: 7,
      fullName: 'Norain Jailani',
      preferredName: '  NorainJailaniLongName  ',
      email: '  NORAIN.JAILANI@SESB.COM.MY  ',
      division: 'Strategy & Sustainability',
      staffId: '90009999',
      createdAt: '2026-10-28T03:28:28.854+00:00',
    });

    expect(mockState.insertSpy).toHaveBeenCalledTimes(1);
    const insertedRow = mockState.insertSpy.mock.calls[0][0][0];
    expect(insertedRow).toMatchObject({
      FullName: 'Norain Jailani',
      PreferredName: 'NorainJail',
      Email: 'norain.jailani@sesb.com.my',
      PasswordHash: '__AD_AUTH__',
      Division: 'Strategy & Sustainability',
      StaffId: '90009999',
      ProfilePicture: '',
      CreatedAt: '2026-10-28T03:28:28.854+00:00',
    });
    expect(res).toMatchObject({
      id: 15,
      fullName: 'Norain Jailani',
      email: 'norain.jailani@sesb.com.my',
    });
  });

  it('returns { deleted: true } and does not insert when StaffUsers row by Id is soft-deleted', async () => {
    mockState.findByIdResult = {
      data: {
        Id: 7,
        FullName: '[deleted user] Norain Jailani',
        PreferredName: null,
        Email: 'deleted_7@deleted.local',
        Division: 'DELETED',
        StaffId: '',
        ProfilePicture: '',
        CreatedAt: '2026-10-28T03:28:28.854+00:00',
      },
      error: null,
    };

    const res = await supabaseProvider.syncUserProfile({
      id: 7,
      fullName: 'Norain Jailani',
      email: 'norain.jailani@sesb.com.my',
      division: 'Strategy & Sustainability',
    });

    expect(mockState.insertSpy).not.toHaveBeenCalled();
    expect(res).toEqual({ deleted: true });
  });

  it('skips Demo User and excluded or incomplete cached profiles', async () => {
    const cases = [
      { id: 9999, fullName: 'Demo User', email: 'demo@sesb.com.my', staffId: 'DEMO-001' },
      { id: 5, fullName: 'Regular Name', email: 'demo@sesb.com.my' },
      { id: 10, fullName: 'Anonymous Visitor', email: 'anon@sesb.com.my' },
      { id: 11, fullName: '', email: 'noname@sesb.com.my' },
      { id: 12, fullName: 'No Contact User', email: '', staffId: '' },
    ];

    for (const c of cases) {
      const res = await supabaseProvider.syncUserProfile(c);
      expect(res).toBeNull();
    }
    expect(mockState.insertSpy).not.toHaveBeenCalled();
  });

  it('getVisitorStats excludes soft-deleted StaffUsers from uniqueVisitors count', async () => {
    mockState.staffListResult = {
      data: [
        { Id: 1, FullName: 'Ahmad Azib Danish', Email: 'azibdanish66@gmail.com', Division: 'Information & Digital' },
        { Id: 2, FullName: 'Norain Jailani', Email: 'norain.jailani@sesb.com.my', Division: 'Strategy & Sustainability' },
        { Id: 7, FullName: '[deleted user] Old Staff', Email: 'deleted_7@deleted.local', Division: 'DELETED' },
      ],
      error: null,
    };

    const stats = await supabaseProvider.getVisitorStats();
    expect(stats.uniqueVisitors).toBe(2);
  });

  it('signup claims an existing __AD_AUTH__ restored row by setting PasswordHash without inserting a duplicate', async () => {
    mockState.findByEmailResult = {
      data: {
        Id: 13,
        FullName: 'Norain Jailani',
        PreferredName: 'Norain',
        Email: 'norain.jailani@sesb.com.my',
        Division: 'Strategy & Sustainability',
        StaffId: '',
        ProfilePicture: '',
        PasswordHash: '__AD_AUTH__',
      },
      error: null,
    };
    mockState.updateResult = {
      data: {
        Id: 13,
        FullName: 'Norain Jailani',
        PreferredName: 'Norain',
        Email: 'norain.jailani@sesb.com.my',
        Division: 'Strategy & Sustainability',
        StaffId: '90001234',
        ProfilePicture: '',
        CreatedAt: '2026-10-28T03:28:28.854+00:00',
      },
      error: null,
    };

    const res = await supabaseProvider.signup({
      fullName: 'Norain Jailani',
      preferredName: 'Norain',
      email: 'NORAIN.JAILANI@SESB.COM.MY',
      password: 'newpassword',
      division: 'Strategy & Sustainability',
      staffId: '90001234',
    });

    expect(mockState.updateSpy).toHaveBeenCalledTimes(1);
    expect(mockState.updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        PasswordHash: 'newpassword',
        StaffId: '90001234',
      })
    );
    expect(mockState.insertSpy).not.toHaveBeenCalled();
    expect(res.id).toBe(13);
  });

  it('signup rejects duplicate email when existing row already has a password', async () => {
    mockState.findByEmailResult = {
      data: {
        Id: 13,
        FullName: 'Norain Jailani',
        PreferredName: 'Norain',
        Email: 'norain.jailani@sesb.com.my',
        Division: 'Strategy & Sustainability',
        StaffId: '',
        ProfilePicture: '',
        PasswordHash: 'existing123',
      },
      error: null,
    };

    await expect(
      supabaseProvider.signup({
        fullName: 'Norain Jailani',
        email: 'norain.jailani@sesb.com.my',
        password: 'newpassword',
      })
    ).rejects.toThrow(/already exists/i);
    expect(mockState.updateSpy).not.toHaveBeenCalled();
    expect(mockState.insertSpy).not.toHaveBeenCalled();
  });

  it('signup inserts a new StaffUsers row when email does not exist', async () => {
    mockState.findByEmailResult = { data: null, error: null };
    mockState.insertResult = {
      data: {
        Id: 20,
        FullName: 'New Staff',
        PreferredName: 'New',
        Email: 'newstaff@sesb.com.my',
        Division: 'Finance',
        StaffId: '90008888',
        ProfilePicture: '',
        CreatedAt: '2026-11-23T00:00:00Z',
      },
      error: null,
    };

    const res = await supabaseProvider.signup({
      fullName: 'New Staff',
      preferredName: 'New',
      email: '  NEWSTAFF@SESB.COM.MY  ',
      password: 'secret',
      division: 'Finance',
      staffId: '90008888',
    });

    expect(mockState.insertSpy).toHaveBeenCalledTimes(1);
    expect(mockState.insertSpy.mock.calls[0][0][0]).toMatchObject({
      Email: 'newstaff@sesb.com.my',
      PasswordHash: 'secret',
    });
    expect(mockState.updateSpy).not.toHaveBeenCalled();
    expect(res.id).toBe(20);
  });

  it('login rejects __AD_AUTH__ accounts with a helpful Sign Up activation message', async () => {
    mockState.findByTargetResult = {
      data: {
        Id: 13,
        FullName: 'Norain Jailani',
        PreferredName: 'Norain',
        Email: 'norain.jailani@sesb.com.my',
        Division: 'Strategy & Sustainability',
        StaffId: '',
        ProfilePicture: '',
        PasswordHash: '__AD_AUTH__',
      },
      error: null,
    };

    await expect(
      supabaseProvider.login('norain.jailani@sesb.com.my', 'anything')
    ).rejects.toThrow(/Sign Up/i);
  });

  it('login rejects soft-deleted staff rows even if matched by StaffId and password', async () => {
    mockState.findByTargetResult = {
      data: {
        Id: 7,
        FullName: '[deleted user] Old Staff',
        PreferredName: null,
        Email: 'deleted_7@deleted.local',
        Division: 'DELETED',
        StaffId: '90001111',
        PasswordHash: 'secret123',
      },
      error: null,
    };

    await expect(
      supabaseProvider.login('90001111', 'secret123')
    ).rejects.toThrow(/Invalid Staff ID/i);
  });

  it('saveInfographic sends trimmed Division column to Supabase', async () => {
    await supabaseProvider.saveInfographic({
      title: 'T',
      description: '',
      imageUrl: 'https://x.png',
      additionalImages: '',
      category: 'IBR Framework',
      division: '  CRM  ',
      postedAt: '2026-11-23T00:00:00Z',
    });

    expect(mockState.infoInsertSpy).toHaveBeenCalledTimes(1);
    expect(mockState.infoInsertSpy).toHaveBeenCalledWith([
      expect.objectContaining({
        Title: 'T',
        Division: 'CRM',
      }),
    ]);
  });

  it('saveInfographic throws an actionable message on Postgres 42703 missing Division column', async () => {
    mockState.infoInsertResult = {
      error: {
        code: '42703',
        message: 'column "Division" of relation "Infographics" does not exist',
      },
    };

    await expect(
      supabaseProvider.saveInfographic({
        title: 'T',
        division: 'SRS',
      })
    ).rejects.toThrow(/ALTER TABLE "Infographics"/);
  });

  it('getLeaderboard omits ProfilePicture in bulk StaffUsers query and loads pics only for ranked users', async () => {
    mockState.userAnswersResult = {
      data: [
        { Username: 'Alice', PreferredName: 'Ali', staff_id: 1, PointsAwarded: 900, Division: 'SRS', DateAnswered: '2026-11-10T00:00:00Z' },
        { Username: 'Bob', PreferredName: 'Bob', staff_id: 2, PointsAwarded: 750, Division: 'BDV', DateAnswered: '2026-11-10T00:00:00Z' },
      ],
      error: null,
    };
    mockState.staffListResult = {
      data: [
        { Id: 1, FullName: 'Alice', PreferredName: 'Ali', Email: 'alice@sesb.com.my', StaffId: '1', Division: 'SRS' },
        { Id: 2, FullName: 'Bob', PreferredName: 'Bob', Email: 'bob@sesb.com.my', StaffId: '2', Division: 'BDV' },
        { Id: 3, FullName: 'Charlie', PreferredName: 'Char', Email: 'charlie@sesb.com.my', StaffId: '3', Division: 'CRM' },
      ],
      error: null,
    };
    mockState.staffPicsResult = {
      data: [
        { Id: 1, ProfilePicture: 'data:image/jpeg;base64,ALICE' },
        { Id: 2, ProfilePicture: 'data:image/jpeg;base64,BOB' },
      ],
      error: null,
    };

    const res = await supabaseProvider.getLeaderboard('2026-11');

    expect(mockState.staffSelectCalls[0]).not.toContain('ProfilePicture');
    expect(mockState.staffPicsInSpy).toHaveBeenCalledTimes(1);
    expect(mockState.staffPicsInSpy).toHaveBeenCalledWith('Id', [1, 2]);
    expect(res).toHaveLength(2);
    expect(res[0]).toMatchObject({ username: 'Alice', score: 900, profilePicture: 'data:image/jpeg;base64,ALICE' });
    expect(res[1]).toMatchObject({ username: 'Bob', score: 750, profilePicture: 'data:image/jpeg;base64,BOB' });
  });

  it('getLeaderboard skips the ProfilePicture query completely when a month has no answers', async () => {
    mockState.userAnswersResult = { data: [], error: null };

    const res = await supabaseProvider.getLeaderboard('2026-12');

    expect(res).toEqual([]);
    expect(mockState.staffPicsInSpy).not.toHaveBeenCalled();
  });
});
