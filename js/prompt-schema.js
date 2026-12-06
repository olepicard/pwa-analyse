/**
 * Isomorphic prompt, AI provider registry, JSON schema, and response normalization
 * shared by browser direct mode and optional Node backend.
 */

export const AI_PROVIDERS = {
  pollinations: {
    id: 'pollinations',
    label: 'Pollinations AI (Gratuit · Sans clé)',
    kind: 'openai-compatible',
    endpoint: 'https://text.pollinations.ai/openai',
    defaultModel: 'openai',
    requiresKey: false,
    corsFriendly: true,
    note: 'Gratuit sans inscription ni CAPTCHA. Utilise les métadonnées/légendes disponibles.',
  },
  groq: {
    id: 'groq',
    label: 'Groq (Gratuit sans CB · Clé API)',
    kind: 'openai-compatible',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'llama-3.3-70b-versatile',
    requiresKey: true,
    corsFriendly: true,
    note: 'Très rapide (Llama 3.3 70B). Clé gratuite sur console.groq.com.',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter (:free sans CB · Clé API)',
    kind: 'openai-compatible',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'openrouter/free',
    requiresKey: true,
    corsFriendly: true,
    note: 'Routeur gratuit multi-modèles (:free) sur openrouter.ai.',
  },
  mistral: {
    id: 'mistral',
    label: 'Mistral AI (Crédits gratuits · Clé API)',
    kind: 'openai-compatible',
    endpoint: 'https://api.mistral.ai/v1/chat/completions',
    defaultModel: 'mistral-small-latest',
    requiresKey: true,
    corsFriendly: true,
    note: 'Modèles français Mistral via console.mistral.ai.',
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (100 % local · Sans clé)',
    kind: 'openai-compatible',
    endpoint: 'http://localhost:11434/v1/chat/completions',
    defaultModel: 'llama3.2',
    requiresKey: false,
    corsFriendly: true,
    note: 'Exécution 100 % locale sur votre ordinateur (OLLAMA_ORIGINS=* requis pour navigateur).',
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini (Vidéo YouTube directe · Clé API)',
    kind: 'gemini-interactions',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    defaultModel: 'gemini-4-hydrogen',
    requiresKey: true,
    corsFriendly: true,
    note: 'Gratuit via Google AI Studio. Seule IA capable de lire directement une vidéo YouTube.',
  },
};

export function extractOpenAiChatText(data) {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('\n')
      .trim();
  }
  return '';
}

export const FICHE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Titre neutre et descriptif du sujet de la vidéo' },
    speaker: { type: 'string', description: 'Intervenant(s) ou média identifié(s)' },
    topics: {
      type: 'array',
      items: { type: 'string' },
      description: '2 à 4 thèmes politiques principaux',
    },
    summary: {
      type: 'string',
      description: 'Résumé factuel et neutre en 2 à 3 phrases',
    },
    claims: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          quote: { type: 'string', description: 'Affirmation ou citation précise extraite' },
          verdict: {
            type: 'string',
            enum: ['verified', 'nuanced', 'false', 'unverifiable'],
          },
          verdictLabel: {
            type: 'string',
            description: 'Ex: Vérifié, Nuancé · Contexte manquant, Trompeur, Opinion / Non vérifiable',
          },
          explanation: { type: 'string', description: 'Vérification factuelle sourcée et neutre' },
          sources: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                url: { type: 'string' },
              },
              required: ['label', 'url'],
            },
          },
        },
        required: ['quote', 'verdict', 'verdictLabel', 'explanation', 'sources'],
      },
    },
    rhetoric: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          technique: { type: 'string', description: 'Nom du procédé rhétorique ou de cadrage' },
          excerpt: { type: 'string', description: 'Passage ou visuel concerné' },
          explanation: { type: 'string', description: 'Effet produit sur l’auditoire, de manière neutre' },
        },
        required: ['technique', 'excerpt', 'explanation'],
      },
    },
    perspectives: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          camp: { type: 'string', description: 'Point de vue ou courant politique / expertise' },
          argument: { type: 'string', description: 'Argumentation principale sur cette question' },
        },
        required: ['camp', 'argument'],
      },
    },
    positions2027: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          family: { type: 'string', description: 'Famille politique ou parti' },
          stance: { type: 'string', description: 'Position connue ou programme sur le sujet' },
        },
        required: ['family', 'stance'],
      },
    },
  },
  required: ['title', 'speaker', 'topics', 'summary', 'claims', 'rhetoric', 'perspectives', 'positions2027'],
};

