const { pool } = require('../../config/db');
const ApiError = require('../../utils/apiError');
const NotificationService = require('../notifications/notification.service');

class SupportService {
  /**
   * Helper to resolve sender name from user/student tables
   */
  static async resolveSenderInfo(userId, role) {
    if (role === 'student') {
      const [students] = await pool.query(
        'SELECT id, first_name, last_name, email, grade_level, academy FROM students WHERE id = ? LIMIT 1',
        [userId]
      );
      if (students.length > 0) {
        const s = students[0];
        return {
          id: s.id,
          name: `${s.first_name || ''} ${s.last_name || ''}`.trim() || 'Student',
          email: s.email,
          role: 'student',
          extra: `${s.grade_level || ''} (${s.academy || 'Global Academy'})`,
        };
      }
    }

    const [users] = await pool.query(
      'SELECT id, first_name, last_name, email, role, phone FROM users WHERE id = ? LIMIT 1',
      [userId]
    );

    if (users.length > 0) {
      const u = users[0];
      return {
        id: u.id,
        name: `${u.first_name || ''} ${u.last_name || ''}`.trim() || 'User',
        email: u.email,
        phone: u.phone,
        role: u.role || role,
        extra: '',
      };
    }

    return {
      id: userId,
      name: 'User',
      email: '',
      phone: '',
      role: role || 'parent',
      extra: '',
    };
  }

  /**
   * 1. Create a new support ticket (User Side)
   */
  static async createTicket({
    userId,
    userRole,
    studentId = null,
    subject,
    category = 'General',
    priority = 'medium',
    message,
    attachmentUrl = null,
  }) {
    if (!subject || !subject.trim()) {
      throw new ApiError(400, 'Subject is required');
    }
    if (!message || !message.trim()) {
      throw new ApiError(400, 'Message content is required');
    }

    const sender = await this.resolveSenderInfo(userId, userRole);

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randSuffix = Math.floor(1000 + Math.random() * 9000);
    const ticketNumber = `TCK-${dateStr}-${randSuffix}`;

    const [ticketResult] = await pool.execute(
      `
      INSERT INTO support_tickets (
        ticket_number, user_id, user_role, student_id, subject, category, priority, status,
        last_message, last_reply_by, last_reply_at, is_read_by_admin, is_read_by_user
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, 'user', NOW(), 0, 1)
      `,
      [
        ticketNumber,
        userId,
        userRole,
        studentId || null,
        subject.trim(),
        category.trim(),
        priority.toLowerCase(),
        message.trim(),
      ]
    );

    const ticketId = ticketResult.insertId;

    // Insert first message
    await pool.execute(
      `
      INSERT INTO support_messages (
        ticket_id, sender_id, sender_role, sender_name, message, attachment_url
      ) VALUES (?, ?, ?, ?, ?, ?)
      `,
      [ticketId, userId, userRole, sender.name, message.trim(), attachmentUrl || null]
    );

    // Notify Admins
    try {
      NotificationService.notifyRole('admin', {
        title: `New Support Ticket: ${subject.trim()}`,
        body: `From ${sender.name} (${userRole.toUpperCase()}): "${message.trim().slice(0, 100)}..."`,
        type: 'support_ticket',
        dataPayload: {
          ticketId: String(ticketId),
          ticketNumber,
          userRole,
        },
      }).catch((e) => console.error('[ADMIN_SUPPORT_NOTIF_ERR]:', e.message));
    } catch (e) {}

    return await this.getTicketDetails(ticketId, { id: userId, role: userRole });
  }

