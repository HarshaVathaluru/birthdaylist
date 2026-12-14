const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../db');
const authenticateToken = require('../middleware/auth');
const emailService = require('../services/emailService');

const useInDbPhotoStorage = db.isPostgres || db.isVercel;

const storage = useInDbPhotoStorage
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: function (req, file, cb) {
        const dest = (db && db.uploadsDir) ? db.uploadsDir : path.join(__dirname, '..', 'uploads');
        if (!fs.existsSync(dest)) {
          fs.mkdirSync(dest, { recursive: true });
        }
        cb(null, dest);
      },
      filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
      }
    });

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only images are allowed'));
    }
  }
});

function formatPhotoUrl(photo) {
  if (!photo) return null;
  if (
    photo.startsWith('data:') ||
    photo.startsWith('http://') ||
    photo.startsWith('https://') ||
    photo.startsWith('/uploads/')
  ) {
    return photo;
  }
  return `/uploads/${photo}`;
}

function fileToStoredPhoto(file) {
  if (!file) return null;
  if (useInDbPhotoStorage && file.buffer) {
    const mime = file.mimetype || 'image/jpeg';
    return `data:${mime};base64,${file.buffer.toString('base64')}`;
  }
  return file.filename || null;
}

const MONTH_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12
};

function normalizeDateStr(dateStr) {
  if (!dateStr) return '01-01';
  let str = String(dateStr).trim().toLowerCase();
  if (!str) return '01-01';

  // 1. Check for month names (e.g., '24 Sep 1995', 'September 24 1998', '24th September')
  for (const [mName, mNum] of Object.entries(MONTH_MAP)) {
    const reg = new RegExp('(^|[^a-z])' + mName + '([^a-z]|$)', 'i');
    if (reg.test(str)) {
      const cleaned = str.replace(/(?:st|nd|rd|th)/gi, ' ');
      const nums = cleaned.match(/\d+/g);
      if (nums && nums.length > 0) {
        let day = parseInt(nums[0], 10);
        let year = null;
        if (day > 31) {
          year = day;
          if (nums.length > 1) day = parseInt(nums[1], 10);
        } else if (nums.length > 1) {
          const second = parseInt(nums[1], 10);
          if (second > 31) year = second;
        }
        if (day >= 1 && day <= 31) {
          const mm = String(mNum).padStart(2, '0');
          const dd = String(day).padStart(2, '0');
          return year ? `${year}-${mm}-${dd}` : `${mm}-${dd}`;
        }
      }
    }
  }

  // 2. Handle ISO date strings (e.g., '1995-09-24T00:00:00.000Z')
  if (str.includes('t')) {
    str = str.split('t')[0];
  }

  // 3. 4-digit compact strings like '0924'
  if (/^\d{4}$/.test(str)) {
    const p1 = parseInt(str.substring(0, 2), 10);
    const p2 = parseInt(str.substring(2, 4), 10);
    if (p1 >= 1 && p1 <= 12 && p2 >= 1 && p2 <= 31) {
      return String(p1).padStart(2, '0') + '-' + String(p2).padStart(2, '0');
    }
  }

  // 4. Split on any separator: '-', '/', '.', or whitespace
  const parts = str.split(/[-/.\s]+/).filter(Boolean).map(p => parseInt(p, 10)).filter(n => !isNaN(n));
  if (parts.length === 0) return '01-01';

  if (parts.length >= 3) {
    let [p1, p2, p3] = parts;
    let year = null, month, day;

    if (p1 > 31) {
      // YYYY-MM-DD or YYYY-DD-MM
      year = p1;
      if (p2 <= 12 && p3 <= 31) {
        month = p2; day = p3;
      } else if (p3 <= 12 && p2 <= 31) {
        month = p3; day = p2;
      } else {
        month = p2; day = p3;
      }
    } else if (p3 > 31) {
      // DD-MM-YYYY or MM-DD-YYYY
      year = p3;
      if (p1 > 12 && p2 <= 12) {
        day = p1; month = p2;
      } else if (p2 > 12 && p1 <= 12) {
        month = p1; day = p2;
      } else {
        day = p1; month = p2;
      }
    } else {
      month = p1; day = p2;
    }

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const mm = String(month).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      return year ? `${year}-${mm}-${dd}` : `${mm}-${dd}`;
    }
  } else if (parts.length === 2) {
    let [p1, p2] = parts;
    let month, day;
    if (p1 > 12 && p2 <= 12) {
      day = p1; month = p2;
    } else if (p2 > 12 && p1 <= 12) {
      month = p1; day = p2;
    } else {
      month = p1; day = p2;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    }
  }

  return '01-01';
}

