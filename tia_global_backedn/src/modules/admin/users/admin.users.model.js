const { pool } = require('../../../config/db');

exports.findAllTeachers = async () => {
  const [rows] = await pool.execute(
    `
      SELECT
        u.id,
        u.role,
        u.first_name,
        u.last_name,
        u.phone,
        u.email,
        u.profile_image,
        u.approval_status,
        u.created_at,
        tp.qualification,
        tp.specialization,
        tp.experience_years,
        tp.teaching_grade
      FROM users u
      LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
      WHERE u.role = 'teacher'
      ORDER BY u.created_at DESC
      `
  );

  return rows;
};

exports.findTeacherById = async (teacherId) => {
  const numericId = parseInt(String(teacherId).replace(/\D/g, ''), 10) || Number(teacherId);
  const [rows] = await pool.execute(
    `
      SELECT
        u.id,
        u.role,
        u.first_name,
        u.last_name,
        u.phone,
        u.email,
        u.profile_image,
        u.approval_status,
        u.created_at,
        tp.qualification,
        tp.specialization,
        tp.experience_years,
        tp.teaching_grade,
        tp.resume_url
      FROM users u
      LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
      WHERE u.id = ? AND u.role = 'teacher'
      LIMIT 1
    `,
    [numericId]
  );

  return rows[0] || null;
};

exports.findAllParents = async () => {
  const [rows] = await pool.execute(
    `
      SELECT
        u.id AS parent_id,
        u.role,
        u.first_name AS parent_first_name,
        u.last_name AS parent_last_name,
        u.phone,
        u.email,
        u.profile_image AS parent_profile_image,
        u.approval_status,
        u.created_at AS parent_created_at,
        s.id AS student_id,
        s.first_name AS student_first_name,
        s.last_name AS student_last_name,
        s.dob,
        s.grade_level,
        s.academy,
        s.email AS student_email,
        s.status AS student_status,
        s.profile_image AS student_profile_image,
        s.is_first_login,
        s.first_login_at,
        s.is_password_generated
      FROM users u
      LEFT JOIN parent_students ps ON ps.parent_id = u.id
      LEFT JOIN students s ON s.id = ps.student_id
      WHERE u.role = 'parent'
      ORDER BY u.created_at DESC, s.first_name ASC, s.last_name ASC
      `
  );

  return rows;
};

exports.findAllTutoringUsers = async () => {
  const [rows] = await pool.execute(
    `
      SELECT
        u.id AS parent_id,
        u.role,
        u.first_name AS parent_first_name,
        u.last_name AS parent_last_name,
        u.phone,
        u.email,
        u.profile_image AS parent_profile_image,
        u.approval_status,
        u.created_at AS parent_created_at,
        s.id AS student_id,
        s.first_name AS student_first_name,
        s.last_name AS student_last_name,
        s.dob,
        s.grade_level,
        s.academy,
        s.email AS student_email,
        s.status AS student_status,
        s.profile_image AS student_profile_image,
        s.is_first_login,
        s.first_login_at,
        s.is_password_generated
      FROM users u
      LEFT JOIN parent_students ps ON ps.parent_id = u.id
      LEFT JOIN students s ON s.id = ps.student_id
      WHERE u.role = 'tutoring'
      ORDER BY u.created_at DESC, s.first_name ASC, s.last_name ASC
      `
  );

  return rows;
};

exports.findStudentById = async (studentId) => {
  const [rows] = await pool.execute(
    `
      SELECT
        id,
        first_name,
        last_name,
        email,
        password,
        status,
        is_first_login,
        first_login_at,
        is_password_generated
      FROM students
      WHERE id = ?
      LIMIT 1
      `,
    [studentId]
  );

  return rows[0] || null;
};

exports.findUserByIdAndRole = async ({ userId, role }) => {
  const [rows] = await pool.execute(
    `
      SELECT id, role, approval_status
      FROM users
      WHERE id = ?
        AND role = ?
      LIMIT 1
      `,
    [userId, role]
  );

  return rows[0] || null;
};

