import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, Copy, Edit3, Loader2, Trash2 } from 'lucide-react';
import api from '../api';
import { useAuth } from '../AuthContext';
import AgentPanel from '../components/AgentPanel';
import { Button, Card, Modal, Pill, useToast } from '../components/ui';
import ResourceBlock from '../components/blocks/ResourceBlock';
import WorksheetAttachment from '../components/WorksheetAttachment';
import {
  getBlockLabel,
  getTagLabel,
  getTotalDurationMin,
  sanitizeBlockHtmlForView,
} from '../constants/playbooks';

export default function PlaybookView() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [playbook, setPlaybook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [forking, setForking] = useState(false);
  const [suggestionMessage, setSuggestionMessage] = useState('');
  const [suggesting, setSuggesting] = useState(false);
  const [suggestionError, setSuggestionError] = useState('');
  const [pullRequests, setPullRequests] = useState([]);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const loadPlaybook = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/playbooks/${id}`);
      setPlaybook(res.data.playbook);
      const prRes = await api.get('/pull-requests', { params: { playbookId: id } });
      setPullRequests(Array.isArray(prRes.data?.pullRequests) ? prRes.data.pullRequests : []);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load this playbook.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadPlaybook();
  }, [loadPlaybook]);

  async function handleFork() {
    if (!playbook?._id || forking) return;
    setForking(true);
    try {
      const res = await api.post(`/playbooks/${playbook._id}/fork`);
      const newId = res.data?.playbook?._id;
      showToast('Created your private version.', 'success');
      if (newId) {
        navigate(`/playbooks/${newId}`);
      }
    } catch (err) {
      showToast(
        err.response?.data?.error || 'Unable to create your version of this playbook.',
        'error'
      );
    } finally {
      setForking(false);
    }
  }

  async function handleSuggestImprovement() {
    if (!suggestionMessage.trim() || suggesting) return;
    setSuggesting(true);
    setSuggestionError('');
    try {
      const res = await api.post('/pull-requests', {
        forkId: playbook._id,
        message: suggestionMessage.trim(),
      });
      const prId = res.data?.pullRequest?._id;
      showToast('Improvement suggested.', 'success');
      if (prId) navigate(`/pull-requests/${prId}`);
    } catch (err) {
      setSuggestionError(err.response?.data?.error || 'Unable to suggest this improvement.');
    } finally {
      setSuggesting(false);
    }
  }

  function closeDeleteDialog() {
    if (deleting) return;
    setDeleteDialogOpen(false);
    setDeleteError('');
  }

  async function handleDeletePlaybook() {
    if (!playbook?._id || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/playbooks/${playbook._id}`);
      showToast('Playbook deleted.', 'success');
      navigate('/my-playbooks', { replace: true });
    } catch (err) {
      if (err.response?.data?.deleted) {
        showToast(err.response.data.error, 'error');
        navigate('/my-playbooks', { replace: true });
        return;
      }
      setDeleteError(err.response?.data?.error || 'Unable to delete this playbook.');
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <Card className="py-12 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-[15px] text-[var(--muted)]">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Loading playbook...</span>
        </div>
      </Card>
    );
  }

  if (error || !playbook) {
    return (
      <div className="space-y-4">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--text)] min-h-[44px]">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to playbooks
        </Link>
        <Card className="py-10 text-center space-y-4">
          <p className="text-[15px] text-[var(--error)]">{error || 'Playbook not found.'}</p>
          <Link to="/" className="inline-block">
            <Button variant="secondary">Return to Browse</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const authorId = playbook.author?._id || playbook.author;
  const isOwner = Boolean(user?.id && authorId && authorId.toString() === user.id.toString());
  const totalDuration = getTotalDurationMin(playbook.blocks);

  return (
    <div className="space-y-6">
      <div>
        <Link
          to={isOwner ? '/my-playbooks' : '/'}
          className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--text)] min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {isOwner ? 'Back to My playbooks' : 'Back to Browse'}
        </Link>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-start gap-6">
        <div className="flex-1 min-w-0 space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm text-[var(--muted)]">
                {playbook.subject} · {playbook.gradeLevel}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {isOwner && (playbook.forkedFrom?.title || playbook.forkedFromTitle) && (
                  <Pill tone="neutral">Your version</Pill>
                )}
                <Pill tone={playbook.visibility === 'shared' ? 'accent' : 'neutral'}>
                  {playbook.visibility === 'shared' ? 'Shared' : 'Private'}
                </Pill>
              </div>
            </div>

            <h1>{playbook.title}</h1>

            <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--muted)]">
              <span>By {playbook.author?.name || 'Teacher'}</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-4 h-4" aria-hidden="true" />
                {totalDuration} min total
              </span>
            </div>

            {playbook.forkedFrom?.title && (
              <p className="text-sm text-[var(--muted)]">
                Forked from{' '}
                {playbook.forkedFrom.canView && playbook.forkedFrom._id ? (
                  <Link
                    to={`/playbooks/${playbook.forkedFrom._id}`}
                    className="font-medium text-[var(--accent)] hover:underline"
                  >
                    {playbook.forkedFrom.title}
                  </Link>
                ) : (
                  <span className="font-medium text-[var(--text)]">
                    {playbook.forkedFrom.title}
                  </span>
                )}{' '}
                by {playbook.forkedFrom.author?.name || 'Teacher'}
              </p>
            )}

            {playbook.tags?.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {playbook.tags.map((item) => (
                  <Pill key={item} tone="neutral">
                    {getTagLabel(item)}
                  </Pill>
                ))}
              </div>
            )}
          </Card>

          <section aria-label="Lesson blocks" className="space-y-4">
            {playbook.blocks?.length === 0 ? (
              <Card className="py-10 text-center space-y-4">
                <p className="text-[15px] text-[var(--muted)]">
                  This playbook has no lesson blocks yet.
                </p>
                {isOwner && (
                  <Link to={`/playbooks/${playbook._id}/edit`} className="inline-block">
                    <Button variant="secondary">Add blocks</Button>
                  </Link>
                )}
              </Card>
            ) : (
              playbook.blocks.map((block, index) => {
                const sanitizedHtml = sanitizeBlockHtmlForView(block.content);
                return (
                  <Card
                    key={block.id || index}
                    padding="p-6"
                    className="border-l-4 border-l-[var(--border-strong)]"
                  >
                    <div className="flex items-center justify-between gap-3 mb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[var(--muted)] font-medium">
                          {index + 1}.
                        </span>
                        <Pill tone="neutral">{getBlockLabel(block.type, block.label)}</Pill>
                      </div>
                      <span className="text-right text-[13px] text-[var(--muted)]">
                        {block.durationMin || 0} min
                      </span>
                    </div>
                    {block.type === 'resource' ? (
                      <ResourceBlock resource={block.resource} label={block.label} />
                    ) : sanitizedHtml ? (
                      <div
                        className="rich-content"
                        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
                      />
                    ) : (
                      <p className="text-[15px] text-[var(--muted)]">
                        No content added yet.
                      </p>
                    )}
                    <WorksheetAttachment attachment={block.attachment} />
                  </Card>
                );
              })
            )}
          </section>
        </div>

        <aside className="w-full lg:w-96 shrink-0 space-y-4">
          <Card className="space-y-4">
            <h2>Playbook details</h2>
            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Author</dt>
                <dd className="font-medium text-right">{playbook.author?.name || 'Teacher'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Subject</dt>
                <dd className="font-medium text-right">{playbook.subject}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Grade</dt>
                <dd className="font-medium text-right">{playbook.gradeLevel}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Duration</dt>
                <dd className="font-medium text-right">{totalDuration} min</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Visibility</dt>
                <dd className="font-medium text-right">
                  {playbook.visibility === 'shared' ? 'Shared' : 'Private'}
                </dd>
              </div>
            </dl>

            {isOwner ? (
              <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                <Link to={`/playbooks/${playbook._id}/edit`} className="block">
                  <Button variant="primary" className="w-full">
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                    Edit playbook
                  </Button>
                </Link>
                <Button
                  variant="danger"
                  className="w-full"
                  onClick={() => {
                    setDeleteError('');
                    setDeleteDialogOpen(true);
                  }}
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  Delete playbook
                </Button>
              </div>
            ) : (
              playbook.visibility === 'shared' && (
                <div className="pt-2 border-t border-[var(--border)]">
                  <Button
                    variant="primary"
                    loading={forking}
                    onClick={handleFork}
                    className="w-full"
                  >
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    Make my version
                  </Button>
                </div>
              )
            )}
          </Card>

          {playbook.contributors?.length > 0 && (
            <p className="text-[13px] text-[var(--muted)]">
              Improved with help from {playbook.contributors.join(', ')}
            </p>
          )}

          {playbook.variants?.length > 0 && (
            <Card className="space-y-3">
              <h2>Variants</h2>
              <ul className="space-y-3">
                {playbook.variants.map((variant) => (
                  <li key={variant.id} className="space-y-2 border-t border-[var(--border)] pt-3 first:border-0 first:pt-0">
                    <p className="text-sm font-medium">
                      Variant by {variant.contributorName}
                    </p>
                    <p className="text-[13px] text-[var(--muted)]">{variant.message}</p>
                    <Link
                      to={`/playbooks/${playbook._id}/variants/${variant.id}`}
                      className="inline-flex min-h-[44px] items-center text-sm font-medium text-[var(--accent)] hover:underline"
                    >
                      View
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {isOwner ? (
            <AgentPanel playbook={playbook} onPlaybookUpdated={setPlaybook} />
          ) : (
            playbook.visibility === 'shared' && (
              <Card className="space-y-2">
                <h2>Adapt with AI</h2>
                <p className="text-[13px] text-[var(--muted)]">
                  Click Make my version to create your own private copy and adapt this lesson with AI.
                </p>
              </Card>
            )
          )}

          {isOwner &&
            playbook.forkedFrom?.title &&
            playbook.forkedFrom.exists !== false && (
            <Card className="space-y-3">
              <h2>Suggest an improvement</h2>
              <p className="text-[13px] text-[var(--muted)]">
                Send this adapted version to the original author for review.
              </p>
              <p className="text-[13px] text-[var(--muted)]">
                If accepted or saved as a variant, your name will be shown on the original playbook.
              </p>
              <textarea
                rows={3}
                maxLength={2000}
                value={suggestionMessage}
                onChange={(event) => setSuggestionMessage(event.target.value)}
                placeholder="What improvement does this version make?"
                className="w-full px-3 py-2 text-sm bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[8px] placeholder:text-[var(--muted)] resize-y"
              />
              {suggestionError && (
                <p className="text-sm text-[var(--error)]">{suggestionError}</p>
              )}
              <Button
                variant="secondary"
                className="w-full"
                loading={suggesting}
                onClick={handleSuggestImprovement}
                disabled={!suggestionMessage.trim()}
              >
                Suggest an improvement
              </Button>
            </Card>
          )}

          {isOwner && pullRequests.length > 0 && (
            <Card className="space-y-3">
              <h2>Suggested improvements</h2>
              <div className="space-y-2">
                {pullRequests.map((pr) => (
                  <Link
                    key={pr._id}
                    to={`/pull-requests/${pr._id}`}
                    className="block p-3 rounded-[8px] border border-[var(--border)] hover:border-[var(--accent)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">
                        {pr.author?.name || 'Teacher'}
                      </span>
                      <Pill tone="neutral">{pr.status}</Pill>
                    </div>
                    <p className="mt-1 text-[13px] text-[var(--muted)] line-clamp-2">
                      {pr.message}
                    </p>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </aside>
      </div>

      <Modal
        open={deleteDialogOpen}
        onClose={closeDeleteDialog}
        title="Delete playbook?"
        footer={
          <>
            <Button variant="secondary" onClick={closeDeleteDialog} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDeletePlaybook} loading={deleting}>
              Delete playbook
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[15px]">
            Delete "{playbook.title}"? This cannot be undone.
          </p>
          <p className="text-sm text-[var(--muted)]">
            Existing forks will remain available and show this playbook title as plain text. Related improvement requests will be deleted.
          </p>
          {deleteError && (
            <p role="alert" className="text-sm text-[var(--error)]">
              {deleteError}
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
