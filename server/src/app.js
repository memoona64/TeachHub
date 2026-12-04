const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const connectDB = require('./config/db');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const playbookRoutes = require('./routes/playbooks');
const agentRoutes = require('./routes/agents');
const pullRequestRoutes = require('./routes/pullRequests');

const app = express();
app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      const allowedOrigins = (process.env.CLIENT_URL || '')
        .split(',')
        .map((value) => value.trim().replace(/\/+$/, ''))
        .filter(Boolean);
      if (origin && allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

async function ensureDatabaseConnection(req, res, next) {
  try {
    await connectDB();
    return next();
  } catch {
    console.error('MongoDB connection failed; API request could not be served.');
    return res.status(503).json({ error: 'Database is temporarily unavailable.' });
  }
}

app.use('/api/auth', ensureDatabaseConnection, authRoutes);
app.use('/api/users', ensureDatabaseConnection, userRoutes);
app.use('/api/playbooks', ensureDatabaseConnection, playbookRoutes);
app.use('/api/agents', ensureDatabaseConnection, agentRoutes);
app.use('/api/pull-requests', ensureDatabaseConnection, pullRequestRoutes);

const PORT = process.env.PORT || 5000;

async function start() {
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI is missing; database-backed requests will be unavailable.');
  } else {
    try {
      await connectDB();
    } catch {
      console.error('MongoDB connection failed; verify MONGO_URI and network access.');
      process.exit(1);
    }
  }

  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET is missing; authentication will be unavailable.');
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TeachHub server listening on port ${PORT}`);
  });
}

if (require.main === module && !process.env.VERCEL) {
  start();
}

module.exports = app;
