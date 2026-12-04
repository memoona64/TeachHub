import { useState } from 'react';
import { Card, Pill } from './ui';
import { getBlockLabel, sanitizeBlockHtmlForView } from '../constants/playbooks';
import ResourceBlock from './blocks/ResourceBlock';
import WorksheetAttachment from './WorksheetAttachment';

function blocksMatch(original, proposed) {
  const comparable = (block) => ({
    type: block.type || '',
    label: block.label || '',
    content: block.content || '',
    durationMin: Number(block.durationMin) || 0,
    resource: block.resource
      ? {
          source: block.resource.source || '',
          unit: block.resource.unit || '',
          pages: block.resource.pages || '',
          note: block.resource.note || '',
          link: block.resource.link || '',
        }
      : null,
    attachment: block.attachment
      ? {
          name: block.attachment.name || '',
          url: block.attachment.url || '',
          mime: block.attachment.mime || '',
          size: Number(block.attachment.size) || 0,
        }
      : null,
  });

  return JSON.stringify(comparable(original)) === JSON.stringify(comparable(proposed));
}

function getStatusTone(status) {
  if (status === 'Added') return 'success';
  if (status === 'Changed' || status === 'Removed') return 'warning';
  return 'neutral';
}

function getCardStyle(status, side) {
  if (status === 'Added') return 'border-[var(--success)] bg-[var(--success-bg)]';
  if (status === 'Removed') return 'border-[var(--warning)] bg-[var(--warning-bg)]';
  if (status === 'Changed') {
    return side === 'original'
      ? 'border-[var(--warning)] bg-[var(--warning-bg)]'
      : 'border-[var(--accent)] bg-[var(--accent-soft)]';
  }
  return '';
}

function renderBlock(block, heading) {
  if (!block) return null;
  const html = sanitizeBlockHtmlForView(block.content);

  return (
    <Card padding="p-6" className={getCardStyle(heading.status, heading.side)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--muted)]">{heading.sideLabel}</span>
        <span className="text-right text-[13px] text-[var(--muted)]">
          {block.durationMin || 0} min
        </span>
      </div>
      <Pill tone="neutral">{getBlockLabel(block.type, block.label)}</Pill>
      {block.type === 'resource' ? (
        <ResourceBlock resource={block.resource} label={block.label} />
      ) : html ? (
        <div className="rich-content mt-2" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <p className="mt-2 text-[13px] text-[var(--muted)]">No content</p>
      )}
      <WorksheetAttachment attachment={block.attachment} />
    </Card>
  );
}

export default function DiffView({ originalBlocks = [], proposedBlocks = [] }) {
  const [expandedUnchanged, setExpandedUnchanged] = useState(() => new Set());
  const matchedOriginalIndexes = new Set();
  const originalIndexByProposedIndex = new Map();

  function matchProposedBlock(proposedIndex, originalIndex) {
    if (originalIndex === -1 || matchedOriginalIndexes.has(originalIndex)) return;
    originalIndexByProposedIndex.set(proposedIndex, originalIndex);
    matchedOriginalIndexes.add(originalIndex);
  }

  proposedBlocks.forEach((proposed, proposedIndex) => {
    if (!proposed?.id) return;
    const originalIndex = originalBlocks.findIndex(
      (original, index) =>
        !matchedOriginalIndexes.has(index) && String(original?.id) === String(proposed.id)
    );
    matchProposedBlock(proposedIndex, originalIndex);
  });

  proposedBlocks.forEach((proposed, proposedIndex) => {
    const sourceBlockId = String(proposed?.sourceBlockId || '').trim();
    if (!sourceBlockId || originalIndexByProposedIndex.has(proposedIndex)) return;

    const originalIndex = originalBlocks.findIndex((original, index) => {
      if (matchedOriginalIndexes.has(index)) return false;
      return (
        String(original?.id || '') === sourceBlockId ||
        String(original?.sourceBlockId || '') === sourceBlockId
      );
    });
    matchProposedBlock(proposedIndex, originalIndex);
  });

  proposedBlocks.forEach((proposed, proposedIndex) => {
    if (proposed?.sourceBlockId || originalIndexByProposedIndex.has(proposedIndex)) return;

    const originalIndex = originalBlocks.findIndex(
      (original, index) =>
        !matchedOriginalIndexes.has(index) &&
        original?.type === proposed?.type &&
        (original?.content || '') === (proposed?.content || '')
    );
    matchProposedBlock(proposedIndex, originalIndex);
  });

  proposedBlocks.forEach((proposed, proposedIndex) => {
    if (originalIndexByProposedIndex.has(proposedIndex)) return;
    const original = originalBlocks[proposedIndex];
    if (
      !matchedOriginalIndexes.has(proposedIndex) &&
      original?.type === proposed?.type
    ) {
      matchProposedBlock(proposedIndex, proposedIndex);
    }
  });

  const rows = proposedBlocks.map((proposed, proposedIndex) => {
    const originalIndex = originalIndexByProposedIndex.get(proposedIndex);
    const original = originalIndex === undefined ? null : originalBlocks[originalIndex];

    const status = !original
      ? 'Added'
      : blocksMatch(original, proposed)
        ? 'Unchanged'
        : 'Changed';

    return {
      key: proposed?.id ? `${status}-${proposed.id}` : `${status}-proposed-${proposedIndex}`,
      status,
      original,
      proposed,
    };
  });

  originalBlocks.forEach((original, index) => {
    if (!matchedOriginalIndexes.has(index)) {
      rows.push({
        key: original?.id ? `Removed-${original.id}` : `Removed-original-${index}`,
        status: 'Removed',
        original,
        proposed: null,
      });
    }
  });

  function toggleUnchanged(key) {
    setExpandedUnchanged((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  if (rows.length === 0) {
    return (
      <Card className="py-10 text-center text-[15px] text-[var(--muted)]">
        There are no lesson blocks to compare.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {rows.map((row) => {
        const block = row.proposed || row.original;
        const blockLabel = getBlockLabel(block.type, block.label);
        const isExpanded = expandedUnchanged.has(row.key);

        if (row.status === 'Unchanged') {
          return (
            <Card key={row.key} padding="p-4" className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-[var(--muted)]">
                  Block · {blockLabel} · Unchanged
                </span>
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleUnchanged(row.key)}
                  className="min-h-[36px] px-2 text-sm font-medium text-[var(--accent)] hover:underline"
                >
                  {isExpanded ? 'Hide' : 'Show'}
                </button>
              </div>
              {isExpanded && (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {renderBlock(row.original, { side: 'original', sideLabel: 'Original', status: row.status })}
                  {renderBlock(row.proposed, { side: 'proposed', sideLabel: 'Proposed', status: row.status })}
                </div>
              )}
            </Card>
          );
        }

        return (
          <div key={row.key} className="space-y-2">
            <div className="flex items-center gap-2">
              <Pill tone={getStatusTone(row.status)}>{row.status}</Pill>
              <span className="text-xs text-[var(--muted)]">{blockLabel}</span>
            </div>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {row.original
                ? renderBlock(row.original, { side: 'original', sideLabel: 'Original', status: row.status })
                : <div className="hidden lg:block" />}
              {row.proposed
                ? renderBlock(row.proposed, { side: 'proposed', sideLabel: 'Proposed', status: row.status })
                : <div className="hidden lg:block" />}
            </div>
          </div>
        );
      })}
    </div>
  );
}
