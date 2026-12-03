const mammoth = require('mammoth');
const PDFParser = require('pdf2json');

const EXTRACTION_TIMEOUT_MS = 15_000;
const PDF_LINE_Y_TOLERANCE = 0.25;

function getPageText(page) {
  const items = (page.Texts || [])
    .map((item) => ({
      x: Number(item.x),
      y: Number(item.y),
      text: (item.R || [])
        .map((run) => decodeURIComponent(String(run.T || '')))
        .join(''),
    }))
    .filter((item) => Number.isFinite(item.x) && Number.isFinite(item.y) && item.text);
  items.sort((a, b) => a.y - b.y || a.x - b.x);

  const lines = [];
  for (const item of items) {
    let line = lines[lines.length - 1];
    if (!line || Math.abs(item.y - line.y) > PDF_LINE_Y_TOLERANCE) {
      line = { y: item.y, items: [] };
      lines.push(line);
    }
    line.items.push(item);
  }

  return lines
    .map((line) =>
      line.items
        .sort((a, b) => a.x - b.x)
        .map((item) => item.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .join('\n');
}

function extractPdfText(buffer) {
  return new Promise((resolve, reject) => {
    const parser = new PDFParser(null, true);

    parser.once('pdfParser_dataReady', () => {
      try {
        resolve((parser.data.Pages || []).map(getPageText).join('\n\n'));
      } catch (error) {
        reject(error);
      } finally {
        parser.destroy();
      }
    });

    parser.once('pdfParser_dataError', (error) => {
      parser.destroy();
      reject(error?.parserError || new Error('Unable to parse PDF.'));
    });

    try {
      parser.parseBuffer(buffer, 0);
    } catch (error) {
      parser.destroy();
      reject(error);
    }
  });
}

async function extractText(buffer, extension) {
  let timeout;
  const extraction =
    extension === '.docx'
      ? mammoth.extractRawText({ buffer }).then((result) => result.value)
      : extractPdfText(buffer);

  try {
    return await Promise.race([
      extraction,
      new Promise((resolve, reject) => {
        timeout = setTimeout(() => {
          const error = new Error('Document extraction exceeded 15 seconds.');
          error.code = 'EXTRACTION_TIMEOUT';
          reject(error);
        }, EXTRACTION_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { extractText };
