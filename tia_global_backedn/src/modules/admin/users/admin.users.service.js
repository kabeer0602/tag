const bcrypt = require('bcrypt');
const crypto = require('crypto');

const ApiError = require('../../../utils/apiError');
const { pool } = require('../../../config/db');
const AdminUsersModel = require('./admin.users.model');
const InvoiceService = require('../../../services/invoice.service');
const { sendStudentApprovedEmail } = require('../../../services/email.service');
const NotificationService = require('../../notifications/notification.service');

const ALLOWED_ROLES = ['parent', 'teacher', 'tutoring'];
const ALLOWED_APPROVAL_STATUSES = ['pending', 'active', 'inactive'];

const generateTemporaryPassword = () =>
  crypto.randomBytes(9).toString('base64').replace(/[+/=]/g, '').slice(0, 10);

const sendAdminEmail = async (sendEmail) => {
  try {
    await sendEmail();
  } catch (error) {
    console.error('Admin user email failed:', error.message);
  }
};

const triggerStudentInvoice = async (studentId) => {
  try {
    await InvoiceService.generateInvoiceForStudent(studentId);
  } catch (error) {
    console.error(`Failed to generate automatic invoice for student ${studentId}:`, error.message);
  }
};

const formatTeacher = (teacher) => ({
  id: teacher.id,
  role: teacher.role,
  firstName: teacher.first_name,
  lastName: teacher.last_name,
  fullName: `${teacher.first_name || ''} ${teacher.last_name || ''}`.trim(),
  phone: teacher.phone,
  email: teacher.email,
  profileImage: teacher.profile_image,
  approvalStatus: teacher.approval_status,
  createdAt: teacher.created_at,
  teacherProfile: {
    qualification: teacher.qualification,
    specialization: teacher.specialization,
    experienceYears: teacher.experience_years,
    teachingGrade: teacher.teaching_grade,
  },
});

const formatStudent = (student) => ({
  id: student.student_id,
  firstName: student.student_first_name,
  lastName: student.student_last_name,
  fullName: `${student.student_first_name || ''} ${student.student_last_name || ''}`.trim(),
  dob: student.dob,
  gradeLevel: student.grade_level,
  academy: student.academy,
  email: student.student_email,
  status: student.student_status,
  profileImage: student.student_profile_image,
  isFirstLogin: Boolean(student.is_first_login),
  firstLoginAt: student.first_login_at,
  isPasswordGenerated: Boolean(student.is_password_generated),
});

const groupParentsWithStudents = (rows) => {
  const parents = new Map();

  for (const row of rows) {
    if (!parents.has(row.parent_id)) {
      parents.set(row.parent_id, {
        id: row.parent_id,
        role: row.role,
        firstName: row.parent_first_name,
        lastName: row.parent_last_name,
        fullName: `${row.parent_first_name || ''} ${row.parent_last_name || ''}`.trim(),
        phone: row.phone,
        email: row.email,
        profileImage: row.parent_profile_image,
        approvalStatus: row.approval_status,
        createdAt: row.parent_created_at,
        students: [],
      });
    }

    if (row.student_id) {
      parents.get(row.parent_id).students.push(formatStudent(row));
    }
  }

  return Array.from(parents.values()).map((parent) => ({
    ...parent,
    studentSummary: {
      totalStudents: parent.students.length,
      hasMultipleStudents: parent.students.length > 1,
    },
  }));
};

const getTeachers = async () => {
  const teachers = await AdminUsersModel.findAllTeachers();

  return {
    teachers: teachers.map(formatTeacher),
  };
};

const getTeacherById = async (teacherId) => {
  const teacher = await AdminUsersModel.findTeacherById(teacherId);
  if (!teacher) {
    throw new ApiError(404, `Teacher with ID ${teacherId} not found`);
  }

  const tchCode = `tch_${teacher.id}`;
  return {
    id: tchCode,
    numericId: teacher.id,
    role: teacher.role,
    firstName: teacher.first_name || '',
    lastName: teacher.last_name || '',
    fullName: `${teacher.first_name || ''} ${teacher.last_name || ''}`.trim(),
    email: teacher.email,
    phone: teacher.phone || '',
    profileImage: teacher.profile_image,
    approvalStatus: (teacher.approval_status || 'pending').toUpperCase(),
    status: (teacher.approval_status || 'pending').toUpperCase(),
    createdAt: teacher.created_at,
    appliedDate: teacher.created_at ? new Date(teacher.created_at).toISOString().split('T')[0] : '2026-08-28',
    qualification: teacher.qualification || 'Bachelor of Education',
    specialization: teacher.specialization || 'General',
    yearsOfExperience: teacher.experience_years || 0,
    teachingGrade: teacher.teaching_grade || 'All Grades',
    resumeUrl: teacher.resume_url || `/uploads/resumes/${tchCode}.pdf`,
    teacherProfile: {
      qualification: teacher.qualification || 'Bachelor of Education',
      specialization: teacher.specialization || 'General',
      experienceYears: teacher.experience_years || 0,
      teachingGrade: teacher.teaching_grade || 'All Grades',
      resumeUrl: teacher.resume_url || `/uploads/resumes/${tchCode}.pdf`,
    },
  };
};

