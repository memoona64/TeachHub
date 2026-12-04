const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const mongoose = require('mongoose');
const Playbook = require('../models/Playbook');
const PullRequest = require('../models/PullRequest');
const { BLOCK_TYPES, TAG_TYPES } = require('../models/Playbook');
const authMiddleware = require('../middleware/auth');
const { sanitizeBlockHtml, stripHtml } = require('../utils/sanitize');
const { normalizeResource, validateResourceBlocks } = require('../utils/resource');
const { extractText } = require('../services/documentText');
const {
  collectAttachments,
  deleteUnreferencedAttachments,
  destroyAttachment,
  isCloudinaryConfigured,
  uploadBuffer,
} = require('../services/cloudinaryStorage');
const {
  MAX_FILE_SIZE,
  detectSupportedFile,
  truncateText,
} = require('../utils/uploadValidation');

const router = express.Router();

router.use(authMiddleware);

const receiveFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1, fields: 4, fieldSize: 1024 },
}).single('file');

function handleFileUpload(req, res, next) {
  receiveFile(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Files must be 4 MB or smaller.' });
    }
    return res.status(400).json({ error: 'Unable to receive this file.' });
  });
}

function requireCloudinary(req, res, next) {
  if (!isCloudinaryConfigured()) {
    return res.status(503).json({ error: 'File attachments are not configured.' });
  }
  return next();
}

function sanitizeAttachmentName(name) {
  return String(name || 'worksheet')
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, 180);
}

function findBlockById(playbook, blockId) {
  return playbook.blocks.find((block) => block.id === blockId);
}

function serializeAttachment(attachment) {
  if (!attachment?.publicId) return null;
  return {
    name: attachment.name || '',
    url: attachment.url || '',
    mime: attachment.mime || '',
    publicId: attachment.publicId,
    size: Number(attachment.size) || 0,
  };
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeBlockLabel(raw) {
  return stripHtml(raw).slice(0, 60);
}

function sanitizeBlocks(rawBlocks, existingBlocks = []) {
  if (!Array.isArray(rawBlocks)) return [];

  const existingAttachments = new Map(
    existingBlocks
      .filter((block) => block?.id && block.attachment?.publicId)
      .map((block) => [block.id, serializeAttachment(block.attachment)])
  );

  return rawBlocks
    .filter((b) => b && typeof b === 'object')
    .map((b) => {
      const type = BLOCK_TYPES.includes(b.type) ? b.type : 'activity';
      const duration = Number(b.durationMin);
      const id = b.id && String(b.id).trim() ? String(b.id).trim() : crypto.randomUUID();
      const previousAttachment = existingAttachments.get(id);
      const keepsPreviousAttachment =
        previousAttachment &&
        ['activity', 'resource'].includes(type) &&
        (!Object.prototype.hasOwnProperty.call(b, 'attachment') ||
          b.attachment?.publicId === previousAttachment.publicId);
      const block = {
        id,
        ...(typeof b.sourceBlockId === 'string' && b.sourceBlockId.trim()
          ? { sourceBlockId: b.sourceBlockId.trim() }
          : {}),
        type,
        label: sanitizeBlockLabel(b.label),
        content: type === 'resource' ? '' : sanitizeBlockHtml(b.content),
        durationMin: Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : 0,
      };
      if (type === 'resource') block.resource = normalizeResource(b.resource);
      if (keepsPreviousAttachment) block.attachment = previousAttachment;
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
      exists: true,
    };
  }

  return {
    title: orig.title,
    author: { name: authorName },
    canView: false,
    exists: true,
  };
}

function formatPlaybook(doc, forkCount = 0, requesterId = null) {
  const obj = doc.toObject ? doc.toObject() : doc;
  const formatted = {
    ...obj,
    forkCount,
  };

  if (
    requesterId !== null &&
    obj.forkedFrom &&
    typeof obj.forkedFrom === 'object' &&
    obj.forkedFrom.title
  ) {
    formatted.forkedFrom = formatForkedFrom(obj.forkedFrom, requesterId);
  } else if (requesterId !== null && obj.forkedFromTitle) {
    formatted.forkedFrom = {
      title: obj.forkedFromTitle,
      author: { name: obj.forkedFromAuthorName || 'Teacher' },
      canView: false,
      exists: false,
    };
  }

  return formatted;
}

// GET /api/playbooks/attachments/config
router.get('/attachments/config', (req, res) => {
  return res.json({ configured: isCloudinaryConfigured() });
});

// POST /api/playbooks/import-file
router.post('/import-file', handleFileUpload, async (req, res) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: 'Choose a DOCX or PDF file to import.' });
  }

  const detected = detectSupportedFile(file.buffer, file.originalname, ['.docx', '.pdf']);
  if (!detected) {
    return res.status(400).json({ error: 'Only valid DOCX and PDF files are supported.' });
  }

  try {
    const extracted = await extractText(file.buffer, detected.extension);
    const result = truncateText(extracted);
    if (result.text.length < 50) {
      return res.status(400).json({
        error: 'No text found (the file may be scanned). Please paste the text instead.',
      });
    }

    return res.json(result);
  } catch (error) {
    if (error.code === 'EXTRACTION_TIMEOUT') {
      return res.status(504).json({ error: 'Document extraction took too long. Please try a smaller file.' });
    }
    console.error('Import file extraction error:', error.message);
    return res.status(422).json({
      error: 'Could not extract text from this file. Check that it is a valid DOCX or PDF.',
    });
  }
});

