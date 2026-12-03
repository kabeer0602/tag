const { pool } = require('../../config/db');

/**
 * Get linked children for a parent
 */
exports.getParentLinkedChildren = async (parentId) => {
  const [rows] = await pool.query(
    `
    SELECT
      s.id,
      s.first_name,
      s.last_name,
      s.email,
      s.grade_level,
      s.academy,
      s.profile_image
    FROM parent_students ps
    INNER JOIN students s ON s.id = ps.student_id
    WHERE ps.parent_id = ?
    ORDER BY s.first_name ASC
    `,
    [parentId]
  );

  return rows;
};

/**
 * Get student details by ID
 */
exports.getStudentById = async (studentId) => {
  const [rows] = await pool.query(
    `
    SELECT id, first_name, last_name, email, grade_level, academy, status, profile_image
    FROM students
    WHERE id = ?
    LIMIT 1
    `,
    [studentId]
  );

  return rows[0] || null;
};

/**
 * Get assignment stats for a student
 */
exports.getStudentAssignmentStats = async (studentId, gradeLevel) => {
  const [rows] = await pool.query(
    `
    SELECT
      COUNT(a.id) AS total_assignments,
      SUM(CASE WHEN sub.status IN ('submitted', 'graded') THEN 1 ELSE 0 END) AS completed_assignments,
      SUM(CASE WHEN sub.status IS NULL OR sub.status = 'pending' THEN 1 ELSE 0 END) AS pending_assignments
    FROM assignments a
    LEFT JOIN assignment_submissions sub ON sub.assignment_id = a.id AND sub.student_id = ?
    WHERE a.grade_level = ?
    `,
    [studentId, gradeLevel]
  );

  const stats = rows[0] || {};

  return {
    total_assignments: parseInt(stats.total_assignments || 0, 10),
    completed_assignments: parseInt(stats.completed_assignments || 0, 10),
    pending_assignments: parseInt(stats.pending_assignments || 0, 10),
  };
};

/**
 * Get recent assignments for a student
 */
exports.getStudentRecentAssignments = async (studentId, gradeLevel, limit = 5) => {
  const safeLimit = Number.isInteger(Number(limit)) && Number(limit) > 0 ? Number(limit) : 5;
  const [rows] = await pool.query(
    `
    SELECT
      a.id AS assignment_id,
      a.title AS book,
      COALESCE(a.subject, 'General') AS subject_area,
      a.book_title,
      a.book_cover_url,
      a.attachment_url,
      a.total_points,
      a.due_date,
      a.created_at,
      COALESCE(sub.status, 'pending') AS status,
      sub.marks_obtained,
      sub.grade,
      sub.submitted_at,
      sub.graded_at,
      CASE
        WHEN sub.status = 'graded' AND sub.marks_obtained IS NOT NULL THEN CONCAT(sub.marks_obtained, '/', a.total_points)
        WHEN sub.status = 'graded' AND sub.grade IS NOT NULL THEN sub.grade
        WHEN sub.status = 'submitted' THEN 'Submitted'
        ELSE 'Not Graded'
      END AS score
    FROM assignments a
    LEFT JOIN assignment_submissions sub ON sub.assignment_id = a.id AND sub.student_id = ?
    WHERE a.grade_level = ?
    ORDER BY a.created_at DESC
    LIMIT ${safeLimit}
    `,
    [studentId, gradeLevel]
  );

  return rows;
};

/**
 * Calculate weekly progress score out of 500 for a student
 */
exports.getStudentWeeklyProgress = async (studentId, gradeLevel) => {
  // Query completion & scores over the past 7 days / assignments
  const [rows] = await pool.query(
    `
    SELECT
      DAYNAME(a.created_at) AS day_name,
      DAYOFWEEK(a.created_at) AS day_num,
      COUNT(a.id) AS total_count,
      SUM(CASE WHEN sub.status IN ('submitted', 'graded') THEN 1 ELSE 0 END) AS completed_count,
      AVG(CASE WHEN sub.marks_obtained IS NOT NULL THEN (sub.marks_obtained / a.total_points) * 100 ELSE NULL END) AS avg_score_pct
    FROM assignments a
    LEFT JOIN assignment_submissions sub ON sub.assignment_id = a.id AND sub.student_id = ?
    WHERE a.grade_level = ?
    GROUP BY DAYNAME(a.created_at), DAYOFWEEK(a.created_at)
    ORDER BY DAYOFWEEK(a.created_at) ASC
    `,
    [studentId, gradeLevel]
  );

  // Overall completion & grade calculation scaled to 500
  const [overallRows] = await pool.query(
    `
    SELECT
      COUNT(a.id) AS total_all,
      SUM(CASE WHEN sub.status IN ('submitted', 'graded') THEN 1 ELSE 0 END) AS completed_all,
      AVG(CASE WHEN sub.marks_obtained IS NOT NULL THEN (sub.marks_obtained / a.total_points) * 100 ELSE NULL END) AS overall_avg_pct
    FROM assignments a
    LEFT JOIN assignment_submissions sub ON sub.assignment_id = a.id AND sub.student_id = ?
    WHERE a.grade_level = ?
    `,
    [studentId, gradeLevel]
  );

  const overall = overallRows[0] || {};
  const totalAll = parseInt(overall.total_all || 0, 10);
  const completedAll = parseInt(overall.completed_all || 0, 10);
  const avgGradePct = overall.overall_avg_pct !== null ? parseFloat(overall.overall_avg_pct) : 0;

  // Completion Score (out of 250) + Grade Performance Score (out of 250)
  const completionScore = totalAll > 0 ? (completedAll / totalAll) * 250 : 0;
  const gradeScore = avgGradePct > 0 ? (avgGradePct / 100) * 250 : (completedAll > 0 ? 150 : 0);
  const currentScore = Math.min(500, Math.round(completionScore + gradeScore));

  // Map to Monday-Sunday weekly format
  const dayMap = {
    Monday: 'Mon',
    Tuesday: 'Tue',
    Wednesday: 'Wed',
    Thursday: 'Thu',
    Friday: 'Fri',
    Saturday: 'Sat',
    Sunday: 'Sun',
  };

  const daysOrder = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dailyScores = {};
  daysOrder.forEach((d) => (dailyScores[d] = 0));

  rows.forEach((r) => {
    const shortDay = dayMap[r.day_name];
    if (shortDay) {
      const dayTotal = parseInt(r.total_count || 0, 10);
      const dayComp = parseInt(r.completed_count || 0, 10);
      const dayAvg = r.avg_score_pct !== null ? parseFloat(r.avg_score_pct) : 75;
      const dayScore = dayTotal > 0 ? Math.round((dayComp / dayTotal) * (dayAvg / 100) * (500 / 7)) : 0;
      dailyScores[shortDay] = Math.min(125, dayScore);
    }
  });

  const dailyBreakdown = daysOrder.map((day) => ({
    day,
    score: dailyScores[day] || 0,
  }));

  return {
    scale_max: 500,
    current_score: currentScore,
    daily_breakdown: dailyBreakdown,
  };
};

