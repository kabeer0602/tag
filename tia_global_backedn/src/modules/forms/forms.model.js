const { pool } = require('../../config/db');

// ─────────────────────────────────────────────────────────────
// Always rewrite any stored file URL's domain with BASE_URL
// from .env so that changing BASE_URL is all that's needed.
// ─────────────────────────────────────────────────────────────
require('dotenv').config();
const BASE_URL = (process.env.BASE_URL || '').trim().replace(/\/$/, '');

const normalizeUrl = (rawUrl) => {
  if (!rawUrl) return rawUrl;
  if (!BASE_URL) return rawUrl;                    // no BASE_URL set → return as-is
  // Extract the path after the domain (e.g. /uploads/forms/abc.pdf)
  const match = rawUrl.match(/^https?:\/\/[^/]+(\/.*)?$/);
  if (!match) return rawUrl;                       // not an http URL → return as-is
  const urlPath = match[1] || '';
  return `${BASE_URL}${urlPath}`;
};

// Ensure table exists
(async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS forms_repository (
        id INT AUTO_INCREMENT PRIMARY KEY,
        form_code VARCHAR(50) NULL,
        title VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        description TEXT NULL,
        file_url VARCHAR(500) NOT NULL,
        file_name VARCHAR(255) NOT NULL,
        file_size VARCHAR(50) DEFAULT '1.0 MB',
        is_active TINYINT(1) DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    const [countRows] = await pool.query('SELECT COUNT(*) AS count FROM forms_repository');
    if (countRows[0].count === 0) {
      await pool.query(`
        INSERT INTO forms_repository (form_code, title, category, description, file_url, file_name, file_size, is_active)
        VALUES
          ('form_adm_01', 'New Student Admission Form', 'Admission', 'Official student registration and enrollment application form.', 'https://api.tiaglobal.org/uploads/forms/admission-form.pdf', 'admission-form.pdf', '1.2 MB', 1),
          ('form_fee_02', 'Tuition & Fee Agreement Form', 'Fee & Financial', 'Tuition terms, payment schedule, and fee commitment agreement.', 'https://api.tiaglobal.org/uploads/forms/fee-agreement.pdf', 'fee-agreement.pdf', '850 KB', 1),
          ('form_hlth_03', 'Child Health Report Form', 'Health & Dental', 'Physical examination record, medical history, and immunization report.', 'https://api.tiaglobal.org/uploads/forms/child-health-report.pdf', 'child-health-report.pdf', '920 KB', 1),
          ('form_dnt_04', 'Child Dental Report Form', 'Health & Dental', 'Annual dental screening report completed by a licensed dentist.', 'https://api.tiaglobal.org/uploads/forms/child-dental-report.pdf', 'child-dental-report.pdf', '640 KB', 1)
      `);
      console.log('✅ forms_repository table initialized with default seed forms');
    }
  } catch (err) {
    console.error('Error initializing forms_repository:', err.message);
  }
})();

