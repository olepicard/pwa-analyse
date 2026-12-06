import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AI_PROVIDERS,
  FICHE_RESPONSE_SCHEMA,
  buildAnalysisPrompt,
  buildSystemInstruction,
  extractInteractionText,
  extractOpenAiChatText,
  parseJsonFromModelText,
} from './js/prompt-schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const SERVER_KEYS = {
  gemini: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
  groq: process.env.GROQ_API_KEY || '',
  openrouter: process.env.OPENROUTER_API_KEY || '',
  mistral: process.env.MISTRAL_API_KEY || '',
  pollinations: process.env.POLLINATIONS_API_KEY || '',
  ollama: '',
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 25 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new Error('Corps de requête trop volumineux.');
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

async function handleOEmbed(reqUrl, res) {
  const target = reqUrl.searchParams.get('url');
  if (!target) {
    sendJson(res, 400, { error: 'Paramètre url manquant' });
    return;
  }
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(target)}&format=json`;
    const upstream = await fetch(oembedUrl);
    if (!upstream.ok) {
      sendJson(res, upstream.status, { error: 'oEmbed indisponible' });
      return;
    }
    const data = await upstream.json();
    sendJson(res, 200, data);
  } catch (err) {
    sendJson(res, 502, { error: err.message });
  }
}

async function handleAnalyze(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: err.message });
    return;
  }

  const {
    provider = 'pollinations',
    model = '',
    canonicalUrl = '',
    platform = 'local',
    titleHint = '',
    contextText = '',
    mediaBase64 = null,
    mediaMimeType = null,
  } = body;

  const providerConfig = AI_PROVIDERS[provider] || AI_PROVIDERS.pollinations;
  const serverKey = SERVER_KEYS[providerConfig.id] || '';
  const chosenModel = (model || '').trim() || providerConfig.defaultModel;

  if (providerConfig.requiresKey && !serverKey) {
    sendJson(res, 503, { error: `Clé serveur manquante pour ${providerConfig.label}.` });
    return;
  }

  try {
    if (providerConfig.kind === 'gemini-interactions') {
      const inputParts = [
        {
          type: 'text',
          text: buildAnalysisPrompt({ canonicalUrl, platform, titleHint, contextText }),
        },
      ];

      if (platform === 'youtube' && canonicalUrl) {
        inputParts.push({ type: 'video', uri: canonicalUrl });
      } else if (mediaBase64 && mediaMimeType) {
        inputParts.push({
          type: mediaMimeType.startsWith('audio/') ? 'audio' : 'video',
          data: mediaBase64,
          mime_type: mediaMimeType,
        });
      }

      const upstream = await fetch(providerConfig.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': serverKey,
        },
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

      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        sendJson(res, upstream.status, { error: `Gemini API: ${errText.slice(0, 250)}` });
        return;
      }

      const data = await upstream.json();
      const fiche = parseJsonFromModelText(extractInteractionText(data));
      sendJson(res, 200, { fiche, engineLabel: `IA Gemini (${chosenModel}) · Serveur` });
      return;
    }

    const headers = { 'Content-Type': 'application/json' };
    if (serverKey) headers.Authorization = `Bearer ${serverKey}`;

    const upstream = await fetch(providerConfig.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: chosenModel,
        temperature: 0.2,
        messages: [
          { role: 'system', content: buildSystemInstruction() },
          {
            role: 'user',
            content: buildAnalysisPrompt({ canonicalUrl, platform, titleHint, contextText }),
          },
        ],
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      sendJson(res, upstream.status, { error: `${providerConfig.label}: ${errText.slice(0, 250)}` });
      return;
    }

    const data = await upstream.json();
    const fiche = parseJsonFromModelText(extractOpenAiChatText(data));
    sendJson(res, 200, {
      fiche,
      engineLabel: `${providerConfig.label.split(' (')[0]} (${chosenModel}) · Serveur`,
    });
  } catch (err) {
    sendJson(res, 500, { error: err.message || 'Erreur interne d’analyse.' });
  }
}

async function serveStatic(reqPath, res) {
  const normalized = reqPath === '/' ? '/index.html' : reqPath;
  const safePath = path.normalize(normalized).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(__dirname, safePath);

  if (!fullPath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(fullPath);
    const targetFile = stat.isDirectory() ? path.join(fullPath, 'index.html') : fullPath;
    const ext = path.extname(targetFile).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const data = await fs.readFile(targetFile);

    res.writeHead(200, {
      'Content-Type': contentType,
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && reqUrl.pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      hasGeminiKey: Boolean(SERVER_KEYS.gemini),
      serverProviders: {
        pollinations: true,
        ollama: true,
        gemini: Boolean(SERVER_KEYS.gemini),
        groq: Boolean(SERVER_KEYS.groq),
        openrouter: Boolean(SERVER_KEYS.openrouter),
        mistral: Boolean(SERVER_KEYS.mistral),
      },
    });
    return;
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/oembed') {
    await handleOEmbed(reqUrl, res);
    return;
  }

  if (req.method === 'POST' && reqUrl.pathname === '/api/analyze') {
    await handleAnalyze(req, res);
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    await serveStatic(reqUrl.pathname, res);
    return;
  }

  res.writeHead(405);
  res.end('Method not allowed');
});

server.listen(PORT, () => {
  console.log(`PolitiScan PWA disponible sur http://localhost:${PORT}`);
  console.log('IA gratuite sans clé activée : Pollinations AI (+ Gemini/Groq/OpenRouter/Mistral/Ollama configurables)');
});
