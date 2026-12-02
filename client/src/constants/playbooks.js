import DOMPurify from 'dompurify';

export const BLOCK_TYPE_OPTIONS = [
  { value: 'objective', label: 'Objective' },
  { value: 'hook', label: 'Hook' },
  { value: 'activity', label: 'Activity' },
  { value: 'focus-reset', label: 'Focus reset' },
  { value: 'thinking-check', label: 'Thinking check' },
  { value: 'classroom-note', label: 'Classroom note' },
  { value: 'custom', label: 'Custom block' },
];

export const ALL_BLOCK_TYPE_LABELS = {
  objective: 'Objective',
  hook: 'Hook',
  activity: 'Activity',
  'focus-reset': 'Focus reset',
  'thinking-check': 'Thinking check',
  resource: 'Resource',
  'classroom-note': 'Classroom note',
  custom: 'Custom',
};

export const TAG_OPTIONS = [
  { value: 'attention-support', label: 'Attention support' },
  { value: 'low-resource', label: 'Low resource' },
  { value: 'thinking-first', label: 'Thinking first' },
];

export function getBlockLabel(type, customLabel = '') {
  if (type === 'custom') {
    const trimmed = typeof customLabel === 'string' ? customLabel.trim() : '';
    return trimmed || 'Custom';
  }
  return ALL_BLOCK_TYPE_LABELS[type] || 'Activity';
}

export function getTagLabel(tag) {
  const found = TAG_OPTIONS.find((item) => item.value === tag);
  return found ? found.label : tag;
}

export function getTotalDurationMin(blocks = []) {
  return blocks.reduce((sum, block) => sum + (Number(block?.durationMin) || 0), 0);
}

const HTML_TAG_PATTERN = /<\/?(p|br|strong|em|u|h2|h3|ul|ol|li|a)\b/i;

export function normalizeBlockContentToHtml(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (HTML_TAG_PATTERN.test(trimmed)) return trimmed;

  return trimmed
    .split(/\n{2,}/)
    .map((para) => {
      const escaped = para
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br>');
      return `<p>${escaped}</p>`;
    })
    .join('');
}

export function sanitizeBlockHtmlForView(raw) {
  const html = normalizeBlockContentToHtml(raw);
  if (!html) return '';

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') || '';
      if (!/^(https?:\/\/|mailto:)/i.test(href)) {
        node.removeAttribute('href');
      }
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });

  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'u', 'h2', 'h3', 'ul', 'ol', 'li', 'a'],
    ALLOWED_ATTR: ['href', 'rel', 'target'],
    ALLOW_DATA_ATTR: false,
  });

  DOMPurify.removeHook('afterSanitizeAttributes');
  return clean;
}
