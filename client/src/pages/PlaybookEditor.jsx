import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import api from '../api';
import { useAuth } from '../AuthContext';
import BlockEditor from '../components/BlockEditor';
import { Button, Card, Input, Pill, useToast } from '../components/ui';
import {
  TAG_OPTIONS,
  getResourceBlocksValidationError,
  getTotalDurationMin,
} from '../constants/playbooks';
import { uploadQueuedWorksheetFiles } from '../utils/worksheetAttachments';

export default function PlaybookEditor() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(isEditing);
  const [loadError, setLoadError] = useState('');
  const [attachmentConfig, setAttachmentConfig] = useState({
    loading: true,
    configured: false,
    error: '',
  });
  const [saveError, setSaveError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedPlaybookId, setSavedPlaybookId] = useState(null);
  const [queuedAttachments, setQueuedAttachments] = useState({});
  const [attachmentErrors, setAttachmentErrors] = useState({});

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(user?.subject || '');
  const [gradeLevel, setGradeLevel] = useState(user?.gradeLevel || '');
  const [visibility, setVisibility] = useState('private');
  const [tags, setTags] = useState([]);
  const [ownContentConfirmed, setOwnContentConfirmed] = useState(false);
  const [blocks, setBlocks] = useState([]);

  const [saveStatus, setSaveStatus] = useState(isEditing ? 'Saved' : 'Draft');
  const hasEditedRef = useRef(false);

  useEffect(() => {
    let active = true;
    api.get('/playbooks/attachments/config')
      .then((response) => {
        if (active) {
          setAttachmentConfig({
            loading: false,
            configured: Boolean(response.data?.configured),
            error: '',
          });
        }
      })
      .catch(() => {
        if (active) {
          setAttachmentConfig({
            loading: false,
            configured: false,
            error: 'Unable to check file attachment settings. Reload to try again.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isEditing) return;

    let active = true;
    async function loadPlaybook() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await api.get(`/playbooks/${id}`);
        const pb = res.data.playbook;
        const ownerId = pb.author?._id || pb.author;
        if (user?.id && ownerId && ownerId.toString() !== user.id.toString()) {
          if (active) setLoadError('Only the author can edit this playbook.');
          return;
        }
        if (active) {
          setTitle(pb.title || '');
          setSubject(pb.subject || '');
          setGradeLevel(pb.gradeLevel || '');
          setVisibility(pb.visibility === 'shared' ? 'shared' : 'private');
          setTags(Array.isArray(pb.tags) ? pb.tags : []);
          setOwnContentConfirmed(Boolean(pb.ownContentConfirmed));
          setBlocks(Array.isArray(pb.blocks) ? pb.blocks : []);
          setSaveStatus('Saved');
          hasEditedRef.current = false;
        }
      } catch (err) {
        if (active) {
          setLoadError(err.response?.data?.error || 'Unable to load playbook.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadPlaybook();
    return () => {
      active = false;
    };
  }, [id, isEditing, user?.id]);

  const markDirty = useCallback(() => {
    hasEditedRef.current = true;
    setSaveStatus('Draft');
  }, []);

  function handleBlocksChange(nextBlocks) {
    const eligibleBlockIds = new Set(
      nextBlocks
        .filter((block) => ['activity', 'resource'].includes(block.type))
        .map((block) => block.id)
    );
    setQueuedAttachments((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([blockId]) => eligibleBlockIds.has(blockId))
      )
    );
    setAttachmentErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([blockId]) => eligibleBlockIds.has(blockId))
      )
    );
    markDirty();
    setBlocks(nextBlocks);
  }

  async function uploadPendingAttachments(playbookId) {
    const eligibleBlockIds = new Set(
      blocks
        .filter((block) => ['activity', 'resource'].includes(block.type))
        .map((block) => block.id)
    );
    const pending = Object.fromEntries(
      Object.entries(queuedAttachments).filter(([blockId]) =>
        eligibleBlockIds.has(blockId)
      )
    );
    const { uploaded, failed } = await uploadQueuedWorksheetFiles(
      playbookId,
      pending,
      attachmentConfig
    );
    if (uploaded.length > 0) {
      const uploadedIds = new Set(uploaded.map((item) => item.blockId));
      setBlocks((current) =>
        current.map((block) => {
          const uploadedAttachment = uploaded.find((item) => item.blockId === block.id);
          return uploadedAttachment
            ? { ...block, attachment: uploadedAttachment.attachment }
            : block;
        })
      );
      setQueuedAttachments((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([blockId]) => !uploadedIds.has(blockId))
        )
      );
    }

    setAttachmentErrors(
      Object.fromEntries(failed.map(({ blockId, error }) => [blockId, error]))
    );
    return failed.length === 0;
  }

  const buildPayload = useCallback(
    () => ({
      title: title.trim(),
      subject: subject.trim(),
      gradeLevel: gradeLevel.trim(),
      visibility,
      tags,
      ownContentConfirmed,
      blocks,
    }),
    [title, subject, gradeLevel, visibility, tags, ownContentConfirmed, blocks]
  );

  // Autosave when editing an existing playbook
  useEffect(() => {
    if (!isEditing || loading || loadError || !hasEditedRef.current) return;
    if (!title.trim() || !subject.trim() || !gradeLevel.trim()) return;
    const resourceError = getResourceBlocksValidationError(blocks);
    if (resourceError) {
      setSaveStatus('Draft');
      setSaveError(resourceError);
      return;
    }

    const timer = setTimeout(async () => {
      setSaveStatus('Saving...');
      try {
        await api.put(`/playbooks/${id}`, buildPayload());
        hasEditedRef.current = false;
        setSaveStatus('Saved');
        setSaveError('');
      } catch (err) {
        setSaveStatus('Draft');
        setSaveError(err.response?.data?.error || 'Unable to save playbook.');
      }
    }, 1200);

    return () => clearTimeout(timer);
  }, [isEditing, id, loading, loadError, title, subject, gradeLevel, blocks, buildPayload]);

  function toggleTag(value) {
    markDirty();
    setTags((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaveError('');

    if (!title.trim() || !subject.trim() || !gradeLevel.trim()) {
      setSaveError('Title, subject, and grade level are required.');
      return;
    }
    const resourceError = getResourceBlocksValidationError(blocks);
    if (resourceError) {
      setSaveError(resourceError);
      return;
    }

    setSubmitting(true);
    setSaveStatus('Saving...');
    try {
      let playbookId = id || savedPlaybookId;
      if (playbookId) {
        await api.put(`/playbooks/${playbookId}`, buildPayload());
        hasEditedRef.current = false;
      } else {
        const res = await api.post('/playbooks', buildPayload());
        playbookId = res.data.playbook?._id;
        if (playbookId) setSavedPlaybookId(playbookId);
      }
      hasEditedRef.current = false;

      if (!playbookId && Object.keys(queuedAttachments).length > 0) {
        setSaveStatus('Saved');
        setSaveError('Playbook was saved, but worksheet uploads could not start because its ID was missing.');
        return;
      }

      if (playbookId && !(await uploadPendingAttachments(playbookId))) {
        setSaveStatus('Saved');
        setSaveError('Playbook was saved, but one or more worksheet uploads failed. Review the per-file errors and save again to retry.');
        return;
      }

      setSaveStatus('Saved');
      showToast(isEditing || savedPlaybookId ? 'Playbook saved.' : 'Playbook created.', 'success');
      navigate(playbookId ? `/playbooks/${playbookId}` : '/my-playbooks');
    } catch (err) {
      setSaveStatus('Draft');
      setSaveError(err.response?.data?.error || 'Unable to save playbook.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <Card className="py-12 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-[15px] text-[var(--muted)]">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Loading editor...</span>
        </div>
      </Card>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <Link
          to="/my-playbooks"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--text)] min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to My playbooks
        </Link>
        <Card className="py-10 text-center space-y-4">
          <p className="text-[15px] text-[var(--error)]">{loadError}</p>
          <Link to="/" className="inline-block">
            <Button variant="secondary">Return to Browse</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const totalDuration = getTotalDurationMin(blocks);
  const persistedPlaybookId = id || savedPlaybookId;
  const hasSavedPlaybook = Boolean(persistedPlaybookId);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={hasSavedPlaybook ? `/playbooks/${persistedPlaybookId}` : '/my-playbooks'}
          className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--text)] min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {hasSavedPlaybook ? 'Back to playbook' : 'Back to My playbooks'}
        </Link>

        <div className="flex items-center gap-2">
          <Pill tone={visibility === 'shared' ? 'accent' : 'neutral'}>
            {visibility === 'shared' ? 'Shared' : 'Private'}
          </Pill>
          <Pill tone={saveStatus === 'Saved' ? 'success' : 'neutral'}>
            {saveStatus}
          </Pill>
        </div>
      </div>

      <div className="space-y-1">
        <h1>{hasSavedPlaybook ? 'Edit playbook' : 'New playbook'}</h1>
        <p className="text-[15px] text-[var(--muted)]">
          Total duration: {totalDuration} min
        </p>
      </div>

      <Card className="space-y-5">
        <Input
          label="Title"
          required
          placeholder="e.g. Introduction to Equivalent Fractions"
          value={title}
          onChange={(e) => {
            markDirty();
            setTitle(e.target.value);
          }}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Subject"
            required
            placeholder="e.g. English, Physics, Web development"
            value={subject}
            onChange={(e) => {
              markDirty();
              setSubject(e.target.value);
            }}
          />
          <Input
            label="Grade level"
            required
            placeholder="e.g. Class 6, Grade 10, University year 1, Adults"
            value={gradeLevel}
            onChange={(e) => {
              markDirty();
              setGradeLevel(e.target.value);
            }}
          />
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-medium text-[var(--text)]">Visibility</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                markDirty();
                setVisibility('private');
              }}
              className={`min-h-[44px] px-4 py-2.5 text-left rounded-[8px] border transition-colors cursor-pointer ${
                visibility === 'private'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)]'
              }`}
            >
              <div className="text-sm font-medium text-[var(--text)]">Private</div>
              <div className="text-[13px] text-[var(--muted)]">
                Only visible to you.
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                markDirty();
                setVisibility('shared');
              }}
              className={`min-h-[44px] px-4 py-2.5 text-left rounded-[8px] border transition-colors cursor-pointer ${
                visibility === 'shared'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)]'
              }`}
            >
              <div className="text-sm font-medium text-[var(--text)]">Shared</div>
              <div className="text-[13px] text-[var(--muted)]">
                Visible to other teachers on TeachHub.
              </div>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-medium text-[var(--text)]">Tags</span>
          <div className="flex flex-wrap gap-2">
            {TAG_OPTIONS.map((opt) => {
              const selected = tags.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleTag(opt.value)}
                  className={`min-h-[44px] px-3.5 py-2 text-sm font-medium rounded-[8px] border transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={ownContentConfirmed}
            onChange={(e) => {
              markDirty();
              setOwnContentConfirmed(e.target.checked);
            }}
            className="w-4 h-4 accent-[var(--accent)]"
          />
          <span className="text-sm text-[var(--text)]">This plan is my own.</span>
        </label>
      </Card>

      <BlockEditor
        blocks={blocks}
        playbookId={id || savedPlaybookId}
        attachmentConfig={attachmentConfig}
        queuedAttachments={queuedAttachments}
        attachmentErrors={attachmentErrors}
        onQueueAttachment={(blockId, file) => {
          setQueuedAttachments((current) => ({ ...current, [blockId]: file }));
          setAttachmentErrors((current) => {
            const next = { ...current };
            delete next[blockId];
            return next;
          });
        }}
        onRemoveQueuedAttachment={(blockId) => {
          setQueuedAttachments((current) => {
            const next = { ...current };
            delete next[blockId];
            return next;
          });
          setAttachmentErrors((current) => {
            const next = { ...current };
            delete next[blockId];
            return next;
          });
        }}
        onChange={handleBlocksChange}
      />

      {saveError && (
        <div
          role="alert"
          className="px-4 py-3 text-sm text-[var(--error)] bg-[var(--error-bg)] border border-[var(--error-border)] rounded-[8px]"
        >
          {saveError}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-2">
        <Link to={hasSavedPlaybook ? `/playbooks/${persistedPlaybookId}` : '/my-playbooks'}>
          <Button variant="secondary">Cancel</Button>
        </Link>
        <Button type="submit" variant="primary" loading={submitting}>
          Save playbook
        </Button>
      </div>
    </form>
  );
}
