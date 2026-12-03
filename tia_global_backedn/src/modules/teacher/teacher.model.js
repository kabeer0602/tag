const { pool } = require('../../config/db');

const TeacherModel = {
  getSubmissions: async ({ teacherId, role, targetAssignmentId, gradeLevel, status }) => {
    let query = `
      SELECT
        sub.id,
        sub.assignment_id,
        sub.student_id,
        sub.submission_text,
        sub.attachment_url,
        sub.status,
        sub.marks_obtained,
        sub.grade,
        sub.feedback,
        sub.submitted_at,
        sub.graded_at,
        a.title AS assignment_title,
        a.subject,
        a.grade_level,
        a.total_points,
        CONCAT(COALESCE(s.first_name, ''), ' ', COALESCE(s.last_name, '')) AS student_name,
        s.email AS student_email
      FROM assignment_submissions sub
      INNER JOIN assignments a ON a.id = sub.assignment_id
      INNER JOIN students s ON s.id = sub.student_id
      WHERE (a.teacher_id = ? OR ? = 'admin')
    `;
    const params = [teacherId, role];

    if (targetAssignmentId) {
      const cleanAsgId = parseInt(String(targetAssignmentId).replace(/\D/g, ''), 10) || Number(targetAssignmentId);
      query += ` AND sub.assignment_id = ?`;
      params.push(cleanAsgId);
    }
    if (gradeLevel) {
      const clean = String(gradeLevel).toLowerCase();
      const norm = (clean.includes('adult') || clean.includes('tutoring')) ? 'Adult' : gradeLevel;
      query += ` AND a.grade_level = ?`;
      params.push(norm);
    }
    if (status) {
      query += ` AND sub.status = ?`;
      params.push(status.toLowerCase());
    }

    query += ` ORDER BY sub.submitted_at DESC`;

    const [rows] = await pool.execute(query, params);
    return rows;
  },

  findSubmissionForGrading: async (submissionId) => {
    const [rows] = await pool.execute(
      `
      SELECT sub.*, a.teacher_id, a.title AS assignment_title,
             CONCAT(COALESCE(s.first_name, ''), ' ', COALESCE(s.last_name, '')) AS student_name
      FROM assignment_submissions sub
      INNER JOIN assignments a ON a.id = sub.assignment_id
      INNER JOIN students s ON s.id = sub.student_id
      WHERE sub.id = ?
      `,
      [submissionId]
    );
    return rows[0] || null;
  },

  updateSubmissionGrade: async ({ marksObtained, gradeLetter, feedback, teacherId, submissionId }) => {
    await pool.execute(
      `
      UPDATE assignment_submissions
      SET status = 'graded',
          marks_obtained = ?,
          grade = ?,
          feedback = ?,
          graded_at = CURRENT_TIMESTAMP,
          graded_by = ?
      WHERE id = ?
      `,
      [marksObtained, gradeLetter, feedback || null, teacherId, submissionId]
    );
  },

  findTeacherGrade: async (teacherId) => {
    const [rows] = await pool.query(
      'SELECT teaching_grade FROM teacher_profiles WHERE user_id = ? LIMIT 1',
      [teacherId]
    );
    return rows[0]?.teaching_grade || null;
  },

  getStudents: async ({ grade, gradeLevel, search }) => {
    let query = `
      SELECT
        s.id,
        s.first_name,
        s.last_name,
        s.dob,
        s.grade_level,
        s.academy,
        s.email,
        s.status,
        s.profile_image,
        s.created_at,
        u.id AS parent_id,
        u.first_name AS parent_first_name,
        u.last_name AS parent_last_name,
        u.email AS parent_email,
        u.phone AS parent_phone
      FROM students s
      LEFT JOIN parent_students ps ON ps.student_id = s.id
      LEFT JOIN users u ON u.id = ps.parent_id
      WHERE (s.status = 'active' OR s.status IS NULL)
    `;
    const params = [];

    const filterGrade = grade || gradeLevel;
    if (filterGrade && filterGrade.toLowerCase() !== 'all' && !filterGrade.toLowerCase().includes('all grade')) {
      query += ` AND s.grade_level = ?`;
      params.push(filterGrade);
    }

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      query += ` AND (
        s.first_name LIKE ? OR s.last_name LIKE ? OR CONCAT(s.first_name, ' ', s.last_name) LIKE ?
        OR s.email LIKE ? OR s.grade_level LIKE ? OR s.id LIKE ?
      )`;
      params.push(term, term, term, term, term, term);
    }

    query += ` ORDER BY s.id ASC`;

    const [rows] = await pool.query(query, params);
    return rows;
  },

  findStudentDetails: async (studentId) => {
    const [rows] = await pool.query(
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
        s.profile_image,
        s.created_at,
        u.id AS parent_id,
        u.first_name AS parent_first_name,
        u.last_name AS parent_last_name,
        u.email AS parent_email,
        u.phone AS parent_phone
      FROM students s
      LEFT JOIN parent_students ps ON ps.student_id = s.id
      LEFT JOIN users u ON u.id = ps.parent_id
      WHERE s.id = ?
      LIMIT 1
      `,
      [studentId]
    );
    return rows[0] || null;
  },

  findStudentSubmissionHistory: async (studentId) => {
    const [rows] = await pool.query(
      `
      SELECT
        sub.id,
        a.title,
        a.subject,
        sub.status,
        sub.marks_obtained,
        a.total_points,
        sub.grade,
        sub.submitted_at
      FROM assignment_submissions sub
      INNER JOIN assignments a ON a.id = sub.assignment_id
      WHERE sub.student_id = ?
      ORDER BY sub.submitted_at DESC
      LIMIT 10
      `,
      [studentId]
    );
    return rows;
  }
};

module.exports = TeacherModel;