const getParents = async () => {
  const parents = await AdminUsersModel.findAllParents();

  return {
    parents: groupParentsWithStudents(parents),
  };
};

const getTutoringUsers = async () => {
  const tutoringUsers = await AdminUsersModel.findAllTutoringUsers();

  return {
    tutoringUsers: groupParentsWithStudents(tutoringUsers),
  };
};

const activateParentChildren = async (parentId) => {
  const students = await AdminUsersModel.findStudentsByParentId(parentId);
  for (const student of students) {
    if (student.status !== 'active' || !student.password) {
      const temporaryPassword = generateTemporaryPassword();
      const hashedPassword = await bcrypt.hash(temporaryPassword, 10);

      await AdminUsersModel.updateStudentApproval({
        studentId: student.id,
        status: 'active',
        password: hashedPassword,
      });

      await triggerStudentInvoice(student.id);

      await sendAdminEmail(() =>
        sendStudentApprovedEmail({
          to: student.email,
          password: temporaryPassword,
        })
      );
    }
  }
};

const updateApprovalStatus = async ({ userId, role, status }) => {
  if (!ALLOWED_ROLES.includes(role)) {
    throw new ApiError(400, `role must be one of: ${ALLOWED_ROLES.join(', ')}`);
  }

  if (!ALLOWED_APPROVAL_STATUSES.includes(status)) {
    throw new ApiError(
      400,
      `status must be one of: ${ALLOWED_APPROVAL_STATUSES.join(', ')}`
    );
  }

  const user = await AdminUsersModel.findUserByIdAndRole({ userId, role });

  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  await AdminUsersModel.updateApprovalStatus({ userId, role, status });

  if ((role === 'parent' || role === 'tutoring') && status === 'active') {
    await activateParentChildren(userId);
  }

  // Send push & in-app notification to the approved/updated user
  try {
    NotificationService.notifyUser({
      recipientId: userId,
      recipientRole: role,
      title: status === 'active' ? 'Account Approved! 🎉' : `Account Status: ${status.toUpperCase()}`,
      body: status === 'active'
        ? `Your ${role} account has been approved by the Admin. You can now access all portal features!`
        : `Your ${role} account status has been updated to ${status}.`,
      type: 'approval',
      dataPayload: {
        userId: String(userId),
        role: String(role),
        status: String(status),
      },
    }).catch((err) => console.error('[USER_APPROVAL_NOTIF_ERR]:', err.message));
  } catch (err) {
    console.error('[APPROVAL_NOTIF_ERR]:', err.message);
  }

  return {
    message: `${role} ${status} successfully`,
  };
};

const updateParentStatus = async ({ parentId, status }) => {
  const numericId = parseInt(String(parentId).replace(/\D/g, ''), 10) || Number(parentId);
  if (!status) {
    throw new ApiError(400, 'status is required');
  }

  const rawStatus = String(status).trim().toLowerCase();
  let normalizedStatus = 'pending';
  if (rawStatus === 'approved' || rawStatus === 'active') normalizedStatus = 'active';
  else if (rawStatus === 'rejected' || rawStatus === 'inactive') normalizedStatus = 'inactive';

  const parent = await AdminUsersModel.findUserByIdAndRole({
    userId: numericId,
    role: 'parent',
  });

  if (!parent) {
    throw new ApiError(404, 'Parent not found');
  }

  await AdminUsersModel.updateApprovalStatus({
    userId: parentId,
    role: 'parent',
    status,
  });

  if (status === 'active') {
    await activateParentChildren(parentId);
  }

  // Send push & in-app notification to parent
  try {
    NotificationService.notifyUser({
      recipientId: parentId,
      recipientRole: 'parent',
      title: status === 'active' ? 'Parent Account Approved! 🎉' : `Account Status: ${status.toUpperCase()}`,
      body: status === 'active'
        ? 'Your parent account has been approved by the Admin. Welcome to Tia Global!'
        : `Your parent account status has been updated to ${status}.`,
      type: 'approval',
      dataPayload: {
        parentId: String(parentId),
        status: String(status),
      },
    }).catch((err) => console.error('[PARENT_APPROVAL_NOTIF_ERR]:', err.message));
  } catch (err) {
    console.error('[PARENT_NOTIF_ERR]:', err.message);
  }

  return {
    message: `parent ${status} successfully`,
  };
};

