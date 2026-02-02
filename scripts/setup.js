#!/usr/bin/env node

/**
 * Setup script for AI Document Q&A System (Knowledge RAG)
 * Creates required directories and initializes data files
 * 
 * Run automatically after npm install, or manually with: npm run setup
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');

// Directories to create
const directories = [
  'data',
  'uploads',
  'screenshots'
];

// Initial data files
const dataFiles = {
  'data/documents.json': '[]',
  'data/chunks.json': '[]',
  'data/questions.json': '[]'
};

console.log('🚀 Setting up AI Document Q&A System...\n');

// Create directories
directories.forEach(dir => {
  const dirPath = path.join(ROOT_DIR, dir);
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    console.log(`✅ Created directory: ${dir}/`);
  } else {
    console.log(`📁 Directory exists: ${dir}/`);
  }
});

// Create .gitkeep files to preserve empty directories in git
directories.forEach(dir => {
  const gitkeepPath = path.join(ROOT_DIR, dir, '.gitkeep');
  if (!fs.existsSync(gitkeepPath)) {
    fs.writeFileSync(gitkeepPath, '');
  }
});

// Initialize data files if they don't exist
Object.entries(dataFiles).forEach(([file, content]) => {
  const filePath = path.join(ROOT_DIR, file);
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, content);
    console.log(`✅ Created data file: ${file}`);
  } else {
    console.log(`📄 Data file exists: ${file}`);
  }
});

// Check for .env file
const envPath = path.join(ROOT_DIR, '.env');
if (!fs.existsSync(envPath)) {
  console.log('\n⚠️  No .env file found!');
  console.log('   Copy .env.example to .env and add your API key:');
  console.log('   cp .env.example .env\n');
} else {
  console.log('\n✅ .env file found');
}

console.log('\n🎉 Setup complete! Run "npm start" to start the server.\n');

