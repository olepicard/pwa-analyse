import { SAMPLE_FICHES } from './data.js';
import {
  AI_PROVIDERS,
  FICHE_RESPONSE_SCHEMA,
  buildAnalysisPrompt,
  buildDuckAiPrompt,
  buildSystemInstruction,
  extractInteractionText,
  extractOpenAiChatText,
  normalizeFiche,
  parseJsonFromModelText,
} from './prompt-schema.js';

function isLocalDevHost() {
  if (typeof window === 'undefined') return false;
  return ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
}

/**
 * Fetch public YouTube title & author via oEmbed (local proxy on localhost, direct CORS oEmbed on GitHub Pages).
 * @param {string} canonicalUrl
 */
export async function fetchYouTubeMetadata(canonicalUrl) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null;
  }

  if (isLocalDevHost()) {
    try {
      const localRes = await fetch(`./api/oembed?url=${encodeURIComponent(canonicalUrl)}`);
      if (localRes.ok) {
        return await localRes.json();
      }
    } catch {
      // Fall back to direct YouTube oEmbed
    }
  }

  try {
    const ytRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
    );
    if (ytRes.ok) {
      return await ytRes.json();
    }
  } catch {
    // Ignore offline / blocked oEmbed
  }
  return null;
}

/**
 * Check if local Node backend is running (only on localhost dev hosts).
 */
export async function checkBackendHealth() {
  if (!isLocalDevHost()) {
    return { available: false, hasGeminiKey: false, serverProviders: {} };
  }
  try {
    const res = await fetch('./api/health', { cache: 'no-store' });
    if (!res.ok) return { available: false, hasGeminiKey: false, serverProviders: {} };
    const data = await res.json();
    return {
      available: Boolean(data?.ok),
      hasGeminiKey: Boolean(data?.hasGeminiKey),
      serverProviders: data?.serverProviders || {},
    };
  } catch {
    return { available: false, hasGeminiKey: false, serverProviders: {} };
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Lecture du fichier impossible'));
    reader.readAsDataURL(file);
  });
}

function buildDemoFiche({ parsed, titleHint, contextText, mediaFile }) {
  const platform = parsed?.platform || (mediaFile ? 'local' : 'youtube');
  const canonicalUrl = parsed?.canonicalUrl || '';

  if (platform === 'youtube' && !contextText) {
    const base = SAMPLE_FICHES[0];
    return {
      ...base,
      id: `demo-${Date.now()}`,
      platform: 'youtube',
      canonicalUrl: canonicalUrl || base.canonicalUrl,
      youtubeId: parsed?.youtubeId || null,
      title: titleHint || `Décryptage YouTube : ${parsed?.youtubeId || 'Vidéo partagée'}`,
      speaker: titleHint ? `Chaîne / Source : ${titleHint}` : base.speaker,
      analyzedAt: new Date().toISOString(),
      engineLabel: 'Fiche structurée instantanée (Mode Démo)',
    };
  }

  if (platform === 'instagram' && !contextText) {
    const base = SAMPLE_FICHES[1];
    return {
      ...base,
      id: `demo-${Date.now()}`,
      platform: 'instagram',
      canonicalUrl: canonicalUrl || base.canonicalUrl,
      title: titleHint || `Reel Instagram (${parsed?.instagramCode || 'partagé'})`,
      analyzedAt: new Date().toISOString(),
      engineLabel: 'Fiche structurée instantanée (Mode Démo)',
    };
  }

  const snippet = (contextText || '').trim().slice(0, 180);
  return normalizeFiche(
    {
      title: titleHint || (mediaFile ? `Analyse locale : ${mediaFile.name}` : 'Décryptage de l’extrait partagé'),
      speaker: platform === 'instagram' ? 'Publication Instagram partagée' : 'Extrait vidéo / texte fourni',
      topics: ['Fact-checking', 'Analyse de discours', 'Pluralisme'],
      summary: snippet
        ? `Extrait analysé en mode structuré hors-ligne à partir du texte fourni (« ${snippet}${contextText.length > 180 ? '…' : ''} »).`
        : 'Fiche structurée générée localement à partir du média importé.',
      claims: [
        {
          quote: snippet ? `« ${snippet} »` : '« Extrait vidéo importé localement pour vérification »',
          verdict: 'unverifiable',
          verdictLabel: 'En attente de vérification IA / sources',
          explanation:
            'En mode démo hors-ligne, l’application structure le cadre de vérification citoyenne. Sélectionnez Pollinations AI (gratuit sans clé) ou Gemini dans Paramètres pour une analyse automatique.',
          sources: [
            { label: 'INSEE — Statistiques publiques', url: 'https://www.insee.fr/' },
            { label: 'Vie-publique.fr — Fiches et textes de loi', url: 'https://www.vie-publique.fr/' },
          ],
        },
      ],
      rhetoric: [
        {
          technique: 'Grille de lecture rhétorique',
          excerpt: 'Vérifier les ordres de grandeur, l’année de référence et le dénominateur des chiffres cités.',
          explanation: 'Les formats courts YouTube Shorts et Instagram Reels privilégient les formules percutantes au détriment du contexte temporel ou comparatif.',
        },
      ],
      perspectives: [
        {
          camp: 'Lecture critique des sources',
          argument: 'Toujours distinguer le constat chiffré (vérifiable) du jugement de valeur ou de la priorité politique (débat démocratique).',
        },
        {
          camp: 'Contre-perspective',
          argument: 'Confronter l’extrait aux propositions alternatives publiées par les autres formations politiques sur le même thème.',
        },
      ],
      positions2027: [
        { family: 'Méthode My Politics', stance: 'Comparer les déclarations vidéo avec les votes effectifs et programmes écrits.' },
      ],
    },
    {
      platform,
      canonicalUrl,
      youtubeId: parsed?.youtubeId || null,
      titleHint,
      engineLabel: 'Fiche structurée instantanée (Mode Démo)',
    },
  );
}