const updateTutoringStatus = async ({ tutoringUserId, status, notes }) => {
  const numericId = parseInt(String(tutoringUserId).replace(/\D/g, ''), 10) || Number(tutoringUserId);
  const rawStatus = String(status || '').toLowerCase().trim();
  const normalizedStatus = (rawStatus === 'approved' || rawStatus === 'active' || rawStatus === 'accept')
    ? 'active'
    : (rawStatus === 'rejected' || rawStatus === 'inactive' || rawStatus === 'reject')
    ? 'inactive'
    : 'pending';

  const user = await AdminUsersModel.findUserByIdAndRole({
    userId: numericId,
    role: 'tutoring',
  });

  if (!user) {
    throw new ApiError(404, 'Tutoring user not found');
  }

  await AdminUsersModel.updateApprovalStatus({
    userId: numericId,
    role: 'tutoring',
    status: normalizedStatus,
  });

  if (normalizedStatus === 'active') {
    await activateParentChildren(numericId);
  }

  try {
    NotificationService.notifyUser({
      recipientId: numericId,
      recipientRole: 'tutoring',
      title: normalizedStatus === 'active' ? 'Tutoring Account Approved! 🎉' : `Account Status: ${normalizedStatus.toUpperCase()}`,
      body: normalizedStatus === 'active'
        ? 'Your Tutoring enrollment has been approved by the Admin. Welcome to Tia Global!'
        : `Your Tutoring account status has been updated to ${normalizedStatus}.`,
      type: 'approval',
      dataPayload: {
        userId: String(numericId),
        role: 'tutoring',
        status: String(normalizedStatus),
      },
    }).catch((err) => console.error('[TUTORING_APPROVAL_NOTIF_ERR]:', err.message));
  } catch (err) {
    console.error('[TUTORING_NOTIF_ERR]:', err.message);
  }

  return {
    message: `Tutoring application ${normalizedStatus === 'active' ? 'approved' : normalizedStatus === 'inactive' ? 'rejected' : 'updated'} successfully`,
    status: normalizedStatus.toUpperCase(),
    userId: numericId,
  };
};

const updateStudentStatus = async ({ studentId, status }) => {
  const numericStudentId = parseInt(String(studentId).replace(/\D/g, ''), 10) || Number(studentId);
  if (!status) {
    throw new ApiError(400, 'status is required (APPROVED, REJECTED, PENDING)');
  }

  const rawStatus = String(status).trim().toLowerCase();
  let normalizedStatus = 'pending';
  if (rawStatus === 'approved' || rawStatus === 'active') normalizedStatus = 'active';
  else if (rawStatus === 'rejected' || rawStatus === 'inactive') normalizedStatus = 'inactive';

  const student = await AdminUsersModel.findStudentById(numericStudentId);

  if (!student) {
    throw new ApiError(404, 'Student not found');
  }

  if (normalizedStatus === 'active') {
    if (student.status !== 'active' || !student.password) {
      const temporaryPassword = generateTemporaryPassword();
      const hashedPassword = await bcrypt.hash(temporaryPassword, 10);

      await AdminUsersModel.updateStudentApproval({
        studentId: numericStudentId,
        status: normalizedStatus,
        password: hashedPassword,
      });

      await triggerStudentInvoice(numericStudentId);

      await sendAdminEmail(() =>
        sendStudentApprovedEmail({
          to: student.email,
          password: temporaryPassword,
        })
      );
    } else {
      await AdminUsersModel.updateStudentStatus({ studentId: numericStudentId, status: normalizedStatus });
      await triggerStudentInvoice(numericStudentId);
    }

    const parent = await AdminUsersModel.findParentByStudentId(numericStudentId);
    if (parent && parent.approval_status !== 'active') {
      await AdminUsersModel.updateApprovalStatus({
        userId: parent.id,
        role: 'parent',
        status: 'active',
      });
    }

    // Send push & in-app notification to student
    try {
      NotificationService.notifyUser({
        recipientId: numericStudentId,
        recipientRole: 'student',
        title: 'Student Account Activated! 🎉',
        body: `Welcome ${student.first_name}! Your student account is now active. Check your email for login credentials.`,
        type: 'approval',
        dataPayload: {
          studentId: String(numericStudentId),
          status: 'active',
        },
      }).catch((err) => console.error('[STUDENT_APPROVAL_NOTIF_ERR]:', err.message));
    } catch (err) {
      console.error('[STUDENT_NOTIF_ERR]:', err.message);
    }

    return {
      message: 'Student application approved successfully',
      status: 'APPROVED',
      studentId: numericStudentId,
    };
  }

  await AdminUsersModel.updateStudentStatus({ studentId: numericStudentId, status: normalizedStatus });

  return {
    message: `Student application ${normalizedStatus === 'inactive' ? 'rejected' : 'updated'} successfully`,
    status: normalizedStatus === 'inactive' ? 'REJECTED' : 'PENDING',
    studentId: numericStudentId,
  };
};

