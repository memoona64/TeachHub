import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Edit3, Loader2, Trash2 } from 'lucide-react';
import api from '../api';
import { RichTextBlockEditor } from '../components/BlockEditor';
import { Button, Card, Input, Pill, useToast } from '../components/ui';
import {
  BLOCK_TYPE_OPTIONS,
  getBlockLabel,
  getTotalDurationMin,
  normalizeBlockContentToHtml,
  sanitizeBlockHtmlForView,
} from '../constants/playbooks';

const MAX_PLAN_CHARS = 8000;

const STEPS = [
  { number: 1, label: 'Add your plan' },
  { number: 2, label: 'Review blocks' },
  { number: 3, label: 'Save' },
];

export default function ImportPlan() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [step, setStep] = useState(1);

  // Step 1 fields
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [ownContentConfirmed, setOwnContentConfirmed] = useState(false);
  const [planText, setPlanText] = useState('');
  const [converting, setConverting] = useState(false);
  const [convertError, setConvertError] = useState('');

  // Step 2 fields (AI draft blocks)
  const [blocks, setBlocks] = useState([]);
  const [editingIndex, setEditingIndex] = useState(null);

  // Step 3 fields
  const [visibility, setVisibility] = useState('private');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  async function handleConvert(e) {
    e.preventDefault();
    setConvertError('');

    if (!title.trim() || !subject.trim() || !gradeLevel.trim()) {
      setConvertError('Title, subject, and grade level are required.');
      return;
    }

    const trimmedText = planText.trim();
    if (!trimmedText) {
      setConvertError('Please paste your lesson plan text.');
      return;
    }

    if (trimmedText.length > MAX_PLAN_CHARS) {
      setConvertError(
        `Lesson plan text must be ${MAX_PLAN_CHARS.toLocaleString()} characters or fewer.`
      );
      return;
    }

    setConverting(true);
    try {
      const res = await api.post('/agents/import-plan', { text: trimmedText });
      const draftedBlocks = Array.isArray(res.data?.blocks) ? res.data.blocks : [];
      if (draftedBlocks.length === 0) {
        setConvertError('No blocks could be created from this text. Please add more detail.');
        return;
      }
      setBlocks(draftedBlocks);
      setEditingIndex(null);
      setStep(2);
    } catch (err) {
      setConvertError(
        err.response?.data?.error || 'Could not convert your lesson plan. Please try again.'
      );
    } finally {
      setConverting(false);
    }
  }

  function updateDraftBlock(index, patch) {
    setBlocks((prev) =>
      prev.map((block, idx) => (idx === index ? { ...block, ...patch } : block))
    );
  }

  function removeDraftBlock(index) {
    setBlocks((prev) => prev.filter((_, idx) => idx !== index));
    if (editingIndex === index) {
      setEditingIndex(null);
    } else if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex - 1);
    }
  }

  function handleAcceptAll() {
    if (blocks.length === 0) return;
    setEditingIndex(null);
    setSaveError('');
    setStep(3);
  }

  async function handleSavePlaybook(e) {
    e.preventDefault();
    setSaveError('');
    setSaving(true);

    try {
      const res = await api.post('/playbooks', {
        title: title.trim(),
        subject: subject.trim(),
        gradeLevel: gradeLevel.trim(),
        visibility,
        ownContentConfirmed,
        blocks,
      });
      const createdId = res.data?.playbook?._id;
      showToast('Playbook saved.', 'success');
      navigate(createdId ? `/playbooks/${createdId}` : '/my-playbooks');
    } catch (err) {
      setSaveError(err.response?.data?.error || 'Unable to save playbook.');
    } finally {
      setSaving(false);
    }
  }

  const trimmedLength = planText.trim().length;
  const totalDuration = getTotalDurationMin(blocks);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-1">
        <h1>Import plan</h1>
        <p className="text-[15px] text-[var(--muted)]">
          Paste a lesson plan to organize it into structured blocks.
        </p>
      </div>

      {/* 3-step progress indicator */}
      <nav aria-label="Import progress">
        <ol className="grid grid-cols-3 gap-2 sm:gap-4">
          {STEPS.map((item) => {
            const isActive = step === item.number;
            const isComplete = step > item.number;
            return (
              <li
                key={item.number}
                aria-current={isActive ? 'step' : undefined}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[10px] border text-sm font-medium ${
                  isActive
                    ? 'bg-[var(--card)] border-[var(--accent)] text-[var(--text)]'
                    : isComplete
                    ? 'bg-[var(--card)] border-[var(--border)] text-[var(--success)]'
                    : 'bg-[var(--bg)] border-[var(--border)] text-[var(--muted)]'
                }`}
              >
                <span
                  className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold shrink-0 ${
                    isActive
                      ? 'bg-[var(--accent)] text-white'
                      : isComplete
                      ? 'bg-[#DCFCE7] text-[var(--success)]'
                      : 'bg-[#E5E7EB] text-[var(--muted)]'
                  }`}
                >
                  {isComplete ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : item.number}
                </span>
                <span className="truncate">{item.label}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Step 1: Add your plan */}
      {step === 1 && (
        <form onSubmit={handleConvert} className="space-y-6">
          <Card className="space-y-5">
            <div className="border-b border-[var(--border)] pb-3">
              <span className="inline-flex items-center px-3 py-1.5 text-sm font-medium text-[var(--text)] border-b-2 border-[var(--accent)] -mb-[13px]">
                Paste text
              </span>
            </div>

            <Input
              label="Title"
              required
              placeholder="e.g. Introduction to Equivalent Fractions"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Subject"
                required
                placeholder="e.g. English, Physics, Web development"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
              <Input
                label="Grade level"
                required
                placeholder="e.g. Class 6, Grade 10, University year 1, Adults"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="paste-plan-text"
                  className="text-sm font-medium text-[var(--text)]"
                >
                  Lesson plan text
                </label>
                <span
                  className={`text-[13px] ${
                    trimmedLength > MAX_PLAN_CHARS ? 'text-[var(--error)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {trimmedLength.toLocaleString()} / {MAX_PLAN_CHARS.toLocaleString()} characters
                </span>
              </div>
              <textarea
                id="paste-plan-text"
                rows={9}
                required
                placeholder="Paste your existing lesson plan notes, outline, or activities here..."
                value={planText}
                onChange={(e) => setPlanText(e.target.value)}
                className="w-full px-3.5 py-2.5 text-[15px] bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[8px] placeholder:text-[var(--muted)] focus:border-[var(--accent)] resize-y"
              />
              <p className="text-[13px] text-[var(--muted)]">
                Only paste plans you created yourself. Do not paste book pages; add a reference instead.
              </p>
            </div>

            <label className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={ownContentConfirmed}
                onChange={(e) => setOwnContentConfirmed(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
              <span className="text-sm text-[var(--text)]">This plan is my own.</span>
            </label>

            {converting && (
              <div
                role="status"
                className="flex items-center gap-2.5 px-4 py-3 text-sm text-[var(--text)] bg-[var(--ai-bg)] border border-[var(--ai-border)] rounded-[8px]"
              >
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                <span>Drafting suggestions...</span>
              </div>
            )}

            {convertError && (
              <div
                role="alert"
                className="px-4 py-3 text-sm text-[var(--error)] bg-[#FEF2F2] border border-[#FECACA] rounded-[8px]"
              >
                {convertError}
              </div>
            )}

            <div className="flex justify-end pt-1">
              <Button type="submit" variant="primary" loading={converting}>
                Convert to blocks
              </Button>
            </div>
          </Card>
        </form>
      )}

      {/* Step 2: Review blocks */}
      {step === 2 && (
        <div className="space-y-5">
          <Card
            padding="p-4"
            className="bg-[var(--ai-bg)] border-[var(--ai-border)] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <Pill tone="ai">AI draft</Pill>
              <span className="text-sm text-[var(--text)]">
                AI only drafts suggestions. Nothing changes without your approval.
              </span>
            </div>
            <span className="text-[13px] text-[var(--muted)]">
              {blocks.length} {blocks.length === 1 ? 'block' : 'blocks'} · {totalDuration} min
            </span>
          </Card>

          {blocks.length === 0 ? (
            <Card className="py-10 text-center space-y-4">
              <p className="text-[15px] text-[var(--muted)]">
                All drafted blocks were removed. Go back to convert your text again.
              </p>
              <Button variant="secondary" onClick={() => setStep(1)}>
                Back to paste text
              </Button>
            </Card>
          ) : (
            <div className="space-y-3">
              {blocks.map((block, index) => {
                const isEditingBlock = editingIndex === index;
                return (
                  <Card
                    key={block.id || index}
                    padding="p-5"
                    className="border-l-4 border-l-[var(--ai-border)] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-[var(--muted)] font-medium">
                          {index + 1}.
                        </span>
                        <Pill tone="ai">AI draft</Pill>
                        <Pill tone="neutral">{getBlockLabel(block.type, block.label)}</Pill>
                        <span className="text-[13px] text-[var(--muted)]">
                          {block.durationMin || 0} min
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="text"
                          onClick={() => setEditingIndex(isEditingBlock ? null : index)}
                          className="px-3"
                        >
                          <Edit3 className="w-4 h-4" aria-hidden="true" />
                          {isEditingBlock ? 'Done' : 'Edit'}
                        </Button>
                        <Button
                          variant="text"
                          onClick={() => removeDraftBlock(index)}
                          className="px-3 text-[var(--muted)] hover:text-[var(--error)]"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                          Remove
                        </Button>
                      </div>
                    </div>

                    {isEditingBlock ? (
                      <div className="space-y-3 pt-1">
                        <div className="flex flex-wrap items-center gap-3">
                          <select
                            aria-label={`Draft block ${index + 1} type`}
                            value={block.type}
                            onChange={(e) => {
                              const nextType = e.target.value;
                              updateDraftBlock(index, {
                                type: nextType,
                                ...(nextType === 'custom'
                                  ? { label: block.label || '' }
                                  : { label: '' }),
                              });
                            }}
                            className="min-h-[44px] px-3 py-1.5 text-sm bg-[var(--bg)] text-[var(--text)] border border-[var(--border)] rounded-[8px]"
                          >
                            {BLOCK_TYPE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>

                          <label className="flex items-center gap-1.5 text-sm text-[var(--muted)]">
                            <span>Min</span>
                            <input
                              type="number"
                              min={0}
                              max={300}
                              aria-label={`Draft block ${index + 1} duration in minutes`}
                              value={block.durationMin ?? 0}
                              onChange={(e) =>
                                updateDraftBlock(index, {
                                  durationMin: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-20 min-h-[44px] px-2.5 py-1.5 text-sm bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[8px]"
                            />
                          </label>
                        </div>

                        {block.type === 'custom' && (
                          <input
                            type="text"
                            maxLength={60}
                            aria-label={`Draft block ${index + 1} custom label`}
                            placeholder="e.g. Homework, Materials needed, Assessment"
                            value={block.label || ''}
                            onChange={(e) => updateDraftBlock(index, { label: e.target.value })}
                            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[8px] focus:border-[var(--accent)]"
                          />
                        )}

                        <RichTextBlockEditor
                          ariaLabel={`Draft block ${index + 1} content`}
                          value={normalizeBlockContentToHtml(block.content)}
                          onChange={(html) => updateDraftBlock(index, { content: html })}
                        />
                      </div>
                    ) : (
                      <div
                        className="rich-content"
                        dangerouslySetInnerHTML={{
                          __html: sanitizeBlockHtmlForView(block.content) || '<p>No content.</p>',
                        }}
                      />
                    )}
                  </Card>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <Button variant="secondary" onClick={() => setStep(1)}>
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back
            </Button>

            {blocks.length > 0 && (
              <Button variant="primary" onClick={handleAcceptAll}>
                Accept all
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Step 3: Save */}
      {step === 3 && (
        <form onSubmit={handleSavePlaybook} className="space-y-6">
          <Card className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
              <div>
                <h2>{title}</h2>
                <p className="text-sm text-[var(--muted)]">
                  {subject} · {gradeLevel} · {blocks.length}{' '}
                  {blocks.length === 1 ? 'block' : 'blocks'} · {totalDuration} min
                </p>
              </div>
              <Pill tone={visibility === 'shared' ? 'accent' : 'neutral'}>
                {visibility === 'shared' ? 'Shared' : 'Private'}
              </Pill>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-medium text-[var(--text)]">Visibility</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`min-h-[44px] px-4 py-2.5 text-left rounded-[8px] border transition-colors cursor-pointer ${
                    visibility === 'private'
                      ? 'border-[var(--accent)] bg-[#CCFBF1]/25 text-[var(--text)]'
                      : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)]'
                  }`}
                >
                  <div className="text-sm font-medium text-[var(--text)]">Private</div>
                  <div className="text-[13px] text-[var(--muted)]">
                    Default. Only visible to you.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setVisibility('shared')}
                  className={`min-h-[44px] px-4 py-2.5 text-left rounded-[8px] border transition-colors cursor-pointer ${
                    visibility === 'shared'
                      ? 'border-[var(--accent)] bg-[#CCFBF1]/25 text-[var(--text)]'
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

            {saveError && (
              <div
                role="alert"
                className="px-4 py-3 text-sm text-[var(--error)] bg-[#FEF2F2] border border-[#FECACA] rounded-[8px]"
              >
                {saveError}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button variant="secondary" onClick={() => setStep(2)}>
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back
              </Button>

              <Button type="submit" variant="primary" loading={saving}>
                Save playbook
              </Button>
            </div>
          </Card>
        </form>
      )}
    </div>
  );
}