  /**
   * 2. Get User's Own Tickets (Parent / Student / Teacher / Tutoring)
   */
  static async getUserTickets(userId, userRole, query = {}) {
    const { status, search } = query;

    let sql = `
      SELECT
        t.id,
        t.ticket_number,
        t.subject,
        t.category,
        t.priority,
        t.status,
        t.last_message,
        t.last_reply_by,
        t.last_reply_at,
        t.is_read_by_user,
        t.created_at,
        t.updated_at,
        (SELECT COUNT(*) FROM support_messages m WHERE m.ticket_id = t.id) AS total_messages
      FROM support_tickets t
      WHERE t.user_id = ? AND t.user_role = ?
    `;

    const params = [userId, userRole];

    if (status && status.trim() && status.toLowerCase() !== 'all') {
      sql += ' AND LOWER(t.status) = ?';
      params.push(status.trim().toLowerCase());
    }

    if (search && search.trim()) {
      sql += ' AND (t.ticket_number LIKE ? OR t.subject LIKE ? OR t.category LIKE ? OR t.last_message LIKE ?)';
      const s = `%${search.trim()}%`;
      params.push(s, s, s, s);
    }

    sql += ' ORDER BY t.last_reply_at DESC, t.created_at DESC';

    const [rows] = await pool.execute(sql, params);

    // Overall user stats
    const [statsRows] = await pool.query(
      `
      SELECT
        COUNT(*) AS total_tickets,
        SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_tickets,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_tickets,
        SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved_tickets,
        SUM(CASE WHEN is_read_by_user = 0 THEN 1 ELSE 0 END) AS unread_replies
      FROM support_tickets
      WHERE user_id = ? AND user_role = ?
      `,
      [userId, userRole]
    );

    const s = statsRows[0] || {};
    const stats = {
      total_tickets: parseInt(s.total_tickets || 0, 10),
      open_tickets: parseInt(s.open_tickets || 0, 10),
      in_progress_tickets: parseInt(s.in_progress_tickets || 0, 10),
      resolved_tickets: parseInt(s.resolved_tickets || 0, 10),
      unread_replies: parseInt(s.unread_replies || 0, 10),
    };

    return {
      stats,
      tickets: rows.map((r, idx) => ({
        s_no: idx + 1,
        id: r.id,
        ticket_number: r.ticket_number,
        subject: r.subject,
        category: r.category || 'General',
        priority: (r.priority || 'medium').toLowerCase(),
        status: (r.status || 'open').toLowerCase(),
        status_label: (r.status || 'open').replace('_', ' ').toUpperCase(),
        last_message: r.last_message,
        last_reply_by: r.last_reply_by,
        last_reply_at: r.last_reply_at,
        is_unread: r.is_read_by_user === 0,
        total_messages: parseInt(r.total_messages || 1, 10),
        created_at: r.created_at,
      })),
    };
  }

  /**
   * 3. Get Single Ticket Details & Message Thread
   */
  static async getTicketDetails(ticketId, userContext) {
    const isIdNumeric = !isNaN(Number(ticketId));
    const [ticketRows] = await pool.execute(
      `
      SELECT
        t.*,
        u.first_name,
        u.last_name,
        u.email,
        u.phone,
        s.first_name AS student_first_name,
        s.last_name AS student_last_name,
        s.grade_level AS student_grade,
        s.academy AS student_academy
      FROM support_tickets t
      LEFT JOIN users u ON u.id = t.user_id AND t.user_role != 'student'
      LEFT JOIN students s ON s.id = COALESCE(t.student_id, (CASE WHEN t.user_role = 'student' THEN t.user_id ELSE NULL END))
      WHERE ${isIdNumeric ? 't.id = ?' : 't.ticket_number = ?'}
      LIMIT 1
      `,
      [isIdNumeric ? Number(ticketId) : ticketId]
    );

    if (ticketRows.length === 0) {
      throw new ApiError(404, 'Support ticket not found');
    }

    const t = ticketRows[0];

    // Authorization check
    if (userContext.role !== 'admin') {
      if (String(t.user_id) !== String(userContext.id) || t.user_role !== userContext.role) {
        throw new ApiError(403, 'You do not have permission to view this support ticket');
      }
      // Mark as read by user
      if (t.is_read_by_user === 0) {
        await pool.execute('UPDATE support_tickets SET is_read_by_user = 1 WHERE id = ?', [t.id]);
      }
    } else {
      // Mark as read by admin
      if (t.is_read_by_admin === 0) {
        await pool.execute('UPDATE support_tickets SET is_read_by_admin = 1 WHERE id = ?', [t.id]);
      }
    }

    // Fetch conversation messages
    const [messages] = await pool.execute(
      `
      SELECT
        id,
        ticket_id,
        sender_id,
        sender_role,
        sender_name,
        message,
        attachment_url,
        is_internal_note,
        created_at
      FROM support_messages
      WHERE ticket_id = ?
      ORDER BY created_at ASC
      `,
      [t.id]
    );

    const senderName = t.user_role === 'student'
      ? `${t.student_first_name || ''} ${t.student_last_name || ''}`.trim() || 'Student'
      : `${t.first_name || ''} ${t.last_name || ''}`.trim() || 'User';

    return {
      id: t.id,
      ticket_number: t.ticket_number,
      subject: t.subject,
      category: t.category || 'General',
      priority: (t.priority || 'medium').toLowerCase(),
      status: (t.status || 'open').toLowerCase(),
      status_label: (t.status || 'open').replace('_', ' ').toUpperCase(),
      sender: {
        id: t.user_id,
        role: t.user_role,
        name: senderName,
        email: t.email || '',
        phone: t.phone || '',
        student_info: t.student_first_name ? {
          name: `${t.student_first_name} ${t.student_last_name || ''}`.trim(),
          grade: t.student_grade,
          academy: t.student_academy,
        } : null,
      },
      last_reply_by: t.last_reply_by,
      last_reply_at: t.last_reply_at,
      created_at: t.created_at,
      messages: messages.map((m) => ({
        id: m.id,
        sender_id: m.sender_id,
        sender_role: m.sender_role,
        sender_name: m.sender_name,
        is_admin: m.sender_role === 'admin',
        is_me: String(m.sender_id) === String(userContext.id) && m.sender_role === userContext.role,
        message: m.message,
        attachment_url: m.attachment_url,
        is_internal_note: !!m.is_internal_note,
        created_at: m.created_at,
      })),
    };
  }

