import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import UnderlineExtension from '@tiptap/extension-underline';
import LinkExtension from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import {
  ArrowDown,
  ArrowUp,
  Bold,
  ChevronDown,
  GripVertical,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Plus,
  Redo2,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react';
import {
  BLOCK_TYPE_OPTIONS,
  getBlockLabel,
  normalizeBlockContentToHtml,
} from '../constants/playbooks';
import api from '../api';
import { ResourceFields } from './blocks/ResourceBlock';
import { Button, Card, Pill } from './ui';
import WorksheetAttachment, { formatFileSize } from './WorksheetAttachment';

const MAX_WORKSHEET_SIZE = 4 * 1024 * 1024;

export function WorksheetAttachmentControl({
  playbookId,
  block,
  attachmentConfig,
  onAttachmentChange,
  queuedFile,
  onQueueFile,
  onRemoveQueuedFile,
  queueError,
}) {
  const [ownContent, setOwnContent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_WORKSHEET_SIZE) {
      setError('Files must be 4 MB or smaller.');
      return;
    }
    if (!ownContent) {
      setError('Confirm that this worksheet is your own work.');
      return;
    }
    if (!attachmentConfig?.configured) {
      setError('File attachments are not configured.');
      return;
    }

    if (!playbookId) {
      if (!onQueueFile) {
        setError('Unable to queue this worksheet for upload.');
        return;
      }
      onQueueFile(file);
      setError('');
      setOwnContent(false);
      return;
    }

    setError('');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('blockId', block.id);
      formData.append('ownContent', 'true');
      const response = await api.post(
        `/playbooks/${playbookId}/attachments`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      onAttachmentChange(response.data.attachment);
      setOwnContent(false);
    } catch (uploadError) {
      if (uploadError.response?.data?.saved) {
        onAttachmentChange(uploadError.response.data.attachment || null);
      }
      setError(
        uploadError.response?.data?.error || 'Unable to attach this worksheet.'
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove() {
    if (!block.attachment?.publicId || !playbookId || removing) return;
    setError('');
    setRemoving(true);
    try {
      await api.delete(`/playbooks/${playbookId}/attachments/${block.id}`);
      onAttachmentChange(null);
    } catch (removeError) {
      if (removeError.response?.data?.removed) onAttachmentChange(null);
      setError(
        removeError.response?.data?.error || 'Unable to remove this worksheet.'
      );
    } finally {
      setRemoving(false);
    }
  }

  const attachment = block.attachment?.publicId ? block.attachment : null;

  return (
    <div className="space-y-2 border-t border-[var(--border)] pt-3">
      <p className="text-[13px] text-[var(--muted)]">
        Only upload files you created yourself. Do not upload book pages.
      </p>

      {attachment && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <WorksheetAttachment attachment={attachment} />
          <Button
            variant="text"
            onClick={handleRemove}
            loading={removing}
            disabled={!attachmentConfig?.configured}
            className="text-[var(--error)]"
          >
            Remove
          </Button>
        </div>
      )}

      {attachmentConfig?.loading ? (
        <p className="text-[13px] text-[var(--muted)]">Checking file attachment settings...</p>
      ) : attachmentConfig?.error ? (
        <p role="alert" className="text-[13px] text-[var(--error)]">
          {attachmentConfig.error}
        </p>
      ) : !attachmentConfig?.configured ? (
        <p className="text-[13px] text-[var(--muted)]">
          File attachments are not configured
        </p>
      ) : null}

      {!attachment && queuedFile && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="break-all text-sm font-medium text-[var(--text)]">
              {queuedFile.name} · {formatFileSize(queuedFile.size)}
            </p>
            <p className="text-[13px] text-[var(--muted)]">Will upload when you save</p>
          </div>
          <Button
            variant="text"
            className="text-[var(--error)]"
            onClick={() => {
              onRemoveQueuedFile?.();
              setError('');
            }}
          >
            Remove
          </Button>
        </div>
      )}

      {!attachment && !queuedFile && attachmentConfig?.configured ? (
        <>
          <label className="flex items-center gap-2 min-h-[44px] text-sm text-[var(--text)]">
            <input
              type="checkbox"
              checked={ownContent}
              onChange={(event) => {
                setOwnContent(event.target.checked);
                setError('');
              }}
              className="w-4 h-4 accent-[var(--accent)]"
            />
            This is my own work (required to upload)
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.png,.jpg,.jpeg,.webp"
            onChange={handleFileChange}
            className="sr-only"
            tabIndex={-1}
            aria-label={`Choose a worksheet for ${getBlockLabel(block.type, block.label)}`}
          />
          <Button
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={!ownContent || uploading}
            loading={uploading}
          >
            Attach worksheet
          </Button>
          <p className="text-[13px] text-[var(--muted)]">
            PDF, DOCX, PNG, JPG, or WebP · 4 MB maximum
          </p>
        </>
      ) : null}

      {queueError && (
        <p role="alert" className="text-[13px] text-[var(--error)]">
          Worksheet upload failed: {queueError}
        </p>
      )}

      {error && (
        <p role="alert" className="text-[13px] text-[var(--error)]">
          {error}
        </p>
      )}
    </div>
  );
}

function createEmptyBlock(type = 'activity') {
  const id =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `blk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    type,
    ...(type === 'custom' ? { label: '' } : {}),
    ...(type === 'resource'
      ? { resource: { source: '', unit: '', pages: '', note: '', link: '' } }
      : {}),
    content: '',
    durationMin: 0,
  };
}

function ToolbarButton({ active = false, disabled = false, onClick, label, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[6px] transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-1 ${
        active
          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
          : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]'
      }`}
    >
      {children}
    </button>
  );
}

