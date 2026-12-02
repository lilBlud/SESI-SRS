import { supabase } from '../../../services/apiConfig';
import {
  extractUserTargets,
  resolveUserRole,
  normalizeUser,
  calculateStreakFromDates,
  isDemoUser,
  isDeletedStaffRow,
} from '../../../utils/rbac';
import {
  SAFE_STAFF_COLUMNS,
  EXCLUDED_VISITOR_NAMES,
  sanitizeFilterValue,
  isMissingRpcError,
  buildTargetOrClause,
  findStaffByTarget,
  resolveActiveStaffOrDeleted,
} from './supabaseHelpers';

async function getUserStreak(userOrUsername) {
  const targets = extractUserTargets(userOrUsername);
  if (targets.length === 0) return { streak: 0, dates: [] };

  let query = supabase
    .from('UserActivities')
    .select('Username, ActivityDate, staff_id')
    .order('ActivityDate', { ascending: false });

  const clauses = buildTargetOrClause(targets, ['Username']);
  if (clauses) {
    query = query.or(clauses);
  }

  const { data, error } = await query.limit(500);
  if (error || !data) return { streak: 0, dates: [] };

  const matched = data.filter(a => {
    const u = String(a.Username ?? a.username ?? '').trim().toLowerCase();
    const sid = a.staff_id != null ? String(a.staff_id).trim() : '';
    return targets.includes(u) || (sid && targets.includes(sid));
  });

  const dates = matched.map(m => m.ActivityDate ?? m.activityDate);
  return { streak: calculateStreakFromDates(dates), dates };
}

async function recordUserActivity(userOrUsername) {
  const primaryName =
    typeof userOrUsername === 'object'
      ? (userOrUsername?.fullName || userOrUsername?.preferredName || userOrUsername?.username || 'User')
      : String(userOrUsername || 'User');

  const now = new Date();
  const nowMy = new Date(now.getTime() + 8 * 3600 * 1000);
  const todayDateOnly = nowMy.toISOString().slice(0, 10);
  const todayTimestamp = todayDateOnly + 'T00:00:00+00:00';

  const { data: existing } = await supabase
    .from('UserActivities')
    .select('Id, Username, ActivityDate, staff_id')
    .gte('ActivityDate', todayDateOnly + 'T00:00:00')
    .lte('ActivityDate', todayDateOnly + 'T23:59:59');

  const targets = extractUserTargets(userOrUsername);
  const alreadyDone = (existing || []).some(a => {
    const u = String(a.Username || '').trim().toLowerCase();
    const sid = a.staff_id != null ? String(a.staff_id).trim() : '';
    return targets.includes(u) || (sid && targets.includes(sid));
  });

  let newlyRecorded = false;
  if (!alreadyDone) {
    const staffId = typeof userOrUsername === 'object' && userOrUsername?.id ? userOrUsername.id : null;
    const { error: insErr } = await supabase
      .from('UserActivities')
      .insert([{ Username: primaryName, ActivityDate: todayTimestamp, staff_id: staffId }]);
    if (!insErr) newlyRecorded = true;
  }

  const { streak } = await getUserStreak(userOrUsername);
  return { streak, recorded: newlyRecorded };
}

