/**
 * Extracts and normalizes YouTube and Instagram video URLs from Android Web Share
 * Target payloads (`title`, `text`, `url`) or direct user input.
 */

const URL_REGEX = /https?:\/\/[^\s<>"')]+/gi;

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const INSTAGRAM_HOSTS = new Set([
  'instagram.com',
  'www.instagram.com',
  'm.instagram.com',
  'instagr.am',
]);

/**
 * Extract the YouTube video ID from a parsed URL object.
 * @param {URL} urlObj
 * @returns {string | null}
 */
export function extractYouTubeId(urlObj) {
  const host = urlObj.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;

  if (host.includes('youtu.be')) {
    const id = urlObj.pathname.split('/').filter(Boolean)[0];
    return id && /^[A-Za-z0-9_-]{6,15}$/.test(id) ? id : null;
  }

  const vParam = urlObj.searchParams.get('v');
  if (vParam && /^[A-Za-z0-9_-]{6,15}$/.test(vParam)) {
    return vParam;
  }

  const parts = urlObj.pathname.split('/').filter(Boolean);
  if (parts.length >= 2 && ['shorts', 'live', 'embed', 'v'].includes(parts[0])) {
    const id = parts[1];
    return /^[A-Za-z0-9_-]{6,15}$/.test(id) ? id : null;
  }

  return null;
}

/**
 * Extract Instagram media type and shortcode from a parsed URL object.
 * @param {URL} urlObj
 * @returns {{ type: 'reel' | 'p' | 'tv', code: string } | null}
 */
export function extractInstagramInfo(urlObj) {
  const host = urlObj.hostname.toLowerCase();
  if (!INSTAGRAM_HOSTS.has(host)) return null;

  const parts = urlObj.pathname.split('/').filter(Boolean);
  // Handle optional username prefix like /username/reel/CODE
  for (let i = 0; i < parts.length - 1; i++) {
    const seg = parts[i].toLowerCase();
    if (seg === 'reel' || seg === 'reels' || seg === 'p' || seg === 'tv') {
      const code = parts[i + 1];
      if (code && /^[A-Za-z0-9_-]{5,30}$/.test(code)) {
        const normalizedType = seg === 'reels' ? 'reel' : seg;
        return { type: normalizedType, code };
      }
    }
  }

  return null;
}

/**
 * Parse a single candidate URL string into normalized platform metadata.
 * @param {string} rawUrl
 */
export function parseVideoUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  let trimmed = rawUrl.trim().replace(/[.,;:!?]+$/, '');
  if (!/^https?:\/\//i.test(trimmed)) {
    if (/^(www\.)?(youtube\.com|youtu\.be|instagram\.com|instagr\.am)\//i.test(trimmed)) {
      trimmed = `https://${trimmed}`;
    } else {
      return null;
    }
  }

  let urlObj;
  try {
    urlObj = new URL(trimmed);
  } catch {
    return null;
  }

  if (!['http:', 'https:'].includes(urlObj.protocol)) return null;

  const youtubeId = extractYouTubeId(urlObj);
  if (youtubeId) {
    const isShort = urlObj.pathname.toLowerCase().includes('/shorts/');
    return {
      platform: 'youtube',
      isShort,
      youtubeId,
      canonicalUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
      thumbnailUrl: `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`,
      originalUrl: urlObj.toString(),
    };
  }

  const igInfo = extractInstagramInfo(urlObj);
  if (igInfo) {
    return {
      platform: 'instagram',
      instagramType: igInfo.type,
      instagramCode: igInfo.code,
      canonicalUrl: `https://www.instagram.com/${igInfo.type}/${igInfo.code}/`,
      thumbnailUrl: null,
      originalUrl: urlObj.toString(),
    };
  }

  return null;
}

/**
 * Extract the shared video URL and clean caption/title from Android Web Share Target
 * parameters (`title`, `text`, `url`).
 * @param {{ title?: string, text?: string, url?: string }} params
 */
export function extractSharedVideo(params = {}) {
  const title = (params.title || '').trim();
  const text = (params.text || '').trim();
  const url = (params.url || '').trim();

  const candidates = [];
  if (url) candidates.push(url);

  for (const field of [text, title]) {
    const matches = field.match(URL_REGEX);
    if (matches) candidates.push(...matches);
  }

  let parsed = null;
  let matchedRawUrl = '';
  for (const candidate of candidates) {
    const result = parseVideoUrl(candidate);
    if (result) {
      parsed = result;
      matchedRawUrl = candidate;
      break;
    }
  }

  // Remove the extracted URL from text to leave a clean caption/note
  let cleanText = text;
  if (matchedRawUrl && cleanText.includes(matchedRawUrl)) {
    cleanText = cleanText.replace(matchedRawUrl, '').trim();
  }

  const hasSharePayload = Boolean(title || text || url);

  return {
    hasSharePayload,
    parsed,
    raw: { title, text, url },
    cleanTitle: title || (cleanText && cleanText.length < 120 ? cleanText : ''),
    cleanCaption: cleanText && cleanText !== title ? cleanText : '',
  };
}
