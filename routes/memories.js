const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/memories - Fetch all memories
router.get('/', async (req, res) => {
  try {
    const memories = await db.all('SELECT * FROM memories ORDER BY created_at DESC');
    res.json(memories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/memories - Add a new memory
router.post('/', async (req, res) => {
  const { title, category, caption, author_name, date_str, photo_data, badge_tag } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Memory title is required' });
  }

  const memoryTitle = title.trim().slice(0, 100);
  const memoryCategory = (category || 'celebrations').toLowerCase().trim();
  const memoryCaption = (caption || '').trim().slice(0, 600);
  const memoryAuthor = (author_name || 'Circle Member').trim().slice(0, 50);
  const memoryDate = (date_str || new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })).trim();
  const memoryPhoto = photo_data || null;
  const memoryBadge = (badge_tag || 'TEAM HIGHLIGHT').trim().toUpperCase().slice(0, 30);

  try {
    const info = await db.run(`
      INSERT INTO memories (title, category, caption, author_name, date_str, photo_data, badge_tag)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, memoryTitle, memoryCategory, memoryCaption, memoryAuthor, memoryDate, memoryPhoto, memoryBadge);
    const newMemory = await db.get('SELECT * FROM memories WHERE id = ?', info.lastInsertRowid);
    res.status(201).json(newMemory);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/memories/purge/older-than?days=30
router.delete('/purge/older-than', async (req, res) => {
  const days = parseInt(req.query.days || (req.body && req.body.days), 10) || 30;
  try {
    const sql = db.isPostgres
      ? "DELETE FROM memories WHERE created_at < NOW() - (CAST(? AS INTEGER) * INTERVAL '1 day')"
      : "DELETE FROM memories WHERE created_at < datetime('now', '-' || ? || ' days')";
    const result = await db.run(sql, days);
    res.json({
      purgedCount: result.changes,
      message: `Successfully deleted ${result.changes} memory/memories older than ${days} days.`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/memories/purge/all
router.delete('/purge/all', async (req, res) => {
  try {
    const result = await db.run('DELETE FROM memories');
    res.json({
      purgedCount: result.changes,
      message: `Successfully deleted all ${result.changes} memories.`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/memories/:id
router.delete('/:id', async (req, res) => {
  try {
    const result = await db.run('DELETE FROM memories WHERE id = ?', req.params.id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Memory not found' });
    }
    res.json({ message: 'Memory deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
