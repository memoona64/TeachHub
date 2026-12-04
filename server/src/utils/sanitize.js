const sanitizeHtml = require('sanitize-html');

const ALLOWED_HTML_TAGS = ['p', 'br', 'strong', 'em', 'u', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'a'];

function sanitizeBlockHtml(raw, allowedTags = ALLOWED_HTML_TAGS) {
  if (!raw) return '';
  return sanitizeHtml(String(raw), {
    allowedTags,
    allowedAttributes: {
      a: ['href', 'rel', 'target'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedStyles: {},
    transformTags: {
      a: (tagName, attribs) => ({
        tagName: 'a',
        attribs: {
          ...(attribs.href ? { href: attribs.href } : {}),
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      }),
    },
  }).trim();
}

function stripHtml(raw) {
  if (!raw) return '';
  return sanitizeHtml(String(raw), {
    allowedTags: [],
    allowedAttributes: {},
  }).trim();
}

module.exports = { sanitizeBlockHtml, stripHtml };