exports.updateApprovalStatus = async ({ userId, role, status }) => {
  const [result] = await pool.execute(
    `
      UPDATE users
      SET approval_status = ?
      WHERE id = ?
        AND role = ?
      `,
    [status, userId, role]
  );

  return result.affectedRows;
};

exports.updateStudentStatus = async ({ studentId, status }) => {
  const [result] = await pool.execute(
    `
      UPDATE students
      SET status = ?
      WHERE id = ?
      `,
    [status, studentId]
  );

  return result.affectedRows;
};

exports.updateStudentApproval = async ({ studentId, status, password }) => {
  const [result] = await pool.execute(
    `
      UPDATE students
      SET status = ?,
          password = ?,
          is_password_generated = 0
      WHERE id = ?
      `,
    [status, password, studentId]
  );

  return result.affectedRows;
};

exports.findParentByStudentId = async (studentId) => {
  const [rows] = await pool.execute(
    `
      SELECT u.id, u.role, u.first_name, u.last_name, u.phone, u.email, u.profile_image, u.approval_status, u.created_at
      FROM parent_students ps
      INNER JOIN users u ON u.id = ps.parent_id
      WHERE ps.student_id = ?
        AND (u.role = 'parent' OR u.role = 'tutoring')
      LIMIT 1
      `,
    [studentId]
  );

  return rows[0] || null;
};

exports.findStudentsByParentId = async (parentId) => {
  const [rows] = await pool.execute(
    `
      SELECT
        s.id,
        s.first_name,
        s.last_name,
        s.dob,
        s.grade_level,
        s.academy,
        s.email,
        s.status,
        s.password,
        s.profile_image,
        s.is_first_login,
        s.first_login_at,
        s.is_password_generated
      FROM parent_students ps
      INNER JOIN students s ON s.id = ps.student_id
      WHERE ps.parent_id = ?
      `,
    [parentId]
  );

  return rows;
};

exports.getAdminDashboardStats = async () => {
  const [studentRows] = await pool.query(
    `SELECT COUNT(id) AS total FROM students`
  );

  const [teacherRows] = await pool.query(
    `SELECT COUNT(id) AS total FROM users WHERE role = 'teacher'`
  );

  const [upcomingEventRows] = await pool.query(
    `SELECT COUNT(id) AS total FROM events WHERE deleted_at IS NULL AND event_date >= CURDATE()`
  );

  const [announcementRows] = await pool.query(
    `SELECT COUNT(id) AS total FROM announcements`
  );

  return {
    total_students: parseInt(studentRows[0]?.total || 0, 10),
    total_teachers: parseInt(teacherRows[0]?.total || 0, 10),
    upcoming_events: parseInt(upcomingEventRows[0]?.total || 0, 10),
    announcements: parseInt(announcementRows[0]?.total || 0, 10),
  };
};

exports.getRecentApplications = async (limit = 10) => {
  const safeLimit = Number.isInteger(Number(limit)) && Number(limit) > 0 ? Number(limit) : 10;
  const [rows] = await pool.query(
    `
    SELECT
      u.id AS parent_id,
      u.first_name AS parent_first_name,
      u.last_name AS parent_last_name,
      u.email,
      u.phone,
      u.profile_image AS parent_profile_image,
      u.approval_status AS status,
      u.created_at,
      COUNT(ps.student_id) AS total_child
    FROM users u
    LEFT JOIN parent_students ps ON ps.parent_id = u.id
    WHERE u.role = 'parent'
    GROUP BY u.id, u.first_name, u.last_name, u.email, u.phone, u.profile_image, u.approval_status, u.created_at
    ORDER BY u.created_at DESC
    LIMIT ${safeLimit}
    `
  );

  return rows;
};

