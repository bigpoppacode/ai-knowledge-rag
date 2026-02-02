const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { searchChunks } = require('../services/textSearch');
const { answerQuestion } = require('../services/claude');

// Data file paths
const dataDir = path.join(__dirname, '..', 'data');
const chunksFile = path.join(dataDir, 'chunks.json');
const questionsFile = path.join(dataDir, 'questions.json');
const documentsFile = path.join(dataDir, 'documents.json');

// Helper functions for data persistence
function loadChunks() {
  if (!fs.existsSync(chunksFile)) {
    return [];
  }
  const data = fs.readFileSync(chunksFile, 'utf-8');
  return JSON.parse(data || '[]');
}

function loadQuestions() {
  if (!fs.existsSync(questionsFile)) {
    return [];
  }
  const data = fs.readFileSync(questionsFile, 'utf-8');
  return JSON.parse(data || '[]');
}

function saveQuestions(questions) {
  fs.writeFileSync(questionsFile, JSON.stringify(questions, null, 2));
}

function loadDocuments() {
  if (!fs.existsSync(documentsFile)) {
    return [];
  }
  const data = fs.readFileSync(documentsFile, 'utf-8');
  return JSON.parse(data || '[]');
}

function saveDocuments(documents) {
  fs.writeFileSync(documentsFile, JSON.stringify(documents, null, 2));
}

// POST /api/questions/ask - Ask a question
router.post('/ask', async (req, res) => {
  try {
    const { question, topK = 5 } = req.body;

    if (!question || question.trim().length === 0) {
      return res.status(400).json({ error: 'Question is required' });
    }

    // Load all chunks
    const chunks = loadChunks();

    if (chunks.length === 0) {
      return res.json({
        answer: "No documents have been uploaded yet. Please upload some documents first before asking questions.",
        sources: [],
        tokensUsed: 0
      });
    }

    // Search for relevant chunks
    const relevantChunks = searchChunks(chunks, question, topK);

    // Get answer from Claude
    const { answer, tokensUsed } = await answerQuestion(question, relevantChunks);

    // Update reference counts for documents
    const documents = loadDocuments();
    const referencedDocIds = [...new Set(relevantChunks.map(c => c.documentId))];
    for (const docId of referencedDocIds) {
      const doc = documents.find(d => d.id === docId);
      if (doc) {
        doc.referencedCount = (doc.referencedCount || 0) + 1;
      }
    }
    saveDocuments(documents);

    // Save the question and answer
    const questionRecord = {
      id: uuidv4(),
      question: question.trim(),
      answer,
      sources: relevantChunks.map(c => ({
        documentId: c.documentId,
        documentName: c.documentName,
        chunkIndex: c.chunkIndex,
        score: c.score
      })),
      tokensUsed,
      helpful: null, // null = not rated, true = helpful, false = not helpful
      createdAt: new Date().toISOString()
    };

    const questions = loadQuestions();
    questions.push(questionRecord);
    saveQuestions(questions);

    res.json({
      id: questionRecord.id,
      answer,
      sources: questionRecord.sources,
      tokensUsed
    });
  } catch (error) {
    console.error('Question error:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/questions - Get all questions
router.get('/', (req, res) => {
  try {
    const questions = loadQuestions();
    // Return most recent first
    res.json(questions.reverse());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/questions/:id - Get a specific question
router.get('/:id', (req, res) => {
  try {
    const questions = loadQuestions();
    const question = questions.find(q => q.id === req.params.id);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }
    res.json(question);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/questions/:id/feedback - Rate an answer as helpful or not
router.post('/:id/feedback', (req, res) => {
  try {
    const { helpful } = req.body;
    if (typeof helpful !== 'boolean') {
      return res.status(400).json({ error: 'helpful must be a boolean' });
    }

    const questions = loadQuestions();
    const question = questions.find(q => q.id === req.params.id);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    question.helpful = helpful;
    question.feedbackAt = new Date().toISOString();
    saveQuestions(questions);

    res.json({ success: true, question });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/questions/analytics/summary - Get analytics summary
router.get('/analytics/summary', (req, res) => {
  try {
    const questions = loadQuestions();
    const documents = loadDocuments();

    // Calculate stats
    const totalQuestions = questions.length;
    const helpfulCount = questions.filter(q => q.helpful === true).length;
    const notHelpfulCount = questions.filter(q => q.helpful === false).length;
    const unratedCount = questions.filter(q => q.helpful === null).length;

    // Most referenced documents
    const mostReferenced = documents
      .filter(d => d.referencedCount > 0)
      .sort((a, b) => b.referencedCount - a.referencedCount)
      .slice(0, 5)
      .map(d => ({ name: d.name, count: d.referencedCount }));

    // Total tokens used
    const totalTokens = questions.reduce((sum, q) => sum + (q.tokensUsed || 0), 0);

    // Questions by date (last 7 days)
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const count = questions.filter(q =>
        q.createdAt && q.createdAt.startsWith(dateStr)
      ).length;
      last7Days.push({ date: dateStr, count });
    }

    res.json({
      totalQuestions,
      helpfulCount,
      notHelpfulCount,
      unratedCount,
      helpfulRate: totalQuestions > 0 ? Math.round((helpfulCount / totalQuestions) * 100) : 0,
      mostReferenced,
      totalTokens,
      questionsLast7Days: last7Days,
      totalDocuments: documents.length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/questions/:id - Delete a question
router.delete('/:id', (req, res) => {
  try {
    const questions = loadQuestions();
    const index = questions.findIndex(q => q.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Question not found' });
    }

    questions.splice(index, 1);
    saveQuestions(questions);

    res.json({ success: true, message: 'Question deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