export const supabaseUsers = {
  getUserStreak,
  recordUserActivity,

  async getAllUsers() {
    const { data, error } = await supabase
      .from('StaffUsers')
      .select(SAFE_STAFF_COLUMNS)
      .order('FullName', { ascending: true });
    if (error) throw error;
    return (data || [])
      .filter(u => !isDeletedStaffRow(u))
      .map(u => normalizeUser(u, resolveUserRole(u)));
  },

  async getUserProfile(usernameOrEmail) {
    const match = await findStaffByTarget(usernameOrEmail);
    return match ? normalizeUser(match, resolveUserRole(match)) : null;
  },

  async syncUserProfile(user) {
    if (!user || typeof user !== 'object') return null;

    const fullName = (user.fullName || user.FullName || '').trim();
    const email = (user.email || user.Email || '').trim().toLowerCase();
    const staffId = (user.staffId || user.StaffId || '').trim();
    const rawId = user.id ?? user.Id;

    if (isDemoUser(user) || EXCLUDED_VISITOR_NAMES.has(fullName.toLowerCase())) {
      return null;
    }

    const match = await findStaffByTarget(email || fullName || staffId);
    if (match) {
      return resolveActiveStaffOrDeleted(match);
    }

    if (rawId != null && /^\d+$/.test(String(rawId).trim())) {
      const { data: byId } = await supabase
        .from('StaffUsers')
        .select(SAFE_STAFF_COLUMNS)
        .eq('Id', Number(rawId))
        .maybeSingle();
      if (byId) {
        return resolveActiveStaffOrDeleted(byId);
      }
    }

    if (!fullName || (!email.includes('@') && !staffId)) {
      return null;
    }

    const preferredName = (
      user.preferredName ||
      user.PreferredName ||
      fullName.split(/\s+/)[0] ||
      staffId
    )
      .trim()
      .slice(0, 10);

    const { data, error } = await supabase
      .from('StaffUsers')
      .insert([
        {
          FullName: fullName,
          PreferredName: preferredName,
          Email: email,
          PasswordHash: '__AD_AUTH__',
          Division: (user.division || user.Division || 'General').trim() || 'General',
          StaffId: staffId,
          ProfilePicture: '',
          CreatedAt: user.createdAt || user.CreatedAt || new Date().toISOString(),
        },
      ])
      .select(SAFE_STAFF_COLUMNS)
      .single();

    if (error) {
      const fallback = await findStaffByTarget(email || fullName || staffId);
      return fallback && !isDeletedStaffRow(fallback)
        ? normalizeUser(fallback, resolveUserRole(fallback))
        : null;
    }

    return normalizeUser(data, resolveUserRole(data));
  },

  async updateProfilePicture(usernameOrEmail, profilePicture) {
    const match = await findStaffByTarget(usernameOrEmail);
    if (!match) throw new Error('User not found');
    const { error: upErr } = await supabase
      .from('StaffUsers')
      .update({ ProfilePicture: profilePicture || '' })
      .eq('Id', match.Id ?? match.id);
    if (upErr) throw upErr;
    return { success: true, profilePicture };
  },

  async updatePreferredName(usernameOrEmail, preferredName) {
    const trimmed = (preferredName || '').trim().slice(0, 10);
    const match = await findStaffByTarget(usernameOrEmail);
    if (match) {
      await supabase.from('StaffUsers').update({ PreferredName: trimmed }).eq('Id', match.Id ?? match.id);
    }
    return { success: true, preferredName: trimmed };
  },

  async updateUserRole(userId, newRole) {
    const { data, error } = await supabase
      .from('StaffUsers')
      .update({ Role: newRole })
      .eq('Id', userId)
      .select(SAFE_STAFF_COLUMNS)
      .single();
    if (error) {
      if (error.code === '42703' || String(error.message || '').includes('Role')) {
        throw new Error('Cannot update role: Supabase StaffUsers table does not have a Role column yet.');
      }
      throw error;
    }
    return normalizeUser(data, newRole || resolveUserRole(data));
  },

  async deleteUser(userId) {
    const { error } = await supabase
      .from('StaffUsers')
      .update({
        FullName: '[deleted user]',
        PreferredName: null,
        Email: `deleted_${userId}@deleted.local`,
        Division: 'DELETED',
      })
      .eq('Id', userId);
    if (error) throw error;
    return { success: true };
  },

  async login(identifier, password) {
    const cleanId = String(identifier || '').trim();
    if (!cleanId || !password) {
      throw new Error('Invalid Staff ID/Email or password');
    }

    if (typeof supabase.rpc === 'function') {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('sesi_login', {
        p_identifier: cleanId,
        p_password: password,
      });

      if (!rpcErr && rpcRes) {
        if (rpcRes.status === 'needs_password') {
          throw new Error('This account needs a password first. Please switch to "New Staff Sign Up" with your email to set your password.');
        }
        if (rpcRes.status === 'ok' && rpcRes.user) {
          return normalizeUser(rpcRes.user, resolveUserRole(rpcRes.user));
        }
        throw new Error('Invalid Staff ID/Email or password');
      }

      if (rpcErr && !isMissingRpcError(rpcErr)) {
        throw new Error('Invalid Staff ID/Email or password');
      }
    }

    const safe = sanitizeFilterValue(identifier);
    if (!safe) {
      throw new Error('Invalid Staff ID/Email or password');
    }

    const { data, error } = await supabase
      .from('StaffUsers')
      .select(`${SAFE_STAFF_COLUMNS}, PasswordHash`)
      .or(`Email.ilike.${safe},StaffId.ilike.${safe},PreferredName.ilike.${safe}`)
      .limit(1)
      .maybeSingle();

    if (error || !data || isDeletedStaffRow(data)) {
      throw new Error('Invalid Staff ID/Email or password');
    }

    if (data.PasswordHash === '__AD_AUTH__' || !data.PasswordHash) {
      throw new Error('This account needs a password first. Please switch to "New Staff Sign Up" with your email to set your password.');
    }

    if (data.PasswordHash !== password) {
      throw new Error('Invalid Staff ID/Email or password');
    }

    const { PasswordHash: _discarded, ...safeRow } = data;
    return normalizeUser(safeRow, resolveUserRole(safeRow));
  },

  async signup(payload) {
    const targetEmail = String(payload?.email || '').trim().toLowerCase();
    const fullName = String(payload?.fullName || '').trim();
    const password = String(payload?.password || '');
    const division = String(payload?.division || '').trim();
    const staffId = String(payload?.staffId || '').trim();
    const prefName = (String(payload?.preferredName || '').trim() || fullName.split(/\s+/)[0] || '').slice(0, 10);

    if (!targetEmail || !targetEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }
    if (password.length < 4) {
      throw new Error('Password must be at least 4 characters.');
    }

    if (typeof supabase.rpc === 'function') {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('sesi_signup', {
        p_email: targetEmail,
        p_full_name: fullName,
        p_preferred_name: prefName,
        p_password: password,
        p_division: division,
        p_staff_id: staffId,
      });

      if (!rpcErr && rpcRes) {
        if (rpcRes.status === 'exists') {
          throw new Error('An account with this email already exists. Please sign in instead.');
        }
        if (rpcRes.status === 'ok' && rpcRes.user) {
          return normalizeUser(rpcRes.user, resolveUserRole(rpcRes.user));
        }
        throw new Error('Unable to create account.');
      }

      if (rpcErr && !isMissingRpcError(rpcErr)) {
        throw rpcErr;
      }
    }

    const { data: existing, error: lookupErr } = await supabase
      .from('StaffUsers')
      .select(`${SAFE_STAFF_COLUMNS}, PasswordHash`)
      .ilike('Email', targetEmail)
      .limit(1)
      .maybeSingle();
    if (lookupErr) throw lookupErr;

    if (existing && !isDeletedStaffRow(existing)) {
      if (existing.PasswordHash && existing.PasswordHash !== '__AD_AUTH__') {
        throw new Error('An account with this email already exists. Please sign in instead.');
      }

      // Claim restored passwordless row instead of inserting a duplicate
      const { data: updated, error: updateErr } = await supabase
        .from('StaffUsers')
        .update({
          PasswordHash: password,
          FullName: fullName || existing.FullName,
          PreferredName: prefName || existing.PreferredName || '',
          Division: division || existing.Division || '',
          StaffId: staffId || existing.StaffId || '',
        })
        .eq('Id', existing.Id)
        .select(SAFE_STAFF_COLUMNS)
        .single();
      if (updateErr) throw updateErr;
      return normalizeUser(updated, resolveUserRole(updated));
    }

    const newUser = {
      FullName: fullName,
      PreferredName: prefName,
      Email: targetEmail,
      PasswordHash: password,
      Division: division,
      StaffId: staffId,
      ProfilePicture: '',
      CreatedAt: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('StaffUsers')
      .insert([newUser])
      .select(SAFE_STAFF_COLUMNS)
      .single();

    if (error) throw error;
    return normalizeUser(data, resolveUserRole(data));
  },
};