// POST /api/playbooks/:id/attachments
router.post('/:id/attachments', requireCloudinary, handleFileUpload, async (req, res) => {
  const { id } = req.params;
  const { blockId, ownContent } = req.body || {};
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: 'Playbook not found.' });
  }
  if (ownContent !== 'true') {
    return res.status(400).json({ error: 'Confirm that this worksheet is your own work.' });
  }
  if (typeof blockId !== 'string' || !blockId.trim()) {
    return res.status(400).json({ error: 'A valid lesson block is required.' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Choose a worksheet file to attach.' });
  }

  const detected = detectSupportedFile(
    req.file.buffer,
    req.file.originalname,
    ['.pdf', '.docx', '.png', '.jpg', '.jpeg', '.webp']
  );
  if (!detected) {
    return res.status(400).json({
      error: 'Only valid PDF, DOCX, PNG, JPG, and WebP files are supported.',
    });
  }

  try {
    const playbook = await Playbook.findById(id);
    if (!playbook) return res.status(404).json({ error: 'Playbook not found.' });
    if (playbook.author.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Only the author can attach a worksheet.' });
    }

    const block = findBlockById(playbook, blockId.trim());
    if (!block) return res.status(404).json({ error: 'Lesson block not found.' });
    if (!['activity', 'resource'].includes(block.type)) {
      return res.status(400).json({
        error: 'Worksheets can only be attached to Activity and Resource blocks.',
      });
    }

    const previousAttachment = serializeAttachment(block.attachment);
    let uploadedAttachment;
    let saved = false;
    try {
      const uploaded = await uploadBuffer(req.file.buffer, {
        mime: detected.mime,
        originalName: sanitizeAttachmentName(req.file.originalname),
      });
      if (!uploaded?.secure_url || !uploaded.public_id) {
        throw new Error('Cloudinary returned incomplete file details.');
      }

      uploadedAttachment = {
        name: sanitizeAttachmentName(req.file.originalname),
        url: uploaded.secure_url,
        mime: detected.mime,
        publicId: uploaded.public_id,
        size: req.file.size,
      };
      block.attachment = uploadedAttachment;
      await playbook.save();
      saved = true;
    } catch (error) {
      if (uploadedAttachment && !saved) {
        try {
          await destroyAttachment(uploadedAttachment);
        } catch (cleanupError) {
          console.error('Failed to clean up an unlinked Cloudinary upload:', cleanupError.message);
        }
      }
      throw error;
    }

    if (previousAttachment) {
      try {
        await deleteUnreferencedAttachments([previousAttachment]);
      } catch (error) {
        console.error('Previous worksheet cleanup error:', error.message);
        return res.status(502).json({
          error: 'Worksheet uploaded, but the previous file could not be removed.',
          saved: true,
          attachment: serializeAttachment(block.attachment),
        });
      }
    }

    return res.status(201).json({
      blockId: block.id,
      attachment: serializeAttachment(block.attachment),
    });
  } catch (error) {
    console.error('Attach worksheet error:', error.message);
    return res.status(500).json({ error: 'Unable to attach this worksheet.' });
  }
});

