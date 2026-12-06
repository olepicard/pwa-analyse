/**
 * Local-first storage for saved analysis fiches (IndexedDB with safe fallback)
 * and privacy-preserving session storage for optional API keys.
 */

const DB_NAME = 'politiscan-db';
const DB_VERSION = 1;
const STORE_FICHES = 'fiches';
const PREFS_KEY = 'politiscan:prefs';
const BOUSSOLE_KEY = 'politiscan:boussole';
const SESSION_API_KEY = 'politiscan:session_gemini_key';

let memoryApiKey = '';

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB non disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_FICHES)) {
        const store = db.createObjectStore(STORE_FICHES, { keyPath: 'id' });
        store.createIndex('analyzedAt', 'analyzedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erreur IndexedDB'));
  });
}

export async function getAllFiches() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_FICHES, 'readonly');
      const store = tx.objectStore(STORE_FICHES);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        rows.sort((a, b) => String(b.analyzedAt || '').localeCompare(String(a.analyzedAt || '')));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveFiche(fiche) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FICHES, 'readwrite');
    tx.objectStore(STORE_FICHES).put(fiche);
    tx.oncomplete = () => resolve(fiche);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteFiche(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FICHES, 'readwrite');
    tx.objectStore(STORE_FICHES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function getPreferences() {
  const defaults = {
    provider: 'pollinations',
    customModel: '',
    enginePreference: 'auto',
    themeChoice: 'auto',
    persistSession: false,
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
  } catch {
    return defaults;
  }
}

export function savePreferences(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function getApiKey() {
  if (memoryApiKey) return memoryApiKey;
  try {
    return sessionStorage.getItem(SESSION_API_KEY) || '';
  } catch {
    return '';
  }
}

export function setApiKey(key, persistInSession) {
  memoryApiKey = (key || '').trim();
  try {
    if (persistInSession && memoryApiKey) {
      sessionStorage.setItem(SESSION_API_KEY, memoryApiKey);
    } else {
      sessionStorage.removeItem(SESSION_API_KEY);
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function getBoussoleAnswers() {
  try {
    const raw = localStorage.getItem(BOUSSOLE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveBoussoleAnswers(answers) {
  try {
    localStorage.setItem(BOUSSOLE_KEY, JSON.stringify(answers));
  } catch {
    // Ignore
  }
}

export async function clearAllLocalData() {
  memoryApiKey = '';
  try {
    sessionStorage.removeItem(SESSION_API_KEY);
    sessionStorage.removeItem('politiscan:gis_oauth_session');
    localStorage.removeItem(PREFS_KEY);
    localStorage.removeItem(BOUSSOLE_KEY);
    localStorage.removeItem('politiscan:gis_client_id');
  } catch {
    // Ignore
  }

  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_FICHES, 'readwrite');
      tx.objectStore(STORE_FICHES).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}
