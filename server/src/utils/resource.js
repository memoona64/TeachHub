const { stripHtml } = require('./sanitize');

function isHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
    return ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname);
  } catch {
    return false;
  }
}

function normalizeResource(raw = {}) {
  if (!raw || typeof raw !== 'object') raw = {};
  const text = (value) => stripHtml(typeof value === 'string' ? value.trim() : '');
  const link = text(raw.link);
  return {
    source: text(raw.source),
    unit: text(raw.unit),
    pages: text(raw.pages),
    note: text(raw.note),
    link: link && isHttpUrl(link) ? link : '',
  };
}

function validateResourceBlocks(blocks) {
  if (!Array.isArray(blocks)) return '';
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (block?.type !== 'resource') continue;
    const resource = block.resource || {};
    if (typeof resource.source !== 'string' || !resource.source.trim()) {
      return `Source is required for resource block ${index + 1}.`;
    }
    if (
      resource.link !== undefined &&
      resource.link !== null &&
      resource.link !== '' &&
      (typeof resource.link !== 'string' || (resource.link.trim() && !isHttpUrl(resource.link)))
    ) {
      return `Link in resource block ${index + 1} must be a valid http or https URL.`;
    }
  }
  return '';
}

module.exports = { isHttpUrl, normalizeResource, validateResourceBlocks };
