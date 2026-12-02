const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const Playbook = require('../models/Playbook');
const { BLOCK_TYPES, TAG_TYPES } = require('../models/Playbook');
const authMiddleware = require('../middleware/auth');
const { sanitizeBlockHtml, stripHtml } = require('../utils/sanitize');

const router = express.Router();

router.use(authMiddleware);

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeBlockLabel(raw) {
  return stripHtml(raw).slice(0, 60);
}

function sanitizeBlocks(rawBlocks) {
  if (!Array.isArray(rawBlocks)) return [];

  return rawBlocks
    .filter((b) => b && typeof b === 'object')
    .map((b) => {
      const type = BLOCK_TYPES.includes(b.type) ? b.type : 'activity';
      const duration = Number(b.durationMin);
      const block = {
        id: b.id && String(b.id).trim() ? String(b.id).trim() : crypto.randomUUID(),
        type,
        label: type === 'custom' ? sanitizeBlockLabel(b.label) : '',
        content: sanitizeBlockHtml(b.content),
        durationMin: Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : 0,
      };
      if (type === 'resource' && b.resource && typeof b.resource === 'object') {
        block.resource = {
          source: b.resource.source ? String(b.resource.source).trim() : '',
          unit: b.resource.unit ? String(b.resource.unit).trim() : '',
          pages: b.resource.pages ? String(b.resource.pages).trim() : '',
          note: b.resource.note ? String(b.resource.note).trim() : '',
          link: b.resource.link ? String(b.resource.link).trim() : '',
        };
      }
      return block;
    });
}

function sanitizeTags(rawTags) {
  if (!Array.isArray(rawTags)) return [];
  const valid = rawTags.filter((tag) => TAG_TYPES.includes(tag));
  return [...new Set(valid)];
}

function formatForkedFrom(orig, requesterId) {
  if (!orig || typeof orig !== 'object' || !orig.title) return null;
  const origAuthorId = orig.author?._id?.toString() || orig.author?.toString();
  const canView = orig.visibility === 'shared' || origAuthorId === requesterId;
  const authorName = orig.author?.name || 'Teacher';

  if (canView) {
    return {
      _id: orig._id,
      title: orig.title,
      author: { name: authorName },
      canView: true,
    };
  }

  return {
    title: orig.title,
    author: { name: authorName },
    canView: false,
  };
}

function formatPlaybook(doc, forkCount = 0, requesterId = null) {
  const obj = doc.toObject ? doc.toObject() : doc;
  const formatted = {
    ...obj,
    forkCount,
  };

  if (requesterId !== null && obj.forkedFrom && typeof obj.forkedFrom === 'object') {
    formatted.forkedFrom = formatForkedFrom(obj.forkedFrom, requesterId);
  }

  return formatted;
}

// GET /api/playbooks
// Lists shared playbooks plus the user's own (or scoped to mine/shared), with filters.
router.get('/', async (req, res) => {
  try {
    const { subject, grade, tag, search, scope } = req.query;
    const userId = req.user.id;

    let visibilityFilter;
    if (scope === 'mine') {
      visibilityFilter = { author: userId };
    } else if (scope === 'shared') {
      visibilityFilter = { visibility: 'shared' };
    } else {
      visibilityFilter = {
        $or: [{ visibility: 'shared' }, { author: userId }],
      };
    }

    const conditions = [visibilityFilter];

    if (subject && subject.trim()) {
      conditions.push({
        subject: { $regex: escapeRegex(subject.trim()), $options: 'i' },
      });
    }

    if (grade && grade.trim()) {
      conditions.push({
        gradeLevel: { $regex: escapeRegex(grade.trim()), $options: 'i' },
      });
    }

    if (tag && TAG_TYPES.includes(tag.trim())) {
      conditions.push({ tags: tag.trim() });
    }

    if (search && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), 'i');
      conditions.push({
        $or: [
          { title: regex },
          { subject: regex },
          { gradeLevel: regex },
          { 'blocks.content': regex },
        ],
      });
    }

    const query = conditions.length === 1 ? conditions[0] : { $and: conditions };

    const playbooks = await Playbook.find(query)
      .populate('author', 'name subject gradeLevel')
      .sort({ updatedAt: -1 });

    const ids = playbooks.map((p) => p._id);
    const forkCountsRaw = ids.length
      ? await Playbook.aggregate([
          { $match: { forkedFrom: { $in: ids } } },
          { $group: { _id: '$forkedFrom', count: { $sum: 1 } } },
        ])
      : [];

    const forkCountMap = new Map(
      forkCountsRaw.map((item) => [item._id.toString(), item.count])
    );

    const results = playbooks.map((pb) =>
      formatPlaybook(pb, forkCountMap.get(pb._id.toString()) || 0)
    );

    return res.json({ playbooks: results });
  } catch (err) {
    console.error('List playbooks error:', err.message);
    return res.status(500).json({ error: 'Unable to load playbooks.' });
  }
});

// POST /api/playbooks
router.post('/', async (req, res) => {
  try {
    const {
      title,
      subject,
      gradeLevel,
      tags = [],
      visibility = 'private',
      ownContentConfirmed = false,
      blocks = [],
    } = req.body || {};

    if (!title || !title.trim() || !subject || !subject.trim() || !gradeLevel || !gradeLevel.trim()) {
      return res.status(400).json({ error: 'Title, subject, and grade level are required.' });
    }

    const safeVisibility = visibility === 'shared' ? 'shared' : 'private';

    const created = await Playbook.create({
      title: title.trim(),
      author: req.user.id,
      forkedFrom: null,
      subject: subject.trim(),
      gradeLevel: gradeLevel.trim(),
      tags: sanitizeTags(tags),
      visibility: safeVisibility,
      ownContentConfirmed: Boolean(ownContentConfirmed),
      blocks: sanitizeBlocks(blocks),
    });

    const populated = await Playbook.findById(created._id).populate(
      'author',
      'name subject gradeLevel'
    );

    return res.status(201).json({ playbook: formatPlaybook(populated, 0) });
  } catch (err) {
    console.error('Create playbook error:', err.message);
    return res.status(500).json({ error: 'Unable to create playbook.' });
  }
});