const getAdminDashboard = async (adminUser = {}) => {
  const stats = await AdminUsersModel.getAdminDashboardStats();
  const rawApplications = await AdminUsersModel.getRecentApplications(10);

  const formattedApplications = [];

  for (let i = 0; i < rawApplications.length; i++) {
    const app = rawApplications[i];
    const students = await AdminUsersModel.findStudentsByParentId(app.parent_id);

    const formattedStudents = students.map((s) => ({
      id: s.id,
      name: `${s.first_name || ''} ${s.last_name || ''}`.trim(),
      firstName: s.first_name,
      lastName: s.last_name,
      dob: s.dob,
      gradeLevel: s.grade_level,
      academy: s.academy,
      email: s.email,
      status: s.status,
      profileImage: s.profile_image,
    }));

    const dateObj = new Date(app.created_at);
    const formattedDate = !isNaN(dateObj)
      ? dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : null;

    formattedApplications.push({
      s_no: i + 1,
      parent_id: app.parent_id,
      parent_name: `${app.parent_first_name || ''} ${app.parent_last_name || ''}`.trim(),
      email: app.email,
      phone: app.phone,
      profile_image: app.parent_profile_image,
      total_child: parseInt(app.total_child || formattedStudents.length, 10),
      status: (app.status || 'pending').toUpperCase(),
      raw_status: app.status || 'pending',
      date: app.created_at,
      formatted_date: formattedDate,
      students: formattedStudents,
    });
  }

  return {
    admin_info: {
      name: adminUser?.name || 'Tia Global',
      email: adminUser?.email || '',
      role: 'admin',
    },
    stats: {
      total_students: stats.total_students,
      total_teachers: stats.total_teachers,
      upcoming_events: stats.upcoming_events,
      announcements: stats.announcements,
    },
    recent_applications: formattedApplications,
  };
};

const getStudentEnrollments = async (filters = {}) => {
  const { stats, rows } = await AdminUsersModel.getStudentEnrollmentsData(filters);

  const enrollments = rows.map((r, i) => {
    const dateObj = new Date(r.student_created_at);
    const formattedDate = !isNaN(dateObj)
      ? dateObj.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
      : null;

    const studentName = `${r.student_first_name || ''} ${r.student_last_name || ''}`.trim();
    const parentName = `${r.parent_first_name || ''} ${r.parent_last_name || ''}`.trim() || 'N/A';

    let displayStatus = 'PENDING';
    if (r.student_status === 'active') displayStatus = 'APPROVED';
    else if (r.student_status === 'inactive') displayStatus = 'REJECTED';

    return {
      s_no: i + 1,
      id: r.student_id,
      student_id: r.student_id,
      student_name: studentName,
      studentName,
      parent_name: parentName,
      parentName,
      parent_id: r.parent_id,
      gmail: r.student_email || r.parent_email || '',
      email: r.student_email || r.parent_email || '',
      parent_email: r.parent_email,
      phone: r.parent_phone,
      grade: r.grade_level || 'General',
      grade_level: r.grade_level || 'General',
      gradeLevel: r.grade_level || 'General',
      status: displayStatus,
      raw_status: r.student_status || 'pending',
      date: r.student_created_at,
      formatted_date: formattedDate,
      academy: r.academy,
      dob: r.dob,
      profileImage: r.student_profile_image,
    };
  });

  return {
    stats,
    enrollments,
    students: enrollments,
    applications: enrollments,
  };
};

