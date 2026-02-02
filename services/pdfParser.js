const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');

/**
 * Extract text from a PDF file
 * @param {string} filePath - Path to the PDF file
 * @returns {Promise<string>} - Extracted text
 */
async function extractFromPdf(filePath) {
  const dataBuffer = fs.readFileSync(filePath);
  const data = await pdfParse(dataBuffer);
  return data.text;
}

/**
 * Extract text from a text file (TXT or MD)
 * @param {string} filePath - Path to the text file
 * @returns {Promise<string>} - File content
 */
async function extractFromText(filePath) {
  return fs.readFileSync(filePath, 'utf-8');
}

/**
 * Extract text from any supported file type
 * @param {string} filePath - Path to the file
 * @param {string} mimeType - File mime type
 * @returns {Promise<string>} - Extracted text
 */
async function extractText(filePath, mimeType) {
  const ext = path.extname(filePath).toLowerCase();

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    return extractFromPdf(filePath);
  } else if (ext === '.txt' || ext === '.md' || mimeType === 'text/plain' || mimeType === 'text/markdown') {
    return extractFromText(filePath);
  } else {
    throw new Error(`Unsupported file type: ${ext}`);
  }
}

/**
 * Chunk text into segments of approximately targetWords words
 * @param {string} text - Text to chunk
 * @param {number} targetWords - Target number of words per chunk (default 500)
 * @returns {Array<{text: string, wordCount: number, chunkIndex: number}>} - Array of chunks
 */
function chunkText(text, targetWords = 500) {
  // Split into paragraphs first to maintain some structure
  const paragraphs = text.split(/\n\n+/).filter(p => p.trim());

  const chunks = [];
  let currentChunk = '';
  let currentWordCount = 0;
  let chunkIndex = 0;

  for (const paragraph of paragraphs) {
    const paragraphWords = paragraph.split(/\s+/).filter(w => w).length;

    // If adding this paragraph would exceed target and we have content, save current chunk
    if (currentWordCount + paragraphWords > targetWords && currentChunk) {
      chunks.push({
        text: currentChunk.trim(),
        wordCount: currentWordCount,
        chunkIndex: chunkIndex++
      });
      currentChunk = '';
      currentWordCount = 0;
    }

    // If paragraph itself is larger than target, split it
    if (paragraphWords > targetWords) {
      const words = paragraph.split(/\s+/);
      for (let i = 0; i < words.length; i += targetWords) {
        const slice = words.slice(i, i + targetWords).join(' ');
        const sliceWordCount = Math.min(targetWords, words.length - i);

        if (currentChunk) {
          // Add to existing chunk if it has room
          if (currentWordCount + sliceWordCount <= targetWords * 1.2) {
            currentChunk += '\n\n' + slice;
            currentWordCount += sliceWordCount;
          } else {
            chunks.push({
              text: currentChunk.trim(),
              wordCount: currentWordCount,
              chunkIndex: chunkIndex++
            });
            currentChunk = slice;
            currentWordCount = sliceWordCount;
          }
        } else {
          currentChunk = slice;
          currentWordCount = sliceWordCount;
        }
      }
    } else {
      // Add paragraph to current chunk
      if (currentChunk) {
        currentChunk += '\n\n' + paragraph;
      } else {
        currentChunk = paragraph;
      }
      currentWordCount += paragraphWords;
    }
  }

  // Don't forget the last chunk
  if (currentChunk) {
    chunks.push({
      text: currentChunk.trim(),
      wordCount: currentWordCount,
      chunkIndex: chunkIndex
    });
  }

  return chunks;
}

module.exports = {
  extractText,
  extractFromPdf,
  extractFromText,
  chunkText
};
