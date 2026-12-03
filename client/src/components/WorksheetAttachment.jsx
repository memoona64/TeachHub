function formatFileSize(size) {
  const bytes = Number(size) || 0;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function WorksheetAttachment({ attachment }) {
  if (!attachment?.name) return null;

  let safeUrl = '';
  try {
    const parsedUrl = new URL(attachment.url);
    if (
      parsedUrl.protocol === 'https:' &&
      parsedUrl.hostname === 'res.cloudinary.com'
    ) {
      safeUrl = parsedUrl.href;
    }
  } catch {
    safeUrl = '';
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      {safeUrl ? (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[var(--accent)] hover:underline"
        >
          {attachment.name}
        </a>
      ) : (
        <span className="font-medium text-[var(--text)]">{attachment.name}</span>
      )}
      {attachment.size > 0 && (
        <span className="text-[13px] text-[var(--muted)]">
          {formatFileSize(attachment.size)}
        </span>
      )}
    </div>
  );
}
