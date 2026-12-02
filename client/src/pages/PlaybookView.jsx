import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, Copy, Edit3, Loader2 } from 'lucide-react';
import api from '../api';
import { useAuth } from '../AuthContext';
import AgentPanel from '../components/AgentPanel';
import { Button, Card, Pill, useToast } from '../components/ui';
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

  const loadPlaybook = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/playbooks/${id}`);
      setPlaybook(res.data.playbook);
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
              <Pill tone={playbook.visibility === 'shared' ? 'accent' : 'neutral'}>
                {playbook.visibility === 'shared' ? 'Shared' : 'Private'}
              </Pill>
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

          <section aria-label="Lesson blocks" className="space-y-3">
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
                    padding="p-5"
                    className="border-l-4 border-l-[#D1D5DB]"
                  >
                    <div className="flex items-center justify-between gap-3 mb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[var(--muted)] font-medium">
                          {index + 1}.
                        </span>
                        <Pill tone="neutral">{getBlockLabel(block.type, block.label)}</Pill>
                      </div>
                      <span className="text-[13px] text-[var(--muted)]">
                        {block.durationMin || 0} min
                      </span>
                    </div>
                    {sanitizedHtml ? (
                      <div
                        className="rich-content"
                        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
                      />
                    ) : (
                      <p className="text-[15px] text-[var(--muted)]">
                        No content added yet.
                      </p>
                    )}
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
              <div className="pt-2 border-t border-[var(--border)]">
                <Link to={`/playbooks/${playbook._id}/edit`} className="block">
                  <Button variant="primary" className="w-full">
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                    Edit playbook
                  </Button>
                </Link>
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
        </aside>
      </div>
    </div>
  );
}