exports.getStudentEnrollmentsData = async ({ search, status } = {}) => {
  const [statsRows] = await pool.query(`
    SELECT
      COUNT(s.id) AS total_students,
      SUM(CASE WHEN s.status = 'pending' THEN 1 ELSE 0 END) AS pending_applications,
      SUM(CASE WHEN s.status = 'active' THEN 1 ELSE 0 END) AS approved_applications,
      SUM(CASE WHEN s.status = 'inactive' THEN 1 ELSE 0 END) AS rejected_applications
    FROM students s
    LEFT JOIN parent_students ps ON ps.student_id = s.id
    LEFT JOIN users u ON u.id = ps.parent_id
    WHERE u.role = 'parent' OR u.role IS NULL
  `);

  const stats = {
    total_students: parseInt(statsRows[0]?.total_students || 0, 10),
    total: parseInt(statsRows[0]?.total_students || 0, 10),
    pending_applications: parseInt(statsRows[0]?.pending_applications || 0, 10),
    pending: parseInt(statsRows[0]?.pending_applications || 0, 10),
    approved_applications: parseInt(statsRows[0]?.approved_applications || 0, 10),
    approved: parseInt(statsRows[0]?.approved_applications || 0, 10),
    rejected_applications: parseInt(statsRows[0]?.rejected_applications || 0, 10),
    rejected: parseInt(statsRows[0]?.rejected_applications || 0, 10),
  };

  let query = `
    SELECT
      s.id AS student_id,
      s.first_name AS student_first_name,
      s.last_name AS student_last_name,
      s.email AS student_email,
      s.grade_level,
      s.academy,
      s.dob,
      s.status AS student_status,
      s.created_at AS student_created_at,
      s.profile_image AS student_profile_image,
      u.id AS parent_id,
      u.first_name AS parent_first_name,
      u.last_name AS parent_last_name,
      u.email AS parent_email,
      u.phone AS parent_phone
    FROM students s
    LEFT JOIN parent_students ps ON ps.student_id = s.id
    LEFT JOIN users u ON u.id = ps.parent_id
    WHERE (u.role = 'parent' OR u.role IS NULL)
  `;
  const params = [];

  if (status && status !== 'all' && status !== 'All Status') {
    const norm = status.toLowerCase() === 'approved' ? 'active' : (status.toLowerCase() === 'rejected' ? 'inactive' : 'pending');
    query += ` AND s.status = ?`;
    params.push(norm);
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    query += ` AND (
      s.first_name LIKE ? OR s.last_name LIKE ? OR CONCAT(s.first_name, ' ', s.last_name) LIKE ?
      OR s.email LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ? OR u.email LIKE ? OR s.grade_level LIKE ?
    )`;
    params.push(term, term, term, term, term, term, term, term);
  }

  query += ` ORDER BY s.created_at DESC`;

  const [rows] = await pool.query(query, params);
  return { stats, rows };
};

exports.getTeacherEnrollmentsData = async ({ search, status } = {}) => {
  const [statsRows] = await pool.query(`
    SELECT
      COUNT(u.id) AS total_teachers,
      SUM(CASE WHEN u.approval_status = 'pending' THEN 1 ELSE 0 END) AS pending_applications,
      SUM(CASE WHEN u.approval_status = 'active' THEN 1 ELSE 0 END) AS approved_applications,
      SUM(CASE WHEN u.approval_status = 'inactive' THEN 1 ELSE 0 END) AS rejected_applications
    FROM users u
    WHERE u.role = 'teacher'
  `);

  const stats = {
    total_teachers: parseInt(statsRows[0]?.total_teachers || 0, 10),
    total: parseInt(statsRows[0]?.total_teachers || 0, 10),
    pending_applications: parseInt(statsRows[0]?.pending_applications || 0, 10),
    pending: parseInt(statsRows[0]?.pending_applications || 0, 10),
    approved_applications: parseInt(statsRows[0]?.approved_applications || 0, 10),
    approved: parseInt(statsRows[0]?.approved_applications || 0, 10),
    rejected_applications: parseInt(statsRows[0]?.rejected_applications || 0, 10),
    rejected: parseInt(statsRows[0]?.rejected_applications || 0, 10),
  };

  let query = `
    SELECT
      u.id,
      u.first_name,
      u.last_name,
      u.email,
      u.phone,
      u.approval_status,
      u.created_at,
      tp.qualification,
      tp.specialization,
      tp.experience_years,
      tp.teaching_grade,
      tp.resume_url
    FROM users u
    LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
    WHERE u.role = 'teacher'
  `;
  const params = [];

  if (status && status !== 'all' && status !== 'All Status') {
    const norm = status.toLowerCase() === 'approved' ? 'active' : (status.toLowerCase() === 'rejected' ? 'inactive' : 'pending');
    query += ` AND u.approval_status = ?`;
    params.push(norm);
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    query += ` AND (
      u.first_name LIKE ? OR u.last_name LIKE ? OR CONCAT(u.first_name, ' ', u.last_name) LIKE ?
      OR u.email LIKE ? OR u.phone LIKE ? OR tp.specialization LIKE ? OR tp.teaching_grade LIKE ?
    )`;
    params.push(term, term, term, term, term, term, term);
  }

  query += ` ORDER BY u.created_at DESC`;

  const [rows] = await pool.query(query, params);
  return { stats, rows };
};

