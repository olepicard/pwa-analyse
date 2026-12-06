import {
  BOUSSOLE_PROFILES,
  BOUSSOLE_QUESTIONS,
  COMPARATEUR_TOPICS,
  SAMPLE_FICHES,
} from './js/data.js';
import { analyzeVideo, checkBackendHealth, prepareDuckAiSession } from './js/analyzer.js';
import { AI_PROVIDERS, parseDuckAiResponse } from './js/prompt-schema.js';
import {
  clearGisSession,
  getGisAccessToken,
  getGisTokenStatus,
  getSavedGisClientId,
  requestGisAccessToken,
  saveGisClientId,
} from './js/gis-auth.js';
import {
  clearAllLocalData,
  deleteFiche,
  getAllFiches,
  getApiKey,
  getBoussoleAnswers,
  getPreferences,
  saveBoussoleAnswers,
  saveFiche,
  savePreferences,
  setApiKey,
} from './js/storage.js';
import { extractSharedVideo, parseVideoUrl } from './js/url-parser.js';

// ---------- Safe DOM creation helper ----------
function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(props)) {
    if (val === null || val === undefined || val === false) continue;
    if (key === 'className') {
      node.className = val;
    } else if (key === 'textContent') {
      node.textContent = val;
    } else if (key === 'dataset' && typeof val === 'object') {
      for (const [dKey, dVal] of Object.entries(val)) {
        node.dataset[dKey] = String(dVal);
      }
    } else if (key.startsWith('on') && typeof val === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (val === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(val));
    }
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child === null || child === undefined) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function announce(message) {
  const region = document.getElementById('live-announcer');
  if (region) {
    region.textContent = '';
    requestAnimationFrame(() => {
      region.textContent = message;
    });
  }
}

function formatDateFr(iso) {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso || '';
  }
}

// ---------- State ----------
const state = {
  currentView: 'scanner',
  savedFiches: [],
  currentFiche: null,
  pendingDuckAiMeta: null,
  activeShareTitleHint: '',
  selectedMediaFile: null,
  backendHealth: { available: false, hasGeminiKey: false, serverProviders: {} },
  prefs: getPreferences(),
  boussoleAnswers: getBoussoleAnswers(),
  activeTopicId: COMPARATEUR_TOPICS[0].id,
};

// ---------- Theme handling ----------
function applyTheme(choice) {
  const root = document.documentElement;
  if (choice === 'light' || choice === 'dark') {
    root.dataset.theme = choice;
  } else {
    delete root.dataset.theme;
  }
}

// ---------- View Navigation ----------
function setView(viewName, { updateHash = true } = {}) {
  const validViews = new Set(['scanner', 'fiches', 'comparateur', 'boussole']);
  const target = validViews.has(viewName) ? viewName : 'scanner';
  state.currentView = target;

  for (const section of document.querySelectorAll('.view')) {
    const isMatch = section.id === `view-${target}`;
    section.hidden = !isMatch;
    section.classList.toggle('is-active', isMatch);
  }

  for (const btn of document.querySelectorAll('[data-view]')) {
    if (btn.dataset.view === target) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  }

  const titles = {
    scanner: 'Scanner | PolitiScan',
    fiches: 'Mes fiches | PolitiScan',
    comparateur: 'Qui a dit quoi | PolitiScan',
    boussole: 'Boussole citoyenne | PolitiScan',
  };
  document.title = titles[target] || 'PolitiScan';

  if (updateHash && window.location.hash !== `#${target}`) {
    history.replaceState(null, '', `#${target}`);
  }
}

// ---------- Fiche Rendering (shared between Scanner result & Detail dialog) ----------
const VERDICT_META = {
  verified: { icon: '✓', cls: 'verdict-verified' },
  nuanced: { icon: '≈', cls: 'verdict-nuanced' },
  false: { icon: '✕', cls: 'verdict-false' },
  unverifiable: { icon: '?', cls: 'verdict-unverifiable' },
};

