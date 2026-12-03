import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../AuthContext';
import DiffView from '../components/DiffView';
import { Button, Card, Pill, useToast } from '../components/ui';

export default function PullRequestReview() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [pullRequest, setPullRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState('');
  const [error, setError] = useState('');

  const loadPullRequest = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/pull-requests/${id}`);
      setPullRequest(res.data.pullRequest);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load this improvement.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadPullRequest();
  }, [loadPullRequest]);

  async function runReview() {
    setReviewLoading(true);
    setError('');
    try {
      const res = await api.post('/agents/review-pr', { pullRequestId: id });
      setPullRequest((current) => ({
        ...current,
        aiSummary: res.data.summary,
      }));
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to review this improvement.');
    } finally {
      setReviewLoading(false);
    }
  }

  async function runAction(action) {
    setActionLoading(action);
    setError('');
    try {
      const res = await api.post(`/pull-requests/${id}/${action}`);
      setPullRequest(res.data.pullRequest);
      if (action === 'merge') {
        showToast('Improvement accepted.', 'success');
      } else if (action === 'variant') {
        showToast('Variant saved.', 'success');
        if (res.data.variantId) navigate(`/playbooks/${res.data.variantId}`);
        return;
      } else {
        showToast('Improvement declined.', 'success');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to complete this action.');
    } finally {
      setActionLoading('');
    }
  }

  if (loading) {
    return (
      <Card className="py-12 flex items-center justify-center">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span className="ml-2 text-[15px] text-[var(--muted)]">Loading improvement...</span>
      </Card>
    );
  }

  if (error && !pullRequest) {
    return (
      <div className="space-y-4">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] min-h-[44px]">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to playbooks
        </Link>
        <Card className="py-10 text-center">
          <p className="text-[15px] text-[var(--error)]">{error}</p>
        </Card>
      </div>
    );
  }

  const original = pullRequest?.playbook;
  const proposed = pullRequest?.fork;
  const originalAuthorId = original?.author?._id || original?.author;
  const contributorId = pullRequest?.author?._id || pullRequest?.author;
  const isOriginalAuthor =
    Boolean(user?.id && originalAuthorId && user.id.toString() === originalAuthorId.toString());
  const isContributor =
    Boolean(user?.id && contributorId && user.id.toString() === contributorId.toString());
  const isOpen = pullRequest?.status === 'open';
  const summary = pullRequest?.aiSummary;

  return (
    <div className="space-y-6">
      <Link
        to={original?._id ? `/playbooks/${original._id}` : '/'}
        className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--text)] min-h-[44px]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to original playbook
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1>Review improvement</h1>
          <p className="text-[15px] text-[var(--muted)]">
            Suggested by {pullRequest.author?.name || 'Teacher'} for {original?.title || 'playbook'}
          </p>
        </div>
        <Pill tone={isOpen ? 'accent' : 'neutral'}>{pullRequest.status}</Pill>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2>AI review</h2>
          <Button variant="secondary" onClick={runReview} loading={reviewLoading}>
            {summary ? 'Review again' : 'Review with AI'}
          </Button>
        </div>
        {summary ? (
          <div className="space-y-3">
            <p className="text-[15px]">{summary.summary}</p>
            {Array.isArray(summary.changes) && summary.changes.length > 0 && (
              <ul className="list-disc pl-5 text-[14px] text-[var(--muted)]">
                {summary.changes.map((change, index) => (
                  <li key={index}>
                    {change.blockId ? `Block ${change.blockId}: ` : ''}
                    {change.change}
                  </li>
                ))}
              </ul>
            )}
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <p><strong>Objectives intact:</strong> {summary.objectivesIntact ? 'Yes' : 'Needs review'}</p>
              <p><strong>Pacing:</strong> {summary.pacingNote || 'No pacing note'}</p>
              <p><strong>Recommendation:</strong> {summary.recommendation}</p>
              <p><strong>Reason:</strong> {summary.reason}</p>
            </div>
            <p className="text-[13px] text-[var(--muted)]">
              AI&apos;s recommendation is only a guide. The final decision is yours.
            </p>
          </div>
        ) : (
          <p className="text-[13px] text-[var(--muted)]">
            AI only drafts a review. It does not change the playbook.
          </p>
        )}
      </Card>

      {error && <p className="text-sm text-[var(--error)]">{error}</p>}

      {isOpen && (isOriginalAuthor || isContributor) && (
        <div className="flex flex-wrap gap-2">
          {isOriginalAuthor && (
            <>
              <Button
                variant="primary"
                loading={actionLoading === 'merge'}
                onClick={() => runAction('merge')}
              >
                Accept improvement
              </Button>
              <Button
                variant="secondary"
                loading={actionLoading === 'variant'}
                onClick={() => runAction('variant')}
              >
                Save as variant
              </Button>
            </>
          )}
          <Button
            variant="text"
            loading={actionLoading === 'decline'}
            onClick={() => runAction('decline')}
          >
            Decline
          </Button>
        </div>
      )}

      <Card className="space-y-2">
        <h2>Contributor message</h2>
        <p className="text-[15px]">{pullRequest.message}</p>
      </Card>

      <DiffView
        originalBlocks={original?.blocks || []}
        proposedBlocks={proposed?.blocks || []}
      />
    </div>
  );
}
