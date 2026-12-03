const crypto = require('crypto');
const path = require('path');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const connectDB = require('./config/db');
const User = require('./models/User');
const Playbook = require('./models/Playbook');

const SEED_AUTHOR_EMAIL = 'teachhub-demo@seed.invalid';

const DEMO_PLAYBOOKS = [
  {
    key: 'math-fractions-grade-4',
    title: 'Comparing Fractions with Visual Models',
    subject: 'Mathematics',
    gradeLevel: 'Grade 4',
    tags: ['thinking-first'],
    blocks: [
      { type: 'objective', content: 'Explain how visual models help compare fractions with different denominators.', durationMin: 5 },
      { type: 'hook', content: 'Estimate which of two familiar fractions is larger before drawing a model.', durationMin: 5 },
      { type: 'activity', content: 'Build fraction strips and use them to compare pairs of fractions.', durationMin: 20 },
      { type: 'thinking-check', content: 'Explain why the model supports the comparison.', durationMin: 5 },
    ],
  },
  {
    key: 'math-ratios-grade-7',
    title: 'Ratios in Everyday Contexts',
    subject: 'Mathematics',
    gradeLevel: 'Grade 7',
    tags: ['low-resource'],
    blocks: [
      { type: 'objective', content: 'Represent and interpret ratios using words, tables, and diagrams.', durationMin: 5 },
      { type: 'hook', content: 'Compare two simple mixtures described with classroom-safe quantities.', durationMin: 5 },
      { type: 'activity', content: 'Create ratio tables for several fictional mixtures and explain equivalent ratios.', durationMin: 20 },
    ],
  },
  {
    key: 'math-geometry-grade-9',
    title: 'Reasoning About Triangle Angles',
    subject: 'Mathematics',
    gradeLevel: 'Grade 9',
    tags: ['thinking-first'],
    blocks: [
      { type: 'objective', content: "Use angle relationships to justify the sum of a triangle's interior angles.", durationMin: 5 },
      { type: 'hook', content: 'Sketch a triangle and estimate the total of its interior angles.', durationMin: 5 },
      { type: 'activity', content: 'Cut or rearrange paper angle models, then write a short proof of the relationship.', durationMin: 25 },
    ],
  },
  {
    key: 'science-plants-grade-3',
    title: 'Observing Plant Life Cycles',
    subject: 'Science',
    gradeLevel: 'Grade 3',
    tags: ['attention-support'],
    blocks: [
      { type: 'objective', content: 'Describe common stages in a plant life cycle using observations.', durationMin: 5 },
      { type: 'hook', content: 'Observe a seed, leaf, or classroom plant and share one question.', durationMin: 5 },
      { type: 'activity', content: 'Arrange illustrated life-cycle stages and record evidence for each choice.', durationMin: 20 },
    ],
  },
  {
    key: 'science-energy-grade-8',
    title: 'Tracking Energy Transfers',
    subject: 'Science',
    gradeLevel: 'Grade 8',
    tags: ['thinking-first'],
    blocks: [
      { type: 'objective', content: 'Identify energy transfers in a familiar system and support claims with evidence.', durationMin: 5 },
      { type: 'hook', content: 'Trace what happens to energy when a ball rolls to a stop.', durationMin: 5 },
      { type: 'activity', content: 'Draw and compare energy-transfer diagrams for three everyday systems.', durationMin: 20 },
      { type: 'thinking-check', content: 'Revise one diagram after a partner asks for evidence.', durationMin: 5 },
    ],
  },
  {
    key: 'english-inference-grade-5',
    title: 'Making Inferences from Short Texts',
    subject: 'English Language Arts',
    gradeLevel: 'Grade 5',
    tags: ['thinking-first'],
    blocks: [
      { type: 'objective', content: 'Make an inference and support it with details from a short, teacher-created passage.', durationMin: 5 },
      { type: 'hook', content: 'Infer a setting from a few neutral sensory clues.', durationMin: 5 },
      { type: 'activity', content: 'Annotate a short original passage and connect each inference to textual evidence.', durationMin: 20 },
    ],
  },
  {
    key: 'english-claims-grade-9',
    title: 'Building a Persuasive Claim',
    subject: 'English Language Arts',
    gradeLevel: 'Grade 9',
    tags: ['thinking-first'],
    blocks: [
      { type: 'objective', content: 'Write a focused claim and support it with relevant reasons.', durationMin: 5 },
      { type: 'hook', content: 'Compare two claims about a fictional school policy.', durationMin: 5 },
      { type: 'activity', content: 'Draft a claim, select supporting reasons, and revise for clarity with a peer.', durationMin: 25 },
    ],
  },
  {
    key: 'history-sources-grade-6',
    title: 'Reading Primary Sources Carefully',
    subject: 'History',
    gradeLevel: 'Grade 6',
    tags: ['low-resource'],
    blocks: [
      { type: 'objective', content: 'Distinguish an observation from an inference when examining a source.', durationMin: 5 },
      { type: 'hook', content: 'Study a teacher-created fictional artifact description and list direct observations.', durationMin: 5 },
      { type: 'activity', content: 'Use a source-analysis chart to separate evidence, inference, and questions.', durationMin: 20 },
    ],
  },
  {
    key: 'geography-maps-grade-10',
    title: 'Interpreting Scale on Maps',
    subject: 'Geography',
    gradeLevel: 'Grade 10',
    tags: ['thinking-first'],
    blocks: [
      { type: 'objective', content: 'Use a map scale to estimate real distances and explain the method.', durationMin: 5 },
      { type: 'hook', content: 'Estimate the distance between two points on a simple classroom map.', durationMin: 5 },
      { type: 'activity', content: 'Solve distance problems using different map scales and compare strategies.', durationMin: 25 },
    ],
  },
  {
    key: 'computing-algorithms-grade-8',
    title: 'Writing Clear Step-by-Step Algorithms',
    subject: 'Computer Science',
    gradeLevel: 'Grade 8',
    tags: ['attention-support'],
    blocks: [
      { type: 'objective', content: 'Write and test a sequence of precise instructions for a familiar task.', durationMin: 5 },
      { type: 'hook', content: 'Follow a deliberately incomplete set of directions and note where it fails.', durationMin: 5 },
      { type: 'activity', content: 'Write, exchange, and debug paper-based algorithms with a partner.', durationMin: 20 },
    ],
  },
  {
    key: 'art-color-grade-4',
    title: 'Using Color to Communicate Mood',
    subject: 'Visual Arts',
    gradeLevel: 'Grade 4',
    tags: ['low-resource'],
    blocks: [
      { type: 'objective', content: 'Describe how color choices can influence the mood of an image.', durationMin: 5 },
      { type: 'hook', content: 'Compare two teacher-created color studies and describe their different moods.', durationMin: 5 },
      { type: 'activity', content: 'Create two small abstract studies with contrasting color palettes.', durationMin: 25 },
    ],
  },
  {
    key: 'health-decisions-grade-7',
    title: 'Practicing Everyday Decision-Making',
    subject: 'Health Education',
    gradeLevel: 'Grade 7',
    tags: ['thinking-first'],
    blocks: [
      { type: 'objective', content: 'Use a simple decision process to compare options in a fictional scenario.', durationMin: 5 },
      { type: 'hook', content: 'Identify what information would help with a low-stakes fictional choice.', durationMin: 5 },
      { type: 'activity', content: 'Map options, likely outcomes, and questions before selecting a response.', durationMin: 20 },
    ],
  },
];

