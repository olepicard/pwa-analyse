import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

import { extractSharedVideo, parseVideoUrl } from '../js/url-parser.js';
import {
  AI_PROVIDERS,
  buildDuckAiPrompt,
  extractInteractionText,
  extractOpenAiChatText,
  normalizeFiche,
  parseDuckAiResponse,
  parseJsonFromModelText,
} from '../js/prompt-schema.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('parseVideoUrl handles YouTube watch, youtu.be, shorts, and live URLs', () => {
  const watch = parseVideoUrl('https://www.youtube.com/watch?v=9hE5-98ZeCg&t=12s');
  assert.equal(watch?.platform, 'youtube');
  assert.equal(watch?.youtubeId, '9hE5-98ZeCg');
  assert.equal(watch?.canonicalUrl, 'https://www.youtube.com/watch?v=9hE5-98ZeCg');

  const short = parseVideoUrl('https://youtube.com/shorts/abcDEF12345?si=tracking');
  assert.equal(short?.platform, 'youtube');
  assert.equal(short?.isShort, true);
  assert.equal(short?.youtubeId, 'abcDEF12345');

  const share = parseVideoUrl('https://youtu.be/xyz98765432?feature=shared');
  assert.equal(share?.platform, 'youtube');
  assert.equal(share?.youtubeId, 'xyz98765432');
});

test('parseVideoUrl handles Instagram reel, reels, p, and rejects unrelated domains', () => {
  const reel = parseVideoUrl('https://www.instagram.com/reel/C8exampleReel/?igsh=MzRlODBiNWFlZA==');
  assert.equal(reel?.platform, 'instagram');
  assert.equal(reel?.instagramType, 'reel');
  assert.equal(reel?.instagramCode, 'C8exampleReel');
  assert.equal(reel?.canonicalUrl, 'https://www.instagram.com/reel/C8exampleReel/');

  const post = parseVideoUrl('https://instagram.com/myaccount/reels/AbCdEf12345/');
  assert.equal(post?.platform, 'instagram');
  assert.equal(post?.instagramCode, 'AbCdEf12345');

  assert.equal(parseVideoUrl('https://example.com/video/123'), null);
  assert.equal(parseVideoUrl('not-a-url'), null);
});

test('extractSharedVideo parses Android YouTube & Instagram share intents', () => {
  const ytShare = extractSharedVideo({
    title: 'Débat retraites',
    text: 'Regarde cette vidéo sur YouTube https://youtube.com/shorts/abcDEF12345?si=xyz',
    url: '',
  });
  assert.equal(ytShare.hasSharePayload, true);
  assert.equal(ytShare.parsed?.platform, 'youtube');
  assert.equal(ytShare.parsed?.youtubeId, 'abcDEF12345');
  assert.equal(ytShare.cleanCaption, 'Regarde cette vidéo sur YouTube');

  const igShare = extractSharedVideo({
    title: '',
    text: 'Extrait nucléaire https://www.instagram.com/reel/C8exampleReel/?igsh=123',
    url: '',
  });
  assert.equal(igShare.parsed?.platform, 'instagram');
  assert.equal(igShare.parsed?.canonicalUrl, 'https://www.instagram.com/reel/C8exampleReel/');
});

test('prompt-schema extracts steps text, strips JSON fences, and normalizes fiche', () => {
  const interaction = {
    steps: [
      { type: 'user_input', content: [{ type: 'text', text: 'Analyse' }] },
      {
        type: 'model_output',
        content: [
          {
            type: 'text',
            text: '```json\n{"title":"Test","speaker":"Orateur","topics":["Énergie"],"summary":"Résumé","claims":[{"quote":"Citation","verdict":"verified","verdictLabel":"Vérifié","explanation":"Source ok","sources":[{"label":"INSEE","url":"https://www.insee.fr/"}]}],"rhetoric":[],"perspectives":[],"positions2027":[]}\n```',
          },
        ],
      },
    ],
  };

  const text = extractInteractionText(interaction);
  const parsed = parseJsonFromModelText(text);
  const fiche = normalizeFiche(parsed, { platform: 'youtube', youtubeId: 'abcDEF12345' });
  assert.equal(fiche.title, 'Test');
  assert.equal(fiche.claims[0].verdict, 'verified');
  assert.equal(fiche.claims[0].sources[0].label, 'INSEE');
});

