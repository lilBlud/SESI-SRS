import { dataProvider } from '../../services/dataProvider';

// Keep poster base64 payloads in memory only so localStorage stays well under quota.
const INFOGRAPHICS_TTL_MS = 2 * 60 * 1000;
let infographicsCache = null;
let infographicsCacheAt = 0;
let infographicsInFlight = null;

export function clearInfographicsCache() {
  infographicsCache = null;
  infographicsCacheAt = 0;
  infographicsInFlight = null;
}

export async function getInfographics({ force = false, raw = false } = {}) {
  if (!raw && !force && infographicsCache && (Date.now() - infographicsCacheAt < INFOGRAPHICS_TTL_MS)) {
    return infographicsCache;
  }
  if (!raw && !force && infographicsInFlight) {
    return await infographicsInFlight;
  }
  const req = Promise.resolve(dataProvider.getInfographics({ force, raw }))
    .then(data => {
      if (!raw) {
        infographicsCache = data;
        infographicsCacheAt = Date.now();
      }
      return data;
    })
    .finally(() => {
      if (infographicsInFlight === req) {
        infographicsInFlight = null;
      }
    });
  if (!raw && !force) {
    infographicsInFlight = req;
  }
  return await req;
}

export async function saveInfographic(payload, editId = null) {
  const res = await dataProvider.saveInfographic(payload, editId);
  clearInfographicsCache();
  return res;
}

export async function deleteInfographic(id) {
  const res = await dataProvider.deleteInfographic(id);
  clearInfographicsCache();
  return res;
}

export async function getGlossary({ force = false, raw = false } = {}) {
  return await dataProvider.getGlossary({ force, raw });
}

export async function saveGlossaryTerm(payload, editId = null) {
  return await dataProvider.saveGlossaryTerm(payload, editId);
}

export async function deleteGlossaryTerm(id) {
  return await dataProvider.deleteGlossaryTerm(id);
}
