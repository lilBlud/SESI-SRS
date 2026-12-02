import { supabase } from '../../../services/apiConfig';
import {
  resolveUserRole,
  normalizeUser,
  isDeletedStaffRow,
} from '../../../utils/rbac';

export const SAFE_STAFF_COLUMNS =
  'Id, FullName, PreferredName, Email, Division, StaffId, ProfilePicture, CreatedAt';

export const EXCLUDED_VISITOR_NAMES = new Set([
  '',
  'anonymous visitor',
  'demo user',
  'test user',
  'test_admin_user',
  'test_role_probe',
  'cameron',
]);

export function sanitizeFilterValue(value) {
  return String(value || '').replace(/[,()"\\]/g, '').trim();
}

export function isMissingRpcError(error) {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '');
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|does not exist|schema cache/i.test(msg)
  );
}

export function buildTargetOrClause(targets, textColumns) {
  const clauses = [];
  for (const t of targets) {
    if (/^\d+$/.test(t)) {
      clauses.push(`staff_id.eq.${t}`);
    } else {
      const safe = sanitizeFilterValue(t);
      if (safe) {
        for (const col of textColumns) {
          clauses.push(`${col}.ilike.${safe}`);
        }
      }
    }
  }
  return clauses.join(',');
}

export async function findStaffByTarget(target) {
  const safe = sanitizeFilterValue(target);
  if (!safe) return null;
  const { data, error } = await supabase
    .from('StaffUsers')
    .select(SAFE_STAFF_COLUMNS)
    .or(`Email.ilike.${safe},FullName.ilike.${safe},StaffId.ilike.${safe},PreferredName.ilike.${safe}`)
    .limit(1)
    .maybeSingle();
  if (error) return null;
  return data;
}

export function resolveActiveStaffOrDeleted(row) {
  if (!row) return null;
  return isDeletedStaffRow(row)
    ? { deleted: true }
    : normalizeUser(row, resolveUserRole(row));
}
