import { isHttpUrl } from '../../constants/playbooks';

const FIELD_CLASS =
  'w-full min-h-[44px] px-3 py-2 text-sm bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[8px] focus:border-[var(--accent)]';

export function ResourceFields({ resource = {}, onChange, idPrefix = 'resource' }) {
  const values = resource && typeof resource === 'object' ? resource : {};
  const fields = [
    { key: 'source', label: 'Source', required: true },
    { key: 'unit', label: 'Unit' },
    { key: 'pages', label: 'Pages' },
    { key: 'note', label: 'Note', multiline: true },
    { key: 'link', label: 'Link', placeholder: 'https://example.com/reference' },
  ];

  function fieldId(key) {
    return `${idPrefix.replace(/[^a-zA-Z0-9_-]/g, '-')}-resource-${key}`;
  }

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-[var(--muted)]">
        Add a reference only. Do not upload or paste book pages.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {fields.map((field) => (
          <label
            key={field.key}
            htmlFor={fieldId(field.key)}
            className={`space-y-1.5 ${field.multiline ? 'sm:col-span-2' : ''}`}
          >
            <span className="block text-sm font-medium text-[var(--text)]">
              {field.label}
              {field.required && <span className="text-[var(--error)]"> *</span>}
            </span>
            {field.multiline ? (
              <textarea
                id={fieldId(field.key)}
                value={values[field.key] || ''}
                onChange={(event) => onChange(field.key, event.target.value)}
                rows={3}
                className={FIELD_CLASS}
              />
            ) : (
              <input
                id={fieldId(field.key)}
                type="text"
                required={field.required}
                inputMode={field.key === 'link' ? 'url' : undefined}
                pattern={field.key === 'link' ? 'https?://.+' : undefined}
                title={field.key === 'link' ? 'Enter a valid http or https URL.' : undefined}
                placeholder={field.placeholder}
                value={values[field.key] || ''}
                onChange={(event) => onChange(field.key, event.target.value)}
                className={FIELD_CLASS}
              />
            )}
          </label>
        ))}
      </div>
    </div>
  );
}

export default function ResourceBlock({ resource = {}, label = '' }) {
  const details = resource && typeof resource === 'object' ? resource : {};
  const link = typeof details.link === 'string' ? details.link.trim() : '';

  return (
    <div className="mt-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-subtle)] p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
        {label || 'Resource reference'}
      </p>
      <dl className="mt-2 space-y-1.5 text-sm">
        {[
          ['Source', details.source],
          ['Unit', details.unit],
          ['Pages', details.pages],
          ['Note', details.note],
        ].map(([name, value]) => (
          <div key={name}>
            <dt className="inline font-medium text-[var(--text)]">{name}: </dt>
            <dd className="inline text-[var(--muted)]">{value || (name === 'Source' ? 'Not provided' : '—')}</dd>
          </div>
        ))}
        {link && (
          <div>
            <dt className="inline font-medium text-[var(--text)]">Link: </dt>
            <dd className="inline">
              {isHttpUrl(link) ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all text-[var(--accent)] hover:underline"
                >
                  {link}
                </a>
              ) : (
                <span className="break-all text-[var(--muted)]">{link}</span>
              )}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
