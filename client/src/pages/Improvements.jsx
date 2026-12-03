import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { Button, Card, Pill } from '../components/ui';

const TABS = [
  { scope: 'incoming', label: 'Received' },
  { scope: 'sent', label: 'Sent' },
];

const STATUS_LABELS = {
  open: 'Open',
  merged: 'Merged',
  'saved-as-variant': 'Saved as variant',
  declined: 'Declined',
};

function getStatusTone(status) {
  if (status === 'open') return 'accent';
  if (status === 'merged') return 'success';
  if (status === 'declined') return 'warning';
  return 'neutral';
}

export default function Improvements() {
  const [scope, setScope] = useState('incoming');
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/pull-requests', { params: { scope } });
      setRequests(Array.isArray(response.data?.pullRequests) ? response.data.pullRequests : []);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load improvement requests.');
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1>Improvements</h1>
        <p className="text-[15px] text-[var(--muted)]">
          Review suggestions on your playbooks or revisit ones you sent.
        </p>
      </div>

      <div role="tablist" aria-label="Improvement requests" className="flex gap-2 border-b border-[var(--border)]">
        {TABS.map((tab) => (
          <button
            key={tab.scope}
            id={`improvements-tab-${tab.scope}`}
            type="button"
            role="tab"
            aria-selected={scope === tab.scope}
            aria-controls="improvements-panel"
            onClick={() => setScope(tab.scope)}
            className={`min-h-[44px] px-4 border-b-2 text-sm font-medium cursor-pointer ${
              scope === tab.scope
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section
        id="improvements-panel"
        role="tabpanel"
        aria-labelledby={`improvements-tab-${scope}`}
        className="space-y-3"
      >
        {loading ? (
          <Card className="py-10 text-center text-[15px] text-[var(--muted)]">
            Loading improvement requests...
          </Card>
        ) : error ? (
          <Card className="py-10 text-center space-y-3">
            <p className="text-[15px] text-[var(--error)]">{error}</p>
            <Button variant="secondary" onClick={loadRequests}>Try again</Button>
          </Card>
        ) : requests.length === 0 ? (
          <Card className="py-10 text-center text-[15px] text-[var(--muted)]">
            {scope === 'incoming'
              ? 'You have no received improvement requests.'
              : 'You have not sent any improvement requests.'}
          </Card>
        ) : (
          <ul className="space-y-3">
            {requests.map((request) => (
              <li key={request.id}>
                <Card className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h2>{request.playbookTitle}</h2>
                      <p className="text-[13px] text-[var(--muted)]">
                        By {request.contributorName}
                      </p>
                    </div>
                    <Pill tone={getStatusTone(request.status)}>
                      {STATUS_LABELS[request.status] || request.status}
                    </Pill>
                  </div>
                  <p className="text-[15px]">{request.message}</p>
                  <Link
                    to={`/pull-requests/${request.id}`}
                    className="inline-flex min-h-[44px] items-center"
                  >
                    <Button variant="secondary">Review</Button>
                  </Link>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