export function RichTextBlockEditor({ value, onChange, ariaLabel }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const lastEmittedRef = useRef(normalizeBlockContentToHtml(value));

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: false,
        underline: false,
      }),
      UnderlineExtension,
      LinkExtension.configure({
        openOnClick: false,
        autolink: false,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      }),
      Placeholder.configure({
        placeholder: 'Write instructions, prompt, or classroom notes for this block...',
      }),
    ],
    content: normalizeBlockContentToHtml(value),
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': ariaLabel,
      },
    },
    onUpdate: ({ editor: instance }) => {
      const html = instance.isEmpty ? '' : instance.getHTML();
      lastEmittedRef.current = html;
      onChange(html);
    },
  });

  useEffect(() => {
    if (!editor) return;
    const normalized = normalizeBlockContentToHtml(value);
    if (normalized !== lastEmittedRef.current && !editor.isFocused) {
      lastEmittedRef.current = normalized;
      editor.commands.setContent(normalized, { emitUpdate: false });
    }
  }, [editor, value]);

  if (!editor) {
    return (
      <div className="min-h-[148px] bg-[var(--card)] border border-[var(--border)] rounded-[8px]" />
    );
  }

  function openLinkEditor() {
    const existingHref = editor.getAttributes('link').href || '';
    setLinkUrl(existingHref);
    setLinkOpen((prev) => !prev);
  }

  function applyLink() {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      setLinkOpen(false);
      return;
    }
    const safeUrl = /^(https?:\/\/|mailto:)/i.test(trimmed) ? trimmed : `https://${trimmed}`;
    editor
      .chain()
      .focus()
      .extendMarkRange('link')
      .setLink({ href: safeUrl, target: '_blank', rel: 'noopener noreferrer' })
      .run();
    setLinkOpen(false);
  }

  function removeLink() {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    setLinkUrl('');
    setLinkOpen(false);
  }

  return (
    <div className="bg-[var(--card)] border border-[var(--border)] rounded-[8px] focus-within:border-[var(--accent)] transition-colors">
      <div
        role="toolbar"
        aria-label="Formatting options"
        className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 border-b border-[var(--border)] bg-[var(--bg)] rounded-t-[8px]"
      >
        <ToolbarButton
          label="Bold"
          active={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </ToolbarButton>

        <ToolbarButton
          label="Italic"
          active={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </ToolbarButton>

        <ToolbarButton
          label="Underline"
          active={editor.isActive('underline')}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <Underline className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </ToolbarButton>

        <span className="w-px h-5 bg-[var(--border)] mx-1" aria-hidden="true" />

        <ToolbarButton
          label="Heading 1"
          active={editor.isActive('heading', { level: 1 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </ToolbarButton>

        <ToolbarButton
          label="Heading 2"
          active={editor.isActive('heading', { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </ToolbarButton>

        <ToolbarButton
          label="Heading 3"
          active={editor.isActive('heading', { level: 3 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </ToolbarButton>

        <span className="w-px h-5 bg-[var(--border)] mx-1" aria-hidden="true" />

        <ToolbarButton
          label="Bullet list"
          active={editor.isActive('bulletList')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </ToolbarButton>

        <ToolbarButton
          label="Numbered list"
          active={editor.isActive('orderedList')}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </ToolbarButton>

        <ToolbarButton
          label="Link"
          active={editor.isActive('link') || linkOpen}
          onClick={openLinkEditor}
        >
          <Link2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </ToolbarButton>

        <span className="w-px h-5 bg-[var(--border)] mx-1" aria-hidden="true" />

        <ToolbarButton
          label="Undo"
          disabled={!editor.can().chain().focus().undo().run()}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </ToolbarButton>

        <ToolbarButton
          label="Redo"
          disabled={!editor.can().chain().focus().redo().run()}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </ToolbarButton>
      </div>

      {linkOpen && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-[var(--border)] bg-[var(--bg)]">
          <input
            type="url"
            aria-label="Link URL"
            placeholder="https://example.com"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              } else if (e.key === 'Escape') {
                setLinkOpen(false);
              }
            }}
            className="flex-1 min-w-[180px] min-h-[44px] px-3 py-1.5 text-sm bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[6px] focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={applyLink}
            className="min-h-[44px] px-3 text-sm font-medium rounded-[6px] bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            Apply
          </button>
          {editor.isActive('link') && (
            <button
              type="button"
              onClick={removeLink}
              className="min-h-[44px] px-3 text-sm font-medium rounded-[6px] border border-[var(--border)] bg-[var(--card)] text-[var(--error)] hover:bg-[var(--error-bg)] cursor-pointer"
            >
              Remove
            </button>
          )}
          <button
            type="button"
            onClick={() => setLinkOpen(false)}
            className="min-h-[44px] px-2.5 text-sm text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      <EditorContent editor={editor} className="tiptap-editor rich-content" />
    </div>
  );
}

export default function BlockEditor({
  blocks = [],
  onChange,
  playbookId,
  attachmentConfig,
  queuedAttachments = {},
  attachmentErrors = {},
  onQueueAttachment,
  onRemoveQueuedAttachment,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutsideClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    }
    function handleEscape(e) {
      if (e.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  function addBlock(type) {
    onChange([...blocks, createEmptyBlock(type)]);
    setMenuOpen(false);
  }

  function updateBlock(index, patch) {
    const next = blocks.map((block, idx) =>
      idx === index ? { ...block, ...patch } : block
    );
    onChange(next);
  }

  function removeBlock(index) {
    onChange(blocks.filter((_, idx) => idx !== index));
  }

  function moveBlock(fromIndex, toIndex) {
    if (toIndex < 0 || toIndex >= blocks.length || fromIndex === toIndex) return;
    const next = [...blocks];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onChange(next);
  }

  function handleDrop(targetIndex) {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      return;
    }
    moveBlock(dragIndex, targetIndex);
    setDragIndex(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2>Lesson blocks</h2>

        <div className="relative" ref={menuRef}>
          <Button
            variant="secondary"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add block
            <ChevronDown className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
          </Button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-52 bg-[var(--card)] border border-[var(--border)] rounded-[12px] shadow-md p-1.5 z-30"
            >
              {BLOCK_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="menuitem"
                  onClick={() => addBlock(opt.value)}
                  className="w-full text-left min-h-[44px] px-3 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] rounded-[8px] cursor-pointer"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {blocks.length === 0 ? (
        <Card className="py-10 text-center space-y-3">
          <p className="text-[15px] text-[var(--muted)]">
            No blocks yet. Add your first block to structure this lesson.
          </p>
          <Button variant="secondary" onClick={() => addBlock('objective')}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Objective block
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {blocks.map((block, index) => (
            <Card
              key={block.id || index}
              padding="p-5 sm:p-6"
              draggable
              onDragStart={() => setDragIndex(index)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(index)}
              onDragEnd={() => setDragIndex(null)}
              className={`border-l-4 border-l-[var(--border-strong)] space-y-4 ${
                dragIndex === index ? 'opacity-60' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex items-center justify-center min-w-[32px] min-h-[44px] text-[var(--muted)] cursor-grab"
                    title="Drag to reorder"
                    aria-hidden="true"
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>

                  <Pill tone="neutral">{getBlockLabel(block.type, block.label)}</Pill>

                  <select
                    aria-label={`Block ${index + 1} type`}
                    value={block.type}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      updateBlock(index, {
                        type: nextType,
                        ...(nextType === 'custom' ? { label: block.label || '' } : { label: '' }),
                        ...(nextType === 'resource'
                          ? {
                              resource: block.resource || {
                                source: '',
                                unit: '',
                                pages: '',
                                note: '',
                                link: '',
                              },
                            }
                          : {}),
                      });
                    }}
                    className="min-h-[44px] px-2.5 py-1.5 text-sm bg-[var(--bg)] text-[var(--text)] border border-[var(--border)] rounded-[8px]"
                  >
                    {BLOCK_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <label className="flex items-center gap-1.5 text-sm text-[var(--muted)] mr-1">
                    <span>Min</span>
                    <input
                      type="number"
                      min={0}
                      max={300}
                      aria-label={`Block ${index + 1} duration in minutes`}
                      value={block.durationMin ?? 0}
                      onChange={(e) =>
                        updateBlock(index, {
                          durationMin: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-20 min-h-[44px] px-2.5 py-1.5 text-sm bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[8px]"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => moveBlock(index, index - 1)}
                    disabled={index === 0}
                    aria-label={`Move block ${index + 1} up`}
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[8px] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => moveBlock(index, index + 1)}
                    disabled={index === blocks.length - 1}
                    aria-label={`Move block ${index + 1} down`}
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[8px] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => removeBlock(index)}
                    aria-label={`Remove block ${index + 1}`}
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[8px] text-[var(--muted)] hover:text-[var(--error)] hover:bg-[var(--error-bg)] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {block.type === 'custom' && (
                <div>
                  <input
                    type="text"
                    maxLength={60}
                    aria-label={`Block ${index + 1} custom label`}
                    placeholder="e.g. Homework, Materials needed, Assessment"
                    value={block.label || ''}
                    onChange={(e) => updateBlock(index, { label: e.target.value })}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[8px] placeholder:text-[var(--muted)] focus:border-[var(--accent)]"
                  />
                </div>
              )}

              {block.type === 'resource' ? (
                <ResourceFields
                  resource={block.resource}
                  idPrefix={`block-${index + 1}`}
                  onChange={(field, value) =>
                    updateBlock(index, {
                      resource: { ...(block.resource || {}), [field]: value },
                    })
                  }
                />
              ) : (
                <RichTextBlockEditor
                  ariaLabel={`Block ${index + 1} content`}
                  value={block.content}
                  onChange={(html) => updateBlock(index, { content: html })}
                />
              )}

              {['activity', 'resource'].includes(block.type) && (
                <WorksheetAttachmentControl
                  playbookId={playbookId}
                  block={block}
                  attachmentConfig={attachmentConfig}
                  queuedFile={queuedAttachments[block.id]}
                  queueError={attachmentErrors[block.id]}
                  onQueueFile={(file) => onQueueAttachment?.(block.id, file)}
                  onRemoveQueuedFile={() => onRemoveQueuedAttachment?.(block.id)}
                  onAttachmentChange={(attachment) =>
                    updateBlock(index, { attachment })
                  }
                />
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
