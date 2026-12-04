const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const LoginAttempt = require('../models/LoginAttempt');
const authMiddleware = require('../middleware/auth');

const router = express.Router();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_IP_LIMIT = 50;
const LOGIN_IP_EMAIL_LIMIT = 10;
const MIN_PASSWORD_LENGTH = 12;

function getLoginAttemptKeys(req, email) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not set in server/.env');
  }

  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const hash = (value) =>
    crypto.createHmac('sha256', secret).update(value).digest('hex');

  return [
    { key: hash(`ip:${ip}`), limit: LOGIN_IP_LIMIT },
    { key: hash(`ip-email:${ip}:${email}`), limit: LOGIN_IP_EMAIL_LIMIT },
  ];
}

async function incrementLoginBucket({ key, limit }, now) {
  const activeWindow = { $gt: ['$expiresAt', now] };
  const currentAttempts = { $ifNull: ['$attempts', 0] };
  const expiresAt = new Date(now.getTime() + LOGIN_WINDOW_MS);
  const update = [
    {
      $set: {
        attempts: {
          $cond: [
            activeWindow,
            {
              $cond: [
                { $gte: [currentAttempts, limit] },
                limit + 1,
                { $add: [currentAttempts, 1] },
              ],
            },
            1,
          ],
        },
        expiresAt: { $cond: [activeWindow, '$expiresAt', expiresAt] },
      },
    },
  ];

  try {
    await LoginAttempt.collection.updateOne({ _id: key }, update, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    await LoginAttempt.collection.updateOne({ _id: key }, update);
  }

  const bucket = await LoginAttempt.collection.findOne({ _id: key });
  if (!bucket) throw new Error('Unable to update login rate limit.');
  return { attempts: bucket.attempts, expiresAt: bucket.expiresAt, limit };
}

function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not set in server/.env');
  }
  return jwt.sign(
    { id: user._id.toString(), email: user.email, name: user.name },
    secret,
    { expiresIn: '7d' }
  );
}

function formatUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    subject: user.subject || '',
    gradeLevel: user.gradeLevel || '',
  };
}

router.post('/register', async (req, res) => {
  try {
    const { name, email, password, subject = '', gradeLevel = '' } = req.body || {};

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof email !== 'string' ||
      !email.trim() ||
      typeof password !== 'string' ||
      !password
    ) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    if (Array.from(password).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      subject: String(subject).trim(),
      gradeLevel: String(gradeLevel).trim(),
    });

    const token = signToken(user);
    return res.status(201).json({ token, user: formatUser(user) });
  } catch (err) {
    console.error('Register error:', err.message);
    return res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const now = new Date();
    const loginBuckets = await Promise.all(
      getLoginAttemptKeys(req, normalizedEmail).map((bucket) =>
        incrementLoginBucket(bucket, now)
      )
    );
    const limitedBuckets = loginBuckets.filter((bucket) => bucket.attempts > bucket.limit);
    if (limitedBuckets.length > 0) {
      const retryAfterSeconds = Math.max(
        ...limitedBuckets.map((bucket) =>
          Math.max(1, Math.ceil((bucket.expiresAt.getTime() - now.getTime()) / 1000))
        )
      );
      res.set('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: 'Too many sign-in attempts. Please wait 15 minutes before trying again.',
      });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user);
    return res.json({ token, user: formatUser(user) });
  } catch (err) {
    console.error('Login error:', err.message);
    return res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash');
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.json({ user: formatUser(user) });
  } catch (err) {
    console.error('Me error:', err.message);
    return res.status(500).json({ error: 'Unable to load profile.' });
  }
});

module.exports = router;
