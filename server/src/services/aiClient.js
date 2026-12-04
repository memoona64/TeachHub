const { GoogleGenAI } = require('@google/genai');
const cache = require('./cache');

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_GROK_MODEL = 'grok-3-mini';
const GROK_API_URL = 'https://api.x.ai/v1/chat/completions';

function stripCodeFences(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function parseJsonStrict(raw) {
  const cleaned = stripCodeFences(raw);
  if (!cleaned) {
    throw new Error('Empty response from AI model.');
  }
  return JSON.parse(cleaned);
}

function getSafeDiagnosticValue(value) {
  if (value === undefined || value === null) return '';
  const text = String(value);
  return /^[a-zA-Z0-9_.-]{1,40}$/.test(text) ? text : '';
}

function logProviderFailure(err, provider) {
  const status = getSafeDiagnosticValue(err?.status || err?.statusCode || err?.cause?.status);
  const code = getSafeDiagnosticValue(err?.code || err?.cause?.code);
  const type = getSafeDiagnosticValue(err?.name);
  const details = [
    status && `status=${status}`,
    code && `code=${code}`,
    type && `type=${type}`,
  ].filter(Boolean);

  console.error(
    `[AI] ${provider} provider request failed${details.length ? ` (${details.join(', ')})` : ''}.`
  );
}

function mapProviderError(err, provider) {
  const status = err?.status || err?.code;
  const message = String(err?.message || '');
  const providerName = provider === 'gemini' ? 'Gemini' : 'Grok';
  const modelVariable = provider === 'gemini' ? 'GEMINI_MODEL' : 'GROK_MODEL';

  if (status === 401 || status === 403 || /api key|unauthenticated|permission/i.test(message)) {
    const keyVariable = provider === 'gemini' ? 'GEMINI_API_KEY (or legacy AI_API_KEY)' : 'GROK_API_KEY';
    const wrapped = new Error(`${providerName} API key was rejected. Check ${keyVariable} in server/.env.`);
    wrapped.statusCode = 502;
    return wrapped;
  }

  if (status === 429 || /rate limit|quota|resource_exhausted/i.test(message)) {
    const wrapped = new Error(`${providerName} is temporarily rate-limited. Please wait a moment and try again.`);
    wrapped.statusCode = 429;
    return wrapped;
  }

  if (status === 404 || /not_found|no longer available/i.test(message)) {
    const wrapped = new Error(`${providerName} model is unavailable. Check ${modelVariable} in server/.env.`);
    wrapped.statusCode = 502;
    return wrapped;
  }

  const wrapped = new Error(`${providerName} failed to respond. Please try again.`);
  wrapped.statusCode = 502;
  return wrapped;
}

function getConfiguredProviders() {
  const preferred = (process.env.AI_PROVIDER || 'gemini').trim().toLowerCase();
  if (!['gemini', 'grok'].includes(preferred)) {
    const err = new Error('AI_PROVIDER must be either gemini or grok.');
    err.statusCode = 500;
    throw err;
  }

  const keys = {
    gemini: (process.env.GEMINI_API_KEY || process.env.AI_API_KEY || '').trim(),
    grok: (process.env.GROK_API_KEY || process.env.XAI_API_KEY || '').trim(),
  };
  const order = preferred === 'grok' ? ['grok', 'gemini'] : ['gemini', 'grok'];
  return order.filter((provider) => keys[provider]).map((provider) => ({
    name: provider,
    apiKey: keys[provider],
  }));
}

async function callProvider(provider, systemPrompt, userContent) {
  try {
    if (provider.name === 'gemini') {
      const ai = new GoogleGenAI({ apiKey: provider.apiKey });
      const response = await ai.models.generateContent({
        model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
        contents: userContent,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
        },
      });
      return response?.text || '';
    }

    const response = await fetch(GROK_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${provider.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.GROK_MODEL || DEFAULT_GROK_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const err = new Error(body.error?.message || `Grok returned HTTP ${response.status}.`);
      err.status = response.status;
      throw err;
    }

    const result = await response.json();
    return result?.choices?.[0]?.message?.content || '';
  } catch (err) {
    logProviderFailure(err, provider.name);
    throw mapProviderError(err, provider.name);
  }
}

async function requestJson(provider, systemPrompt, userContent) {
  const rawFirst = await callProvider(provider, systemPrompt, userContent);
  try {
    return parseJsonStrict(rawFirst);
  } catch {
    const retryPrompt =
      'Your previous response was not valid JSON. Return ONLY valid JSON with no markdown or commentary.\n\n' +
      userContent;
    const rawRetry = await callProvider(provider, systemPrompt, retryPrompt);
    try {
      return parseJsonStrict(rawRetry);
    } catch {
      const parseErr = new Error(`${provider.name === 'gemini' ? 'Gemini' : 'Grok'} returned invalid JSON after one retry.`);
      parseErr.statusCode = 502;
      throw parseErr;
    }
  }
}

async function askAI(systemPrompt, userContent, cacheKey) {
  if (cacheKey) {
    const cached = cache.get(cacheKey);
    if (cached) return cached;
  }

  const providers = getConfiguredProviders();
  if (providers.length === 0) {
    const err = new Error('AI service is not configured. Set GEMINI_API_KEY and/or GROK_API_KEY in server/.env.');
    err.statusCode = 503;
    throw err;
  }

  const failures = [];
  for (const [index, provider] of providers.entries()) {
    try {
      const parsed = await requestJson(provider, systemPrompt, userContent);
      if (cacheKey) cache.set(cacheKey, parsed);
      return parsed;
    } catch (err) {
      failures.push(err);
      if (index < providers.length - 1) {
        console.warn(`${provider.name} request failed; trying ${providers[index + 1].name}: ${err.message}`);
      }
    }
  }

  const combined = new Error(failures.map((err) => err.message).join(' Fallback failed: '));
  combined.statusCode = failures[failures.length - 1]?.statusCode || 502;
  throw combined;
}

module.exports = { askAI, stripCodeFences };
