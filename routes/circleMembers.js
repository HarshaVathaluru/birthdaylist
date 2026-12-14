const express = require('express');
const router = express.Router();
const db = require('../db');
const authenticateToken = require('../middleware/auth');
const emailService = require('../services/emailService');

// GET all circle members
router.get('/', async (req, res) => {
  try {
    const members = await db.all('SELECT * FROM circle_members ORDER BY name ASC');
    res.json(members);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST add single or batch circle members
router.post('/', authenticateToken, async (req, res) => {
  const { name, email, raw_text } = req.body;

  try {
    const insertSql = `
      INSERT INTO circle_members (name, email)
      VALUES (?, ?)
      ON CONFLICT(email) DO UPDATE SET name = excluded.name
    `;

    let addedCount = 0;

    if (raw_text) {
      const lines = String(raw_text).split(/[\n\r]+/).map(l => l.trim()).filter(Boolean);
      await db.transaction(async (tx) => {
        for (const line of lines) {
          const angleMatch = line.match(/^([^<]+)<([^>]+)>$/);
          if (angleMatch) {
            await tx.run(insertSql, angleMatch[1].trim(), angleMatch[2].trim());
            addedCount++;
          } else if (line.includes(',')) {
            const parts = line.split(',');
            if (parts.length >= 2) {
              const p0 = parts[0].trim();
              const p1 = parts[1].trim();
              if (p1.includes('@')) {
                await tx.run(insertSql, p0, p1);
                addedCount++;
              } else if (p0.includes('@')) {
                await tx.run(insertSql, p1, p0);
                addedCount++;
              }
            }
          } else if (line.includes('@')) {
            await tx.run(insertSql, null, line);
            addedCount++;
          }
        }
      });
      return res.json({ success: true, count: addedCount, message: `Saved ${addedCount} circle member(s)` });
    }

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid email is required' });
    }

    await db.run(insertSql, name ? String(name).trim() : null, String(email).trim());
    res.json({ success: true, message: 'Circle member added successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST trigger manual celebration email for upcoming/selected celebrant to all circle members
router.post('/trigger-broadcast', authenticateToken, async (req, res) => {
  try {
    let { birthday_id, custom_message, days_until } = req.body;
    let birthday = null;

    if (birthday_id) {
      birthday = await db.get('SELECT * FROM birthdays WHERE id = ?', birthday_id);
    } else {
      // Find the nearest upcoming / today's birthday
      const allBirthdays = await db.all('SELECT * FROM birthdays WHERE reminder_enabled = 1');
      if (allBirthdays.length > 0) {
        allBirthdays.sort((a, b) => emailService.calculateDaysUntil(a.date) - emailService.calculateDaysUntil(b.date));
        birthday = allBirthdays[0];
      }
    }

    if (!birthday) {
      return res.status(404).json({ error: 'No celebrants found in the workspace. Please add a birthday first.' });
    }

    let daysUntil = emailService.calculateDaysUntil(birthday.date);
    if (days_until !== undefined && days_until !== null && days_until !== '') {
      const parsedDays = parseInt(days_until, 10);
      if (!isNaN(parsedDays)) {
        daysUntil = parsedDays;
      }
    }

    const result = await emailService.sendBirthdayReminder(birthday, [], daysUntil, custom_message || null);

    if (result.success) {
      const statusLabel = daysUntil === 0 ? "Today's Birthday" : `in ${daysUntil} day${daysUntil !== 1 ? 's' : ''}`;
      res.json({
        success: true,
        message: `Celebration email for ${birthday.name} (${statusLabel}) dispatched to ${result.recipientCount} circle recipient(s)!`,
        recipientCount: result.recipientCount,
        celebrant: birthday.name,
        daysUntil: daysUntil
      });
    } else {
      res.status(500).json({ error: result.error || 'Failed to dispatch emails to circle directory.' });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE circle member
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    await db.run('DELETE FROM circle_members WHERE id = ?', req.params.id);
    res.json({ success: true, message: 'Member deleted from circle directory' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
