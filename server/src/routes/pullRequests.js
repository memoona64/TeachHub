const express = require('express');
const mongoose = require('mongoose');
const authMiddleware = require('../middleware/auth');
const Playbook = require('../models/Playbook');
const PullRequest = require('../models/PullRequest');
const { sanitizeBlockHtml } = require('../utils/sanitize');
const { normalizeResource } = require('../utils/resource');

const router = express.Router();
router.use(authMiddleware);

function cloneBlocks(blocks) {
  return (blocks || []).map((block) => {
    const copy = {
      id: block.id || new mongoose.Types.ObjectId().toString(),
      ...(block.sourceBlockId ? { sourceBlockId: block.sourceBlockId } : {}),
      type: block.type,
      label: block.label || '',
      content: block.type === 'resource' ? '' : sanitizeBlockHtml(block.content),
      durationMin: Number(block.durationMin) || 0,
    };
    if (block.type === 'resource') {
      copy.resource = normalizeResource(block.resource);
    }
    if (block.attachment?.publicId) {
      copy.attachment = {
        name: block.attachment.name || '',
        url: block.attachment.url || '',
        mime: block.attachment.mime || '',
        publicId: block.attachment.publicId || '',
        size: Number(block.attachment.size) || 0,
      };
    }
    return copy;
  });
}

async function populatePullRequest(pr) {
  const populated = await PullRequest.findById(pr._id)
    .populate('author', 'name')
    .populate({
      path: 'playbook',
      select: 'title subject gradeLevel tags visibility blocks author forkedFrom',
      populate: { path: 'author', select: 'name' },
    })
    .populate({
      path: 'fork',
      select: 'title subject gradeLevel tags visibility blocks author forkedFrom',
      populate: { path: 'author', select: 'name' },
    });
  if (populated?.fork) {
    populated.fork.blocks = Array.isArray(populated.proposedBlocksSnapshot)
      ? populated.proposedBlocksSnapshot
      : populated.fork.blocks;
  }
  return populated;
}

// GET /api/pull-requests
router.get('/', async (req, res) => {
  try {
    const { playbookId, scope } = req.query;
    if (scope !== undefined) {
      if (!['incoming', 'sent'].includes(scope)) {
        return res.status(400).json({ error: 'Scope must be incoming or sent.' });
      }

      const query =
        scope === 'incoming'
          ? { playbook: { $in: await Playbook.find({ author: req.user.id }).distinct('_id') } }
          : { author: req.user.id };
      const requests = await PullRequest.find(query)
        .select('status message createdAt playbook author')
        .populate('playbook', 'title')
        .populate('author', 'name')
        .sort({ createdAt: -1 })
        .limit(50);

      return res.json({
        pullRequests: requests.map((request) => ({
          id: request._id.toString(),
          status: request.status,
          message: request.message,
          createdAt: request.createdAt,
          playbookTitle: request.playbook?.title || 'Playbook unavailable',
          contributorName: request.author?.name || 'Teacher',
        })),
      });
    }

    const conditions = [
      {
        $or: [
          { author: req.user.id },
          { playbook: { $exists: true } },
        ],
      },
    ];

    if (playbookId && mongoose.Types.ObjectId.isValid(playbookId)) {
      const playbook = await Playbook.findById(playbookId);
      if (!playbook) return res.status(404).json({ error: 'Playbook not found.' });
      const isOwner = playbook.author.toString() === req.user.id;
      const forkIds = await Playbook.find({ forkedFrom: playbookId, author: req.user.id }).distinct('_id');
      if (isOwner) {
        conditions.push({ playbook: playbook._id });
      } else {
        conditions.push({ $or: [{ author: req.user.id }, { fork: { $in: forkIds } }] });
      }
    } else {
      const ownedForkIds = await Playbook.find({ author: req.user.id }).distinct('_id');
      conditions.length = 0;
      conditions.push({
        $or: [
          { author: req.user.id },
          { playbook: { $in: ownedForkIds } },
        ],
      });
    }

    const query = conditions.length === 1 ? conditions[0] : { $and: conditions };
    const prs = await PullRequest.find(query)
      .populate('author', 'name')
      .populate('playbook', 'title author')
      .populate('fork', 'title author')
      .sort({ createdAt: -1 })
      .limit(50);
    return res.json({ pullRequests: prs });
  } catch (err) {
    console.error('List pull requests error:', err.message);
    return res.status(500).json({ error: 'Unable to load improvements.' });
  }
});

// POST /api/pull-requests
router.post('/', async (req, res) => {
  try {
    const { forkId, message } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(forkId)) {
      return res.status(400).json({ error: 'A valid fork is required.' });
    }
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Please describe the improvement.' });
    }
    if (message.trim().length > 2000) {
      return res.status(400).json({ error: 'Improvement message must be 2,000 characters or fewer.' });
    }

    const fork = await Playbook.findById(forkId);
    if (!fork) return res.status(404).json({ error: 'Playbook version not found.' });
    if (fork.author.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Only the author of this version can suggest it.' });
    }
    if (!fork.forkedFrom) {
      return res.status(400).json({ error: 'Only a copied playbook version can suggest an improvement.' });
    }

    const original = await Playbook.findById(fork.forkedFrom);
    if (!original) return res.status(404).json({ error: 'Original playbook not found.' });

    const existing = await PullRequest.findOne({
      playbook: original._id,
      fork: fork._id,
      status: 'open',
    });
    if (existing) return res.status(409).json({ error: 'An open improvement already exists for this version.' });

    const created = await PullRequest.create({
      playbook: original._id,
      fork: fork._id,
      proposedBlocksSnapshot: cloneBlocks(fork.blocks),
      author: req.user.id,
      message: message.trim(),
    });

    return res.status(201).json({ pullRequest: await populatePullRequest(created) });
  } catch (err) {
    console.error('Create pull request error:', err.message);
    return res.status(500).json({ error: 'Unable to suggest this improvement.' });
  }
});

