/**
 * Google Identity Services (GIS) OAuth2 Token Client helper for calling
 * Gemini API (`generativelanguage.googleapis.com`) directly from a static PWA
 * (such as GitHub Pages) without embedding an API key in source code.
 */

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const GIS_CLIENT_ID_STORAGE_KEY = 'politiscan:gis_client_id';
const GIS_TOKEN_SESSION_KEY = 'politiscan:gis_oauth_session';

export const DEFAULT_GEMINI_OAUTH_SCOPE =
  'https://www.googleapis.com/auth/generative-language';

let memoryToken = null; // { accessToken: string, expiresAt: number, scope: string }
let gsiLoadPromise = null;

export function getSavedGisClientId() {
  try {
    return localStorage.getItem(GIS_CLIENT_ID_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveGisClientId(clientId) {
  const cleaned = String(clientId || '').trim();
  try {
    if (cleaned) {
      localStorage.setItem(GIS_CLIENT_ID_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(GIS_CLIENT_ID_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
  return cleaned;
}

function readStoredToken() {
  if (memoryToken && memoryToken.expiresAt > Date.now() + 15_000) {
    return memoryToken;
  }
  try {
    const raw = sessionStorage.getItem(GIS_TOKEN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.accessToken && Number(parsed.expiresAt) > Date.now() + 15_000) {
      memoryToken = parsed;
      return parsed;
    }
    sessionStorage.removeItem(GIS_TOKEN_SESSION_KEY);
  } catch {
    // Ignore
  }
  memoryToken = null;
  return null;
}

function writeSessionToken(tokenObj, persistInSession) {
  memoryToken = tokenObj;
  try {
    if (persistInSession && tokenObj) {
      sessionStorage.setItem(GIS_TOKEN_SESSION_KEY, JSON.stringify(tokenObj));
    } else {
      sessionStorage.removeItem(GIS_TOKEN_SESSION_KEY);
    }
  } catch {
    // Ignore
  }
}

export function getGisAccessToken() {
  const tok = readStoredToken();
  return tok ? tok.accessToken : '';
}

export function getGisTokenStatus() {
  const tok = readStoredToken();
  if (!tok) {
    return { connected: false, expiresAt: 0, remainingMinutes: 0 };
  }
  const remainingMinutes = Math.max(1, Math.round((tok.expiresAt - Date.now()) / 60_000));
  return {
    connected: true,
    expiresAt: tok.expiresAt,
    remainingMinutes,
  };
}

export function clearGisSession() {
  const tok = memoryToken || readStoredToken();
  memoryToken = null;
  try {
    sessionStorage.removeItem(GIS_TOKEN_SESSION_KEY);
  } catch {
    // Ignore
  }
  if (tok?.accessToken && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(tok.accessToken, () => {});
    } catch {
      // Ignore revoke errors offline
    }
  }
}

/**
 * Lazily load the Google Identity Services script only when online.
 */
export function loadGisLibrary() {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google);
  }
  if (!navigator.onLine) {
    return Promise.reject(new Error('Connexion Internet requise pour charger Google Identity Services.'));
  }
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google), { once: true });
      existing.addEventListener('error', () => reject(new Error('Impossible de charger GIS.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.oauth2) {
        resolve(window.google);
      } else {
        gsiLoadPromise = null;
        reject(new Error('Google Identity Services non initialisé.'));
      }
    };
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error('Échec du chargement de Google Identity Services (accounts.google.com).'));
    };
    document.head.append(script);
  });

  return gsiLoadPromise;
}

/**
 * Request an OAuth2 access token via GIS Token Client for Gemini API.
 */
export async function requestGisAccessToken({
  clientId,
  scope = DEFAULT_GEMINI_OAUTH_SCOPE,
  persistInSession = true,
  prompt = 'consent',
} = {}) {
  const cleanedId = String(clientId || '').trim();
  if (!cleanedId || !cleanedId.includes('.apps.googleusercontent.com')) {
    throw new Error('ID Client OAuth Google invalide (doit se terminer par .apps.googleusercontent.com).');
  }

  const google = await loadGisLibrary();

  return new Promise((resolve, reject) => {
    const tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: cleanedId,
      scope,
      callback: (response) => {
        if (response?.error) {
          reject(new Error(`Erreur GIS (${response.error}) : ${response.error_description || 'Authentification refusée'}`));
          return;
        }
        if (!response?.access_token) {
          reject(new Error('Aucun jeton OAuth2 reçu depuis Google.'));
          return;
        }
        const expiresInSec = Number(response.expires_in || 3600);
        const tokenObj = {
          accessToken: response.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
          scope: response.scope || scope,
        };
        writeSessionToken(tokenObj, persistInSession);
        resolve(tokenObj);
      },
      error_callback: (err) => {
        reject(new Error(err?.message || 'Fenêtre de connexion Google fermée ou bloquée.'));
      },
    });

    tokenClient.requestAccessToken({ prompt });
  });
}
