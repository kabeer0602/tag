const DashboardModel = require('./dashboard.model');
const AdminEventsModel = require('../admin/events/admin.events.model');
const ApiError = require('../../utils/apiError');
const { pool } = require('../../config/db');

/**
 * Format raw dashboard events to match standard admin event structure with categories & grades
 */
const formatDashboardEvents = async (rawEvents) => {
  const formatted = [];
  for (const event of rawEvents) {
    const grades = await AdminEventsModel.findGradesByEventId(event.id);

    formatted.push({
      id: event.id,
      title: event.title,
      description: event.description,
      eventDate: event.event_date,
      eventTime: event.event_time,
      categories: event.categories
        ? event.categories.split(',').map((c) => c.trim())
        : [],
      grades: grades.map((g) => g.grade),
      createdAt: event.created_at,
    });
  }
  return formatted;
};

/**
 * Get Parent Dashboard Data
 */
exports.getParentDashboard = async (parentId, requestedStudentId = null) => {
  const children = await DashboardModel.getParentLinkedChildren(parentId);

  let totalAssignments = 0;
  let completedAssignments = 0;
  let pendingAssignments = 0;
  let recentAssignments = [];
  let weeklyProgress = { scale_max: 500, current_score: 0, daily_breakdown: [] };
  let primaryStudentGrade = null;
  let selectedStudent = null;

  if (children && children.length > 0) {
    let targetChildren = children;

    if (requestedStudentId) {
      const parsedStudentId = parseInt(requestedStudentId, 10);
      const matchedChild = children.find((c) => c.id === parsedStudentId);

      if (!matchedChild) {
        throw new ApiError(403, 'Requested student is not linked to your parent account');
      }

      targetChildren = [matchedChild];
      selectedStudent = {
        id: matchedChild.id,
        name: `${matchedChild.first_name} ${matchedChild.last_name}`,
        grade_level: matchedChild.grade_level,
        profile_image: matchedChild.profile_image,
      };
    } else {
      // Default to first child if no specific student requested
      selectedStudent = {
        id: children[0].id,
        name: `${children[0].first_name} ${children[0].last_name}`,
        grade_level: children[0].grade_level,
        profile_image: children[0].profile_image,
      };
    }

    const primaryChild = targetChildren[0];
    primaryStudentGrade = primaryChild.grade_level;

    // Aggregate statistics across target children (either single selected or all)
    for (const child of targetChildren) {
      if (child.grade_level) {
        const stats = await DashboardModel.getStudentAssignmentStats(child.id, child.grade_level);
        totalAssignments += stats.total_assignments;
        completedAssignments += stats.completed_assignments;
        pendingAssignments += stats.pending_assignments;

        const recents = await DashboardModel.getStudentRecentAssignments(child.id, child.grade_level, 5);
        recentAssignments.push(
          ...recents.map((r) => ({
            student_id: child.id,
            student_name: `${child.first_name} ${child.last_name}`,
            ...r,
          }))
        );
      }
    }

    // Get weekly progress for the primary child
    if (primaryChild.grade_level) {
      weeklyProgress = await DashboardModel.getStudentWeeklyProgress(primaryChild.id, primaryChild.grade_level);
    }
  }

  // Calculate live outstanding tuition balance from student_invoice
  let outstandingBalanceUSD = 0;
  try {
    let balanceQuery = `
      SELECT COALESCE(SUM(grand_total), 0) AS outstanding
      FROM student_invoice
      WHERE parent_id = ? AND LOWER(invoice_status) != 'paid'
    `;
    const balanceParams = [parentId];
    if (requestedStudentId) {
      balanceQuery += ' AND student_id = ?';
      balanceParams.push(requestedStudentId);
    }
    const [balanceRows] = await pool.execute(balanceQuery, balanceParams);
    outstandingBalanceUSD = parseFloat(Number(balanceRows[0]?.outstanding || 0).toFixed(2));
  } catch (e) {
    console.error('[PARENT_DASH_BALANCE_ERR]:', e.message);
  }

  // Get upcoming events for PARENT or linked child's grade
  const upcomingEventsRaw = await DashboardModel.getUpcomingEvents('PARENT', primaryStudentGrade, 5);
  const upcomingEvents = await formatDashboardEvents(upcomingEventsRaw);

  return {
    selected_student: selectedStudent,
    weekly_progress: weeklyProgress,
    stats: {
      outstanding_balance: `$${outstandingBalanceUSD.toFixed(2)}`,
      outstanding_balance_usd: outstandingBalanceUSD,
      total_assignments: totalAssignments,
      completed_assignments: completedAssignments,
      pending_assignments: pendingAssignments,
      total_children: children.length,
    },
    recent_assignments: recentAssignments.slice(0, 5),
    upcoming_events: upcomingEvents,
    linked_children: children.map((c) => ({
      id: c.id,
      name: `${c.first_name} ${c.last_name}`,
      grade_level: c.grade_level,
      profile_image: c.profile_image,
      isSelected: selectedStudent ? selectedStudent.id === c.id : false,
    })),
  };
};