// DELETE /api/playbooks/:id/attachments/:blockId
router.delete('/:id/attachments/:blockId', async (req, res) => {
  try {
    const { id, blockId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Playbook not found.' });
    }

    const playbook = await Playbook.findById(id);
    if (!playbook) return res.status(404).json({ error: 'Playbook not found.' });
    if (playbook.author.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Only the author can remove a worksheet.' });
    }

    const block = findBlockById(playbook, blockId);
    if (!block) return res.status(404).json({ error: 'Lesson block not found.' });
    const attachment = serializeAttachment(block.attachment);
    if (!attachment) return res.json({ message: 'No worksheet was attached.' });

    block.attachment = undefined;
    await playbook.save();
    try {
      await deleteUnreferencedAttachments([attachment]);
    } catch (error) {
      console.error('Remove worksheet cleanup error:', error.message);
      return res.status(502).json({
        error: 'Worksheet removed from the playbook, but its file could not be deleted.',
        removed: true,
      });
    }

    return res.json({ message: 'Worksheet removed.' });
  } catch (error) {
    console.error('Remove worksheet error:', error.message);
    return res.status(500).json({ error: 'Unable to remove this worksheet.' });
  }
});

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
    const resourceError = validateResourceBlocks(blocks);
    if (resourceError) return res.status(400).json({ error: resourceError });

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
    const formatted = formatPlaybook(playbook, forkCount, req.user.id);

    if (playbook.visibility === 'shared' || ownerId === req.user.id) {
      const [savedVariants, mergedRequests] = await Promise.all([
        PullRequest.find({ playbook: playbook._id, status: 'saved-as-variant' })
          .select('message author createdAt')
          .populate('author', 'name')
          .sort({ createdAt: -1 }),
        PullRequest.find({ playbook: playbook._id, status: 'merged' })
          .select('author')
          .populate('author', 'name'),
      ]);

      formatted.variants = savedVariants.map((request) => ({
        id: request._id.toString(),
        contributorName: request.author?.name || 'Teacher',
        message: request.message,
        createdAt: request.createdAt,
      }));
      formatted.contributors = [
        ...new Set(
          mergedRequests
            .map((request) => request.author?.name)
            .filter(Boolean)
        ),
      ];
    }

    return res.json({ playbook: formatted });
  } catch (err) {
    console.error('Get playbook error:', err.message);
    return res.status(500).json({ error: 'Unable to load playbook.' });
  }
});

