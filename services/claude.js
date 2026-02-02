const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic();

/**
 * Generate an answer to a question using Claude and provided context chunks
 * @param {string} question - The user's question
 * @param {Array} relevantChunks - Array of relevant document chunks
 * @returns {Promise<{answer: string, tokensUsed: number}>}
 */
async function answerQuestion(question, relevantChunks) {
  if (!relevantChunks || relevantChunks.length === 0) {
    return {
      answer: "I don't have any relevant documents to answer this question. Please upload documents related to your query first.",
      tokensUsed: 0
    };
  }

  const chunksContext = relevantChunks.map((chunk, i) => `
Chunk ${i + 1} (from "${chunk.documentName}", Section ${chunk.chunkIndex + 1}):
${chunk.text}
`).join('\n---\n');

  const prompt = `Answer this question using ONLY the provided document chunks. If the answer isn't in the chunks, say "I don't have that information in the uploaded documents."

Cite sources using this format: [Source: {documentName}, Section {chunkNumber}]

Document Chunks:
${chunksContext}

Question: ${question}

Answer with citations:`;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: prompt
      }
    ]
  });

  const answer = response.content[0].text;
  const tokensUsed = response.usage.input_tokens + response.usage.output_tokens;

  return { answer, tokensUsed };
}

/**
 * Summarize a document or chunk
 * @param {string} text - Text to summarize
 * @param {string} documentName - Name of the document
 * @returns {Promise<{summary: string, tokensUsed: number}>}
 */
async function summarizeDocument(text, documentName) {
  const maxChars = 10000; // Limit text length for summarization
  const truncatedText = text.length > maxChars ? text.substring(0, maxChars) + '...' : text;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 512,
    messages: [
      {
        role: 'user',
        content: `Provide a brief summary (2-3 sentences) of this document titled "${documentName}":\n\n${truncatedText}`
      }
    ]
  });

  const summary = response.content[0].text;
  const tokensUsed = response.usage.input_tokens + response.usage.output_tokens;

  return { summary, tokensUsed };
}

/**
 * Extract key topics/tags from document text
 * @param {string} text - Document text
 * @returns {Promise<{tags: string[], tokensUsed: number}>}
 */
async function extractTags(text) {
  const maxChars = 5000;
  const truncatedText = text.length > maxChars ? text.substring(0, maxChars) + '...' : text;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 128,
    messages: [
      {
        role: 'user',
        content: `Extract 3-5 key topic tags from this text. Return ONLY a comma-separated list of tags, nothing else:\n\n${truncatedText}`
      }
    ]
  });

  const tagsText = response.content[0].text;
  const tags = tagsText.split(',').map(tag => tag.trim().toLowerCase()).filter(tag => tag);
  const tokensUsed = response.usage.input_tokens + response.usage.output_tokens;

  return { tags, tokensUsed };
}

module.exports = {
  answerQuestion,
  summarizeDocument,
  extractTags
};