const getTeacherEnrollments = async (filters = {}) => {
  const { stats, rows } = await AdminUsersModel.getTeacherEnrollmentsData(filters);

  const enrollments = rows.map((r, i) => {
    const tchCode = `tch_${r.id}`;
    const dateObj = r.created_at ? new Date(r.created_at) : null;
    const formattedDate = dateObj && !isNaN(dateObj)
      ? dateObj.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
      : 'N/A';

    const teacherName = `${r.first_name || ''} ${r.last_name || ''}`.trim();

    let displayStatus = 'PENDING';
    if (r.approval_status === 'active') displayStatus = 'APPROVED';
    else if (r.approval_status === 'inactive') displayStatus = 'REJECTED';

    return {
      s_no: i + 1,
      id: tchCode,
      numericId: r.id,
      teacher_name: teacherName,
      teacherName,
      name: teacherName,
      fullName: teacherName,
      gmail: r.email,
      email: r.email,
      phone_number: r.phone || 'N/A',
      phone: r.phone || 'N/A',
      qualification: r.qualification || 'Bachelor of Education',
      specialization: r.specialization || 'General',
      teachingGrade: r.teaching_grade || 'All Grades',
      yearsOfExperience: r.experience_years || 0,
      resumeUrl: r.resume_url || `/uploads/resumes/${tchCode}.pdf`,
      status: displayStatus,
      raw_status: r.approval_status || 'pending',
      date: formattedDate,
      formatted_date: formattedDate,
      created_at: r.created_at,
    };
  });

  return {
    stats,
    enrollments,
    teachers: enrollments,
    applications: enrollments,
  };
};

const getTutoringEnrollments = async (filters = {}) => {
  const { stats, rows } = await AdminUsersModel.getTutoringEnrollmentsData(filters);

  const enrollments = rows.map((r, i) => {
    const dateObj = r.user_created_at ? new Date(r.user_created_at) : null;
    const formattedDate = dateObj && !isNaN(dateObj)
      ? dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : 'Sep 2, 2026';

    const learnerFirst = r.student_first_name || r.user_first_name || '';
    const learnerLast = r.student_last_name || r.user_last_name || '';
    const learnerName = `${learnerFirst} ${learnerLast}`.trim();

    const guardianFirst = r.user_first_name || '';
    const guardianLast = r.user_last_name || '';
    const guardianName = `${guardianFirst} ${guardianLast}`.trim();

    let displayStatus = 'PENDING';
    if (r.approval_status === 'active') displayStatus = 'ACTIVE';
    else if (r.approval_status === 'inactive') displayStatus = 'REJECTED';

    return {
      s_no: i + 1,
      id: `tut_${r.user_id}`,
      numericId: r.user_id,
      learner: {
        id: r.student_id ? `std_${r.student_id}` : `usr_${r.user_id}`,
        name: learnerName,
        fullName: learnerName,
        firstName: learnerFirst,
        lastName: learnerLast,
        email: r.student_email || r.user_email,
        grade: r.grade_level || 'Adult',
        gradeLevel: r.grade_level || 'Adult',
        date: formattedDate,
        formatted_date: formattedDate,
      },
      guardian: {
        name: guardianName,
        fullName: guardianName,
        email: r.user_email,
        phone: r.user_phone || 'No phone provided',
      },
      subject: r.academy || 'Adult Learning & Tutoring',
      academy: r.academy || 'Adult Learning & Tutoring',
      status: displayStatus,
      raw_status: r.approval_status || 'pending',
      date: formattedDate,
      formatted_date: formattedDate,
    };
  });

  return {
    stats,
    enrollments,
    tutoring_enrollments: enrollments,
    applications: enrollments,
  };
};

