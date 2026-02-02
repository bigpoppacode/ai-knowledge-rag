/**
 * Simple keyword-based text search service
 * No vector database needed - uses keyword matching and scoring
 */

/**
 * Extract keywords from a query string
 * Removes common stop words and returns significant terms
 * @param {string} query - The search query
 * @returns {string[]} - Array of keywords
 */
function extractKeywords(query) {
  const stopWords = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
    'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
    'could', 'should', 'may', 'might', 'must', 'shall', 'can', 'need',
    'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it',
    'we', 'they', 'what', 'which', 'who', 'whom', 'whose', 'when', 'where',
    'why', 'how', 'all', 'each', 'every', 'both', 'few', 'more', 'most',
    'other', 'some', 'such', 'no', 'not', 'only', 'own', 'same', 'so',
    'than', 'too', 'very', 'just', 'also', 'now', 'here', 'there'
  ]);

  return query
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word));
}

/**
 * Calculate a relevance score for a chunk based on keyword matches
 * @param {string} text - The chunk text
 * @param {string[]} keywords - Keywords to search for
 * @returns {number} - Relevance score
 */
function scoreChunk(text, keywords) {
  const lowerText = text.toLowerCase();
  let score = 0;

  for (const keyword of keywords) {
    // Count occurrences
    const regex = new RegExp(keyword, 'gi');
    const matches = lowerText.match(regex);
    if (matches) {
      // Each match adds to score
      score += matches.length;

      // Bonus for keyword appearing early in the chunk
      const firstIndex = lowerText.indexOf(keyword);
      if (firstIndex !== -1 && firstIndex < 200) {
        score += 2;
      }

      // Bonus for exact word match (not just substring)
      const wordBoundaryRegex = new RegExp(`\\b${keyword}\\b`, 'gi');
      const exactMatches = lowerText.match(wordBoundaryRegex);
      if (exactMatches) {
        score += exactMatches.length * 2;
      }
    }
  }

  return score;
}

/**
 * Search chunks for relevant content based on keywords
 * @param {Array} chunks - Array of chunk objects with text and metadata
 * @param {string} query - The search query
 * @param {number} topK - Number of top results to return (default 5)
 * @returns {Array} - Top matching chunks with scores
 */
function searchChunks(chunks, query, topK = 5) {
  const keywords = extractKeywords(query);

  if (keywords.length === 0) {
    return [];
  }

  // Score all chunks
  const scoredChunks = chunks.map(chunk => ({
    ...chunk,
    score: scoreChunk(chunk.text, keywords),
    matchedKeywords: keywords.filter(kw =>
      chunk.text.toLowerCase().includes(kw)
    )
  }));

  // Filter out zero-score chunks and sort by score descending
  return scoredChunks
    .filter(chunk => chunk.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/**
 * Search within a specific document
 * @param {Array} chunks - All chunks
 * @param {string} documentId - Document ID to search within
 * @param {string} query - The search query
 * @param {number} topK - Number of results
 * @returns {Array} - Matching chunks from the specified document
 */
function searchWithinDocument(chunks, documentId, query, topK = 5) {
  const docChunks = chunks.filter(chunk => chunk.documentId === documentId);
  return searchChunks(docChunks, query, topK);
}

/**
 * Get all chunks for a specific document
 * @param {Array} chunks - All chunks
 * @param {string} documentId - Document ID
 * @returns {Array} - All chunks for the document
 */
function getDocumentChunks(chunks, documentId) {
  return chunks
    .filter(chunk => chunk.documentId === documentId)
    .sort((a, b) => a.chunkIndex - b.chunkIndex);
}

module.exports = {
  extractKeywords,
  scoreChunk,
  searchChunks,
  searchWithinDocument,
  getDocumentChunks
};
