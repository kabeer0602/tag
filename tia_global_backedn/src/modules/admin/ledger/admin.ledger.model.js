const { pool } = require('../../../config/db');

const AdminLedgerModel = {
  getSummaryStats: async () => {
    const [rows] = await pool.query(`
      SELECT
        COUNT(*) AS totalInvoicesCount,
        SUM(CASE WHEN LOWER(invoice_status) = 'paid' THEN 1 ELSE 0 END) AS paidInvoicesCount,
        SUM(CASE WHEN LOWER(invoice_status) = 'pending' THEN 1 ELSE 0 END) AS pendingInvoicesCount,
        SUM(CASE WHEN LOWER(invoice_status) = 'overdue' THEN 1 ELSE 0 END) AS overdueInvoicesCount,
        COALESCE(SUM(CASE WHEN LOWER(invoice_status) = 'paid' THEN grand_total ELSE 0 END), 0) AS totalCollectedUSD,
        COALESCE(SUM(CASE WHEN LOWER(invoice_status) != 'paid' THEN grand_total ELSE 0 END), 0) AS totalOutstandingUSD
      FROM student_invoice
    `);
    return rows[0] || {};
  },

  getMonthlyCollection: async (targetYear) => {
    const [rows] = await pool.query(
      `
      SELECT
        MONTH(COALESCE(paid_at, created_at)) AS month_num,
        COALESCE(SUM(CASE WHEN LOWER(invoice_status) = 'paid' THEN grand_total ELSE 0 END), 0) AS paid_total,
        COALESCE(SUM(grand_total), 0) AS total_amount
      FROM student_invoice
      WHERE YEAR(COALESCE(paid_at, created_at)) = ?
      GROUP BY MONTH(COALESCE(paid_at, created_at))
      `,
      [targetYear]
    );
    return rows;
  },

  getTransactions: async ({ status, search, limit, offset }) => {
    let whereClause = 'WHERE 1=1';
    const params = [];

    if (status && status.trim() && status.toLowerCase() !== 'all' && status.toLowerCase() !== 'all status') {
      whereClause += ' AND LOWER(si.invoice_status) = ?';
      params.push(status.trim().toLowerCase());
    }

    if (search && search.trim()) {
      whereClause += ` AND (
        CONCAT(COALESCE(s.first_name, ''), ' ', COALESCE(s.last_name, '')) LIKE ?
        OR CONCAT(COALESCE(p.first_name, ''), ' ', COALESCE(p.last_name, '')) LIKE ?
        OR si.invoice_number LIKE ?
        OR s.grade_level LIKE ?
      )`;
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    const [rows] = await pool.execute(
      `
      SELECT
        si.id,
        si.invoice_number,
        si.grand_total,
        si.invoice_status,
        si.due_date,
        si.paid_at,
        si.created_at,
        CONCAT(COALESCE(s.first_name, ''), ' ', COALESCE(s.last_name, '')) AS student_name,
        s.grade_level,
        CONCAT(COALESCE(p.first_name, ''), ' ', COALESCE(p.last_name, '')) AS parent_name,
        pt.provider AS payment_method
      FROM student_invoice si
      LEFT JOIN students s ON s.id = si.student_id
      LEFT JOIN users p ON p.id = si.parent_id
      LEFT JOIN payment_transactions pt ON pt.invoice_id = si.id
      ${whereClause}
      ORDER BY si.created_at DESC
      LIMIT ${Number(limit)} OFFSET ${offset}
      `,
      params
    );
    return rows;
  },

  findInvoiceByIdOrNumber: async (id) => {
    const [rows] = await pool.execute(
      'SELECT id, grand_total, student_id, parent_id FROM student_invoice WHERE id = ? OR invoice_number = ? LIMIT 1',
      [isNaN(Number(id)) ? -1 : Number(id), String(id)]
    );
    return rows[0] || null;
  },

  updateInvoicePaymentStatus: async (invoiceId, normalizedStatus) => {
    await pool.execute(
      `
      UPDATE student_invoice
      SET invoice_status = ?,
          paid_at = ${normalizedStatus === 'paid' ? 'CURRENT_TIMESTAMP' : 'NULL'},
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
      `,
      [normalizedStatus, invoiceId]
    );
  },

  upsertPaymentTransaction: async ({ invoiceId, studentId, parentId, provider, paymentStatus, amount }) => {
    await pool.execute(
      `
      INSERT INTO payment_transactions (invoice_id, student_id, parent_id, provider, payment_status, amount, currency)
      VALUES (?, ?, ?, ?, ?, ?, 'USD')
      ON DUPLICATE KEY UPDATE provider = VALUES(provider), payment_status = VALUES(payment_status)
      `,
      [invoiceId, studentId, parentId, provider, paymentStatus, amount]
    );
  }
};

module.exports = AdminLedgerModel;
