const { GoogleGenAI } = require('@google/genai');
const cache = require('./cache');

const MODEL_NAME = 'gemini-3.5-flash-lite';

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

function mapProviderError(err) {
  const status = err?.status || err?.code;
  const message = String(err?.message || '');

  if (status === 401 || status === 403 || /api key|unauthenticated|permission/i.test(message)) {
    const wrapped = new Error('AI API key was rejected. Check AI_API_KEY in server/.env.');
    wrapped.statusCode = 502;
    return wrapped;
  }

  if (status === 429 || /rate limit|quota|resource_exhausted/i.test(message)) {
    const wrapped = new Error('AI service is temporarily rate-limited. Please wait a moment and try again.');
    wrapped.statusCode = 429;
    return wrapped;
  }

  if (status === 404 || /not_found|no longer available/i.test(message)) {
    const wrapped = new Error('Configured AI model is unavailable. Check the model name in aiClient.js.');
    wrapped.statusCode = 502;
    return wrapped;
  }

  const wrapped = new Error('AI service failed to respond. Please try again.');
  wrapped.statusCode = 502;
  return wrapped;
}

async function callProvider(systemPrompt, userContent) {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    const err = new Error('AI service is not configured. Missing AI_API_KEY in server/.env.');
    err.statusCode = 503;
    throw err;
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: userContent,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: 'application/json',
      },
    });
    return response?.text || '';
  } catch (err) {
    throw mapProviderError(err);
  }
}

async function askAI(systemPrompt, userContent, cacheKey) {
  if (cacheKey) {
    const cached = cache.get(cacheKey);
    if (cached) return cached;
  }

  const rawFirst = await callProvider(systemPrompt, userContent);
  let parsed;

  try {
    parsed = parseJsonStrict(rawFirst);
  } catch {
    const retryPrompt =
      'Your previous response was not valid JSON. Return ONLY valid JSON with no markdown or commentary.\n\n' +
      userContent;
    const rawRetry = await callProvider(systemPrompt, retryPrompt);
    try {
      parsed = parseJsonStrict(rawRetry);
    } catch {
      const parseErr = new Error('AI returned an invalid response format. Please try again.');
      parseErr.statusCode = 502;
      throw parseErr;
    }
  }

  if (cacheKey) {
    cache.set(cacheKey, parsed);
  }
  return parsed;
}

module.exports = { askAI, stripCodeFences };