test('buildDuckAiPrompt and parseDuckAiResponse handle JSON and prose responses', () => {
  const prompt = buildDuckAiPrompt({
    canonicalUrl: 'https://www.youtube.com/watch?v=abcDEF12345',
    platform: 'youtube',
    titleHint: 'Débat budget',
    contextText: 'Les dépenses ont augmenté.',
  });
  assert.match(prompt, /Débat budget/);
  assert.match(prompt, /Les dépenses ont augmenté/);
  assert.match(prompt, /"claims"/);

  const jsonFiche = parseDuckAiResponse(
    '```json\n{"title":"Budget 2027","speaker":"Orateur","topics":["Budget"],"summary":"Synthèse neutre","claims":[],"rhetoric":[],"perspectives":[],"positions2027":[]}\n```',
    { platform: 'youtube', youtubeId: 'abcDEF12345' },
  );
  assert.equal(jsonFiche.title, 'Budget 2027');
  assert.equal(jsonFiche.engineLabel, 'Duck.ai · Analyse importée');

  const proseFiche = parseDuckAiResponse(
    'Premier paragraphe de synthèse.\n\nDeuxième paragraphe sur les chiffres.',
    { platform: 'instagram', titleHint: 'Reel énergie' },
  );
  assert.equal(proseFiche.title, 'Reel énergie');
  assert.equal(proseFiche.engineLabel, 'Duck.ai · Synthèse texte importée');
  assert.equal(proseFiche.claims.length, 1);
});

test('AI_PROVIDERS includes free no-CAPTCHA providers and extractOpenAiChatText parses choices', () => {
  assert.equal(AI_PROVIDERS.pollinations.requiresKey, false);
  assert.equal(AI_PROVIDERS.ollama.requiresKey, false);
  assert.ok(AI_PROVIDERS.groq);
  assert.ok(AI_PROVIDERS.openrouter);
  assert.ok(AI_PROVIDERS.mistral);
  assert.ok(AI_PROVIDERS.gemini);

  const text = extractOpenAiChatText({
    choices: [{ message: { content: '  {"title":"OK"}  ' } }],
  });
  assert.equal(text, '{"title":"OK"}');
});

test('manifest.webmanifest is valid for Android WebAPK & Web Share Target', async () => {
  const raw = await fs.readFile(path.join(ROOT_DIR, 'manifest.webmanifest'), 'utf8');
  const manifest = JSON.parse(raw);

  assert.equal(manifest.id, './');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.share_target?.method, 'GET');
  assert.equal(manifest.share_target?.params?.url, 'url');
  assert.equal(manifest.share_target?.params?.text, 'text');
  assert.equal(manifest.share_target?.params?.title, 'title');

  const sizes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
  assert.ok(sizes.includes('192x192:any'));
  assert.ok(sizes.includes('512x512:any'));
  assert.ok(sizes.includes('512x512:maskable'));

  for (const icon of manifest.icons) {
    const iconPath = path.join(ROOT_DIR, icon.src);
    const stat = await fs.stat(iconPath);
    assert.ok(stat.size > 1000, `Icon ${icon.src} should exist and be non-empty`);
  }
});

test('server.mjs serves static PWA assets, manifest MIME type, and /api/health', async () => {
  const port = 43219;
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: ROOT_DIR,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Server startup timeout')), 4000);
      child.stdout.on('data', (chunk) => {
        if (String(chunk).includes(String(port))) {
          clearTimeout(timeout);
          resolve();
        }
      });
      child.stderr.on('data', (chunk) => {
        clearTimeout(timeout);
        reject(new Error(String(chunk)));
      });
    });

    const htmlRes = await fetch(`http://127.0.0.1:${port}/?title=Test&text=https://youtu.be/abcDEF12345`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type') || '', /text\/html/);

    const manifestRes = await fetch(`http://127.0.0.1:${port}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200);
    assert.match(manifestRes.headers.get('content-type') || '', /application\/manifest\+json/);

    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
  } finally {
    child.kill();
  }
});

test('sw.js APP_SHELL_ASSETS all exist on disk for offline PWA install', async () => {
  const swText = await fs.readFile(path.join(ROOT_DIR, 'sw.js'), 'utf8');
  const match = swText.match(/APP_SHELL_ASSETS\s*=\s*\[([\s\S]*?)\]/);
  assert.ok(match, 'APP_SHELL_ASSETS array should exist in sw.js');

  const assets = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(assets.includes('./js/gis-auth.js'));

  for (const rel of assets) {
    const cleanRel = rel === './' ? 'index.html' : rel.replace(/^\.\//, '');
    const stat = await fs.stat(path.join(ROOT_DIR, cleanRel));
    assert.ok(stat.isFile(), `Precached asset missing: ${rel}`);
  }
});