const getTutoringEnrollmentById = async (id, baseUrl = '') => {
  const numericId = parseInt(String(id).replace(/\D/g, ''), 10) || Number(id);

  const [userRows] = await pool.query(
    `
    SELECT id, role, first_name, last_name, email, phone, profile_image, approval_status, created_at, updated_at
    FROM users
    WHERE id = ? AND (role = 'tutoring' OR role = 'parent')
    LIMIT 1
    `,
    [numericId]
  );

  if (userRows.length === 0) {
    throw new ApiError(404, `Tutoring application ${id} not found`);
  }

  const u = userRows[0];

  const [learnerRows] = await pool.query(
    `
    SELECT s.id, s.first_name, s.last_name, s.dob, s.grade_level, s.academy, s.email, s.status, s.profile_image, s.created_at
    FROM parent_students ps
    INNER JOIN students s ON s.id = ps.student_id
    WHERE ps.parent_id = ?
    ORDER BY s.id ASC
    LIMIT 1
    `,
    [numericId]
  );

  const s = learnerRows[0] || {};
  const dateObj = u.created_at ? new Date(u.created_at) : null;
  const formattedDate = dateObj && !isNaN(dateObj)
    ? dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Sep 2, 2026';

  const learnerFirst = s.first_name || u.first_name || '';
  const learnerLast = s.last_name || u.last_name || '';
  const learnerName = `${learnerFirst} ${learnerLast}`.trim();

  const guardianFirst = u.first_name || '';
  const guardianLast = u.last_name || '';
  const guardianName = `${guardianFirst} ${guardianLast}`.trim();

  let displayStatus = 'PENDING';
  if (u.approval_status === 'active') displayStatus = 'ACTIVE';
  else if (u.approval_status === 'inactive') displayStatus = 'REJECTED';

  const userProfileImage = u.profile_image
    ? (u.profile_image.startsWith('http') ? u.profile_image : `${baseUrl}${u.profile_image}`)
    : null;

  // Fetch assignments linked to this tutoring learner's grade level
  const learnerGrade = s.grade_level || 'Adult';
  const learnerStudentId = s.id || null;

  const [assignRows] = await pool.query(
    `
    SELECT
      a.id,
      a.title,
      a.description,
      a.subject,
      a.grade_level,
      a.due_date,
      a.total_points,
      a.attachment_url,
      a.book_title,
      a.created_at,
      sub.id AS submission_id,
      sub.submitted_at,
      sub.grade AS scored_points,
      sub.status AS submission_status,
      sub.feedback
    FROM assignments a
    LEFT JOIN assignment_submissions sub
      ON sub.assignment_id = a.id AND sub.student_id = ?
    WHERE a.grade_level = ? OR a.target_grade = ?
    ORDER BY a.due_date ASC
    `,
    [learnerStudentId, learnerGrade, learnerGrade]
  );

  const now = new Date();
  const assignments = assignRows.map((a) => {
    const dueDate = a.due_date ? new Date(a.due_date) : null;
    let status = 'pending';
    if (a.submission_id) {
      status = 'submitted';
      if (a.scored_points !== null && a.scored_points !== undefined) status = 'graded';
    } else if (dueDate && dueDate < now) {
      status = 'overdue';
    }

    return {
      id: a.id,
      title: a.title,
      description: a.description || '',
      subject: a.subject || '',
      gradeLevel: a.grade_level,
      dueDate: dueDate ? dueDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null,
      due_date: a.due_date,
      totalPoints: a.total_points || 0,
      attachmentUrl: a.attachment_url
        ? (a.attachment_url.startsWith('http') ? a.attachment_url : `${baseUrl}${a.attachment_url}`)
        : null,
      bookTitle: a.book_title || null,
      createdAt: a.created_at,
      submission: a.submission_id ? {
        id: a.submission_id,
        submittedAt: a.submitted_at,
        scoredPoints: a.scored_points,
        status: a.submission_status || 'submitted',
        feedback: a.feedback || null,
      } : null,
      status,
      statusLabel: status.toUpperCase(),
    };
  });

  const assignmentStats = {
    total: assignments.length,
    submitted: assignments.filter(a => a.status === 'submitted' || a.status === 'graded').length,
    pending: assignments.filter(a => a.status === 'pending').length,
    overdue: assignments.filter(a => a.status === 'overdue').length,
    graded: assignments.filter(a => a.status === 'graded').length,
  };

  return {
    id: `tut_${u.id}`,
    numericId: u.id,
    userId: u.id,
    learner: {
      id: s.id ? `std_${s.id}` : `usr_${u.id}`,
      numericId: s.id || u.id,
      name: learnerName,
      fullName: learnerName,
      firstName: learnerFirst,
      lastName: learnerLast,
      email: s.email || u.email,
      grade: s.grade_level || 'Adult',
      gradeLevel: s.grade_level || 'Adult',
      academy: s.academy || 'Adult Learning & Tutoring',
      dob: s.dob || null,
      status: (s.status || u.approval_status || 'PENDING').toUpperCase(),
      profileImage: userProfileImage,
      date: formattedDate,
      formatted_date: formattedDate,
    },
    guardian: {
      name: guardianName,
      fullName: guardianName,
      email: u.email,
      phone: u.phone || 'No phone provided',
    },
    subject: s.academy || 'Adult Learning & Tutoring',
    academy: s.academy || 'Adult Learning & Tutoring',
    status: displayStatus,
    raw_status: u.approval_status || 'pending',
    date: formattedDate,
    formatted_date: formattedDate,
    createdAt: u.created_at,
    assignment_stats: assignmentStats,
    assignments,
  };
};

