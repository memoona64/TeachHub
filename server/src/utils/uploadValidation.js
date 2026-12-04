const path = require('path');

const MAX_FILE_SIZE = 4 * 1024 * 1024;
const MAX_EXTRACTED_TEXT_LENGTH = 8000;
const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function isDocx(buffer) {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04 &&
    buffer.includes(Buffer.from('[Content_Types].xml')) &&
    buffer.includes(Buffer.from('word/document.xml'))
  );
}

function detectSupportedFile(buffer, originalName, allowedExtensions) {
  const extension = path.extname(originalName || '').toLowerCase();
  if (!allowedExtensions.includes(extension)) return null;

  if (
    extension === '.pdf' &&
    buffer.length >= 5 &&
    buffer.subarray(0, 5).toString('ascii') === '%PDF-'
  ) {
    return { extension, mime: 'application/pdf' };
  }

  if (extension === '.docx' && isDocx(buffer)) {
    return { extension, mime: DOCX_MIME };
  }

  if (
    extension === '.png' &&
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { extension, mime: 'image/png' };
  }

  if (
    ['.jpg', '.jpeg'].includes(extension) &&
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { extension, mime: 'image/jpeg' };
  }

  if (
    extension === '.webp' &&
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { extension, mime: 'image/webp' };
  }

  return null;
}

function truncateText(text) {
  const normalized = String(text || '').replace(/\r\n?/g, '\n').trim();
  return {
    text: normalized.slice(0, MAX_EXTRACTED_TEXT_LENGTH),
    truncated: normalized.length > MAX_EXTRACTED_TEXT_LENGTH,
  };
}

module.exports = {
  DOCX_MIME,
  MAX_FILE_SIZE,
  MAX_EXTRACTED_TEXT_LENGTH,
  detectSupportedFile,
  truncateText,
};