async function analyzeViaOpenAiCompatible({ providerConfig, model, apiKey, parsed, titleHint, contextText }) {
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  if (providerConfig.id === 'openrouter') {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'PolitiScan PWA';
  }

  const chosenModel = (model || '').trim() || providerConfig.defaultModel;
  const res = await fetch(providerConfig.endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: chosenModel,
      temperature: 0.2,
      messages: [
        { role: 'system', content: buildSystemInstruction() },
        {
          role: 'user',
          content: buildAnalysisPrompt({
            canonicalUrl: parsed?.canonicalUrl || 'Contenu fourni',
            platform: parsed?.platform || 'local',
            titleHint,
            contextText,
          }),
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status === 429) {
      throw new Error(
        `${providerConfig.label} est temporairement saturé (429). Réessayez dans quelques secondes ou choisissez un autre fournisseur dans Paramètres.`,
      );
    }
    throw new Error(`Erreur ${providerConfig.label} (${res.status}) : ${errText.slice(0, 200) || res.statusText}`);
  }

  const data = await res.json();
  const rawText = extractOpenAiChatText(data);
  const parsedJson = parseJsonFromModelText(rawText);

  return normalizeFiche(parsedJson, {
    platform: parsed?.platform || 'local',
    canonicalUrl: parsed?.canonicalUrl || '',
    youtubeId: parsed?.youtubeId || null,
    titleHint,
    engineLabel: `${providerConfig.label.split(' (')[0]} (${chosenModel})`,
  });
}

async function analyzeViaGeminiDirect({ parsed, titleHint, contextText, mediaFile, apiKey, gisToken, model }) {
  const chosenModel = (model || '').trim() || AI_PROVIDERS.gemini.defaultModel;
  const inputParts = [
    {
      type: 'text',
      text: buildAnalysisPrompt({
        canonicalUrl: parsed?.canonicalUrl || (mediaFile ? mediaFile.name : 'Contenu fourni'),
        platform: parsed?.platform || 'local',
        titleHint,
        contextText,
      }),
    },
  ];

  if (parsed?.platform === 'youtube' && parsed.canonicalUrl) {
    inputParts.push({ type: 'video', uri: parsed.canonicalUrl });
  } else if (mediaFile) {
    if (mediaFile.size > 18 * 1024 * 1024) {
      throw new Error('Le fichier dépasse 18 Mo pour une analyse directe navigateur. Utilisez le serveur local ou un extrait plus court.');
    }
    const base64Data = await fileToBase64(mediaFile);
    const mimeType = mediaFile.type || 'video/mp4';
    inputParts.push({
      type: mimeType.startsWith('audio/') ? 'audio' : 'video',
      data: base64Data,
      mime_type: mimeType,
    });
  }

  const headers = { 'Content-Type': 'application/json' };
  if (gisToken) {
    headers.Authorization = `Bearer ${gisToken}`;
  } else if (apiKey) {
    headers['x-goog-api-key'] = apiKey;
  }

  const res = await fetch(AI_PROVIDERS.gemini.endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: chosenModel,
      system_instruction: buildSystemInstruction(),
      input: inputParts,
      tools: [{ type: 'google_search' }],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: FICHE_RESPONSE_SCHEMA,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Erreur API Gemini (${res.status}) : ${errText.slice(0, 220) || res.statusText}`);
  }

  const data = await res.json();
  const rawText = extractInteractionText(data);
  const parsedJson = parseJsonFromModelText(rawText);

  return normalizeFiche(parsedJson, {
    platform: parsed?.platform || 'local',
    canonicalUrl: parsed?.canonicalUrl || '',
    youtubeId: parsed?.youtubeId || null,
    titleHint,
    engineLabel: gisToken
      ? `IA Gemini GIS OAuth (${chosenModel}) · Google Search`
      : `IA Gemini (${chosenModel}) · Google Search`,
  });
}

async function analyzeViaBackend({ provider, model, parsed, titleHint, contextText, mediaFile }) {
  let mediaBase64 = null;
  let mediaMimeType = null;
  if (mediaFile) {
    if (mediaFile.size > 20 * 1024 * 1024) {
      throw new Error('Fichier trop volumineux (> 20 Mo).');
    }
    mediaBase64 = await fileToBase64(mediaFile);
    mediaMimeType = mediaFile.type || 'video/mp4';
  }

  const res = await fetch('./api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider,
      model,
      canonicalUrl: parsed?.canonicalUrl || '',
      platform: parsed?.platform || 'local',
      youtubeId: parsed?.youtubeId || null,
      titleHint,
      contextText,
      mediaBase64,
      mediaMimeType,
    }),
  });

  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    throw new Error(payload.error || `Erreur serveur (${res.status})`);
  }

  const data = await res.json();
  return normalizeFiche(data.fiche || data, {
    platform: parsed?.platform || 'local',
    canonicalUrl: parsed?.canonicalUrl || '',
    youtubeId: parsed?.youtubeId || null,
    titleHint,
    engineLabel: data.engineLabel || 'IA · Serveur local',
  });
}

/**
 * Prepare a ready-to-paste Duck.ai prompt enriched with YouTube oEmbed metadata.
 */
export async function prepareDuckAiSession({ parsed, titleHint, contextText, onProgress }) {
  onProgress?.(35, '1/2 · Récupération des métadonnées…');

  let resolvedTitle = titleHint || '';
  if (parsed?.platform === 'youtube' && !resolvedTitle) {
    const oembed = await fetchYouTubeMetadata(parsed.canonicalUrl);
    if (oembed?.title) {
      resolvedTitle = oembed.author_name ? `${oembed.title} — ${oembed.author_name}` : oembed.title;
    }
  }

  onProgress?.(100, '2/2 · Prompt Duck.ai prêt');
  const prompt = buildDuckAiPrompt({
    canonicalUrl: parsed?.canonicalUrl || '',
    platform: parsed?.platform || 'local',
    titleHint: resolvedTitle,
    contextText,
  });

  return {
    prompt,
    meta: {
      platform: parsed?.platform || 'local',
      canonicalUrl: parsed?.canonicalUrl || '',
      youtubeId: parsed?.youtubeId || null,
      titleHint: resolvedTitle,
    },
  };
}

/**
 * Orchestrate video/link analysis across free no-CAPTCHA AI providers, Gemini, or Demo.
 */
export async function analyzeVideo({
  parsed,
  titleHint,
  contextText,
  mediaFile,
  mode,
  provider = 'pollinations',
  customModel = '',
  enginePreference = 'auto',
  apiKey = '',
  gisToken = '',
  backendHealth = { available: false, serverProviders: {} },
  onProgress,
}) {
  onProgress?.(20, '1/3 · Extraction des métadonnées…');

  let resolvedTitle = titleHint || '';
  if (parsed?.platform === 'youtube' && !resolvedTitle) {
    const oembed = await fetchYouTubeMetadata(parsed.canonicalUrl);
    if (oembed?.title) {
      resolvedTitle = oembed.author_name ? `${oembed.title} — ${oembed.author_name}` : oembed.title;
    }
  }

  if (mode === 'demo' || (typeof navigator !== 'undefined' && !navigator.onLine && provider !== 'ollama')) {
    onProgress?.(75, '2/3 · Mode hors-ligne — structuration locale…');
    await new Promise((r) => setTimeout(r, 200));
    onProgress?.(100, '3/3 · Fiche prête (Hors-ligne)');
    const demoFiche = buildDemoFiche({ parsed, titleHint: resolvedTitle, contextText, mediaFile });
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      demoFiche.engineLabel = 'Mode Hors-ligne Android · Fiche locale';
    }
    return demoFiche;
  }

  const providerConfig = AI_PROVIDERS[provider] || AI_PROVIDERS.pollinations;
  const serverHasProviderKey = Boolean(backendHealth?.serverProviders?.[providerConfig.id]);
  const shouldUseBackend =
    backendHealth?.available &&
    (enginePreference === 'backend' ||
      (enginePreference === 'auto' &&
        (serverHasProviderKey || (providerConfig.id === 'ollama' && !apiKey && !gisToken))));

  if (shouldUseBackend) {
    onProgress?.(55, `2/3 · Analyse via serveur (${providerConfig.label.split(' (')[0]})…`);
    const fiche = await analyzeViaBackend({
      provider: providerConfig.id,
      model: customModel,
      parsed,
      titleHint: resolvedTitle,
      contextText,
      mediaFile,
    });
    onProgress?.(100, '3/3 · Fiche prête');
    return fiche;
  }

  if (providerConfig.kind === 'gemini-interactions') {
    if (!gisToken && !apiKey) {
      throw new Error(
        'Connectez Google (GIS OAuth2) ou saisissez une clé API Gemini dans Paramètres, ou utilisez Pollinations AI (sans clé).',
      );
    }
    onProgress?.(55, gisToken ? '2/3 · Analyse vidéo Gemini via GIS OAuth2…' : '2/3 · Analyse vidéo & recherche Google via Gemini…');
    const fiche = await analyzeViaGeminiDirect({
      parsed,
      titleHint: resolvedTitle,
      contextText,
      mediaFile,
      apiKey,
      gisToken,
      model: customModel,
    });
    onProgress?.(100, '3/3 · Fiche prête');
    return fiche;
  }

  if (providerConfig.requiresKey && !apiKey) {
    throw new Error(
      `Le fournisseur ${providerConfig.label} nécessite une clé API (à saisir dans Paramètres), ou sélectionnez « Pollinations AI (Gratuit · Sans clé) ».`,
    );
  }

  onProgress?.(55, `2/3 · Analyse via ${providerConfig.label.split(' (')[0]}…`);
  const fiche = await analyzeViaOpenAiCompatible({
    providerConfig,
    model: customModel,
    apiKey,
    parsed,
    titleHint: resolvedTitle,
    contextText,
  });
  onProgress?.(100, '3/3 · Fiche prête');
  return fiche;
}