const getStudentEnrollmentById = async (id, baseUrl = '') => {
  const numericId = parseInt(String(id).replace(/\D/g, ''), 10) || Number(id);

  const [rows] = await pool.query(
    `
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
    WHERE s.id = ?
    LIMIT 1
    `,
    [numericId]
  );

  if (rows.length === 0) {
    throw new ApiError(404, `Student application ${id} not found`);
  }

  const r = rows[0];
  const dateObj = new Date(r.student_created_at);
  const formattedDate = !isNaN(dateObj)
    ? dateObj.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
    : null;

  const studentName = `${r.student_first_name || ''} ${r.student_last_name || ''}`.trim();
  const parentName = `${r.parent_first_name || ''} ${r.parent_last_name || ''}`.trim() || 'N/A';

  let displayStatus = 'PENDING';
  if (r.student_status === 'active') displayStatus = 'APPROVED';
  else if (r.student_status === 'inactive') displayStatus = 'REJECTED';

  const profileImage = r.student_profile_image
    ? (r.student_profile_image.startsWith('http') ? r.student_profile_image : `${baseUrl}${r.student_profile_image}`)
    : null;

  return {
    id: `std_${r.student_id}`,
    student_id: r.student_id,
    numericId: r.student_id,
    student_name: studentName,
    studentName,
    parent_id: r.parent_id,
    parentId: r.parent_id,
    parent_name: parentName,
    parentName,
    gmail: r.student_email || r.parent_email || '',
    email: r.student_email || r.parent_email || '',
    parent_email: r.parent_email,
    phone: r.parent_phone,
    grade: r.grade_level || 'General',
    grade_level: r.grade_level || 'General',
    gradeLevel: r.grade_level || 'General',
    status: displayStatus,
    raw_status: r.student_status || 'pending',
    date: r.student_created_at,
    formatted_date: formattedDate,
    academy: r.academy,
    dob: r.dob,
    profileImage,
  };
};

const getTeacherEnrollmentById = async (id, baseUrl = '') => {
  const numericId = parseInt(String(id).replace(/\D/g, ''), 10) || Number(id);
  const r = await AdminUsersModel.findTeacherById(numericId);
  if (!r) {
    throw new ApiError(404, `Teacher application ${id} not found`);
  }
  const tchCode = `tch_${r.id}`;
  return {
    id: tchCode,
    numericId: r.id,
    firstName: r.first_name || '',
    lastName: r.last_name || '',
    fullName: `${r.first_name || ''} ${r.last_name || ''}`.trim(),
    email: r.email,
    phone: r.phone || '',
    qualification: r.qualification || 'Bachelor of Education',
    specialization: r.specialization || 'General',
    yearsOfExperience: r.experience_years || 0,
    teachingGrade: r.teaching_grade || 'All Grades',
    resumeUrl: r.resume_url || `${baseUrl}/uploads/resumes/${tchCode}.pdf`,
    status: (r.approval_status || 'PENDING').toUpperCase(),
    appliedDate: r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : '2026-08-28',
  };
};

module.exports = {
  getParents,
  getTeachers,
  getTeacherById,
  getTutoringUsers,
  getStudentEnrollments,
  getTeacherEnrollments,
  getTeacherEnrollmentById,
  getTutoringEnrollments,
  getTutoringEnrollmentById,
  getStudentEnrollmentById,
  updateApprovalStatus,
  updateParentStatus,
  updateTutoringStatus,
  updateStudentStatus,
  getAdminDashboard,
};