  /**
   * 4. Send a Reply in a Ticket (User or Admin)
   */
  static async sendReply({
    ticketId,
    senderId,
    senderRole,
    message,
    attachmentUrl = null,
    isInternalNote = false,
    statusUpdate = null,
  }) {
    if (!message || !message.trim()) {
      throw new ApiError(400, 'Reply message cannot be empty');
    }

    const isIdNumeric = !isNaN(Number(ticketId));
    const [ticketRows] = await pool.execute(
      `SELECT id, ticket_number, user_id, user_role, subject, status FROM support_tickets WHERE ${isIdNumeric ? 'id = ?' : 'ticket_number = ?'} LIMIT 1`,
      [isIdNumeric ? Number(ticketId) : ticketId]
    );

    if (ticketRows.length === 0) {
      throw new ApiError(404, 'Support ticket not found');
    }

    const ticket = ticketRows[0];

    // Check permissions
    if (senderRole !== 'admin') {
      if (String(ticket.user_id) !== String(senderId) || ticket.user_role !== senderRole) {
        throw new ApiError(403, 'You are not authorized to reply to this ticket');
      }
    }

    const sender = await this.resolveSenderInfo(senderId, senderRole);
    const senderName = senderRole === 'admin' ? 'TIA Support Team' : sender.name;

    // Insert Reply Message
    await pool.execute(
      `
      INSERT INTO support_messages (
        ticket_id, sender_id, sender_role, sender_name, message, attachment_url, is_internal_note
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      [ticket.id, senderId, senderRole, senderName, message.trim(), attachmentUrl || null, isInternalNote ? 1 : 0]
    );

    // Determine Status
    let nextStatus = ticket.status;
    if (statusUpdate) {
      nextStatus = statusUpdate.toLowerCase();
    } else if (senderRole === 'admin' && ticket.status === 'open') {
      nextStatus = 'in_progress';
    } else if (senderRole !== 'admin' && ticket.status === 'resolved') {
      nextStatus = 'open'; // Re-open if user responds after resolution
    }

    // Update Ticket State
    await pool.execute(
      `
      UPDATE support_tickets
      SET
        last_message = ?,
        last_reply_by = ?,
        last_reply_at = NOW(),
        status = ?,
        is_read_by_admin = ?,
        is_read_by_user = ?
      WHERE id = ?
      `,
      [
        message.trim(),
        senderRole === 'admin' ? 'admin' : 'user',
        nextStatus,
        senderRole === 'admin' ? 1 : 0,
        senderRole === 'admin' ? 0 : 1,
        ticket.id,
      ]
    );

    // Notifications
    if (senderRole === 'admin') {
      // Notify User
      try {
        NotificationService.notifyUser(ticket.user_id, ticket.user_role, {
          title: `Reply on Support Ticket #${ticket.ticket_number}`,
          body: `Admin replied: "${message.trim().slice(0, 100)}..."`,
          type: 'support_reply',
          dataPayload: { ticketId: String(ticket.id), ticketNumber: ticket.ticket_number },
        }).catch((e) => console.error('[USER_SUPPORT_REPLY_NOTIF_ERR]:', e.message));
      } catch (e) {}
    } else {
      // Notify Admin
      try {
        NotificationService.notifyRole('admin', {
          title: `Reply on Ticket #${ticket.ticket_number}`,
          body: `From ${senderName}: "${message.trim().slice(0, 100)}..."`,
          type: 'support_reply',
          dataPayload: { ticketId: String(ticket.id), ticketNumber: ticket.ticket_number },
        }).catch((e) => console.error('[ADMIN_SUPPORT_REPLY_NOTIF_ERR]:', e.message));
      } catch (e) {}
    }

    return await this.getTicketDetails(ticket.id, { id: senderId, role: senderRole });
  }

  /**
   * 5. Get All Tickets for Admin (with Role & Status Filters)
   */
  static async getAdminTickets(query = {}) {
    const { role, status, priority, search, page = 1, limit = 50 } = query;

    let sql = `
      SELECT
        t.id,
        t.ticket_number,
        t.user_id,
        t.user_role,
        t.subject,
        t.category,
        t.priority,
        t.status,
        t.last_message,
        t.last_reply_by,
        t.last_reply_at,
        t.is_read_by_admin,
        t.created_at,
        u.first_name,
        u.last_name,
        u.email,
        u.phone,
        s.first_name AS student_first_name,
        s.last_name AS student_last_name,
        s.grade_level AS student_grade,
        (SELECT COUNT(*) FROM support_messages m WHERE m.ticket_id = t.id) AS total_messages
      FROM support_tickets t
      LEFT JOIN users u ON u.id = t.user_id AND t.user_role != 'student'
      LEFT JOIN students s ON s.id = COALESCE(t.student_id, (CASE WHEN t.user_role = 'student' THEN t.user_id ELSE NULL END))
      WHERE 1=1
    `;

    const params = [];

    if (role && role.trim() && role.toLowerCase() !== 'all') {
      sql += ' AND t.user_role = ?';
      params.push(role.trim().toLowerCase());
    }

    if (status && status.trim() && status.toLowerCase() !== 'all') {
      sql += ' AND LOWER(t.status) = ?';
      params.push(status.trim().toLowerCase());
    }

    if (priority && priority.trim() && priority.toLowerCase() !== 'all') {
      sql += ' AND LOWER(t.priority) = ?';
      params.push(priority.trim().toLowerCase());
    }

    if (search && search.trim()) {
      sql += ' AND (t.ticket_number LIKE ? OR t.subject LIKE ? OR t.category LIKE ? OR t.last_message LIKE ? OR u.first_name LIKE ? OR u.email LIKE ? OR s.first_name LIKE ?)';
      const s = `%${search.trim()}%`;
      params.push(s, s, s, s, s, s, s);
    }

    sql += ' ORDER BY (t.is_read_by_admin = 0) DESC, t.last_reply_at DESC, t.created_at DESC';

    const [rows] = await pool.execute(sql, params);

    // Admin Stats Overview
    const [statsRows] = await pool.query(
      `
      SELECT
        COUNT(*) AS total_tickets,
        SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_tickets,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_tickets,
        SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved_tickets,
        SUM(CASE WHEN is_read_by_admin = 0 THEN 1 ELSE 0 END) AS unread_tickets
      FROM support_tickets
      `
    );

    const s = statsRows[0] || {};
    const overview = {
      total_tickets: parseInt(s.total_tickets || 0, 10),
      open_tickets: parseInt(s.open_tickets || 0, 10),
      in_progress_tickets: parseInt(s.in_progress_tickets || 0, 10),
      resolved_tickets: parseInt(s.resolved_tickets || 0, 10),
      unread_tickets: parseInt(s.unread_tickets || 0, 10),
    };

    return {
      overview,
      stats: overview,
      total: rows.length,
      tickets: rows.map((r, idx) => {
        const senderName = r.user_role === 'student'
          ? `${r.student_first_name || ''} ${r.student_last_name || ''}`.trim() || 'Student'
          : `${r.first_name || ''} ${r.last_name || ''}`.trim() || 'User';

        return {
          s_no: idx + 1,
          id: r.id,
          ticket_number: r.ticket_number,
          subject: r.subject,
          category: r.category || 'General',
          priority: (r.priority || 'medium').toLowerCase(),
          status: (r.status || 'open').toLowerCase(),
          status_label: (r.status || 'open').replace('_', ' ').toUpperCase(),
          user_id: r.user_id,
          user_role: r.user_role,
          sender_name: senderName,
          sender_email: r.email || '',
          sender_phone: r.phone || '',
          student_grade: r.student_grade || null,
          last_message: r.last_message,
          last_reply_by: r.last_reply_by,
          last_reply_at: r.last_reply_at,
          is_unread: r.is_read_by_admin === 0,
          total_messages: parseInt(r.total_messages || 1, 10),
          created_at: r.created_at,
        };
      }),
    };
  }

  /**
   * 6. Admin Update Ticket Status
   */
  static async updateTicketStatus(ticketId, status) {
    let norm = String(status || '').toLowerCase().trim();
    if (norm === 'closed') {
      norm = 'resolved';
    }
    const validStatuses = ['open', 'in_progress', 'resolved'];
    if (!validStatuses.includes(norm)) {
      throw new ApiError(400, `Status must be one of: ${validStatuses.join(', ')}`);
    }

    const isIdNumeric = !isNaN(Number(ticketId));
    const [result] = await pool.execute(
      `UPDATE support_tickets SET status = ?, updated_at = NOW() WHERE ${isIdNumeric ? 'id = ?' : 'ticket_number = ?'}`,
      [norm, isIdNumeric ? Number(ticketId) : ticketId]
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Support ticket not found');
    }

    return { message: `Ticket status updated to ${norm.toUpperCase()}`, status: norm };
  }
}

module.exports = SupportService;