// GET /api/playbooks/:id
// Private playbooks are only visible to their owner.
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Playbook not found.' });
    }

    const playbook = await Playbook.findById(id)
      .populate('author', 'name subject gradeLevel')
      .populate({
        path: 'forkedFrom',
        select: 'title author visibility',
        populate: { path: 'author', select: 'name' },
      });

    if (!playbook) {
      return res.status(404).json({ error: 'Playbook not found.' });
    }

    const ownerId = playbook.author?._id?.toString() || playbook.author?.toString();
    if (playbook.visibility === 'private' && ownerId !== req.user.id) {
      return res.status(403).json({ error: 'This playbook is private.' });
    }

    const forkCount = await Playbook.countDocuments({ forkedFrom: playbook._id });

    return res.json({ playbook: formatPlaybook(playbook, forkCount, req.user.id) });
  } catch (err) {
    console.error('Get playbook error:', err.message);
    return res.status(500).json({ error: 'Unable to load playbook.' });
  }
});

// PUT /api/playbooks/:id
// Update playbook (owner only).
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Playbook not found.' });
    }

    const playbook = await Playbook.findById(id);
    if (!playbook) {
      return res.status(404).json({ error: 'Playbook not found.' });
    }

    if (playbook.author.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Only the author can edit this playbook.' });
    }

    const {
      title,
      subject,
      gradeLevel,
      tags,
      visibility,
      ownContentConfirmed,
      blocks,
    } = req.body || {};

    if (title !== undefined) {
      if (!String(title).trim()) {
        return res.status(400).json({ error: 'Title cannot be empty.' });
      }
      playbook.title = String(title).trim();
    }

    if (subject !== undefined) {
      if (!String(subject).trim()) {
        return res.status(400).json({ error: 'Subject cannot be empty.' });
      }
      playbook.subject = String(subject).trim();
    }

    if (gradeLevel !== undefined) {
      if (!String(gradeLevel).trim()) {
        return res.status(400).json({ error: 'Grade level cannot be empty.' });
      }
      playbook.gradeLevel = String(gradeLevel).trim();
    }

    if (tags !== undefined) {
      playbook.tags = sanitizeTags(tags);
    }

    if (visibility !== undefined) {
      playbook.visibility = visibility === 'shared' ? 'shared' : 'private';
    }

    if (ownContentConfirmed !== undefined) {
      playbook.ownContentConfirmed = Boolean(ownContentConfirmed);
    }

    if (blocks !== undefined) {
      playbook.blocks = sanitizeBlocks(blocks);
    }

    await playbook.save();

    const populated = await Playbook.findById(playbook._id)
      .populate('author', 'name subject gradeLevel')
      .populate({
        path: 'forkedFrom',
        select: 'title author visibility',
        populate: { path: 'author', select: 'name' },
      });
    const forkCount = await Playbook.countDocuments({ forkedFrom: playbook._id });

    return res.json({ playbook: formatPlaybook(populated, forkCount, req.user.id) });
  } catch (err) {
    console.error('Update playbook error:', err.message);
    return res.status(500).json({ error: 'Unable to update playbook.' });
  }
});

// POST /api/playbooks/:id/fork
// "Make my version": copy a shared playbook to current user's private playbooks.
router.post('/:id/fork', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Playbook not found.' });
    }

    const original = await Playbook.findById(id);
    if (!original) {
      return res.status(404).json({ error: 'Playbook not found.' });
    }

    const originalOwnerId = original.author.toString();
    if (original.visibility === 'private' && originalOwnerId !== req.user.id) {
      return res.status(403).json({ error: 'This playbook is private.' });
    }

    if (originalOwnerId === req.user.id) {
      return res.status(400).json({
        error: 'You already own this playbook. You can edit it directly.',
      });
    }

    const copiedBlocks = (original.blocks || []).map((block) => {
      const copy = {
        id: crypto.randomUUID(),
        type: block.type,
        label: block.type === 'custom' ? block.label || '' : '',
        content: block.content || '',
        durationMin: Number(block.durationMin) || 0,
      };
      if (block.type === 'resource' && block.resource) {
        copy.resource = {
          source: block.resource.source || '',
          unit: block.resource.unit || '',
          pages: block.resource.pages || '',
          note: block.resource.note || '',
          link: block.resource.link || '',
        };
      }
      return copy;
    });

    const forked = await Playbook.create({
      title: original.title,
      author: req.user.id,
      forkedFrom: original._id,
      subject: original.subject,
      gradeLevel: original.gradeLevel,
      tags: Array.isArray(original.tags) ? [...original.tags] : [],
      visibility: 'private',
      ownContentConfirmed: false,
      blocks: copiedBlocks,
    });

    const populated = await Playbook.findById(forked._id)
      .populate('author', 'name subject gradeLevel')
      .populate({
        path: 'forkedFrom',
        select: 'title author visibility',
        populate: { path: 'author', select: 'name' },
      });

    return res.status(201).json({
      playbook: formatPlaybook(populated, 0, req.user.id),
    });
  } catch (err) {
    console.error('Fork playbook error:', err.message);
    return res.status(500).json({ error: 'Unable to create your version of this playbook.' });
  }
});

module.exports = router;
