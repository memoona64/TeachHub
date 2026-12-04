import { useRef, useState } from 'react';
import { Check, Edit3, Loader2, Sparkles, X } from 'lucide-react';
import api from '../api';
import { RichTextBlockEditor } from './BlockEditor';
import { Button, Card, Pill, useToast } from './ui';
import {
  BLOCK_TYPE_OPTIONS,
  getBlockLabel,
  normalizeBlockContentToHtml,
  sanitizeBlockHtmlForView,
} from '../constants/playbooks';

const MODE_OPTIONS = [
  { value: 'focus-chunks', label: 'Shorter focus chunks' },
  { value: 'tiers', label: 'Support / Core / Challenge' },
  { value: 'thinking-first', label: 'Thinking-first tasks' },
];

function createBlockId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `blk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function applySuggestionToBlocks(currentBlocks, suggestion, sourceToLatestIdMap) {
  const next = [...currentBlocks];
  const newBlock = {
    id: createBlockId(),
    type: suggestion.type || 'activity',
    label: '',
    content: suggestion.content || '',
    durationMin: Number(suggestion.durationMin) || 0,
  };

  const sourceId = suggestion.blockId;
  if (sourceId) {
    const mappedId = sourceToLatestIdMap.get(sourceId);
    if (mappedId) {
      const mappedIdx = next.findIndex((b) => b.id === mappedId);
      if (mappedIdx !== -1) {
        next.splice(mappedIdx + 1, 0, newBlock);
        sourceToLatestIdMap.set(sourceId, newBlock.id);
        return next;
      }
    }

    const origIdx = next.findIndex((b) => b.id === sourceId);
    if (origIdx !== -1) {
      const origBlock = next[origIdx];
      const isAddedHelper =
        (newBlock.type === 'focus-reset' || newBlock.type === 'thinking-check') &&
        origBlock.type !== newBlock.type;

      if (isAddedHelper) {
        next.splice(origIdx + 1, 0, newBlock);
      } else {
        next[origIdx] = {
          ...origBlock,
          id: newBlock.id,
          type: newBlock.type,
          label: newBlock.type === 'custom' ? origBlock.label || '' : '',
          content: newBlock.content,
          durationMin: newBlock.durationMin,
        };
      }
      sourceToLatestIdMap.set(sourceId, newBlock.id);
      return next;
    }
  }

  next.push(newBlock);
  return next;
}

export default function AgentPanel({ playbook, onPlaybookUpdated }) {
  const { showToast } = useToast();

  const [classContext, setClassContext] = useState('');
  const [mode, setMode] = useState('focus-chunks');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [applyingId, setApplyingId] = useState(null);

  const sourceToLatestIdRef = useRef(new Map());

  async function handleGenerate(e) {
    e.preventDefault();
    setError('');

    if (!classContext.trim()) {
      setError('Please describe your class before generating suggestions.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/agents/differentiate', {
        playbookId: playbook._id,
        classContext: classContext.trim(),
        mode,
      });
      const items = Array.isArray(res.data?.suggestions) ? res.data.suggestions : [];
      sourceToLatestIdRef.current = new Map();
      setSuggestions(items);
      setEditingId(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to generate suggestions right now.');
    } finally {
      setLoading(false);
    }
  }

  function updateSuggestion(id, patch) {
    setSuggestions((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  }

  function handleReject(id) {
    setSuggestions((prev) => prev.filter((item) => item.id !== id));
    if (editingId === id) setEditingId(null);
  }

  async function handleAccept(suggestion) {
    if (applyingId) return;
    setApplyingId(suggestion.id);
    setError('');

    try {
      const nextBlocks = applySuggestionToBlocks(
        playbook.blocks || [],
        suggestion,
        sourceToLatestIdRef.current
      );
      const res = await api.put(`/playbooks/${playbook._id}`, {
        blocks: nextBlocks,
      });
      if (res.data?.playbook) {
        onPlaybookUpdated(res.data.playbook);
      }
      setSuggestions((prev) => prev.filter((item) => item.id !== suggestion.id));
      if (editingId === suggestion.id) setEditingId(null);
      showToast('Suggestion added to your playbook.', 'success');
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to apply this suggestion.');
    } finally {
      setApplyingId(null);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
        <h2>Adapt with AI</h2>
      </div>

      <p className="text-[13px] text-[var(--muted)]">
        AI only drafts suggestions. Nothing changes without your approval.
      </p>
      <p className="text-[13px] text-[var(--muted)]">
        Don't include student names or personal information.
      </p>

      <form onSubmit={handleGenerate} className="space-y-4">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="adapt-class-context"
            className="text-sm font-medium text-[var(--text)]"
          >
            Describe your class
          </label>
          <textarea
            id="adapt-class-context"
            rows={3}
            maxLength={2000}
            placeholder="e.g. 28 students, short attention span, mixed reading levels"
            value={classContext}
            onChange={(e) => setClassContext(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[8px] placeholder:text-[var(--muted)] focus:border-[var(--accent)] resize-y"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-[var(--text)]">Adaptation goal</legend>
          <div className="space-y-1.5">
            {MODE_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`flex items-center gap-2.5 min-h-[44px] px-3 py-2 rounded-[8px] border text-sm cursor-pointer transition-colors ${
                  mode === opt.value
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)] font-medium'
                    : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <input
                  type="radio"
                  name="adapt-mode"
                  value={opt.value}
                  checked={mode === opt.value}
                  onChange={() => setMode(opt.value)}
                  className="accent-[var(--accent)]"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <Button
          type="submit"
          variant="secondary"
          loading={loading}
          className="w-full"
        >
          Generate suggestions
        </Button>
      </form>

      {loading && (
        <div
          role="status"
          className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-[var(--text)] bg-[var(--ai-bg)] border border-[var(--ai-border)] rounded-[8px]"
        >
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          <span>Drafting suggestions...</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="px-3.5 py-2.5 text-sm text-[var(--error)] bg-[var(--error-bg)] border border-[var(--error-border)] rounded-[8px]"
        >
          {error}
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-[var(--border)]">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--text)]">
              Suggestions ({suggestions.length})
            </span>
          </div>

          {suggestions.map((suggestion) => {
            const isEditing = editingId === suggestion.id;
            const isApplying = applyingId === suggestion.id;

            return (
              <div
                key={suggestion.id}
                className="p-3.5 rounded-[10px] bg-[var(--ai-bg)] border border-[var(--ai-border)] space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Pill tone="ai">AI draft</Pill>
                    <Pill tone="neutral">{getBlockLabel(suggestion.type)}</Pill>
                  </div>
                  <span className="text-xs text-[var(--muted)]">
                    {suggestion.durationMin || 0} min
                  </span>
                </div>

                {suggestion.reason && (
                  <p className="text-[13px] text-[var(--muted)] leading-snug">
                    {suggestion.reason}
                  </p>
                )}

                {isEditing ? (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Suggestion block type"
                        value={suggestion.type}
                        onChange={(e) =>
                          updateSuggestion(suggestion.id, { type: e.target.value })
                        }
                        className="min-h-[44px] px-2.5 py-1.5 text-sm bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[8px]"
                      >
                        {BLOCK_TYPE_OPTIONS.filter(
                          (opt) => opt.value !== 'custom' && opt.value !== 'resource'
                        ).map((opt) => (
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
                          aria-label="Suggestion duration in minutes"
                          value={suggestion.durationMin ?? 0}
                          onChange={(e) =>
                            updateSuggestion(suggestion.id, {
                              durationMin: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-20 min-h-[44px] px-2.5 py-1.5 text-sm bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[8px]"
                        />
                      </label>
                    </div>

                    <RichTextBlockEditor
                      ariaLabel="Edit suggestion content"
                      value={normalizeBlockContentToHtml(suggestion.content)}
                      onChange={(html) => updateSuggestion(suggestion.id, { content: html })}
                    />
                  </div>
                ) : (
                  <div className="p-3 rounded-[8px] bg-[var(--card)] border border-[var(--border)]">
                    <div
                      className="rich-content text-sm"
                      dangerouslySetInnerHTML={{
                        __html:
                          sanitizeBlockHtmlForView(suggestion.content) ||
                          '<p>No content.</p>',
                      }}
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Button
                    variant="secondary"
                    loading={isApplying}
                    disabled={Boolean(applyingId) && !isApplying}
                    onClick={() => handleAccept(suggestion)}
                    className="flex-1 px-2.5 text-sm"
                  >
                    <Check className="w-4 h-4 text-[var(--success)]" aria-hidden="true" />
                    Accept
                  </Button>

                  <Button
                    variant="text"
                    onClick={() => setEditingId(isEditing ? null : suggestion.id)}
                    className="px-2.5 text-sm bg-[var(--card)] border border-[var(--border)]"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                    {isEditing ? 'Done' : 'Edit'}
                  </Button>

                  <Button
                    variant="text"
                    disabled={isApplying}
                    onClick={() => handleReject(suggestion.id)}
                    className="px-2.5 text-sm bg-[var(--card)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--error)]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                    Reject
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
