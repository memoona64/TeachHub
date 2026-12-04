import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import api from '../api';
import { Card, Pill } from '../components/ui';
import { getBlockLabel, sanitizeBlockHtmlForView } from '../constants/playbooks';
import ResourceBlock from '../components/blocks/ResourceBlock';
import WorksheetAttachment from '../components/WorksheetAttachment';

export default function PlaybookVariant() {
  const { id, prId } = useParams();
  const [variant, setVariant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadVariant = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/playbooks/${id}/variants/${prId}`);
      setVariant(response.data.variant);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load this variant.');
    } finally {
      setLoading(false);
    }
  }, [id, prId]);

  useEffect(() => {
    loadVariant();
  }, [loadVariant]);

  if (loading) {
    return (
      <Card className="py-12 flex items-center justify-center">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span className="ml-2 text-[15px] text-[var(--muted)]">Loading variant...</span>
      </Card>
    );
  }

  if (error || !variant) {
    return (
      <div className="space-y-4">
        <Link
          to={`/playbooks/${id}`}
          className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--text)] min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to original
        </Link>
        <Card className="py-10 text-center">
          <p className="text-[15px] text-[var(--error)]">{error || 'Variant not found.'}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to={`/playbooks/${id}`}
        className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--text)] min-h-[44px]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to original
      </Link>

      <div className="space-y-1">
        <h1>Variant by {variant.contributorName} of {variant.originalTitle}</h1>
        <p className="text-[15px] text-[var(--muted)]">{variant.title}</p>
      </div>

      <section aria-label="Variant lesson blocks" className="space-y-4">
        {variant.proposedBlocksSnapshot.length === 0 ? (
          <Card className="py-10 text-center text-[15px] text-[var(--muted)]">
            This variant has no lesson blocks.
          </Card>
        ) : (
          variant.proposedBlocksSnapshot.map((block, index) => {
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
                  <p className="text-[15px] text-[var(--muted)]">No content added yet.</p>
                )}
                <WorksheetAttachment attachment={block.attachment} />
              </Card>
            );
          })
        )}
      </section>
    </div>
  );
}