exports.getTutoringEnrollmentsData = async ({ search, status } = {}) => {
  const [statsRows] = await pool.query(`
    SELECT
      COUNT(u.id) AS total_applications,
      SUM(CASE WHEN u.approval_status = 'pending' THEN 1 ELSE 0 END) AS pending_review,
      SUM(CASE WHEN u.approval_status = 'active' THEN 1 ELSE 0 END) AS approved_active,
      SUM(CASE WHEN u.approval_status = 'inactive' THEN 1 ELSE 0 END) AS rejected
    FROM users u
    WHERE u.role = 'tutoring'
  `);

  const stats = {
    total_applications: parseInt(statsRows[0]?.total_applications || 0, 10),
    total: parseInt(statsRows[0]?.total_applications || 0, 10),
    pending_review: parseInt(statsRows[0]?.pending_review || 0, 10),
    pending: parseInt(statsRows[0]?.pending_review || 0, 10),
    approved_active: parseInt(statsRows[0]?.approved_active || 0, 10),
    approved: parseInt(statsRows[0]?.approved_active || 0, 10),
    active: parseInt(statsRows[0]?.approved_active || 0, 10),
    rejected: parseInt(statsRows[0]?.rejected || 0, 10),
  };

  let query = `
    SELECT
      u.id AS user_id,
      u.first_name AS user_first_name,
      u.last_name AS user_last_name,
      u.email AS user_email,
      u.phone AS user_phone,
      u.approval_status,
      u.created_at AS user_created_at,
      s.id AS student_id,
      s.first_name AS student_first_name,
      s.last_name AS student_last_name,
      s.email AS student_email,
      s.grade_level,
      s.academy,
      s.status AS student_status
    FROM users u
    LEFT JOIN parent_students ps ON ps.parent_id = u.id
    LEFT JOIN students s ON s.id = ps.student_id
    WHERE u.role = 'tutoring'
  `;
  const params = [];

  if (status && status !== 'all' && status !== 'All Status') {
    const norm = status.toLowerCase() === 'approved' || status.toLowerCase() === 'active' ? 'active' : (status.toLowerCase() === 'rejected' ? 'inactive' : 'pending');
    query += ` AND u.approval_status = ?`;
    params.push(norm);
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    query += ` AND (
      u.first_name LIKE ? OR u.last_name LIKE ? OR CONCAT(u.first_name, ' ', u.last_name) LIKE ?
      OR u.email LIKE ? OR u.phone LIKE ? OR s.first_name LIKE ? OR s.last_name LIKE ? OR s.email LIKE ? OR s.academy LIKE ?
    )`;
    params.push(term, term, term, term, term, term, term, term, term);
  }

  query += ` ORDER BY u.created_at DESC`;

  const [rows] = await pool.query(query, params);
  return { stats, rows };
};


