// All tabs use the same origin-wide gate, including migration of the unscoped
// legacy key. Only the synchronous localStorage read/compare/write belongs here.
const LOCK = 'scs-local-save';

export function withLocalSaveLock(commit) {
  if (navigator.locks) return navigator.locks.request(LOCK, commit);
  // Web Locks require HTTPS. IndexedDB also serializes readwrite transactions
  // across documents, including on an HTTP development/LAN origin.
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(LOCK, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('gate');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('gate', 'readwrite');
        const request = tx.objectStore('gate').get('save');
        request.onsuccess = () => {
          try { resolve(commit()); } catch (error) { reject(error); }
        };
        tx.onabort = () => reject(tx.error || new Error('Save lock unavailable'));
      } catch (error) {
        reject(error);
      } finally { db.close(); }
    };
  });
}

export class SaveConflict extends Error {
  constructor() { super('Save changed in another tab. Reload before retrying.'); }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Patch only fields changed since load/last commit. Reward data is atomic at
// the top-level field: even two identical proposed balances can be two claims.
export function mergeLocalSave(base, local, latest) {
  function merge(before, mine, theirs, independent) {
    if (same(before, mine)) return theirs;
    if (same(before, theirs)) return mine;
    if (independent && same(mine, theirs)) return mine;
    if (independent && record(mine) && record(theirs) && (before === undefined || record(before))) {
      return mergeFields(before || {}, mine, theirs, true);
    }
    throw new SaveConflict();
  }
  function mergeFields(before, mine, theirs, independent) {
    const result = Object.assign(Object.create(null), theirs);
    for (const key of new Set([...Object.keys(before), ...Object.keys(mine)])) {
      const value = merge(before[key], mine[key], theirs[key], independent || key === 'settings' || key === 'engagement');
      if (value === undefined) delete result[key];
      else result[key] = value;
    }
    return { ...result };
  }
  return mergeFields(base, local, latest, false);
}