/**
 * Get Student Dashboard Data
 */
exports.getStudentDashboard = async (studentId) => {
  const student = await DashboardModel.getStudentById(studentId);

  if (!student) {
    throw new ApiError(404, 'Student account not found');
  }

  if (!student.grade_level) {
    throw new ApiError(400, 'Student has no grade_level assigned');
  }

  const weeklyProgress = await DashboardModel.getStudentWeeklyProgress(student.id, student.grade_level);
  const stats = await DashboardModel.getStudentAssignmentStats(student.id, student.grade_level);
  const recentAssignments = await DashboardModel.getStudentRecentAssignments(student.id, student.grade_level, 5);
  
  const upcomingEventsRaw = await DashboardModel.getUpcomingEvents('STUDENT', student.grade_level, 5);
  const upcomingEvents = await formatDashboardEvents(upcomingEventsRaw);

  return {
    student_info: {
      id: student.id,
      name: `${student.first_name} ${student.last_name}`,
      grade_level: student.grade_level,
      academy: student.academy,
      profile_image: student.profile_image,
    },
    weekly_progress: weeklyProgress,
    stats,
    recent_assignments: recentAssignments,
    upcoming_events: upcomingEvents,
  };
};

/**
 * Get Teacher Dashboard Data
 */
exports.getTeacherDashboard = async (teacherId) => {
  const stats = await DashboardModel.getTeacherDashboardStats(teacherId);
  const recentAssignments = await DashboardModel.getTeacherRecentAssignments(teacherId, 5);
  
  const upcomingEventsRaw = await DashboardModel.getUpcomingEvents('TEACHER', null, 5);
  const upcomingEvents = await formatDashboardEvents(upcomingEventsRaw);

  return {
    stats: {
      teaching_grade: stats.teaching_grade,
      total_students: stats.total_students,
      total_assignments: stats.total_assignments,
      pending_gradings: stats.pending_gradings,
      completed_gradings: stats.completed_gradings,
    },
    recent_assignments: recentAssignments,
    upcoming_events: upcomingEvents,
  };
};

/**
 * Get Tutoring Dashboard Data
 */