// GET /api/playbooks/:id/variants/:prId
router.get('/:id/variants/:prId', async (req, res) => {
  try {
    const { id, prId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(prId)) {
      return res.status(404).json({ error: 'Variant not found.' });
    }

    const original = await Playbook.findById(id).select('title author visibility');
    if (!original) return res.status(404).json({ error: 'Playbook not found.' });

    const ownerId = original.author.toString();
    if (original.visibility === 'private' && ownerId !== req.user.id) {
      return res.status(403).json({ error: 'This playbook is private.' });
    }

    const request = await PullRequest.findOne({
      _id: prId,
      playbook: original._id,
      status: 'saved-as-variant',
    })
      .populate('author', 'name')
      .populate('variant', 'title')
      .populate('fork', 'blocks');

    if (!request) return res.status(404).json({ error: 'Variant not found.' });

    return res.json({
      variant: {
        title: request.variant?.title || original.title,
        originalTitle: original.title,
        contributorName: request.author?.name || 'Teacher',
        proposedBlocksSnapshot: Array.isArray(request.proposedBlocksSnapshot)
          ? request.proposedBlocksSnapshot
          : request.fork?.blocks || [],
      },
    });
  } catch (err) {
    console.error('Get playbook variant error:', err.message);
    return res.status(500).json({ error: 'Unable to load this variant.' });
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

    const resourceError = validateResourceBlocks(blocks);
    if (resourceError) return res.status(400).json({ error: resourceError });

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
      const previousAttachments = collectAttachments(playbook.blocks);
      playbook.blocks = sanitizeBlocks(blocks, playbook.blocks);
      await playbook.save();
      try {
        await deleteUnreferencedAttachments(previousAttachments);
      } catch (error) {
        console.error('Update worksheet cleanup error:', error.message);
        return res.status(502).json({
          error: 'Playbook saved, but a removed worksheet file could not be deleted.',
        });
      }
    } else {
      await playbook.save();
    }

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

// DELETE /api/playbooks/:id
// Keep forks as standalone playbooks and remove requests tied to the deleted playbook.
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: 'Playbook not found.' });
  }

  let session;
  let outcome = { status: 200 };
  let attachmentsToCheck = [];
  try {
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const playbook = await Playbook.findById(id)
        .populate('author', 'name')
        .session(session);
      if (!playbook) {
        outcome = { status: 404, error: 'Playbook not found.' };
        return;
      }

      const ownerId = playbook.author?._id?.toString() || playbook.author?.toString();
      if (ownerId !== req.user.id) {
        outcome = { status: 403, error: 'Only the author can delete this playbook.' };
        return;
      }

      attachmentsToCheck = collectAttachments(playbook.blocks);
      const relatedRequests = await PullRequest.find({
        $or: [
          { playbook: playbook._id },
          { fork: playbook._id },
          { variant: playbook._id },
        ],
      })
        .select('proposedBlocksSnapshot')
        .session(session);
      relatedRequests.forEach((request) => {
        attachmentsToCheck.push(...collectAttachments(request.proposedBlocksSnapshot));
      });

      await Playbook.updateMany(
        { forkedFrom: playbook._id },
        {
          $set: {
            forkedFrom: null,
            forkedFromTitle: playbook.title,
            forkedFromAuthorName: playbook.author?.name || 'Teacher',
          },
        },
        { session }
      );
      await PullRequest.deleteMany(
        {
          $or: [
            { playbook: playbook._id },
            { fork: playbook._id },
            { variant: playbook._id },
          ],
        },
        { session }
      );
      await Playbook.deleteOne({ _id: playbook._id }, { session });
    });

    if (outcome.status !== 200) {
      return res.status(outcome.status).json({ error: outcome.error });
    }

    try {
      await deleteUnreferencedAttachments(attachmentsToCheck);
    } catch (error) {
      console.error('Delete playbook worksheet cleanup error:', error.message);
      return res.status(502).json({
        error: 'Playbook deleted, but an attached worksheet file could not be deleted.',
        deleted: true,
      });
    }

    return res.json({ message: 'Playbook deleted.' });
  } catch (err) {
    console.error('Delete playbook error:', err.message);
    return res.status(500).json({ error: 'Unable to delete playbook.' });
  } finally {
    if (session) await session.endSession();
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

    const original = await Playbook.findById(id).populate('author', 'name');
    if (!original) {
      return res.status(404).json({ error: 'Playbook not found.' });
    }

    const originalOwnerId = original.author?._id?.toString() || original.author?.toString();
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
        sourceBlockId: block.sourceBlockId || block.id,
        type: block.type,
        label: block.label || '',
        content: block.type === 'resource' ? '' : block.content || '',
        durationMin: Number(block.durationMin) || 0,
      };
      if (block.type === 'resource') {
        copy.resource = normalizeResource(block.resource);
      }
      if (block.attachment?.publicId) {
        copy.attachment = serializeAttachment(block.attachment);
      }
      return copy;
    });

    const forked = await Playbook.create({
      title: original.title,
      author: req.user.id,
      forkedFrom: original._id,
      forkedFromTitle: original.title,
      forkedFromAuthorName: original.author?.name || 'Teacher',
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
