const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const authMiddleware = require('../middleware/auth');
const Playbook = require('../models/Playbook');
const { BLOCK_TYPES } = require('../models/Playbook');
const cache = require('../services/cache');
const { askAI } = require('../services/aiClient');
const { sanitizeBlockHtml, stripHtml } = require('../utils/sanitize');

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

const DIFFERENTIATE_MODES = ['focus-chunks', 'tiers', 'thinking-first'];

const DIFFERENTIATE_SYSTEM_PROMPT = `You are a teaching assistant helping a teacher adapt a lesson.
You will receive lesson blocks and a class context.
Return ONLY valid JSON: { "suggestions": [ { "blockId": "", "type": "", "content": "", "durationMin": 0, "reason": "" } ] }.
Rules:
- Keep learning objectives unchanged.
- For "focus-chunks": split long activities into chunks of 5-7 minutes and add a short focus-reset move between them.
- For "tiers": give Support, Core and Challenge versions of each activity.
- For "thinking-first": add tasks that require student reasoning without AI, such as error-spotting, explain-your-steps, or a live class discussion.
- Match the language and grade level of the original lesson.
- Never invent facts. These are drafts for the teacher to review.`;

function normalizeDifferentiateSuggestions(rawSuggestions) {
  if (!Array.isArray(rawSuggestions)) return [];

  return rawSuggestions
    .filter((s) => s && typeof s === 'object')
    .map((s) => {
      const type = BLOCK_TYPES.includes(s.type) ? s.type : 'activity';
      const duration = Number(s.durationMin);
      return {
        id: crypto.randomUUID(),
        blockId: s.blockId ? String(s.blockId).trim() : '',
        type,
        content: sanitizeBlockHtml(s.content),
        durationMin: Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : 0,
        reason: stripHtml(s.reason),
      };
    });
}

// POST /api/agents/differentiate
router.post('/differentiate', async (req, res) => {
  try {
    const { playbookId, classContext, mode } = req.body || {};

    if (!playbookId || !mongoose.Types.ObjectId.isValid(playbookId)) {
      return res.status(400).json({ error: 'Valid playbookId is required.' });
    }

    if (typeof classContext !== 'string' || !classContext.trim()) {
      return res.status(400).json({ error: 'Please describe your class before generating suggestions.' });
    }

    const trimmedContext = classContext.trim();
    if (trimmedContext.length > 2000) {
      return res.status(400).json({ error: 'Class description must be 2,000 characters or fewer.' });
    }

    if (!DIFFERENTIATE_MODES.includes(mode)) {
      return res.status(400).json({
        error: 'Mode must be one of: focus-chunks, tiers, or thinking-first.',
      });
    }

    const playbook = await Playbook.findById(playbookId);
    if (!playbook) {
      return res.status(404).json({ error: 'Playbook not found.' });
    }

    if (playbook.visibility === 'private' && playbook.author.toString() !== req.user.id) {
      return res.status(403).json({ error: 'This playbook is private.' });
    }

    if (!playbook.blocks || playbook.blocks.length === 0) {
      return res.status(400).json({
        error: 'Add at least one lesson block before adapting with AI.',
      });
    }

    const serializedBlocks = playbook.blocks.map((b) => ({
      blockId: b.id,
      type: b.type,
      ...(b.type === 'custom' && b.label ? { label: b.label } : {}),
      content: stripHtml(b.content),
      durationMin: b.durationMin || 0,
    }));

    const payloadObject = {
      title: playbook.title,
      subject: playbook.subject,
      gradeLevel: playbook.gradeLevel,
      mode,
      classContext: trimmedContext,
      blocks: serializedBlocks,
    };

    const userContent = JSON.stringify(payloadObject);
    if (userContent.length > MAX_INPUT_CHARS) {
      return res.status(400).json({
        error: `Lesson content and class description exceed the ${MAX_INPUT_CHARS.toLocaleString()}-character limit.`,
      });
    }

    const cacheKey = cache.makeKey('differentiate', {
      playbookId: playbook._id.toString(),
      mode,
      classContext: trimmedContext,
      blocks: serializedBlocks,
    });

    const result = await askAI(DIFFERENTIATE_SYSTEM_PROMPT, userContent, cacheKey);

    if (!result || typeof result !== 'object' || !Array.isArray(result.suggestions)) {
      return res.status(502).json({
        error: 'AI draft did not match the expected suggestions format. Please try again.',
      });
    }

    const suggestions = normalizeDifferentiateSuggestions(result.suggestions);
    if (suggestions.length === 0) {
      return res.status(502).json({
        error: 'AI did not return any suggestions. Try adding more detail about your class.',
      });
    }

    return res.json({ suggestions });
  } catch (err) {
    console.error('Differentiate agent error:', err.message);
    const status = err.statusCode || 500;
    return res.status(status).json({
      error: err.message || 'Unable to generate suggestions right now.',
    });
  }
});

module.exports = router;
