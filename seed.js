require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./db');

async function seed() {
  console.log('Seeding database...');
  await db.ready();

  // 1. Create default admin
  const adminPassword = bcrypt.hashSync('admin123', 10);
  try {
    const existingAdmin = await db.get('SELECT id FROM admin WHERE username = ?', 'admin');
    if (!existingAdmin) {
      await db.run('INSERT INTO admin (username, password_hash) VALUES (?, ?)', 'admin', adminPassword);
      console.log('Admin user created (username: admin, password: admin123)');
    } else {
      console.log('Admin user already exists.');
    }
  } catch (e) {
    console.error('Error creating admin:', e);
  }

  // 2. Insert sample birthdays relative to today for demo
  const now = new Date();
  const formatMMDD = (date) => `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  const todayDate = formatMMDD(now);

  const in3Days = new Date(now);
  in3Days.setDate(now.getDate() + 3);
  const in3DaysDate = formatMMDD(in3Days);

  const in7Days = new Date(now);
  in7Days.setDate(now.getDate() + 7);
  const in7DaysDate = formatMMDD(in7Days);

  const in25Days = new Date(now);
  in25Days.setDate(now.getDate() + 25);
  const in25DaysDate = formatMMDD(in25Days);

  const in60Days = new Date(now);
  in60Days.setDate(now.getDate() + 60);
  const in60DaysDate = formatMMDD(in60Days);

  const birthdays = [
    { name: 'Aarav Sharma', date: todayDate, notes: 'Loves chocolate cake & photography 🎉' },
    { name: 'Priya Patel', date: in3DaysDate, notes: 'Gift idea: Books or coffee shop gift card' },
    { name: 'Rahul Verma', date: in7DaysDate, notes: 'Planning a surprise rooftop dinner' },
    { name: 'Ananya Singh', date: in25DaysDate, notes: "Don't forget flowers" },
    { name: 'Vikram Reddy', date: in60DaysDate, notes: 'Prefers quiet celebration with close friends' }
  ];

  const insertedBdays = [];

  // Clear existing to avoid duplicates if run multiple times
  await db.run('DELETE FROM recipients');
  await db.run('DELETE FROM birthdays');

  for (const b of birthdays) {
    const info = await db.run('INSERT INTO birthdays (name, date, notes) VALUES (?, ?, ?)', b.name, b.date, b.notes);
    insertedBdays.push({ id: info.lastInsertRowid, name: b.name });
  }
  console.log('Sample birthdays inserted.');

  // 3. Insert sample recipients
  if (insertedBdays.length > 0) {
    await db.run('INSERT INTO recipients (birthday_id, email, name) VALUES (?, ?, ?)', insertedBdays[0].id, 'friend1@example.com', 'Rahul (Friend)');
    await db.run('INSERT INTO recipients (birthday_id, email, name) VALUES (?, ?, ?)', insertedBdays[0].id, 'family@example.com', 'Sharma Family');
    await db.run('INSERT INTO recipients (birthday_id, email, name) VALUES (?, ?, ?)', insertedBdays[1].id, 'colleague@example.com', 'Office Team');
  }
  console.log('Sample recipients inserted.');

  // 4. Insert default settings
  const upsertSetting = 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value';
  await db.run(upsertSetting, 'smtp_configured', 'false');
  await db.run(upsertSetting, 'reminders_enabled', 'true');
  console.log('Default settings inserted.');

  console.log('Database seeded successfully!');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
