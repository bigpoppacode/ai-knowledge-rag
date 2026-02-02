const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { extractText, chunkText } = require('../services/pdfParser');
const { getDocumentChunks } = require('../services/textSearch');

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '..', 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['application/pdf', 'text/plain', 'text/markdown'];
  const allowedExtensions = ['.pdf', '.txt', '.md'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedTypes.includes(file.mimetype) || allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF, TXT, and MD files are allowed'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Data file paths
const dataDir = path.join(__dirname, '..', 'data');
const documentsFile = path.join(dataDir, 'documents.json');
const chunksFile = path.join(dataDir, 'chunks.json');

// Helper functions for data persistence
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

function loadChunks() {
  if (!fs.existsSync(chunksFile)) {
    return [];
  }
  const data = fs.readFileSync(chunksFile, 'utf-8');
  return JSON.parse(data || '[]');
}

function saveChunks(chunks) {
  fs.writeFileSync(chunksFile, JSON.stringify(chunks, null, 2));
}

// GET /api/documents - List all documents
router.get('/', (req, res) => {
  try {
    const documents = loadDocuments();
    res.json(documents);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/documents/:id - Get a specific document
router.get('/:id', (req, res) => {
  try {
    const documents = loadDocuments();
    const doc = documents.find(d => d.id === req.params.id);
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }
    res.json(doc);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/documents/:id/chunks - Get chunks for a document
router.get('/:id/chunks', (req, res) => {
  try {
    const chunks = loadChunks();
    const docChunks = getDocumentChunks(chunks, req.params.id);
    res.json(docChunks);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/documents/upload - Upload a new document
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const { category, team, project } = req.body;
    const filePath = req.file.path;
    const originalName = req.file.originalname;

    // Extract text from the file
    const extractedText = await extractText(filePath, req.file.mimetype);

    // Chunk the text into 500-word segments
    const textChunks = chunkText(extractedText, 500);

    // Create document record
    const documentId = uuidv4();
    const document = {
      id: documentId,
      name: originalName,
      filename: req.file.filename,
      filePath: filePath,
      mimeType: req.file.mimetype,
      size: req.file.size,
      category: category || 'uncategorized',
      team: team || '',
      project: project || '',
      uploadedAt: new Date().toISOString(),
      chunkCount: textChunks.length,
      wordCount: extractedText.split(/\s+/).length,
      referencedCount: 0
    };

    // Create chunk records
    const chunks = textChunks.map((chunk, index) => ({
      id: uuidv4(),
      documentId: documentId,
      documentName: originalName,
      chunkIndex: index,
      text: chunk.text,
      wordCount: chunk.wordCount
    }));

    // Save to JSON files
    const documents = loadDocuments();
    documents.push(document);
    saveDocuments(documents);

    const allChunks = loadChunks();
    allChunks.push(...chunks);
    saveChunks(allChunks);

    res.json({
      success: true,
      document,
      chunksCreated: chunks.length
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/documents/:id - Update document metadata
router.put('/:id', (req, res) => {
  try {
    const documents = loadDocuments();
    const index = documents.findIndex(d => d.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const { category, team, project } = req.body;
    if (category) documents[index].category = category;
    if (team !== undefined) documents[index].team = team;
    if (project !== undefined) documents[index].project = project;

    saveDocuments(documents);
    res.json(documents[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/documents/:id - Delete a document
router.delete('/:id', (req, res) => {
  try {
    const documents = loadDocuments();
    const index = documents.findIndex(d => d.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const doc = documents[index];

    // Delete the file
    if (fs.existsSync(doc.filePath)) {
      fs.unlinkSync(doc.filePath);
    }

    // Remove document
    documents.splice(index, 1);
    saveDocuments(documents);

    // Remove associated chunks
    let chunks = loadChunks();
    chunks = chunks.filter(c => c.documentId !== req.params.id);
    saveChunks(chunks);

    res.json({ success: true, message: 'Document deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/documents/search/:query - Search documents by keyword
router.get('/search/:query', (req, res) => {
  try {
    const documents = loadDocuments();
    const query = req.params.query.toLowerCase();

    const results = documents.filter(doc =>
      doc.name.toLowerCase().includes(query) ||
      doc.category.toLowerCase().includes(query) ||
      (doc.team && doc.team.toLowerCase().includes(query)) ||
      (doc.project && doc.project.toLowerCase().includes(query))
    );

    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