const formatFormDate = (date) => {
  if (!date) return 'Aug 29, 2025';
  const d = new Date(date);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}, ${d.getFullYear()}`;
};

const mapFormRow = (row) => {
  const fileUrl = normalizeUrl(row.file_url);
  return {
    id: row.form_code || String(row.id),
    numericId: row.id,
    title: row.title,
    category: row.category,
    description: row.description || '',
    fileUrl,
    previewUrl: fileUrl,
    fileName: row.file_name,
    fileSize: row.file_size || '1.0 MB',
    updatedAt: formatFormDate(row.updated_at || row.created_at),
    lastUpdated: formatFormDate(row.updated_at || row.created_at),
    status: row.is_active ? 'Active' : 'Inactive',
    active: Boolean(row.is_active),
    isActive: Boolean(row.is_active),
  };
};

exports.getPublicForms = async ({ category, search } = {}) => {
  let query = 'SELECT * FROM forms_repository WHERE is_active = 1';
  const params = [];

  if (category && category.trim() && category.trim().toLowerCase() !== 'all') {
    query += ' AND category = ?';
    params.push(category.trim());
  }

  if (search && search.trim()) {
    query += ' AND (title LIKE ? OR description LIKE ? OR category LIKE ?)';
    const term = `%${search.trim()}%`;
    params.push(term, term, term);
  }

  query += ' ORDER BY id DESC';
  const [rows] = await pool.execute(query, params);
  return rows.map(mapFormRow);
};

exports.getAdminForms = async ({ category, search } = {}) => {
  let query = 'SELECT * FROM forms_repository WHERE 1=1';
  const params = [];

  if (category && category.trim() && category.trim().toLowerCase() !== 'all') {
    query += ' AND category = ?';
    params.push(category.trim());
  }

  if (search && search.trim()) {
    query += ' AND (title LIKE ? OR description LIKE ? OR category LIKE ?)';
    const term = `%${search.trim()}%`;
    params.push(term, term, term);
  }

  query += ' ORDER BY id DESC';
  const [rows] = await pool.execute(query, params);
  return rows.map(mapFormRow);
};

exports.getFormByIdOrCode = async (idOrCode) => {
  const [rows] = await pool.execute(
    'SELECT * FROM forms_repository WHERE id = ? OR form_code = ? LIMIT 1',
    [isNaN(Number(idOrCode)) ? -1 : Number(idOrCode), String(idOrCode)]
  );
  return rows[0] ? mapFormRow(rows[0]) : null;
};

exports.createForm = async ({ title, category, description, fileUrl, fileName, fileSize, active }) => {
  const formCode = `form_${Date.now().toString(36)}`;
  const [result] = await pool.execute(
    `INSERT INTO forms_repository (form_code, title, category, description, file_url, file_name, file_size, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      formCode,
      title,
      category,
      description || null,
      fileUrl,
      fileName,
      fileSize || '1.0 MB',
      active !== undefined ? (active ? 1 : 0) : 1,
    ]
  );

  const [rows] = await pool.execute('SELECT * FROM forms_repository WHERE id = ?', [result.insertId]);
  return rows[0] ? mapFormRow(rows[0]) : null;
};

exports.updateForm = async (idOrCode, { title, category, description, active, fileUrl, fileName, fileSize }) => {
  const existing = await exports.getFormByIdOrCode(idOrCode);
  if (!existing) return null;

  const updates = [];
  const params = [];

  if (title !== undefined) { updates.push('title = ?'); params.push(title); }
  if (category !== undefined) { updates.push('category = ?'); params.push(category); }
  if (description !== undefined) { updates.push('description = ?'); params.push(description); }
  if (active !== undefined) { updates.push('is_active = ?'); params.push(active ? 1 : 0); }
  if (fileUrl !== undefined) { updates.push('file_url = ?'); params.push(fileUrl); }
  if (fileName !== undefined) { updates.push('file_name = ?'); params.push(fileName); }
  if (fileSize !== undefined) { updates.push('file_size = ?'); params.push(fileSize); }

  if (updates.length > 0) {
    params.push(existing.numericId);
    await pool.execute(
      `UPDATE forms_repository SET ${updates.join(', ')} WHERE id = ?`,
      params
    );
  }

  return exports.getFormByIdOrCode(existing.numericId);
};

exports.updateFormStatus = async (idOrCode, active) => {
  const existing = await exports.getFormByIdOrCode(idOrCode);
  if (!existing) return null;

  await pool.execute(
    'UPDATE forms_repository SET is_active = ? WHERE id = ?',
    [active ? 1 : 0, existing.numericId]
  );

  return exports.getFormByIdOrCode(existing.numericId);
};

exports.deleteForm = async (idOrCode) => {
  const existing = await exports.getFormByIdOrCode(idOrCode);
  if (!existing) return false;

  const [result] = await pool.execute(
    'DELETE FROM forms_repository WHERE id = ?',
    [existing.numericId]
  );
  return result.affectedRows > 0;
};