function createMediaPreview(fiche) {
  if (fiche.platform === 'youtube' && fiche.youtubeId) {
    const box = el('div', { className: 'media-box' });
    const thumbUrl = `https://img.youtube.com/vi/${encodeURIComponent(fiche.youtubeId)}/hqdefault.jpg`;
    const thumbImg = el('img', {
      src: thumbUrl,
      alt: `Miniature de la vidéo ${fiche.title}`,
      width: 480,
      height: 360,
      loading: 'lazy',
      onError: () => {
        thumbImg.hidden = true;
      },
    });
    const facadeBtn = el(
      'button',
      {
        type: 'button',
        className: 'media-facade-btn',
        'aria-label': `Lire la vidéo YouTube : ${fiche.title}`,
        onClick: () => {
          const iframe = el('iframe', {
            src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(fiche.youtubeId)}?autoplay=1`,
            title: fiche.title,
            allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
            allowfullscreen: true,
          });
          box.replaceChildren(iframe);
        },
      },
      [
        thumbImg,
        el('span', { className: 'media-play-badge', 'aria-hidden': 'true', textContent: '▶ Lire (mode privé)' }),
      ],
    );
    box.append(facadeBtn);
    return box;
  }

  if (fiche.platform === 'instagram' && fiche.canonicalUrl) {
    return el('div', { className: 'media-box' }, [
      el('div', { className: 'media-ig-card' }, [
        el('strong', { textContent: 'Publication Instagram partagée' }),
        el('span', { textContent: 'Instagram bloque l’intégration vidéo directe sans connexion.' }),
        el('a', {
          href: fiche.canonicalUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
          textContent: 'Ouvrir le Reel sur Instagram ↗',
        }),
      ]),
    ]);
  }

  return null;
}

function renderFicheElement(fiche, { isSaved = false, inDialog = false } = {}) {
  const platformLabel =
    fiche.platform === 'youtube' ? 'YouTube' : fiche.platform === 'instagram' ? 'Instagram' : 'Média local';
  const platformTagClass =
    fiche.platform === 'youtube'
      ? 'tag tag-platform-youtube'
      : fiche.platform === 'instagram'
        ? 'tag tag-platform-instagram'
        : 'tag';

  const mediaNode = createMediaPreview(fiche);

  const metaCol = el('div', { className: 'fiche-header-meta' }, [
    el('div', { className: 'tag-list' }, [
      el('span', { className: platformTagClass, textContent: platformLabel }),
      el('span', { className: 'tag', textContent: fiche.engineLabel || 'Décryptage' }),
      ...(fiche.topics || []).map((t) => el('span', { className: 'tag', textContent: t })),
    ]),
    el(inDialog ? 'h2' : 'h2', { textContent: fiche.title }),
    el('p', {
      className: 'field-hint',
      textContent: `${fiche.speaker} · Analysé le ${formatDateFr(fiche.analyzedAt)}`,
    }),
    el('p', { className: 'fiche-summary', textContent: fiche.summary }),
  ]);

  if (fiche.canonicalUrl) {
    metaCol.append(
      el('a', {
        href: fiche.canonicalUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        textContent: 'Voir la source originale ↗',
      }),
    );
  }

  const actionsBar = el('div', { className: 'fiche-actions-bar' });
  const saveBtn = el('button', {
    type: 'button',
    className: 'btn btn-primary btn-sm',
    textContent: isSaved ? 'Enregistrée dans Mes fiches ✓' : 'Enregistrer dans Mes fiches',
    onClick: async () => {
      await saveFiche(fiche);
      await refreshSavedFiches();
      saveBtn.textContent = 'Enregistrée dans Mes fiches ✓';
      announce('Fiche enregistrée localement.');
    },
  });
  actionsBar.append(saveBtn);

  const shareSummaryBtn = el('button', {
    type: 'button',
    className: 'btn btn-secondary btn-sm',
    textContent: 'Partager le résumé',
    onClick: async () => {
      const shareText = `${fiche.title}\n\n${fiche.summary}\n${fiche.canonicalUrl || ''}`.trim();
      if (navigator.share) {
        try {
          await navigator.share({ title: fiche.title, text: shareText, url: fiche.canonicalUrl || undefined });
          return;
        } catch {
          // User canceled or unsupported
        }
      }
      try {
        await navigator.clipboard.writeText(shareText);
        shareSummaryBtn.textContent = 'Copié ✓';
        setTimeout(() => {
          shareSummaryBtn.textContent = 'Partager le résumé';
        }, 1800);
      } catch {
        announce('Impossible de copier automatiquement.');
      }
    },
  });
  actionsBar.append(shareSummaryBtn);
  metaCol.append(actionsBar);

  const topGrid = el('div', { className: 'fiche-top' }, mediaNode ? [mediaNode, metaCol] : [metaCol]);

  // Fact-checking block
  const claimsBlock = el('section', { className: 'fiche-block' }, [
    el('h3', { textContent: '1. Fact-checking & Sources indépendantes' }),
    el(
      'div',
      { className: 'claims-list' },
      (fiche.claims || []).map((c) => {
        const vm = VERDICT_META[c.verdict] || VERDICT_META.unverifiable;
        const item = el('article', { className: 'claim-item' }, [
          el('span', { className: `verdict-badge ${vm.cls}` }, [
            el('span', { 'aria-hidden': 'true', textContent: vm.icon }),
            el('span', { textContent: c.verdictLabel }),
          ]),
          el('blockquote', { className: 'claim-quote', textContent: c.quote }),
          el('p', { textContent: c.explanation }),
        ]);

        if (Array.isArray(c.sources) && c.sources.length) {
          item.append(
            el(
              'ul',
              { className: 'sources-list' },
              c.sources.map((s) =>
                el('li', {}, [
                  el('a', {
                    href: s.url,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    textContent: s.label,
                  }),
                ]),
              ),
            ),
          );
        }
        return item;
      }),
    ),
  ]);

  // Rhetoric block
  const rhetoricBlock = el('section', { className: 'fiche-block' }, [
    el('h3', { textContent: '2. Techniques de discours & Cadrage' }),
    el(
      'div',
      { className: 'rhetoric-list' },
      (fiche.rhetoric || []).map((r) =>
        el('article', { className: 'rhetoric-item' }, [
          el('strong', { textContent: r.technique }),
          r.excerpt ? el('p', { className: 'field-hint', textContent: `Passage : ${r.excerpt}` }) : null,
          el('p', { textContent: r.explanation }),
        ]),
      ),
    ),
  ]);

  // Pluralism block
  const pluralismBlock = el('section', { className: 'fiche-block' }, [
    el('h3', { textContent: '3. Pluralité des points de vue' }),
    el(
      'div',
      { className: 'pluralism-grid' },
      (fiche.perspectives || []).map((p) =>
        el('article', { className: 'perspective-card' }, [
          el('strong', { textContent: p.camp }),
          el('p', { textContent: p.argument }),
        ]),
      ),
    ),
  ]);

  // Positions 2027 block
  const positionsBlock = el('section', { className: 'fiche-block' }, [
    el('h3', { textContent: '4. Mise en perspective (Familles politiques & 2027)' }),
    el(
      'div',
      { className: 'positions-grid' },
      (fiche.positions2027 || []).map((pos) =>
        el('article', { className: 'position-card' }, [
          el('strong', { textContent: pos.family }),
          el('p', { textContent: pos.stance }),
        ]),
      ),
    ),
  ]);

  return el('article', { className: 'fiche-card' }, [
    topGrid,
    claimsBlock,
    rhetoricBlock,
    pluralismBlock,
    positionsBlock,
  ]);
}

function showAnalysisResult(fiche) {
  state.currentFiche = fiche;
  const section = document.getElementById('analysis-result-section');
  const mount = document.getElementById('analysis-result-mount');
  const alreadySaved = state.savedFiches.some((f) => f.id === fiche.id);
  mount.replaceChildren(renderFicheElement(fiche, { isSaved: alreadySaved }));
  section.hidden = false;
  section.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- Saved Fiches & Samples ----------
function updateBadges() {
  const count = String(state.savedFiches.length);
  const top = document.getElementById('fiches-badge-top');
  const bottom = document.getElementById('fiches-badge-bottom');
  if (top) top.textContent = count;
  if (bottom) bottom.textContent = count;
}

function renderSavedFichesList() {
  const query = (document.getElementById('fiches-search')?.value || '').trim().toLowerCase();
  const platform = document.getElementById('fiches-platform-filter')?.value || 'all';
  const listEl = document.getElementById('fiches-list');
  const emptyEl = document.getElementById('fiches-empty');

  const filtered = state.savedFiches.filter((f) => {
    if (platform !== 'all' && f.platform !== platform) return false;
    if (!query) return true;
    const haystack = [f.title, f.speaker, f.summary, ...(f.topics || [])].join(' ').toLowerCase();
    return haystack.includes(query);
  });

  if (!filtered.length) {
    listEl.replaceChildren();
    emptyEl.hidden = false;
    return;
  }

  emptyEl.hidden = true;
  listEl.replaceChildren(
    ...filtered.map((fiche) =>
      el('article', { className: 'saved-card' }, [
        el('div', { className: 'tag-list' }, [
          el('span', {
            className:
              fiche.platform === 'youtube'
                ? 'tag tag-platform-youtube'
                : fiche.platform === 'instagram'
                  ? 'tag tag-platform-instagram'
                  : 'tag',
            textContent:
              fiche.platform === 'youtube'
                ? 'YouTube'
                : fiche.platform === 'instagram'
                  ? 'Instagram'
                  : 'Local',
          }),
          ...(fiche.topics || []).slice(0, 2).map((t) => el('span', { className: 'tag', textContent: t })),
        ]),
        el('h2', { textContent: fiche.title }),
        el('p', { textContent: fiche.summary }),
        el('span', { className: 'field-hint', textContent: formatDateFr(fiche.analyzedAt) }),
        el('footer', {}, [
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            textContent: 'Ouvrir la fiche',
            onClick: () => openFicheDialog(fiche),
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-danger btn-sm',
            'aria-label': `Supprimer la fiche ${fiche.title}`,
            textContent: 'Supprimer',
            onClick: async () => {
              await deleteFiche(fiche.id);
              await refreshSavedFiches();
              announce('Fiche supprimée.');
            },
          }),
        ]),
      ]),
    ),
  );
}

async function refreshSavedFiches() {
  state.savedFiches = await getAllFiches();
  updateBadges();
  renderSavedFichesList();
}

function renderSampleCards() {
  const grid = document.getElementById('sample-cards-grid');
  grid.replaceChildren(
    ...SAMPLE_FICHES.map((sample) =>
      el('article', { className: 'saved-card' }, [
        el('div', { className: 'tag-list' }, [
          el('span', {
            className: sample.platform === 'youtube' ? 'tag tag-platform-youtube' : 'tag tag-platform-instagram',
            textContent: sample.platform === 'youtube' ? 'YouTube' : 'Instagram',
          }),
          ...sample.topics.slice(0, 2).map((t) => el('span', { className: 'tag', textContent: t })),
        ]),
        el('h3', { textContent: sample.title }),
        el('p', { textContent: sample.summary }),
        el('footer', {}, [
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            textContent: 'Consulter cet exemple',
            onClick: () => showAnalysisResult(sample),
          }),
        ]),
      ]),
    ),
  );
}

// ---------- Comparateur ("Qui a dit quoi") ----------
function renderComparateur() {
  const tabsEl = document.getElementById('comparateur-topics');
  const gridEl = document.getElementById('comparateur-grid');

  tabsEl.replaceChildren(
    ...COMPARATEUR_TOPICS.map((topic) =>
      el('button', {
        type: 'button',
        role: 'tab',
        className: 'topic-tab',
        'aria-selected': String(topic.id === state.activeTopicId),
        textContent: topic.label,
        onClick: () => {
          state.activeTopicId = topic.id;
          renderComparateur();
        },
      }),
    ),
  );

  const active = COMPARATEUR_TOPICS.find((t) => t.id === state.activeTopicId) || COMPARATEUR_TOPICS[0];
  gridEl.replaceChildren(
    ...active.camps.map((camp) =>
      el('article', { className: 'camp-card' }, [
        el('span', { className: 'camp-badge', textContent: camp.family }),
        el('p', { textContent: camp.summary }),
        el('p', { className: 'field-hint', textContent: `Repère parlementaire : ${camp.voteNote}` }),
      ]),
    ),
  );
}

// ---------- Boussole citoyenne locale ----------
const SCALE_LABELS = [
  { val: -2, label: 'Pas d’accord' },
  { val: -1, label: 'Plutôt contre' },
  { val: 0, label: 'Neutre' },
  { val: 1, label: 'Plutôt pour' },
  { val: 2, label: 'Tout à fait' },
];

function computeAffinity(answers) {
  const answeredIds = Object.keys(answers);
  if (!answeredIds.length) return [];

  return BOUSSOLE_PROFILES.map((profile) => {
    let totalDiff = 0;
    let maxDiff = 0;
    for (const qId of answeredIds) {
      const userVal = Number(answers[qId]);
      const profVal = Number(profile.weights[qId] ?? 0);
      totalDiff += Math.abs(userVal - profVal);
      maxDiff += 4;
    }
    const pct = maxDiff > 0 ? Math.round((1 - totalDiff / maxDiff) * 100) : 0;
    return { ...profile, pct };
  }).sort((a, b) => b.pct - a.pct);
}

function renderBoussole() {
  const container = document.getElementById('boussole-container');
  const questionCards = BOUSSOLE_QUESTIONS.map((q, idx) => {
    const fs = el('fieldset', { className: 'boussole-question' }, [
      el('legend', { textContent: `Proposition ${idx + 1}/${BOUSSOLE_QUESTIONS.length} : ${q.statement}` }),
    ]);
    const scaleRow = el('div', { className: 'boussole-scale' });
    for (const opt of SCALE_LABELS) {
      const inputId = `boussole-${q.id}-${opt.val}`;
      const isChecked = state.boussoleAnswers[q.id] === opt.val;
      const radio = el('input', {
        type: 'radio',
        id: inputId,
        name: `boussole-${q.id}`,
        value: opt.val,
        checked: isChecked,
        onChange: () => {
          state.boussoleAnswers[q.id] = opt.val;
          saveBoussoleAnswers(state.boussoleAnswers);
          renderBoussole();
        },
      });
      scaleRow.append(
        el('label', { className: 'scale-option', for: inputId }, [radio, el('span', { textContent: opt.label })]),
      );
    }
    fs.append(scaleRow);
    return fs;
  });

  const affinities = computeAffinity(state.boussoleAnswers);
  const answeredCount = Object.keys(state.boussoleAnswers).length;
  const resultsBox = el('section', { className: 'boussole-results', 'aria-live': 'polite' }, [
    el('h2', {
      textContent:
        answeredCount === 0
          ? 'Répondez aux propositions ci-dessus pour calculer vos affinités'
          : `Vos affinités indicatives (${answeredCount}/${BOUSSOLE_QUESTIONS.length} réponses locales)`,
    }),
    ...affinities.map((prof) =>
      el('div', { className: 'affinity-bar-row' }, [
        el('div', { className: 'affinity-bar-head' }, [
          el('span', { textContent: prof.label }),
          el('span', { textContent: `${prof.pct} %` }),
        ]),
        el('progress', { className: 'affinity-meter', max: 100, value: prof.pct }),
      ]),
    ),
    answeredCount > 0
      ? el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          textContent: 'Réinitialiser mes réponses',
          onClick: () => {
            state.boussoleAnswers = {};
            saveBoussoleAnswers({});
            renderBoussole();
          },
        })
      : null,
  ]);

  container.replaceChildren(...questionCards, resultsBox);
}

// ---------- Native <dialog> helpers & closedby fallback ----------
function setupDialogs() {
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });
  }

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    }
  }
}

function openFicheDialog(fiche) {
  const dialog = document.getElementById('fiche-detail-dialog');
  const titleEl = document.getElementById('fiche-detail-title');
  const bodyEl = document.getElementById('fiche-detail-body');
  titleEl.textContent = fiche.title;
  bodyEl.replaceChildren(renderFicheElement(fiche, { isSaved: true, inDialog: true }));
  dialog.showModal();
}

// ---------- Web Share Target handling ----------
function applySharePayload(payload, { cleanUrlQuery = false } = {}) {
  const info = extractSharedVideo(payload);
  if (!info.hasSharePayload) return;

  const banner = document.getElementById('share-intent-banner');
  const badge = document.getElementById('share-platform-badge');
  const summary = document.getElementById('share-intent-summary');
  const rawMeta = document.getElementById('share-raw-meta');
  const urlInput = document.getElementById('video-url-input');
  const contextInput = document.getElementById('context-text-input');
  const extraDetails = document.getElementById('extra-context-details');

  if (info.parsed) {
    urlInput.value = info.parsed.canonicalUrl;
    urlInput.setCustomValidity('');
    urlInput.removeAttribute('aria-invalid');
    document.getElementById('video-url-error').hidden = true;
    badge.textContent =
      info.parsed.platform === 'youtube'
        ? 'Partage Android · YouTube détecté'
        : 'Partage Android · Instagram détecté';
    summary.textContent = `Lien extrait automatiquement : ${info.parsed.canonicalUrl}`;

    if (info.parsed.platform === 'instagram') {
      extraDetails.open = true;
    }
  } else {
    badge.textContent = 'Partage Android reçu';
    summary.textContent = 'Aucune URL YouTube/Instagram standard détectée dans le partage — vérifiez les données ci-dessous.';
    if (info.raw.url) urlInput.value = info.raw.url;
  }

  state.activeShareTitleHint = info.cleanTitle || '';
  if (info.cleanCaption) {
    contextInput.value = info.cleanCaption;
    extraDetails.open = true;
  }

  rawMeta.replaceChildren();
  for (const [label, val] of [
    ['Titre', info.raw.title],
    ['Texte', info.raw.text],
    ['URL', info.raw.url],
  ]) {
    if (val) {
      rawMeta.append(el('dt', { textContent: label }), el('dd', { textContent: val }));
    }
  }

  banner.hidden = false;
  setView('scanner', { updateHash: false });

  if (cleanUrlQuery && window.location.search) {
    history.replaceState(null, '', window.location.pathname + (window.location.hash || '#scanner'));
  }
}

// ---------- Form validation & submit ----------
function validateUrlField({ showError = true } = {}) {
  const urlInput = document.getElementById('video-url-input');
  const errorEl = document.getElementById('video-url-error');
  const contextText = (document.getElementById('context-text-input').value || '').trim();
  const raw = (urlInput.value || '').trim();

  // Allow local file or context text without URL
  if (!raw && (state.selectedMediaFile || contextText)) {
    urlInput.setCustomValidity('');
    urlInput.removeAttribute('aria-invalid');
    errorEl.hidden = true;
    return { valid: true, parsed: null };
  }

  if (!raw) {
    const msg = 'Collez un lien YouTube ou Instagram, ou importez un extrait vidéo/texte.';
    if (showError) {
      urlInput.setCustomValidity(msg);
      urlInput.setAttribute('aria-invalid', 'true');
      errorEl.textContent = msg;
      errorEl.hidden = false;
    }
    return { valid: false, parsed: null };
  }

  const parsed = parseVideoUrl(raw);
  if (!parsed) {
    const msg = 'Lien non reconnu. Utilisez une URL YouTube (youtube.com, youtu.be, shorts) ou Instagram (reel, p, tv).';
    if (showError) {
      urlInput.setCustomValidity(msg);
      urlInput.setAttribute('aria-invalid', 'true');
      errorEl.textContent = msg;
      errorEl.hidden = false;
    }
    return { valid: false, parsed: null };
  }

  urlInput.setCustomValidity('');
  urlInput.removeAttribute('aria-invalid');
  errorEl.hidden = true;
  return { valid: true, parsed };
}

function updateEnginePill() {
  const pill = document.getElementById('engine-status-pill');
  if (!navigator.onLine && state.prefs.provider !== 'ollama') {
    pill.textContent = 'Hors-ligne · Mode autonome';
    return;
  }

  const providerCfg = AI_PROVIDERS[state.prefs.provider] || AI_PROVIDERS.pollinations;
  const shortName = providerCfg.label.split(' (')[0];
  const gisStatus = getGisTokenStatus();
  const hasKey = Boolean(getApiKey()) || Boolean(state.backendHealth?.serverProviders?.[providerCfg.id]);

  if (providerCfg.id === 'gemini' && gisStatus.connected) {
    pill.textContent = `IA Gemini · GIS (${gisStatus.remainingMinutes} min)`;
  } else if (!providerCfg.requiresKey) {
    pill.textContent = `IA gratuite : ${shortName} (Sans clé)`;
  } else if (hasKey) {
    pill.textContent = `IA active : ${shortName}`;
  } else {
    pill.textContent = `${shortName} (Clé/GIS requis) · Démo dispo`;
  }
}

function updateOfflineBanner() {
  const banner = document.getElementById('offline-banner');
  if (banner) {
    banner.hidden = navigator.onLine;
  }
  updateEnginePill();
}

// ---------- PWA Install (Web Install API + beforeinstallprompt fallback) ----------
function setupInstallFlow() {
  const installButton = document.getElementById('install-app');
  const installStatus = document.getElementById('install-status');
  const supportsWebInstall = typeof Navigator.prototype.install === 'function';
  let deferredInstallPrompt;

  if (supportsWebInstall) {
    installButton.hidden = false;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (!supportsWebInstall) {
      installButton.hidden = false;
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = undefined;
    installButton.hidden = true;
    installStatus.textContent = 'PolitiScan a été installée sur votre appareil.';
  });

  installButton.addEventListener('click', async () => {
    if (installButton.getAttribute('aria-disabled') === 'true') return;
    installButton.setAttribute('aria-disabled', 'true');

    try {
      if (supportsWebInstall) {
        await navigator.install();
        installStatus.textContent = 'Application installée ou ouverte.';
        installButton.hidden = true;
      } else if (deferredInstallPrompt) {
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = undefined;
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        installStatus.textContent =
          outcome === 'accepted' ? 'Application installée.' : 'Installation annulée.';
        if (!deferredInstallPrompt) {
          installButton.hidden = true;
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        installStatus.textContent = 'Installation annulée.';
      } else {
        installStatus.textContent = 'Impossible de lancer l’installation.';
      }
    } finally {
      installButton.removeAttribute('aria-disabled');
    }
  });
}

// ---------- Diagnostics & Service Worker ----------
async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch {
    // Registration can fail on non-HTTPS non-localhost origins
  }
}

function updateAndroidDiagnostics() {
  const swEl = document.getElementById('sw-diag-status');
  const httpsEl = document.getElementById('https-diag-status');
  const standaloneEl = document.getElementById('standalone-diag-status');

  const isSecure = window.isSecureContext;
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  httpsEl.textContent = isSecure ? 'Oui (Prêt)' : 'Non (HTTPS requis sur mobile)';
  standaloneEl.textContent = isStandalone ? 'Oui (Installée)' : 'Navigateur (Non installée)';

  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    swEl.textContent = 'Actif';
  } else if ('serviceWorker' in navigator) {
    swEl.textContent = isSecure ? 'Enregistré' : 'Inactif hors HTTPS';
  } else {
    swEl.textContent = 'Non supporté';
  }
}

// ---------- Boot ----------
async function init() {
  applyTheme(state.prefs.themeChoice);
  setupDialogs();
  setupInstallFlow();
  registerServiceWorker();

  // Navigation listeners
  for (const btn of document.querySelectorAll('[data-view]')) {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  }

  const initialHash = window.location.hash.replace('#', '');
  if (initialHash) setView(initialHash, { updateHash: false });

  // Render static sections
  renderSampleCards();
  renderComparateur();
  renderBoussole();
  await refreshSavedFiches();

  // Check optional backend health & offline status
  updateOfflineBanner();
  window.addEventListener('online', updateOfflineBanner);
  window.addEventListener('offline', updateOfflineBanner);
  state.backendHealth = await checkBackendHealth();
  updateEnginePill();

  // Handle Android Web Share Target URL query params
  const qs = new URLSearchParams(window.location.search);
  if (qs.has('title') || qs.has('text') || qs.has('url')) {
    applySharePayload(
      {
        title: qs.get('title') || '',
        text: qs.get('text') || '',
        url: qs.get('url') || '',
      },
      { cleanUrlQuery: true },
    );
  }

  // URL form validation & interactions
  const urlInput = document.getElementById('video-url-input');
  let urlEdited = false;

  urlInput.addEventListener('input', () => {
    urlEdited = true;
    const errorEl = document.getElementById('video-url-error');
    if (!errorEl.hidden) {
      validateUrlField({ showError: false });
    }
  });

  urlInput.addEventListener('blur', () => {
    if (urlEdited && urlInput.value.trim()) {
      validateUrlField({ showError: true });
    }
  });

  document.getElementById('paste-url-btn').addEventListener('click', async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        applySharePayload({ text: clip });
      }
    } catch {
      urlInput.focus();
      announce('Collez le lien directement dans le champ.');
    }
  });

  document.getElementById('clear-share-banner').addEventListener('click', () => {
    document.getElementById('share-intent-banner').hidden = true;
    state.activeShareTitleHint = '';
  });

  document.getElementById('local-media-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0] || null;
    state.selectedMediaFile = file;
    const statusEl = document.getElementById('local-media-status');
    statusEl.textContent = file
      ? `Sélectionné : ${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} Mo)`
      : 'Aucun fichier sélectionné (max recommandé : 20 Mo en mode navigateur).';
  });

  // Share simulators (lets users test exact Android YouTube & Instagram share intents)
  document.getElementById('simulate-yt-share').addEventListener('click', () => {
    applySharePayload({
      title: 'Débat retraites & finances publiques — Extrait Short',
      text: 'Regarde cette vidéo sur YouTube https://youtube.com/shorts/dQw4w9WgXcQ?si=sharetest',
    });
  });

  document.getElementById('simulate-ig-share').addEventListener('click', () => {
    applySharePayload({
      text: 'Nucléaire vs renouvelables en France : décryptage express https://www.instagram.com/reel/C8exampleReel/?igsh=MzRlODBiNWFlZA==',
    });
  });

  // Main scan form submit
  const scanForm = document.getElementById('scan-form');
  const submitBtn = document.getElementById('analyze-submit-btn');
  const progressPanel = document.getElementById('analysis-progress');
  const progressBar = document.getElementById('analysis-progress-bar');
  const progressLabel = document.getElementById('progress-label');
  const progressStep = document.getElementById('progress-step');

  scanForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitBtn.getAttribute('aria-disabled') === 'true') return;

    const { valid, parsed } = validateUrlField({ showError: true });
    if (!valid) {
      urlInput.focus();
      return;
    }

    const formData = new FormData(scanForm);
    const mode = formData.get('analysisMode') || 'auto';
    const contextText = String(formData.get('contextText') || '').trim();

    submitBtn.setAttribute('aria-disabled', 'true');
    progressPanel.hidden = false;
    progressBar.value = 15;
    progressLabel.textContent = 'Préparation du décryptage…';
    progressStep.textContent = '1/3';

    try {
      if (mode === 'duckai') {
        const { prompt, meta } = await prepareDuckAiSession({
          parsed,
          titleHint: state.activeShareTitleHint,
          contextText,
          onProgress: (pct, label) => {
            progressBar.value = pct;
            progressLabel.textContent = label;
            progressStep.textContent = pct < 80 ? '1/2' : '2/2';
          },
        });
        state.pendingDuckAiMeta = meta;
        const bridgeSection = document.getElementById('duckai-bridge-section');
        document.getElementById('duckai-prompt-preview').value = prompt;
        document.getElementById('duckai-response-input').value = '';
        document.getElementById('duckai-import-error').hidden = true;
        document.getElementById('duckai-copy-status').textContent = '';
        bridgeSection.hidden = false;
        bridgeSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        announce('Prompt Duck.ai prêt. Ouvrez duck.ai puis importez la réponse.');
        return;
      }

      const fiche = await analyzeVideo({
        parsed,
        titleHint: state.activeShareTitleHint,
        contextText,
        mediaFile: state.selectedMediaFile,
        mode,
        provider: state.prefs.provider,
        customModel: state.prefs.customModel,
        enginePreference: state.prefs.enginePreference,
        apiKey: getApiKey(),
        gisToken: getGisAccessToken(),
        backendHealth: state.backendHealth,
        onProgress: (pct, label) => {
          progressBar.value = pct;
          progressLabel.textContent = label;
          progressStep.textContent = pct < 50 ? '1/3' : pct < 95 ? '2/3' : '3/3';
        },
      });

      await saveFiche(fiche);
      await refreshSavedFiches();
      showAnalysisResult(fiche);
      announce(`Fiche prête : ${fiche.title}`);
    } catch (err) {
      const errorEl = document.getElementById('video-url-error');
      errorEl.textContent = err?.message || 'Erreur lors de l’analyse.';
      errorEl.hidden = false;
      announce(`Erreur : ${errorEl.textContent}`);
    } finally {
      progressPanel.hidden = true;
      submitBtn.removeAttribute('aria-disabled');
    }
  });

  // Duck.ai bridge actions
  const duckaiPromptEl = document.getElementById('duckai-prompt-preview');
  const duckaiCopyStatus = document.getElementById('duckai-copy-status');
  const duckaiResponseInput = document.getElementById('duckai-response-input');
  const duckaiImportError = document.getElementById('duckai-import-error');

  async function copyDuckAiPrompt() {
    const promptText = duckaiPromptEl.value || '';
    if (!promptText) return false;
    try {
      await navigator.clipboard.writeText(promptText);
      duckaiCopyStatus.textContent = 'Prompt copié dans le presse-papier ✓';
      return true;
    } catch {
      duckaiPromptEl.select();
      duckaiCopyStatus.textContent = 'Copiez le prompt manuellement depuis le champ ci-dessus.';
      return false;
    }
  }

  document.getElementById('copy-duckai-prompt-btn').addEventListener('click', copyDuckAiPrompt);

  document.getElementById('launch-duckai-btn').addEventListener('click', async () => {
    const promptText = duckaiPromptEl.value || '';
    await copyDuckAiPrompt();
    const targetUrl =
      promptText.length <= 1800
        ? `https://duck.ai/?q=${encodeURIComponent(promptText)}`
        : 'https://duck.ai/';
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
    duckaiCopyStatus.textContent = 'Prompt copié et duck.ai ouvert — collez la réponse ci-dessous une fois générée.';
  });

  document.getElementById('close-duckai-bridge').addEventListener('click', () => {
    document.getElementById('duckai-bridge-section').hidden = true;
  });

  document.getElementById('paste-duckai-response-btn').addEventListener('click', async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        duckaiResponseInput.value = clip;
        duckaiImportError.hidden = true;
        duckaiResponseInput.removeAttribute('aria-invalid');
      }
    } catch {
      duckaiResponseInput.focus();
      announce('Collez la réponse de Duck.ai dans la zone de texte.');
    }
  });

  duckaiResponseInput.addEventListener('input', () => {
    if (!duckaiImportError.hidden && duckaiResponseInput.value.trim()) {
      duckaiImportError.hidden = true;
      duckaiResponseInput.removeAttribute('aria-invalid');
    }
  });

  document.getElementById('duckai-import-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = duckaiResponseInput.value.trim();
    if (!raw) {
      duckaiImportError.textContent = 'Collez d’abord la réponse générée par Duck.ai.';
      duckaiImportError.hidden = false;
      duckaiResponseInput.setAttribute('aria-invalid', 'true');
      duckaiResponseInput.focus();
      return;
    }

    try {
      const fiche = parseDuckAiResponse(raw, state.pendingDuckAiMeta || {});
      await saveFiche(fiche);
      await refreshSavedFiches();
      document.getElementById('duckai-bridge-section').hidden = true;
      showAnalysisResult(fiche);
      announce(`Fiche Duck.ai importée : ${fiche.title}`);
    } catch (err) {
      duckaiImportError.textContent = err?.message || 'Impossible de lire la réponse Duck.ai.';
      duckaiImportError.hidden = false;
      duckaiResponseInput.setAttribute('aria-invalid', 'true');
    }
  });

  // Fiches search/filter/export
  document.getElementById('fiches-search').addEventListener('input', renderSavedFichesList);
  document.getElementById('fiches-platform-filter').addEventListener('change', renderSavedFichesList);
  document.getElementById('export-fiches-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state.savedFiches, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: `politiscan-fiches-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  // Android guide dialog
  document.getElementById('open-android-guide').addEventListener('click', () => {
    updateAndroidDiagnostics();
    document.getElementById('android-guide-dialog').showModal();
  });

  // Settings dialog
  const settingsDialog = document.getElementById('settings-dialog');
  const settingsForm = document.getElementById('settings-form');
  const providerSelect = document.getElementById('ai-provider-select');
  const providerNote = document.getElementById('provider-note');
  const modelInput = document.getElementById('ai-model-input');
  const keyInput = document.getElementById('gemini-key-input');
  const toggleKeyBtn = document.getElementById('toggle-key-visibility');
  const gisClientIdInput = document.getElementById('gis-client-id-input');
  const gisSignInBtn = document.getElementById('gis-signin-btn');
  const gisSignOutBtn = document.getElementById('gis-signout-btn');
  const gisStatusText = document.getElementById('gis-status-text');
  const gisOriginHint = document.getElementById('gis-origin-hint');

  if (gisOriginHint && window.location.origin.startsWith('http')) {
    gisOriginHint.textContent = window.location.origin;
  }

  function syncGisStatusUi() {
    const st = getGisTokenStatus();
    if (st.connected) {
      gisStatusText.textContent = `Connecté via Google GIS (expire dans ~${st.remainingMinutes} min)`;
      gisSignOutBtn.hidden = false;
    } else {
      gisStatusText.textContent = 'Non connecté';
      gisSignOutBtn.hidden = true;
    }
  }

  function syncProviderUi(providerId) {
    const cfg = AI_PROVIDERS[providerId] || AI_PROVIDERS.pollinations;
    providerNote.textContent = cfg.note;
    modelInput.placeholder = `Défaut : ${cfg.defaultModel}`;
    keyInput.placeholder = cfg.requiresKey
      ? `Clé API (ou GIS pour Gemini) — ${cfg.label.split(' (')[0]}`
      : 'Non requise pour ce fournisseur';
  }

  providerSelect.addEventListener('change', () => syncProviderUi(providerSelect.value));

  gisSignInBtn.addEventListener('click', async () => {
    const clientId = saveGisClientId(gisClientIdInput.value);
    if (gisSignInBtn.getAttribute('aria-disabled') === 'true') return;
    gisSignInBtn.setAttribute('aria-disabled', 'true');
    gisStatusText.textContent = 'Connexion Google en cours…';
    try {
      await requestGisAccessToken({
        clientId,
        persistInSession: document.getElementById('persist-session-checkbox').checked,
      });
      providerSelect.value = 'gemini';
      syncProviderUi('gemini');
      syncGisStatusUi();
      updateEnginePill();
      announce('Connecté à Google Gemini via GIS.');
    } catch (err) {
      gisStatusText.textContent = err?.message || 'Connexion GIS annulée.';
    } finally {
      gisSignInBtn.removeAttribute('aria-disabled');
    }
  });

  gisSignOutBtn.addEventListener('click', () => {
    clearGisSession();
    syncGisStatusUi();
    updateEnginePill();
    announce('Session Google GIS déconnectée.');
  });

  document.getElementById('open-settings').addEventListener('click', () => {
    providerSelect.value = state.prefs.provider || 'pollinations';
    modelInput.value = state.prefs.customModel || '';
    gisClientIdInput.value = getSavedGisClientId();
    syncProviderUi(providerSelect.value);
    syncGisStatusUi();

    const engineRadio = settingsForm.querySelector(
      `input[name="enginePreference"][value="${state.prefs.enginePreference || 'auto'}"]`,
    );
    if (engineRadio) engineRadio.checked = true;

    const themeRadio = settingsForm.querySelector(
      `input[name="themeChoice"][value="${state.prefs.themeChoice}"]`,
    );
    if (themeRadio) themeRadio.checked = true;

    document.getElementById('persist-session-checkbox').checked = Boolean(state.prefs.persistSession);
    keyInput.value = getApiKey();
    keyInput.type = 'password';
    toggleKeyBtn.setAttribute('aria-pressed', 'false');
    toggleKeyBtn.textContent = 'Afficher';

    settingsDialog.showModal();
  });

  toggleKeyBtn.addEventListener('click', () => {
    const showing = keyInput.type === 'text';
    keyInput.type = showing ? 'password' : 'text';
    toggleKeyBtn.setAttribute('aria-pressed', String(!showing));
    toggleKeyBtn.textContent = showing ? 'Afficher' : 'Masquer';
  });

  document.getElementById('cancel-settings-btn').addEventListener('click', () => {
    settingsDialog.close('cancel');
  });

  settingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(settingsForm);
    const persistSession = Boolean(fd.get('persistSession'));
    const nextPrefs = {
      provider: String(fd.get('provider') || 'pollinations'),
      customModel: String(fd.get('customModel') || '').trim(),
      enginePreference: String(fd.get('enginePreference') || 'auto'),
      themeChoice: String(fd.get('themeChoice') || 'auto'),
      persistSession,
    };
    state.prefs = nextPrefs;
    savePreferences(nextPrefs);
    saveGisClientId(fd.get('gisClientId'));
    setApiKey(String(fd.get('geminiKey') || ''), persistSession);
    applyTheme(nextPrefs.themeChoice);
    updateEnginePill();
    settingsDialog.close('save');
    announce('Paramètres enregistrés.');
  });

  document.getElementById('wipe-local-data-btn').addEventListener('click', async () => {
    clearGisSession();
    await clearAllLocalData();
    state.boussoleAnswers = {};
    state.prefs = getPreferences();
    applyTheme('auto');
    renderBoussole();
    await refreshSavedFiches();
    updateEnginePill();
    keyInput.value = '';
    settingsDialog.close('wiped');
    announce('Toutes les données locales ont été effacées.');
  });
}

init();
