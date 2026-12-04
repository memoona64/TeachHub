export function formatFileSize(size) {
  const bytes = Number(size) || 0;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getAttachmentType(attachment) {
  const extension = attachment.name?.split('.').pop()?.toLowerCase();
  if (attachment.mime === 'application/pdf' || extension === 'pdf') {
    return { label: 'PDF', preview: true };
  }
  if (attachment.mime?.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(extension)) {
    return {
      label: extension === 'jpeg' ? 'JPG' : (extension || 'Image').toUpperCase(),
      preview: true,
    };
  }
  return { label: 'DOCX', preview: false };
}

function sanitizeDownloadName(name) {
  const filename = String(name || 'worksheet.docx').split(/[\\/]/).pop();
  const basename = filename.replace(/\.[a-zA-Z0-9]+$/, '');
  const safeBasename = basename
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '') || 'worksheet';
  return safeBasename;
}

export default function WorksheetAttachment({ attachment }) {
  if (!attachment?.name) return null;
  const fileType = getAttachmentType(attachment);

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
  const hasPublicIdExtension = /\.docx$/i.test(attachment.publicId || '');
  const downloadUrl = safeUrl && !fileType.preview && hasPublicIdExtension
    ? safeUrl.replace(
        '/upload/',
        `/upload/fl_attachment:${encodeURIComponent(sanitizeDownloadName(attachment.name))}/`
      )
    : safeUrl;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      {safeUrl ? (
        <a
          href={downloadUrl}
          target={fileType.preview ? '_blank' : undefined}
          rel={fileType.preview ? 'noopener noreferrer' : undefined}
          download={!fileType.preview ? attachment.name : undefined}
          className="font-medium text-[var(--accent)] hover:underline"
        >
          {fileType.preview ? 'View' : 'Download'}
        </a>
      ) : (
        <span className="font-medium text-[var(--muted)]">
          {fileType.preview ? 'View' : 'Download'} unavailable
        </span>
      )}
      <span className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--muted)]">
        {fileType.label}
      </span>
      <span className="font-medium text-[var(--text)]">{attachment.name}</span>
      {attachment.size > 0 && (
        <span className="text-[13px] text-[var(--muted)]">
          {formatFileSize(attachment.size)}
        </span>
      )}
    </div>
  );
}
