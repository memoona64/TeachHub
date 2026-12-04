const express = require('express');
const mongoose = require('mongoose');
const Playbook = require('../models/Playbook');
const PullRequest = require('../models/PullRequest');
const authMiddleware = require('../middleware/auth');

const router = express.Router();
const DAY_MS = 24 * 60 * 60 * 1000;

function dailyActivityPipeline(match, dateField, dateRange) {
  return [
    { $match: { ...match, [dateField]: dateRange } },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: `$${dateField}`,
            timezone: 'UTC',
          },
        },
        count: { $sum: 1 },
      },
    },
  ];
}

function countFor(rows, key) {
  return rows.find((row) => row._id === key)?.count || 0;
}

router.get('/me/activity', authMiddleware, async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user.id);
    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const dateRange = {
      $gte: new Date(todayUtc - 364 * DAY_MS),
      $lt: new Date(todayUtc + DAY_MS),
    };

    const [playbookResults, pullRequestResults] = await Promise.all([
      Playbook.aggregate([
        { $match: { author: userId } },
        {
          $facet: {
            stats: [
              {
                $group: {
                  _id: {
                    $cond: [
                      { $eq: [{ $ifNull: ['$forkedFrom', null] }, null] },
                      'playbooks',
                      'forks',
                    ],
                  },
                  count: { $sum: 1 },
                },
              },
            ],
            playbooks: dailyActivityPipeline({ forkedFrom: null }, 'createdAt', dateRange),
            forks: dailyActivityPipeline(
              { forkedFrom: { $ne: null } },
              'createdAt',
              dateRange
            ),
          },
        },
      ]),
      PullRequest.aggregate([
        { $match: { author: userId } },
        {
          $facet: {
            stats: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
            sent: dailyActivityPipeline({}, 'createdAt', dateRange),
            accepted: dailyActivityPipeline({ status: 'merged' }, 'updatedAt', dateRange),
          },
        },
      ]),
    ]);

    const playbookActivity = playbookResults[0] || {};
    const pullRequestActivity = pullRequestResults[0] || {};
    const activityByDate = new Map();

    for (const activity of [
      ...(playbookActivity.playbooks || []),
      ...(playbookActivity.forks || []),
      ...(pullRequestActivity.sent || []),
      ...(pullRequestActivity.accepted || []),
    ]) {
      activityByDate.set(
        activity._id,
        (activityByDate.get(activity._id) || 0) + activity.count
      );
    }

    const days = Array.from(activityByDate, ([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const total = days.reduce((sum, day) => sum + day.count, 0);
    const pullRequestStats = pullRequestActivity.stats || [];

    return res.json({
      total,
      days,
      stats: {
        playbooks: countFor(playbookActivity.stats || [], 'playbooks'),
        forks: countFor(playbookActivity.stats || [], 'forks'),
        improvementsSent: pullRequestStats.reduce((sum, row) => sum + row.count, 0),
        improvementsAccepted: countFor(pullRequestStats, 'merged'),
      },
    });
  } catch (err) {
    console.error('User activity error:', err.message);
    return res.status(500).json({ error: 'Unable to load your contribution activity.' });
  }
});

module.exports = router;
