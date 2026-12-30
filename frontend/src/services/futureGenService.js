import { FUTURE_GEN_PROJECTS } from '../utils/futureGenData';
import { supabase } from './apiConfig';

const STORAGE_KEY = 'sesi_future_gen_projects_v1';

function cloneDefaults() {
  return FUTURE_GEN_PROJECTS.map(p => ({
    ...p,
    coords: p.coords ? { ...p.coords } : undefined,
    watchItem: p.watchItem ? { ...p.watchItem } : null,
  }));
}

function mergeWithDefaults(overrides = []) {
  if (!Array.isArray(overrides) || overrides.length === 0) return cloneDefaults();
  const byId = new Map(overrides.filter(Boolean).map(p => [String(p.id), p]));
  return cloneDefaults().map(base => {
    const patch = byId.get(String(base.id));
    if (!patch) return base;
    return {
      ...base,
      ...patch,
      id: base.id,
      pinNumber: base.pinNumber,
      coords: base.coords,
      watchItem: patch.watchItem === undefined ? base.watchItem : patch.watchItem,
    };
  });
}

function readLocalOverrides() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalOverrides(projects) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Load BDV Future Generation projects merged with local edits.
 */
export function loadFutureGenProjects() {
  return mergeWithDefaults(readLocalOverrides());
}

/**
 * Optional cloud sync from Supabase `FutureGenProjects` table when present.
 * Silently falls back to local/default projects if the table does not exist.
 */
export async function syncFutureGenProjects() {
  const local = loadFutureGenProjects();
  try {
    const { data, error } = await supabase.from('FutureGenProjects').select('*');
    if (error || !Array.isArray(data) || data.length === 0) return local;
    const normalized = data.map(row => ({
      id: row.Id ?? row.id,
      name: row.Name ?? row.name,
      capacity: row.Capacity ?? row.capacity,
      plantType: row.PlantType ?? row.plantType,
      stage: row.Stage ?? row.stage,
      cod: row.Cod ?? row.cod,
      location: row.Location ?? row.location,
      equity: row.Equity ?? row.equity,
      status: row.Status ?? row.status,
      watchItem: row.WatchItem ?? row.watchItem ?? null,
    }));
    const merged = mergeWithDefaults(normalized);
    writeLocalOverrides(merged);
    return merged;
  } catch {
    return local;
  }
}

/**
 * Persist an edited Future Generation project breakdown.
 * Saves to localStorage immediately and attempts best-effort Supabase upsert.
 */
export async function saveFutureGenProject(updatedProject) {
  if (!updatedProject || !updatedProject.id) {
    throw new Error('Project ID is required.');
  }
  const current = loadFutureGenProjects();
  const next = current.map(p =>
    p.id === updatedProject.id
      ? {
          ...p,
          name: String(updatedProject.name ?? p.name).trim() || p.name,
          capacity: String(updatedProject.capacity ?? p.capacity).trim() || p.capacity,
          cod: String(updatedProject.cod ?? p.cod).trim() || p.cod,
          location: String(updatedProject.location ?? p.location).trim() || p.location,
          equity: String(updatedProject.equity ?? p.equity).trim(),
          plantType: String(updatedProject.plantType ?? p.plantType).trim() || p.plantType,
          stage: String(updatedProject.stage ?? p.stage).trim() || p.stage,
          status: String(updatedProject.status ?? p.status).trim(),
          watchItem: updatedProject.watchItem && (updatedProject.watchItem.title || updatedProject.watchItem.text)
            ? {
                badge: String(updatedProject.watchItem.badge || 'Update').trim(),
                title: String(updatedProject.watchItem.title || '').trim(),
                text: String(updatedProject.watchItem.text || '').trim(),
                tone: ['rose', 'amber', 'sky'].includes(updatedProject.watchItem.tone)
                  ? updatedProject.watchItem.tone
                  : 'amber',
              }
            : null,
        }
      : p
  );

  writeLocalOverrides(next);

  try {
    const saved = next.find(p => p.id === updatedProject.id);
    if (saved) {
      await supabase.from('FutureGenProjects').upsert(
        {
          Id: saved.id,
          Name: saved.name,
          Capacity: saved.capacity,
          PlantType: saved.plantType,
          Stage: saved.stage,
          Cod: saved.cod,
          Location: saved.location,
          Equity: saved.equity,
          Status: saved.status,
          WatchItem: saved.watchItem,
        },
        { onConflict: 'Id' }
      );
    }
  } catch {
    // Table may not exist yet; localStorage persistence already succeeded.
  }

  return next;
}

/**
 * Reset all project breakdowns back to canonical defaults.
 */
export function resetFutureGenProjects() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return cloneDefaults();
}
