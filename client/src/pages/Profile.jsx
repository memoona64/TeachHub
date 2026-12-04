import { useCallback, useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../AuthContext';
import ActivityGraph from '../components/ActivityGraph';
import { Button, Card } from '../components/ui';

const EMPTY_STATS = {
  playbooks: 0,
  forks: 0,
  improvementsSent: 0,
  improvementsAccepted: 0,
};

const STAT_LABELS = [
  ['playbooks', 'Playbooks'],
  ['forks', 'Forks'],
  ['improvementsSent', 'Improvements sent'],
  ['improvementsAccepted', 'Improvements accepted'],
];

export default function Profile() {
  const { user } = useAuth();
  const [activity, setActivity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/users/me/activity');
      setActivity(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load your profile activity.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1>Profile</h1>
        <p className="text-lg font-semibold text-[var(--text)]">
          {user?.name || 'Teacher'}
        </p>
        <p className="text-[15px] text-[var(--muted)]">{user?.email}</p>
      </header>

      {loading ? (
        <Card className="py-10 text-center text-[15px] text-[var(--muted)]">
          Loading your activity...
        </Card>
      ) : error ? (
        <Card className="py-10 text-center space-y-3">
          <p className="text-[15px] text-[var(--error)]">{error}</p>
          <Button variant="secondary" onClick={loadActivity}>Try again</Button>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {STAT_LABELS.map(([key, label]) => (
              <Card key={key} padding="p-4" className="space-y-1">
                <p className="text-[13px] leading-snug text-[var(--muted)]">{label}</p>
                <p className="text-xl font-semibold text-[var(--text)]">
                  {activity?.stats?.[key] ?? EMPTY_STATS[key]}
                </p>
              </Card>
            ))}
          </div>

          <ActivityGraph
            total={activity?.total || 0}
            days={Array.isArray(activity?.days) ? activity.days : []}
          />

          {activity?.total === 0 && (
            <p className="text-[15px] text-[var(--muted)]">No activity yet.</p>
          )}
        </>
      )}
    </div>
  );
}