exports.getTutoringDashboard = async (tutoringUserId) => {
  const { pool } = require('../../config/db');

  // 1. Get Tutoring User
  const [userRows] = await pool.execute(
    'SELECT id, first_name, last_name, email, approval_status FROM users WHERE id = ? LIMIT 1',
    [tutoringUserId]
  );

  const user = userRows[0] || {};
  const enrollmentStatus = (user.approval_status || 'PENDING').toUpperCase();

  // 2. Get Linked Learner / Student
  const [learnerRows] = await pool.execute(
    `
    SELECT s.id, s.first_name, s.last_name, s.grade_level, s.academy, s.email
    FROM parent_students ps
    INNER JOIN students s ON s.id = ps.student_id
    WHERE ps.parent_id = ?
    ORDER BY s.id ASC
    LIMIT 1
    `,
    [tutoringUserId]
  );

  const learnerData = learnerRows[0] || {};
  const learnerFirstName = learnerData.first_name || user.first_name || 'Learner';
  const learnerLastName = learnerData.last_name || user.last_name || '';
  const learnerFullName = `${learnerFirstName} ${learnerLastName}`.trim();

  // 3. Determine subject
  const subject = 'Quran Recitation & Tajweed';

  // 4. Payment status
  let paymentStatus = 'PAID';
  if (learnerData.id) {
    const [invoiceRows] = await pool.execute(
      'SELECT invoice_status FROM student_invoice WHERE student_id = ? ORDER BY id DESC LIMIT 1',
      [learnerData.id]
    );
    if (invoiceRows.length > 0) {
      paymentStatus = (invoiceRows[0].invoice_status || 'PAID').toUpperCase();
    }
  }

  // 5. Recent Announcements
  let recentAnnouncements = [];
  try {
    const [annRows] = await pool.query(
      `
      SELECT id, announcement_code, title, category, content, publish_date, author
      FROM announcements
      WHERE is_active = 1 AND deleted_at IS NULL
      ORDER BY publish_date DESC, created_at DESC
      LIMIT 5
      `
    );
    recentAnnouncements = annRows.map((a) => ({
      id: a.announcement_code || `ann_${a.id}`,
      title: a.title,
      category: a.category || 'General',
      content: a.content || '',
      publishDate: a.publish_date ? new Date(a.publish_date).toISOString().split('T')[0] : null,
      author: a.author || 'Academic Office',
    }));
  } catch (e) {}

  // 6. Upcoming Session / Event
  let upcomingSession = null;
  try {
    const [eventRows] = await pool.query(
      `
      SELECT id, event_code, title, event_date, event_time, location, category, description
      FROM events
      WHERE deleted_at IS NULL AND event_date >= CURDATE()
      ORDER BY event_date ASC, event_time ASC
      LIMIT 1
      `
    );
    if (eventRows.length > 0) {
      const ev = eventRows[0];
      upcomingSession = {
        id: ev.event_code || `evt_${ev.id}`,
        title: ev.title,
        date: ev.event_date ? new Date(ev.event_date).toISOString().split('T')[0] : null,
        time: ev.event_time || '10:00 AM EST',
        location: ev.location || 'Online Zoom Classroom',
        category: ev.category || 'Tutoring',
        description: ev.description || '',
      };
    }
  } catch (e) {}

  // 7. Tutoring Assignments for this learner
  let assignments = [];
  const learnerGrade = learnerData.grade_level || 'Adult';
  const learnerId = learnerData.id;

  if (learnerId) {
    try {
      const [asgRows] = await pool.execute(
        `
        SELECT
          a.id,
          a.title,
          a.description AS instructions,
          a.subject,
          a.grade_level,
          a.due_date,
          a.total_points,
          a.attachment_url,
          sub.id AS submission_id,
          sub.status AS submission_status,
          sub.marks_obtained,
          sub.grade AS grade_letter,
          sub.feedback,
          sub.submitted_at
        FROM assignments a
        LEFT JOIN assignment_submissions sub
          ON sub.assignment_id = a.id AND sub.student_id = ?
        WHERE a.grade_level = ? OR a.grade_level = 'Adult' OR a.grade_level LIKE '%Adult%' OR a.grade_level LIKE '%Tutoring%'
        ORDER BY a.created_at DESC
        LIMIT 10
        `,
        [learnerId, learnerGrade]
      );

      assignments = asgRows.map((a) => {
        let status = 'Pending';
        let scoreDisplay = null;
        if (a.submission_status === 'graded') {
          status = 'Graded';
          scoreDisplay = `${a.marks_obtained || 100}/${a.total_points || 100}`;
        } else if (a.submission_status === 'submitted') {
          status = 'Submitted';
        }

        return {
          id: `asg_${a.id}`,
          numericId: a.id,
          title: a.title,
          subject: a.subject || subject,
          gradeLevel: a.grade_level,
          instructions: a.instructions || '',
          dueDate: a.due_date ? new Date(a.due_date).toISOString().split('T')[0] : null,
          totalPoints: a.total_points || 100,
          attachmentUrl: a.attachment_url || null,
          submissionId: a.submission_id ? `sub_${a.submission_id}` : null,
          status,
          score: scoreDisplay,
          grade: a.grade_letter || null,
          feedback: a.feedback || null,
          submittedAt: a.submitted_at ? new Date(a.submitted_at).toISOString() : null,
        };
      });
    } catch (e) {}
  }

  return {
    learner: {
      id: learnerData.id ? `std_${learnerData.id}` : `usr_${user.id}`,
      firstName: learnerFirstName,
      lastName: learnerLastName,
      fullName: learnerFullName,
      gradeLevel: learnerData.grade_level || 'Adult',
      academy: learnerData.academy || 'Adult Learning & Tutoring',
      subject,
    },
    enrollmentStatus,
    upcomingSession,
    recentAnnouncements,
    paymentStatus,
    assignments,
  };
};