/**
 * Get upcoming events from events table
 */
exports.getUpcomingEvents = async (categoryFilter = null, gradeLevel = null, limit = 5) => {
  const safeLimit = Number.isInteger(Number(limit)) && Number(limit) > 0 ? Number(limit) : 5;
  let query = `
    SELECT DISTINCT
      e.id,
      e.title,
      e.description,
      e.event_date,
      e.event_time,
      e.category AS categories,
      e.created_at
    FROM events e
    WHERE e.deleted_at IS NULL
      AND e.event_date >= CURDATE()
  `;

  const params = [];

  if (gradeLevel) {
    query += `
      AND (
        e.id NOT IN (SELECT event_id FROM event_student_grades)
        OR e.id IN (SELECT event_id FROM event_student_grades WHERE grade = ? OR grade = 'ALL' OR grade = 'All Grades')
      )
    `;
    params.push(gradeLevel);
  }

  query += ` ORDER BY e.event_date ASC, e.event_time ASC LIMIT ${safeLimit}`;

  const [rows] = await pool.query(query, params);
  return rows;
};

/**
 * Get Teacher Dashboard Statistics
 */
exports.getTeacherDashboardStats = async (teacherId) => {
  // Get teacher's teaching grade
  const [profileRows] = await pool.query(
    `
    SELECT teaching_grade
    FROM teacher_profiles
    WHERE user_id = ?
    LIMIT 1
    `,
    [teacherId]
  );

  const teachingGrade = profileRows[0] ? profileRows[0].teaching_grade : null;

  // Count total students in teacher's grade
  let totalStudents = 0;
  if (teachingGrade) {
    const [studentRows] = await pool.query(
      `
      SELECT COUNT(id) AS total
      FROM students
      WHERE grade_level = ? AND status = 'active'
      `,
      [teachingGrade]
    );
    totalStudents = parseInt(studentRows[0].total || 0, 10);
  }

  // Teacher assignment stats
  const [assignmentRows] = await pool.query(
    `
    SELECT
      COUNT(DISTINCT a.id) AS total_assignments,
      SUM(CASE WHEN sub.status = 'submitted' THEN 1 ELSE 0 END) AS pending_gradings,
      SUM(CASE WHEN sub.status = 'graded' THEN 1 ELSE 0 END) AS completed_gradings
    FROM assignments a
    LEFT JOIN assignment_submissions sub ON sub.assignment_id = a.id
    WHERE a.teacher_id = ?
    `,
    [teacherId]
  );

  const assignStats = assignmentRows[0] || {};

  return {
    teaching_grade: teachingGrade,
    total_students: totalStudents,
    total_assignments: parseInt(assignStats.total_assignments || 0, 10),
    pending_gradings: parseInt(assignStats.pending_gradings || 0, 10),
    completed_gradings: parseInt(assignStats.completed_gradings || 0, 10),
  };
};

/**
 * Get Teacher Recent Assignments
 */
exports.getTeacherRecentAssignments = async (teacherId, limit = 5) => {
  const safeLimit = Number.isInteger(Number(limit)) && Number(limit) > 0 ? Number(limit) : 5;
  const [rows] = await pool.query(
    `
    SELECT
      a.id AS assignment_id,
      a.title AS book,
      COALESCE(a.subject, 'General') AS subject_area,
      a.grade_level,
      a.book_title,
      a.book_cover_url,
      a.attachment_url,
      a.due_date,
      a.total_points,
      a.created_at,
      COUNT(sub.id) AS total_submissions,
      SUM(CASE WHEN sub.status = 'submitted' THEN 1 ELSE 0 END) AS pending_gradings,
      SUM(CASE WHEN sub.status = 'graded' THEN 1 ELSE 0 END) AS graded_count
    FROM assignments a
    LEFT JOIN assignment_submissions sub ON sub.assignment_id = a.id
    WHERE a.teacher_id = ?
    GROUP BY a.id
    ORDER BY a.created_at DESC
    LIMIT ${safeLimit}
    `,
    [teacherId]
  );

  return rows;
};
