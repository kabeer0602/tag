const { pool } = require('../../config/db');

/**
 * Parent Model: Database queries for Parent portal
 */
const ParentModel = {
  findParentById: async (parentId) => {
    const [rows] = await pool.execute(
      'SELECT id, first_name, last_name, email, phone FROM users WHERE id = ? LIMIT 1',
      [parentId]
    );
    return rows[0] || null;
  },

  findChildrenWithTuition: async (parentId) => {
    const [rows] = await pool.execute(
      `
      SELECT
        s.id AS student_id,
        s.first_name,
        s.last_name,
        s.grade_level,
        s.academy,
        COALESCE(si.grand_total, 350.00) AS tuition_amount,
        COALESCE(si.invoice_status, 'PAID') AS tuition_status
      FROM parent_students ps
      INNER JOIN students s ON s.id = ps.student_id
      LEFT JOIN student_invoice si ON si.student_id = s.id
      WHERE ps.parent_id = ?
      ORDER BY s.first_name ASC
      `,
      [parentId]
    );
    return rows;
  },

  findChildrenList: async (parentId) => {
    const [rows] = await pool.execute(
      `
      SELECT
        s.id,
        CONCAT(COALESCE(s.first_name, ''), ' ', COALESCE(s.last_name, '')) AS name,
        s.first_name,
        s.last_name,
        s.grade_level,
        s.academy,
        s.profile_image
      FROM parent_students ps
      INNER JOIN students s ON s.id = ps.student_id
      WHERE ps.parent_id = ?
      ORDER BY s.id ASC
      `,
      [parentId]
    );
    return rows;
  },

  hasExistingInvoice: async (studentId) => {
    const [rows] = await pool.execute(
      'SELECT id FROM student_invoice WHERE student_id = ? LIMIT 1',
      [studentId]
    );
    return rows.length > 0;
  },

  findParentInvoices: async ({ parentId, studentId, status, year }) => {
    let invoiceQuery = `
      SELECT
        si.id,
        si.invoice_number,
        si.student_id,
        si.grand_total,
        si.subtotal,
        si.invoice_status,
        si.due_date,
        si.paid_at,
        si.created_at,
        CONCAT(COALESCE(s.first_name, ''), ' ', COALESCE(s.last_name, '')) AS student_name,
        s.grade_level,
        pt.provider AS payment_method
      FROM student_invoice si
      INNER JOIN parent_students ps ON ps.student_id = si.student_id
      INNER JOIN students s ON s.id = si.student_id
      LEFT JOIN payment_transactions pt ON pt.invoice_id = si.id
      WHERE ps.parent_id = ?
    `;
    const queryParams = [parentId];

    if (studentId) {
      invoiceQuery += ' AND si.student_id = ?';
      queryParams.push(studentId);
    }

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
  },

  findInvoiceItems: async (invoiceIds) => {
    if (!invoiceIds || invoiceIds.length === 0) return [];
    const placeholders = invoiceIds.map(() => '?').join(',');
    const [rows] = await pool.query(
      `SELECT invoice_id, item_name, amount FROM student_invoice_items WHERE invoice_id IN (${placeholders})`,
      invoiceIds
    );
    return rows;
  },

  findParentInvoiceStatuses: async (parentId) => {
    const [rows] = await pool.execute(
      `
      SELECT si.invoice_status
      FROM parent_students ps
      INNER JOIN student_invoice si ON si.student_id = ps.student_id
      WHERE ps.parent_id = ?
      `,
      [parentId]
    );
    return rows;
  },

  findLatestHandbook: async () => {
    const [rows] = await pool.query(
      'SELECT id, title, grade_level, file_url, file_name FROM handbooks ORDER BY id DESC LIMIT 1'
    );
    return rows[0] || null;
  }
};

module.exports = ParentModel;
