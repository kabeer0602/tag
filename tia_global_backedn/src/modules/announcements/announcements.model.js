const { pool } = require('../../config/db');

// Ensure announcements table exists with default seed
(async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS announcements (
        id INT AUTO_INCREMENT PRIMARY KEY,
        announcement_code VARCHAR(50) NULL,
        title VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        content TEXT NOT NULL,
        target_audience VARCHAR(50) DEFAULT 'ALL',
        publish_date DATE NOT NULL,
        author VARCHAR(100) DEFAULT 'Academy Admin',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    const [rows] = await pool.query('SELECT COUNT(*) AS count FROM announcements');
    if (rows[0].count === 0) {
      await pool.query(`
        INSERT INTO announcements (announcement_code, title, category, content, target_audience, publish_date, author)
        VALUES
          ('ann_101', 'Annual Quran Recitation Competition', 'School Event', 'Registration for our annual quran recitation contest is now open for Pre-K through 4th grade.', 'ALL', '2026-09-01', 'Academy Admin'),
          ('ann_102', 'Orientation Session & Digital Books Distribution', 'Academic', 'Join us this Friday for our digital materials distribution session.', 'PARENTS', '2026-09-05', 'Academy Admin')
      `);
      console.log('✅ announcements table initialized with default seed data');
    }
  } catch (err) {
    console.error('Error initializing announcements table:', err.message);
  }
})();

const mapRow = (row) => ({
  id: row.announcement_code || String(row.id),
  numericId: row.id,
  title: row.title,
  category: row.category,
  content: row.content,
  targetAudience: row.target_audience || 'ALL',
  publishDate: row.publish_date ? new Date(row.publish_date).toISOString().split('T')[0] : '2026-09-01',
  author: row.author || 'Academy Admin',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

exports.getAnnouncements = async ({ targetAudience, category } = {}) => {
  let query = 'SELECT * FROM announcements WHERE 1=1';
  const params = [];

  if (targetAudience && targetAudience !== 'ALL') {
    query += ' AND (target_audience = ? OR target_audience = "ALL")';
    params.push(targetAudience);
  }

  if (category) {
    query += ' AND category = ?';
    params.push(category);
  }

  query += ' ORDER BY publish_date DESC, id DESC';
  const [rows] = await pool.execute(query, params);
  return rows.map(mapRow);
};

exports.getAnnouncementByIdOrCode = async (idOrCode) => {
  const [rows] = await pool.execute(
    'SELECT * FROM announcements WHERE id = ? OR announcement_code = ? LIMIT 1',
    [isNaN(Number(idOrCode)) ? -1 : Number(idOrCode), String(idOrCode)]
  );
  return rows[0] ? mapRow(rows[0]) : null;
};

exports.createAnnouncement = async ({ title, category, content, targetAudience, publishDate, author }) => {
  const code = `ann_${Date.now().toString(36)}`;
  const date = publishDate ? new Date(publishDate) : new Date();

  const [result] = await pool.execute(
    `INSERT INTO announcements (announcement_code, title, category, content, target_audience, publish_date, author)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      code,
      title,
      category || 'General',
      content,
      targetAudience || 'ALL',
      date.toISOString().split('T')[0],
      author || 'Academy Admin',
    ]
  );

  const [rows] = await pool.execute('SELECT * FROM announcements WHERE id = ?', [result.insertId]);
  return rows[0] ? mapRow(rows[0]) : null;
};

exports.updateAnnouncement = async (idOrCode, { title, category, content, targetAudience, publishDate }) => {
  const existing = await exports.getAnnouncementByIdOrCode(idOrCode);
  if (!existing) return null;

  const updates = [];
  const params = [];

  if (title !== undefined) { updates.push('title = ?'); params.push(title); }
  if (category !== undefined) { updates.push('category = ?'); params.push(category); }
  if (content !== undefined) { updates.push('content = ?'); params.push(content); }
  if (targetAudience !== undefined) { updates.push('target_audience = ?'); params.push(targetAudience); }
  if (publishDate !== undefined) {
    updates.push('publish_date = ?');
    params.push(new Date(publishDate).toISOString().split('T')[0]);
  }

  if (updates.length > 0) {
    params.push(existing.numericId);
    await pool.execute(
      `UPDATE announcements SET ${updates.join(', ')} WHERE id = ?`,
      params
    );
  }

  return exports.getAnnouncementByIdOrCode(existing.numericId);
};

exports.deleteAnnouncement = async (idOrCode) => {
  const existing = await exports.getAnnouncementByIdOrCode(idOrCode);
  if (!existing) return false;

  const [result] = await pool.execute(
    'DELETE FROM announcements WHERE id = ?',
    [existing.numericId]
  );
  return result.affectedRows > 0;
};