function calculateDaysUntil(dateStr) {
  if (!dateStr) return 999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const norm = normalizeDateStr(dateStr);
  const parts = norm.split('-').map(Number);
  let month, day;
  if (parts.length === 3) {
    month = parts[1];
    day = parts[2];
  } else if (parts.length === 2) {
    month = parts[0];
    day = parts[1];
  } else {
    return 999;
  }

  let nextBday = new Date(today.getFullYear(), month - 1, day);
  nextBday.setHours(0, 0, 0, 0);

  if (nextBday < today) {
    nextBday.setFullYear(today.getFullYear() + 1);
  }

  const diffTime = nextBday - today;
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
}

// GET all birthdays
router.get('/', async (req, res) => {
  try {
    const birthdays = await db.all('SELECT * FROM birthdays');
    const allRecipients = await db.all('SELECT * FROM recipients');
    const recipientsByBirthday = new Map();
    for (const r of allRecipients) {
      if (!recipientsByBirthday.has(r.birthday_id)) {
        recipientsByBirthday.set(r.birthday_id, []);
      }
      recipientsByBirthday.get(r.birthday_id).push(r);
    }

    const result = birthdays.map(b => ({
      ...b,
      date: normalizeDateStr(b.date),
      photo: formatPhotoUrl(b.photo),
      days_until: calculateDaysUntil(b.date),
      recipients: recipientsByBirthday.get(b.id) || []
    }));

    result.sort((a, b) => a.days_until - b.days_until);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET/POST trigger the automated daily 7 AM check on-demand (used by cron, external webhooks, or admin test)
router.all('/run-cron', async (req, res) => {
  try {
    const result = await emailService.runDailyBirthdayCheck();
    if (result.success) {
      res.json({
        success: true,
        message: `Daily birthday reminder check completed. Dispatched alerts for ${result.celebrantCount || 0} celebrant(s) (${result.sentCount || 0} emails).`,
        celebrantCount: result.celebrantCount || 0,
        sentCount: result.sentCount || 0,
        triggered: result.triggered || []
      });
    } else {
      res.status(500).json({ success: false, error: result.error });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET export CSV
router.get('/export/csv', authenticateToken, async (req, res) => {
  try {
    const list = await db.all('SELECT * FROM birthdays ORDER BY name ASC');
    const rows = [
      ['Name', 'Email', 'Date', 'AdvanceAlertDays', 'Notes', 'ReminderEnabled'].join(',')
    ];

    for (const b of list) {
      const escapedName = `"${(b.name || '').replace(/"/g, '""')}"`;
      const escapedEmail = `"${(b.email || '').replace(/"/g, '""')}"`;
      const escapedNotes = `"${(b.notes || '').replace(/"/g, '""')}"`;
      const alertDays = b.remind_days_before || 2;
      rows.push([escapedName, escapedEmail, b.date, alertDays, escapedNotes, b.reminder_enabled].join(','));
    }

    const csvContent = rows.join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="Zenitude_Birthdays.csv"');
    res.send(csvContent);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST bulk import birthdays
router.post('/bulk-import', authenticateToken, async (req, res) => {
  const { birthdays } = req.body;
  if (!Array.isArray(birthdays) || birthdays.length === 0) {
    return res.status(400).json({ error: 'Array of birthdays required' });
  }

  try {
    const insertBirthdaySql = `
      INSERT INTO birthdays (name, email, date, remind_days_before, photo, notes, reminder_enabled)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    const updateBirthdaySql = `
      UPDATE birthdays 
      SET email = COALESCE(?, email), 
          date = ?, 
          remind_days_before = ?, 
          photo = COALESCE(?, photo),
          notes = COALESCE(?, notes), 
          reminder_enabled = ?
      WHERE id = ?
    `;
    const findExistingSql = `
      SELECT id FROM birthdays 
      WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))
         OR (email IS NOT NULL AND email != '' AND LOWER(TRIM(email)) = LOWER(TRIM(?)))
    `;
    const insertRecipientSql = `
      INSERT INTO recipients (birthday_id, email, name)
      VALUES (?, ?, ?)
    `;

    let importedCount = 0;
    let updatedCount = 0;

    await db.transaction(async (tx) => {
      for (const item of birthdays) {
        if (!item.name || !item.date) continue;
        const name = String(item.name).trim();
        const date = normalizeDateStr(String(item.date).trim());
        const email = item.email ? String(item.email).trim() : null;
        const notes = item.notes ? String(item.notes).trim() : null;
        const photo = (item.photo && (String(item.photo).startsWith('data:') || String(item.photo).startsWith('http'))) ? String(item.photo) : null;
        const alertDays = item.remind_days_before ? parseInt(item.remind_days_before, 10) : (item.advance_days ? parseInt(item.advance_days, 10) : 2);
        const reminder = item.reminder_enabled !== undefined ? (item.reminder_enabled ? 1 : 0) : (item.is_active !== undefined ? (item.is_active ? 1 : 0) : 1);

        const existing = await tx.get(findExistingSql, name, email || '');
        let birthdayId;
        if (existing) {
          await tx.run(updateBirthdaySql, email, date, alertDays, photo, notes, reminder, existing.id);
          birthdayId = existing.id;
          updatedCount++;
        } else {
          const info = await tx.run(insertBirthdaySql, name, email, date, alertDays, photo, notes, reminder);
          birthdayId = info.lastInsertRowid;
          importedCount++;
        }

        if (Array.isArray(item.recipients)) {
          for (const r of item.recipients) {
            const rEmail = typeof r === 'string' ? r.trim() : (r.email ? String(r.email).trim() : '');
            const rName = typeof r === 'object' && r.name ? String(r.name).trim() : null;
            if (rEmail) {
              await tx.run(insertRecipientSql, birthdayId, rEmail, rName);
            }
          }
        } else if (typeof item.recipients === 'string' && item.recipients.trim()) {
          const emails = item.recipients.split(';').map(e => e.trim()).filter(Boolean);
          for (const em of emails) {
            await tx.run(insertRecipientSql, birthdayId, em, null);
          }
        }
      }
    });

    const total = importedCount + updatedCount;
    res.json({
      success: true,
      count: total,
      importedCount,
      updatedCount,
      message: `Successfully processed ${total} celebrant record(s) (${importedCount} new, ${updatedCount} updated)!`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET celebrant photo (serves DB-stored base64 images or local upload files for email embeds)
router.get('/:id/photo', async (req, res) => {
  try {
    const birthday = await db.get('SELECT photo FROM birthdays WHERE id = ?', req.params.id);
    if (!birthday || !birthday.photo) {
      return res.status(404).send('Photo not found');
    }

    if (birthday.photo.startsWith('data:')) {
      const match = birthday.photo.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) return res.status(404).send('Invalid photo');
      const mimeType = match[1];
      const buffer = Buffer.from(match[2], 'base64');
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(buffer);
    }

    if (birthday.photo.startsWith('http://') || birthday.photo.startsWith('https://')) {
      return res.redirect(birthday.photo);
    }

    const uploadsPath = (db && db.uploadsDir) ? db.uploadsDir : path.join(__dirname, '..', 'uploads');
    const cleanPhoto = birthday.photo.replace(/^\/+/, '').replace(/^uploads\//, '');
    const filePath = path.join(uploadsPath, cleanPhoto);
    if (fs.existsSync(filePath)) {
      return res.sendFile(filePath);
    }
    return res.status(404).send('Photo file not found');
  } catch (err) {
    res.status(500).send('Error loading photo');
  }
});

// GET single birthday
router.get('/:id', async (req, res) => {
  try {
    const birthday = await db.get('SELECT * FROM birthdays WHERE id = ?', req.params.id);
    if (!birthday) {
      return res.status(404).json({ error: 'Birthday not found' });
    }

    const recipients = await db.all('SELECT * FROM recipients WHERE birthday_id = ?', birthday.id);
    res.json({
      ...birthday,
      date: normalizeDateStr(birthday.date),
      photo: formatPhotoUrl(birthday.photo),
      days_until: calculateDaysUntil(birthday.date),
      recipients
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function parseRecipientsInput(input) {
  if (!input) return [];
  let list = input;
  if (typeof input === 'string') {
    try {
      list = JSON.parse(input);
    } catch (e) {
      list = input.split(/[\n\r]+/).map(l => l.trim()).filter(Boolean);
    }
  }

  if (!Array.isArray(list)) return [];

  const results = [];
  for (const item of list) {
    if (!item) continue;
    if (typeof item === 'object' && item.email) {
      const email = String(item.email).trim();
      const name = item.name ? String(item.name).trim() : null;
      if (email && email.includes('@')) results.push({ name, email });
    } else if (typeof item === 'string') {
      const line = item.trim();
      // Match "Name <email@domain.com>"
      const angleMatch = line.match(/^([^<]+)<([^>]+)>$/);
      if (angleMatch) {
        results.push({ name: angleMatch[1].trim(), email: angleMatch[2].trim() });
      } else if (line.includes(',')) {
        const parts = line.split(',');
        if (parts.length >= 2) {
          const p0 = parts[0].trim();
          const p1 = parts[1].trim();
          if (p1.includes('@')) {
            results.push({ name: p0, email: p1 });
          } else if (p0.includes('@')) {
            results.push({ name: p1, email: p0 });
          }
        }
      } else if (line.includes('@')) {
        results.push({ name: null, email: line });
      }
    }
  }
  return results;
}

// POST new birthday
router.post('/', authenticateToken, upload.single('photo'), async (req, res) => {
  const { name, email, date, remind_days_before, notes, reminder_enabled, recipients, photo_data } = req.body;
  const photo = req.file ? fileToStoredPhoto(req.file) : (photo_data && String(photo_data).startsWith('data:') ? String(photo_data) : null);
  const reminder = reminder_enabled === 'false' || reminder_enabled === '0' ? 0 : 1;
  const normalizedDate = normalizeDateStr(date);
  const celebrantEmail = email ? email.trim() : null;
  const alertDays = parseInt(remind_days_before || 2, 10);

  try {
    const info = await db.run(
      'INSERT INTO birthdays (name, email, date, remind_days_before, photo, notes, reminder_enabled) VALUES (?, ?, ?, ?, ?, ?, ?)',
      name, celebrantEmail, normalizedDate, alertDays, photo, notes, reminder
    );
    const birthdayId = info.lastInsertRowid;

    if (recipients) {
      const contactList = parseRecipientsInput(recipients);
      for (const c of contactList) {
        if (c.email) {
          await db.run('INSERT INTO recipients (birthday_id, email, name) VALUES (?, ?, ?)', birthdayId, c.email, c.name);
        }
      }
    }

    const newBirthday = await db.get('SELECT * FROM birthdays WHERE id = ?', birthdayId);
    res.status(201).json({
      ...newBirthday,
      date: normalizeDateStr(newBirthday.date),
      photo: formatPhotoUrl(newBirthday.photo),
      days_until: calculateDaysUntil(newBirthday.date)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update birthday
router.put('/:id', authenticateToken, upload.single('photo'), async (req, res) => {
  const { name, email, date, remind_days_before, notes, reminder_enabled, recipients, remove_photo, photo_data } = req.body;
  const id = req.params.id;
  const reminder = reminder_enabled === 'false' || reminder_enabled === '0' ? 0 : 1;
  const normalizedDate = normalizeDateStr(date);
  const celebrantEmail = email ? email.trim() : null;
  const alertDays = parseInt(remind_days_before || 2, 10);

  try {
    const existing = await db.get('SELECT * FROM birthdays WHERE id = ?', id);
    if (!existing) {
      return res.status(404).json({ error: 'Birthday not found' });
    }

    const unlinkLocalPhoto = (photoVal) => {
      if (photoVal && !photoVal.startsWith('http') && !photoVal.startsWith('data:')) {
        const uploadsPath = (db && db.uploadsDir) ? db.uploadsDir : path.join(__dirname, '..', 'uploads');
        const oldPath = path.join(uploadsPath, photoVal.replace(/^\/+/, '').replace(/^uploads\//, ''));
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
    };

    let photo = existing.photo;
    if (req.file) {
      photo = fileToStoredPhoto(req.file);
      unlinkLocalPhoto(existing.photo);
    } else if (photo_data && String(photo_data).startsWith('data:')) {
      photo = String(photo_data);
      unlinkLocalPhoto(existing.photo);
    } else if (remove_photo === '1' || remove_photo === 'true') {
      unlinkLocalPhoto(existing.photo);
      photo = null;
    }

    await db.run(
      'UPDATE birthdays SET name = ?, email = ?, date = ?, remind_days_before = ?, photo = ?, notes = ?, reminder_enabled = ? WHERE id = ?',
      name, celebrantEmail, normalizedDate, alertDays, photo, notes, reminder, id
    );

    if (recipients !== undefined) {
      await db.run('DELETE FROM recipients WHERE birthday_id = ?', id);
      const contactList = parseRecipientsInput(recipients);
      for (const c of contactList) {
        if (c.email) {
          await db.run('INSERT INTO recipients (birthday_id, email, name) VALUES (?, ?, ?)', id, c.email, c.name);
        }
      }
    }

    const updated = await db.get('SELECT * FROM birthdays WHERE id = ?', id);
    res.json({
      ...updated,
      date: normalizeDateStr(updated.date),
      photo: formatPhotoUrl(updated.photo),
      days_until: calculateDaysUntil(updated.date)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE birthday
router.delete('/:id', authenticateToken, async (req, res) => {
  const id = req.params.id;

  try {
    const existing = await db.get('SELECT * FROM birthdays WHERE id = ?', id);
    if (!existing) {
      return res.status(404).json({ error: 'Birthday not found' });
    }

    await db.run('DELETE FROM birthdays WHERE id = ?', id);
    if (existing.photo && !existing.photo.startsWith('http') && !existing.photo.startsWith('data:')) {
      const uploadsPath = (db && db.uploadsDir) ? db.uploadsDir : path.join(__dirname, '..', 'uploads');
      const oldPath = path.join(uploadsPath, existing.photo.replace(/^\/+/, '').replace(/^uploads\//, ''));
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST send birthday email with rich HTML template to recipients
router.post('/:id/send-email', async (req, res) => {
  const id = req.params.id;
  const { message } = req.body;

  try {
    const birthday = await db.get('SELECT * FROM birthdays WHERE id = ?', id);
    if (!birthday) {
      return res.status(404).json({ error: 'Birthday person not found' });
    }

    const daysUntil = emailService.calculateDaysUntil(birthday.date);
    const result = await emailService.sendBirthdayReminder(birthday, [], daysUntil, message);

    if (result.success) {
      res.json({ success: true, message: `Celebration email dispatched to ${result.recipientCount} recipient${result.recipientCount !== 1 ? 's' : ''}!` });
    } else {
      res.status(500).json({ error: result.error || 'Failed to dispatch email. Please check your Brevo / Cloud API settings in .env.' });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