function getSeedObjectId(key) {
  const hex = crypto.createHash('sha256').update(key).digest('hex').slice(0, 24);
  return new mongoose.Types.ObjectId(hex);
}

async function ensureSeedAuthor() {
  const existing = await User.findOne({ email: SEED_AUTHOR_EMAIL });
  if (existing) return existing;

  const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
  return User.create({
    name: 'TeachHub Demo Teacher',
    email: SEED_AUTHOR_EMAIL,
    passwordHash,
    subject: '',
    gradeLevel: '',
  });
}

async function seed() {
  await connectDB();
  const author = await ensureSeedAuthor();
  let insertedCount = 0;

  for (const sample of DEMO_PLAYBOOKS) {
    const result = await Playbook.updateOne(
      { _id: getSeedObjectId(`playbook:${sample.key}`) },
      {
        $setOnInsert: {
          title: sample.title,
          author: author._id,
          forkedFrom: null,
          subject: sample.subject,
          gradeLevel: sample.gradeLevel,
          tags: sample.tags,
          visibility: 'shared',
          ownContentConfirmed: true,
          blocks: sample.blocks.map((block) => ({
            ...block,
            id: crypto.randomUUID(),
          })),
        },
      },
      { upsert: true }
    );
    insertedCount += result.upsertedCount || 0;
  }

  console.log(
    `Ensured ${DEMO_PLAYBOOKS.length} shared demo playbooks (${insertedCount} created, ${DEMO_PLAYBOOKS.length - insertedCount} already present).`
  );
}

seed()
  .catch((error) => {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
