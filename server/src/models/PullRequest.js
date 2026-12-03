const mongoose = require('mongoose');
const Playbook = require('./Playbook');
const blockSchema = Playbook.schema.path('blocks').schema;

const pullRequestSchema = new mongoose.Schema(
  {
    playbook: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Playbook',
      required: true,
      index: true,
    },
    fork: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Playbook',
      required: true,
      index: true,
    },
    variant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Playbook',
      default: null,
    },
    proposedBlocksSnapshot: {
      type: [blockSchema],
      default: undefined,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    status: {
      type: String,
      enum: ['open', 'merged', 'saved-as-variant', 'declined'],
      default: 'open',
      index: true,
    },
    aiSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

module.exports = mongoose.model('PullRequest', pullRequestSchema);
