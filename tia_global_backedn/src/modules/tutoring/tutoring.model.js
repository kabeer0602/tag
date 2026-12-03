const { pool } = require('../../config/db');

const TutoringModel = {
  findTutoringUserById: async (userId) => {
    const [rows] = await pool.query(
      `
      SELECT id, role, first_name, last_name, email, phone, profile_image, approval_status, created_at
      FROM users
      WHERE id = ? AND (role = 'tutoring' OR role = 'parent')
      LIMIT 1
      `,
      [userId]
    );
    return rows[0] || null;
  },

  findLinkedLearner: async (userId) => {
    const [rows] = await pool.query(
      `
      SELECT s.id, s.first_name, s.last_name, s.email, s.grade_level, s.academy, s.dob, s.profile_image
      FROM parent_students ps
      INNER JOIN students s ON s.id = ps.student_id
      WHERE ps.parent_id = ?
      ORDER BY s.id ASC
      LIMIT 1
      `,
      [userId]
    );
    return rows[0] || null;
  },

  updateUserFields: async (userId, sets, params) => {
    if (sets.length === 0) return;
    params.push(userId);
    await pool.execute(
      `UPDATE users SET ${sets.join(', ')} WHERE id = ?`,
      params
    );
  },

  updateStudentFields: async (studentId, sets, params) => {
    if (sets.length === 0) return;
    params.push(studentId);
    await pool.execute(
      `UPDATE students SET ${sets.join(', ')} WHERE id = ?`,
      params
    );
  },

  findUserPassword: async (userId) => {
    const [rows] = await pool.execute(
      'SELECT id, password FROM users WHERE id = ? LIMIT 1',
      [userId]
    );
    return rows[0] || null;
  },

  updatePassword: async (userId, hashedPassword) => {
    await pool.execute(
      'UPDATE users SET password = ? WHERE id = ?',
      [hashedPassword, userId]
    );
  },

  hasExistingInvoice: async (studentId) => {
    const [rows] = await pool.execute(
      'SELECT id FROM student_invoice WHERE student_id = ? LIMIT 1',
      [studentId]
    );
    return rows.length > 0;
  },

  findTutoringInvoices: async ({ userId, studentId, status, year }) => {
    let invoiceQuery = `
      SELECT
        si.id,
        si.invoice_number,
        si.student_id,
        si.grand_total,
        si.subtotal,
        si.discount,
        si.invoice_status,
        si.due_date,
        si.paid_at,
        si.created_at,
        s.first_name AS student_first_name,
        s.last_name AS student_last_name,
        s.grade_level,
        pt.provider AS payment_method
      FROM student_invoice si
      LEFT JOIN students s ON s.id = si.student_id
      LEFT JOIN payment_transactions pt ON pt.invoice_id = si.id
      WHERE (si.parent_id = ? OR si.student_id = ?)
    `;
    const queryParams = [userId, studentId || -1];

    if (status && status.trim() && status.toLowerCase() !== 'all') {
      invoiceQuery += ' AND LOWER(si.invoice_status) = ?';
      queryParams.push(status.trim().toLowerCase());
    }

    if (year && parseInt(year, 10)) {
      invoiceQuery += ' AND YEAR(COALESCE(si.due_date, si.created_at)) = ?';
      queryParams.push(parseInt(year, 10));
    }

    invoiceQuery += ' ORDER BY si.due_date DESC, si.created_at DESC';

    const [rows] = await pool.execute(invoiceQuery, queryParams);
    return rows;
  }
};

module.exports = TutoringModel;