export function buildSystemInstruction() {
  return [
    'Tu es un analyste citoyen strictement neutre, factuel et pluraliste, dans l’esprit de My Politics (mypolitics.fr).',
    'Règles impératives :',
    '1. Note et vérifie des affirmations précises, jamais la personne.',
    '2. Applique la même exigence de preuve et de nuance quel que soit le camp politique.',
    '3. Appuie chaque vérification factuelle sur des sources indépendantes et vérifiables (INSEE, Cour des comptes, Eurostat, RTE, textes de loi, médias de référence) obtenues via Google Search.',
    '4. Présente plusieurs points de vue politiques et d’experts de manière équilibrée.',
    '5. Réponds UNIQUEMENT en français et sous forme d’objet JSON valide conforme au schéma demandé, sans texte superflu autour.',
  ].join('\n');
}

export function buildAnalysisPrompt({ canonicalUrl, platform, titleHint, contextText }) {
  const lines = [
    `Analyse cette vidéo ou publication politique (${platform}) : ${canonicalUrl}`,
  ];
  if (titleHint) {
    lines.push(`Titre / métadonnée disponible : ${titleHint}`);
  }
  if (contextText) {
    lines.push(`Légende, propos ou transcription fournis par l’utilisateur :\n"""\n${contextText}\n"""`);
  }
  if (platform === 'instagram' && !contextText) {
    lines.push(
      'Note : il s’agit d’un lien Instagram. Recherche des informations publiques vérifiables sur cette publication si elles sont indexées, sinon indique clairement dans les limites ce qui reste non vérifiable sans transcription.',
    );
  }
  lines.push(
    'Produis une fiche JSON complète avec : title, speaker, topics (2-4), summary, claims (2-4 affirmations avec quote, verdict parmi verified|nuanced|false|unverifiable, verdictLabel, explanation, sources[{label,url}]), rhetoric (1-3 procédés), perspectives (2-3 points de vue pluralistes), positions2027 (3-4 familles politiques françaises).',
  );
  return lines.join('\n\n');
}

/**
 * Extract model text from Gemini Interactions API response (`steps` or `output_text`).
 * @param {any} data
 * @returns {string}
 */
export function extractInteractionText(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (Array.isArray(data.steps)) {
    const chunks = [];
    for (const step of data.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === 'text' && typeof block.text === 'string') {
            chunks.push(block.text);
          }
        }
      }
    }
    if (chunks.length) return chunks.join('\n').trim();
  }
  return '';
}

/**
 * Safely parse JSON possibly wrapped in markdown code fences.
 * @param {string} rawText
 */
export function parseJsonFromModelText(rawText) {
  if (!rawText) throw new Error('Réponse vide du modèle.');
  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  return JSON.parse(cleaned);
}

/**
 * Normalize parsed model output into a safe, complete Fiche object.
 */
