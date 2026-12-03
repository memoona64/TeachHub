const mongoose = require('mongoose');

const BLOCK_TYPES = [
  'objective',
  'hook',
  'activity',
  'focus-reset',
  'thinking-check',
  'resource',
  'classroom-note',
  'custom',
];

const TAG_TYPES = ['attention-support', 'low-resource', 'thinking-first'];

const blockSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
    },
    sourceBlockId: {
      type: String,
      trim: true,
    },
    type: {
      type: String,
      enum: BLOCK_TYPES,
      required: true,
    },
    label: {
      type: String,
      default: '',
      trim: true,
      maxlength: 60,
    },
    content: {
      type: String,
      default: '',
      trim: true,
    },
    durationMin: {
      type: Number,
      default: 0,
      min: 0,
    },
    resource: {
      source: { type: String, default: '' },
      unit: { type: String, default: '' },
      pages: { type: String, default: '' },
      note: { type: String, default: '' },
      link: { type: String, default: '' },
    },
    attachment: {
      name: { type: String, default: '' },
      url: { type: String, default: '' },
      mime: { type: String, default: '' },
      publicId: { type: String, default: '' },
      size: { type: Number, default: 0, min: 0 },
    },
  },
  { _id: false }
);

const playbookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    forkedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Playbook',
      default: null,
    },
    forkedFromTitle: {
      type: String,
      default: '',
      trim: true,
    },
    forkedFromAuthorName: {
      type: String,
      default: '',
      trim: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    gradeLevel: {
      type: String,
      required: true,
      trim: true,
    },
    tags: {
      type: [String],
      enum: TAG_TYPES,
      default: [],
    },
    visibility: {
      type: String,
      enum: ['private', 'shared'],
      default: 'private',
      index: true,
    },
    ownContentConfirmed: {
      type: Boolean,
      default: false,
    },
    blocks: {
      type: [blockSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Playbook', playbookSchema);
module.exports.BLOCK_TYPES = BLOCK_TYPES;
module.exports.TAG_TYPES = TAG_TYPES;
