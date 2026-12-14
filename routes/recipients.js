const express = require('express');
const router = express.Router();
const db = require('../db');
const authenticateToken = require('../middleware/auth');

router.use(authenticateToken);

router.get('/birthday/:birthdayId', async (req, res) => {
  try {
    const recipients = await db.all('SELECT * FROM recipients WHERE birthday_id = ?', req.params.birthdayId);
    res.json(recipients);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  const { birthday_id, email, name } = req.body;
  try {
    const info = await db.run('INSERT INTO recipients (birthday_id, email, name) VALUES (?, ?, ?)', birthday_id, email, name);
    res.status(201).json({ id: info.lastInsertRowid, birthday_id, email, name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  const { email, name } = req.body;
  try {
    await db.run('UPDATE recipients SET email = ?, name = ? WHERE id = ?', email, name, req.params.id);
    res.json({ id: req.params.id, email, name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await db.run('DELETE FROM recipients WHERE id = ?', req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
