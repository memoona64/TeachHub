const crypto = require('crypto');
const express = require('express');
const authMiddleware = require('../middleware/auth');
const cache = require('../services/cache');
const { askAI } = require('../services/aiClient');

const router = express.Router();

router.use(authMiddleware);

const MAX_INPUT_CHARS = 8000;
const IMPORT_ALLOWED_TYPES = [
  'objective',
  'hook',
  'activity',
  'focus-reset',
  'thinking-check',
  'resource',
  'classroom-note',
];

const IMPORT_SYSTEM_PROMPT = `You will receive a teacher's lesson plan as plain text.
Return ONLY valid JSON: { "title": "", "blocks": [ { "type": "", "content": "", "durationMin": 0 } ] }
Allowed types: objective, hook, activity, focus-reset, thinking-check, resource, classroom-note.
If the text mentions a book, unit or page, create a "resource" block with that reference only. Do not copy book content.
Do not add, remove or rewrite the teacher's ideas. Only organize them into blocks.
If a duration is not stated, use 0.`;

function normalizeImportedBlocks(rawBlocks) {
  if (!Array.isArray(rawBlocks)) return [];

  return rawBlocks
    .filter((b) => b && typeof b === 'object')
    .map((b) => {
      const type = IMPORT_ALLOWED_TYPES.includes(b.type) ? b.type : 'activity';
      const duration = Number(b.durationMin);
      return {
        id: crypto.randomUUID(),
        type,
        content: b.content ? String(b.content).trim() : '',
        durationMin: Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : 0,
      };
    });
}

// POST /api/agents/import-plan
router.post('/import-plan', async (req, res) => {
  try {
    const { text } = req.body || {};

    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Please paste your lesson plan text.' });
    }

    const trimmed = text.trim();
    if (trimmed.length > MAX_INPUT_CHARS) {
      return res.status(400).json({
        error: `Lesson plan text must be ${MAX_INPUT_CHARS.toLocaleString()} characters or fewer.`,
      });
    }

    const cacheKey = cache.makeKey('import-plan', trimmed);
    const result = await askAI(IMPORT_SYSTEM_PROMPT, trimmed, cacheKey);

    if (!result || typeof result !== 'object' || !Array.isArray(result.blocks)) {
      return res.status(502).json({
        error: 'AI draft did not match the expected block format. Please try again.',
      });
    }

    const title = typeof result.title === 'string' ? result.title.trim() : '';
    const blocks = normalizeImportedBlocks(result.blocks);

    if (blocks.length === 0) {
      return res.status(502).json({
        error: 'AI could not extract any lesson blocks from that text. Please add more detail and try again.',
      });
    }

    return res.json({ title, blocks });
  } catch (err) {
    console.error('Import plan agent error:', err.message);
    const status = err.statusCode || 500;
    return res.status(status).json({
      error: err.message || 'Unable to convert lesson plan right now.',
    });
  }
});

module.exports = router;