export function normalizeFiche(raw, meta) {
  const validVerdicts = new Set(['verified', 'nuanced', 'false', 'unverifiable']);
  const verdictDefaultLabels = {
    verified: 'Vérifié',
    nuanced: 'Nuancé · Contexte manquant',
    false: 'Trompeur',
    unverifiable: 'Opinion / Non vérifiable',
  };

  const claims = Array.isArray(raw?.claims)
    ? raw.claims.slice(0, 8).map((c) => {
        const verdict = validVerdicts.has(c?.verdict) ? c.verdict : 'unverifiable';
        const sources = Array.isArray(c?.sources)
          ? c.sources
              .filter((s) => s && typeof s.label === 'string' && typeof s.url === 'string' && /^https?:\/\//i.test(s.url))
              .slice(0, 4)
          : [];
        return {
          quote: String(c?.quote || 'Affirmation relevée'),
          verdict,
          verdictLabel: String(c?.verdictLabel || verdictDefaultLabels[verdict]),
          explanation: String(c?.explanation || ''),
          sources,
        };
      })
    : [];

  return {
    id: meta.id || `fiche-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    platform: meta.platform || 'local',
    canonicalUrl: meta.canonicalUrl || '',
    youtubeId: meta.youtubeId || null,
    title: String(raw?.title || meta.titleHint || 'Décryptage vidéo'),
    speaker: String(raw?.speaker || 'Intervenant non identifié'),
    analyzedAt: new Date().toISOString(),
    engineLabel: meta.engineLabel || 'IA Gemini · Google Search',
    topics: Array.isArray(raw?.topics) && raw.topics.length ? raw.topics.map(String).slice(0, 5) : ['Débat public'],
    summary: String(raw?.summary || 'Aucun résumé disponible.'),
    claims,
    rhetoric: Array.isArray(raw?.rhetoric)
      ? raw.rhetoric.slice(0, 6).map((r) => ({
          technique: String(r?.technique || 'Procédé discursif'),
          excerpt: String(r?.excerpt || ''),
          explanation: String(r?.explanation || ''),
        }))
      : [],
    perspectives: Array.isArray(raw?.perspectives)
      ? raw.perspectives.slice(0, 5).map((p) => ({
          camp: String(p?.camp || 'Perspective'),
          argument: String(p?.argument || ''),
        }))
      : [],
    positions2027: Array.isArray(raw?.positions2027)
      ? raw.positions2027.slice(0, 6).map((pos) => ({
          family: String(pos?.family || 'Courant politique'),
          stance: String(pos?.stance || ''),
        }))
      : [],
  };
}

/**
 * Build a concise, neutral My-Politics-style prompt ready to paste or launch in https://duck.ai/.
 */
export function buildDuckAiPrompt({ canonicalUrl, platform, titleHint, contextText }) {
  const parts = [
    'Agis comme un analyste politique neutre, factuel et pluraliste (esprit mypolitics.fr).',
    `Contenu à décrypter (${platform || 'vidéo'}) : ${canonicalUrl || 'Extrait fourni ci-dessous'}`,
  ];

  if (titleHint) {
    parts.push(`Titre / chaîne : ${titleHint}`);
  }
  if (contextText) {
    parts.push(`Légende / propos / transcription :\n"""\n${contextText}\n"""`);
  } else {
    parts.push(
      'Si tu n’as pas accès à la vidéo complète, indique clairement les limites et base l’analyse sur les informations vérifiables disponibles sur ce sujet.',
    );
  }

  parts.push(
    [
      'Réponds UNIQUEMENT avec un bloc JSON valide (sans texte avant/après) respectant cette structure :',
      '{',
      '  "title": "Titre neutre",',
      '  "speaker": "Intervenant ou source",',
      '  "topics": ["Thème 1", "Thème 2"],',
      '  "summary": "Résumé factuel et neutre en 2-3 phrases.",',
      '  "claims": [{"quote": "...", "verdict": "verified|nuanced|false|unverifiable", "verdictLabel": "Vérifié|Nuancé · Contexte manquant|Trompeur|Non vérifiable", "explanation": "...", "sources": [{"label": "INSEE/COR/...", "url": "https://..."}]}],',
      '  "rhetoric": [{"technique": "...", "excerpt": "...", "explanation": "..."}],',
      '  "perspectives": [{"camp": "Point de vue A", "argument": "..."}, {"camp": "Point de vue B", "argument": "..."}],',
      '  "positions2027": [{"family": "Famille politique", "stance": "..."}]',
      '}',
    ].join('\n'),
  );

  return parts.join('\n\n');
}

/**
 * Parse a Duck.ai response (JSON preferred, graceful prose/markdown fallback).
 */
export function parseDuckAiResponse(rawText, meta = {}) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    throw new Error('Collez d’abord la réponse générée par Duck.ai.');
  }

  try {
    const parsedJson = parseJsonFromModelText(trimmed);
    return normalizeFiche(parsedJson, {
      ...meta,
      engineLabel: 'Duck.ai · Analyse importée',
    });
  } catch {
    // Graceful fallback if Duck.ai answered in plain Markdown/prose instead of JSON
    const paragraphs = trimmed
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    return normalizeFiche(
      {
        title: meta.titleHint || 'Décryptage importé depuis Duck.ai',
        speaker: meta.platform === 'instagram' ? 'Publication Instagram (Duck.ai)' : 'Vidéo analysée via Duck.ai',
        topics: ['Duck.ai', 'Décryptage'],
        summary: paragraphs[0] || trimmed.slice(0, 320),
        claims: paragraphs.slice(1, 4).map((p, idx) => ({
          quote: `Point ${idx + 1} relevé par Duck.ai`,
          verdict: 'unverifiable',
          verdictLabel: 'Synthèse textuelle Duck.ai',
          explanation: p,
          sources: [],
        })),
        rhetoric: [
          {
            technique: 'Analyse importée en texte libre',
            excerpt: 'Format JSON non détecté dans la réponse collée.',
            explanation: 'Astuce : conservez la consigne JSON du prompt Duck.ai pour obtenir un découpage automatique par sections.',
          },
        ],
        perspectives: [
          {
            camp: 'Synthèse complète',
            argument: trimmed,
          },
        ],
        positions2027: [],
      },
      {
        ...meta,
        engineLabel: 'Duck.ai · Synthèse texte importée',
      },
    );
  }
}