// GET /api/pull-requests/:id
router.get('/:id', async (req, res) => {
  try {
    const pr = await populatePullRequest({ _id: req.params.id });
    if (!pr) return res.status(404).json({ error: 'Improvement not found.' });

    const originalOwnerId = pr.playbook?.author?._id?.toString() || pr.playbook?.author?.toString();
    const forkOwnerId = pr.fork?.author?._id?.toString() || pr.fork?.author?.toString();
    const contributorId = pr.author?._id?.toString() || pr.author?.toString();
    if (req.user.id !== originalOwnerId && req.user.id !== forkOwnerId && req.user.id !== contributorId) {
      return res.status(403).json({ error: 'You cannot view this improvement.' });
    }

    return res.json({ pullRequest: pr });
  } catch (err) {
    console.error('Get pull request error:', err.message);
    return res.status(500).json({ error: 'Unable to load this improvement.' });
  }
});

// POST /api/pull-requests/:id/merge
router.post('/:id/merge', async (req, res) => {
  try {
    const pr = await PullRequest.findById(req.params.id).populate('playbook fork');
    if (!pr) return res.status(404).json({ error: 'Improvement not found.' });
    if (pr.status !== 'open') return res.status(400).json({ error: 'This improvement is no longer open.' });
    if (pr.playbook.author.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Only the original author can accept this improvement.' });
    }

    const proposedBlocks = Array.isArray(pr.proposedBlocksSnapshot)
      ? pr.proposedBlocksSnapshot
      : pr.fork.blocks;
    pr.playbook.blocks = cloneBlocks(proposedBlocks);
    pr.playbook.updatedAt = new Date();
    await pr.playbook.save();
    const mergedAt = new Date();
    const updateResult = await PullRequest.collection.updateOne(
      { _id: pr._id },
      { $set: { status: 'merged', updatedAt: mergedAt } }
    );
    if (updateResult.matchedCount !== 1) {
      return res.status(404).json({ error: 'Improvement not found.' });
    }
    pr.status = 'merged';
    pr.updatedAt = mergedAt;

    return res.json({ pullRequest: await populatePullRequest(pr) });
  } catch (err) {
    console.error('Merge pull request error:', err.message);
    return res.status(500).json({ error: 'Unable to accept this improvement.' });
  }
});

// POST /api/pull-requests/:id/variant
router.post('/:id/variant', async (req, res) => {
  try {
    const pr = await PullRequest.findById(req.params.id).populate('playbook fork');
    if (!pr) return res.status(404).json({ error: 'Improvement not found.' });
    if (pr.status !== 'open') return res.status(400).json({ error: 'This improvement is no longer open.' });
    if (pr.playbook.author.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Only the original author can save this as a variant.' });
    }

    const variant = await Playbook.create({
      title: pr.playbook.title,
      author: pr.playbook.author,
      forkedFrom: pr.playbook._id,
      subject: pr.playbook.subject,
      gradeLevel: pr.playbook.gradeLevel,
      tags: [...(pr.playbook.tags || [])],
      visibility: 'private',
      ownContentConfirmed: pr.playbook.ownContentConfirmed,
      blocks: cloneBlocks(
        Array.isArray(pr.proposedBlocksSnapshot)
          ? pr.proposedBlocksSnapshot
          : pr.fork.blocks
      ),
    });

    pr.status = 'saved-as-variant';
    pr.variant = variant._id;
    await pr.save();

    return res.json({
      pullRequest: await populatePullRequest(pr),
      variantId: variant._id,
    });
  } catch (err) {
    console.error('Save pull request variant error:', err.message);
    return res.status(500).json({ error: 'Unable to save this variant.' });
  }
});

// POST /api/pull-requests/:id/decline
router.post('/:id/decline', async (req, res) => {
  try {
    const pr = await PullRequest.findById(req.params.id).populate('playbook fork');
    if (!pr) return res.status(404).json({ error: 'Improvement not found.' });
    if (pr.status !== 'open') return res.status(400).json({ error: 'This improvement is no longer open.' });
    const isOriginalAuthor = pr.playbook.author.toString() === req.user.id;
    const isContributor = pr.author.toString() === req.user.id;
    if (!isOriginalAuthor && !isContributor) {
      return res.status(403).json({ error: 'Only the original author or contributor can decline this improvement.' });
    }
    pr.status = 'declined';
    await pr.save();
    return res.json({ pullRequest: await populatePullRequest(pr) });
  } catch (err) {
    console.error('Decline pull request error:', err.message);
    return res.status(500).json({ error: 'Unable to decline this improvement.' });
  }
});

module.exports = router;
