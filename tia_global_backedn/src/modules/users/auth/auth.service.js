const bcrypt = require('bcrypt');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const AuthModel = require('./auth.model');
const { pool } = require('../../../config/db');
const ApiError = require('../../../utils/apiError');
const NotificationService = require('../../notifications/notification.service');
const {
  sendParentWelcomeEmail,
  sendPasswordResetLinkEmail,
  sendStudentRegistrationReceivedEmail,
  sendTeacherWelcomeEmail,
  sendTutoringWelcomeEmail,
} = require('../../../services/email.service');

const ALLOWED_GRADES = [
  'Pre-K',
  'Kindergarten',
  '1st Grade',
  '2nd Grade',
  '3rd Grade',
  '4th Grade',
  '5th Grade',
  '6th Grade',
  'Adult',
  'Adult Learner / Tutoring',
  'Adult Learner',
];

const ALLOWED_ACADEMIES = [
  'Global Academy',
  'Religious Academy',
  'Adult Learning & Tutoring',
  'Adult Learning and Tutoring',
  'Adult Learning',
  'Tutoring',
];

const getJwtSecret = () => {
  if (!process.env.JWT_SECRET) {
    throw new ApiError(500, 'JWT_SECRET is missing in .env');
  }

  return process.env.JWT_SECRET;
};

const sendSignupEmail = async (sendEmail) => {
  try {
    await sendEmail();
  } catch (error) {
    console.error('Signup email failed:', error.message);
  }
};

const validateStudentGrade = (gradeLevel, fieldName = 'gradeLevel') => {
  if (!gradeLevel) return;
  const clean = String(gradeLevel).trim().toLowerCase();
  if (clean.includes('adult') || clean.includes('tutoring')) return;
  if (!ALLOWED_GRADES.includes(gradeLevel)) {
    throw new ApiError(
      400,
      `${fieldName} must be one of: ${ALLOWED_GRADES.join(', ')}`
    );
  }
};

const validateStudentAcademy = (academy, fieldName = 'academy') => {
  if (!academy) return;
  const clean = String(academy).trim().toLowerCase();
  if (clean.includes('adult') || clean.includes('tutoring')) return;
  if (!ALLOWED_ACADEMIES.includes(academy)) {
    throw new ApiError(
      400,
      `${fieldName} must be one of: ${ALLOWED_ACADEMIES.join(', ')}`
    );
  }
};

const assertStudentEmailIsAvailable = async ({ email, currentStudentId, parentEmail }) => {
  if (!email) {
    return;
  }

  const normalizedEmail = String(email).toLowerCase();

  if (normalizedEmail === String(parentEmail || '').toLowerCase()) {
    throw new ApiError(400, 'Student email must be different from parent email');
  }

  const existingUser = await AuthModel.findByEmail(email);

  if (existingUser) {
    throw new ApiError(400, 'Student email is already registered');
  }

  const existingStudent = await AuthModel.findStudentByEmail(email);

  if (existingStudent && existingStudent.id !== currentStudentId) {
    throw new ApiError(400, 'Student email is already registered');
  }
};

const ensureParent = async (authUser) => {
  if (authUser.role !== 'parent' && authUser.role !== 'tutoring') {
    throw new ApiError(403, 'Only parents and tutoring users can manage student profiles');
  }

  const parent = await AuthModel.findById(authUser.id);

  if (!parent || (parent.role !== 'parent' && parent.role !== 'tutoring')) {
    throw new ApiError(404, 'Parent/Tutoring user not found');
  }

  return parent;
};

const signupParent = async (payload) => {
  const studentEmails = new Set();

  for (const student of payload.students || []) {
    validateStudentGrade(student.gradeLevel, 'students.gradeLevel');
    validateStudentAcademy(student.academy, 'students.academy');

    if (!student.academy) {
      throw new ApiError(400, 'students.academy is required');
    }

    if (!student.email) {
      throw new ApiError(400, 'students.email is required');
    }

    const normalizedEmail = student.email.toLowerCase();

    if (studentEmails.has(normalizedEmail)) {
      throw new ApiError(400, 'Student emails must be unique');
    }

    studentEmails.add(normalizedEmail);

    if (normalizedEmail === String(payload.email || '').toLowerCase()) {
      throw new ApiError(400, 'Student email must be different from parent email');
    }

    const existingUser = await AuthModel.findByEmail(student.email);
    const existingStudent = await AuthModel.findStudentByEmail(student.email);

    if (existingUser || existingStudent) {
      throw new ApiError(400, 'Student email is already registered');
    }
  }

  const hashedPassword = await bcrypt.hash(payload.password, 10);

  const connection = await pool.getConnection();
  let parentId = null;

  try {
    await connection.beginTransaction();

    parentId = await AuthModel.createParent({
      ...payload,
      password: hashedPassword,
    }, connection);

    for (const student of payload.students || []) {
      const studentId = await AuthModel.createStudent({
        ...student,
        password: null,
      }, connection);

      await AuthModel.linkStudent(parentId, studentId, connection);
    }

    await connection.commit();
  } catch (txErr) {
    await connection.rollback();
    throw txErr;
  } finally {
    connection.release();
  }

  const InvoiceService = require('../../../services/invoice.service');

  for (const student of payload.students || []) {
    // Automatically generate grade-based tuition invoice for the student
    try {
      // Find the created student id to generate invoice
      const createdStudent = await AuthModel.findStudentByEmail(student.email);
      if (createdStudent) {
        await InvoiceService.generateInvoiceForStudent(createdStudent.id);
      }
    } catch (invErr) {
      console.error(`[SIGNUP_INVOICE_GEN_ERR] student ${student.email}:`, invErr.message);
    }

    await sendSignupEmail(() =>
      sendStudentRegistrationReceivedEmail({
        to: student.email,
        firstName: student.firstName,
      })
    );
  }

  await sendSignupEmail(() =>
    sendParentWelcomeEmail({
      to: payload.email,
      firstName: payload.firstName,
      students: payload.students,
    })
  );

  // Notify all Admins about new parent registration
  try {
    const studentCount = (payload.students || []).length;
    NotificationService.notifyRole('admin', {
      title: 'New Parent Registration 📋',
      body: `${payload.firstName} ${payload.lastName} registered with ${studentCount} student(s) and is pending approval.`,
      type: 'approval',
      dataPayload: {
        parentId: String(parentId),
        parentEmail: String(payload.email),
      },
    }).catch((err) => console.error('[ADMIN_NEW_PARENT_NOTIF_ERR]:', err.message));
  } catch (err) {
    console.error('[ADMIN_NOTIF_ERROR]:', err.message);
  }

  return {
    message: 'Registration submitted successfully',
  };
};

const signupTeacher = async (payload) => {
  if (!ALLOWED_GRADES.includes(payload.teachingGrade)) {
    throw new ApiError(
      400,
      `teachingGrade must be one of: ${ALLOWED_GRADES.join(', ')}`
    );
  }

  const hashedPassword = await bcrypt.hash(payload.password, 10);

  const connection = await pool.getConnection();
  let teacherId = null;

  try {
    await connection.beginTransaction();

    teacherId = await AuthModel.createTeacherUser({
      ...payload,
      password: hashedPassword,
    }, connection);

    await AuthModel.createTeacherProfile({
      userId: teacherId,
      qualification: payload.qualification,
      specialization: payload.specialization,
      experienceYears: payload.experienceYears,
      teachingGrade: payload.teachingGrade,
    }, connection);

    await connection.commit();
  } catch (txErr) {
    await connection.rollback();
    throw txErr;
  } finally {
    connection.release();
  }

  await sendSignupEmail(() =>
    sendTeacherWelcomeEmail({
      to: payload.email,
      firstName: payload.firstName,
      teachingGrade: payload.teachingGrade,
    })
  );

  // Notify all Admins about new teacher registration
  try {
    NotificationService.notifyRole('admin', {
      title: 'New Teacher Registration 📋',
      body: `${payload.firstName} ${payload.lastName} registered as a Teacher (${payload.teachingGrade}) and is pending approval.`,
      type: 'approval',
      dataPayload: {
        teacherId: String(teacherId),
        teacherEmail: String(payload.email),
      },
    }).catch((err) => console.error('[ADMIN_NEW_TEACHER_NOTIF_ERR]:', err.message));
  } catch (err) {
    console.error('[ADMIN_NOTIF_ERROR]:', err.message);
  }

  return {
    message: 'Teacher registered successfully',
  };
};

const signupTutoring = async (payload) => {
  const email = payload.email || payload.learnerEmail;
  let firstName = payload.firstName || payload.learnerFirstName;
  let lastName = payload.lastName || payload.learnerLastName;

  if (!firstName && payload.learnerName) {
    const parts = payload.learnerName.trim().split(' ');
    firstName = parts[0];
    lastName = parts.slice(1).join(' ') || parts[0];
  } else if (!firstName && payload.name) {
    const parts = payload.name.trim().split(' ');
    firstName = parts[0];
    lastName = parts.slice(1).join(' ') || parts[0];
  }

  firstName = firstName || 'Tutoring';
  lastName = lastName || 'Learner';
  const phone = payload.phone || payload.learnerPhone || null;
  const password = payload.password;
  const academy = payload.academy || 'Global Academy';
  const subject = payload.subject || payload.specialization || 'General Tutoring';
  const gradeLevel = payload.gradeLevel || payload.grade || 'Adult';

  if (!email) {
    throw new ApiError(400, 'Email / learnerEmail is required');
  }
  if (!password) {
    throw new ApiError(400, 'Password is required');
  }

  const existingUser = await AuthModel.findByEmail(email);
  if (existingUser) {
    throw new ApiError(400, 'Email is already registered');
  }

  const studentEmails = new Set();

  // Normalize gradeLevel variations from frontend
  const normalizeGrade = (g) => {
    if (!g) return 'Adult';
    const clean = String(g).trim().toLowerCase();
    if (clean.includes('adult') || clean.includes('tutoring')) return 'Adult';
    return g;
  };

  // Normalize students array: if empty or not provided, self-enroll as adult learner
  const rawStudents = Array.isArray(payload.students) && payload.students.length > 0
    ? payload.students
    : [
        {
          firstName,
          lastName,
          dob: payload.dob || '1990-01-01',
          gradeLevel,
          academy,
          email,
          subject,
        },
      ];

  const studentsList = rawStudents.map((s) => {
    let sFirst = s.firstName || s.learnerFirstName;
    let sLast = s.lastName || s.learnerLastName;
    if (!sFirst && s.learnerName) {
      const parts = s.learnerName.trim().split(' ');
      sFirst = parts[0];
      sLast = parts.slice(1).join(' ') || parts[0];
    }
    return {
      firstName: sFirst || firstName,
      lastName: sLast || lastName,
      gradeLevel: normalizeGrade(s.gradeLevel || gradeLevel),
      academy: s.academy || academy,
      dob: s.dob || '1990-01-01',
      email: s.email || s.learnerEmail || email,
      subject: s.subject || subject,
    };
  });

  for (const student of studentsList) {
    validateStudentGrade(student.gradeLevel, 'students.gradeLevel');
    validateStudentAcademy(student.academy, 'students.academy');

    if (!student.email) {
      throw new ApiError(400, 'Student / learner email is required');
    }

    const normalizedEmail = student.email.toLowerCase();

    if (studentEmails.has(normalizedEmail)) {
      throw new ApiError(400, 'Learner emails must be unique');
    }
    studentEmails.add(normalizedEmail);

    const existingStudent = await AuthModel.findStudentByEmail(student.email);
    if (existingStudent) {
      throw new ApiError(400, `Learner email ${student.email} is already registered`);
    }

    // Only check user table if student email differs from parent/user email
    if (normalizedEmail !== String(email).toLowerCase()) {
      const otherUser = await AuthModel.findByEmail(student.email);
      if (otherUser) {
        throw new ApiError(400, `Learner email ${student.email} is already registered`);
      }
    }
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const connection = await pool.getConnection();
  let tutoringUserId = null;

  try {
    await connection.beginTransaction();

    tutoringUserId = await AuthModel.createTutoringUser({
      firstName,
      lastName,
      phone,
      email,
      password: hashedPassword,
      approval_status: 'pending',
    }, connection);

    for (const student of studentsList) {
      const studentId = await AuthModel.createStudent({
        firstName: student.firstName,
        lastName: student.lastName,
        dob: student.dob || '1990-01-01',
        gradeLevel: student.gradeLevel || 'Adult',
        academy: student.academy || 'Global Academy',
        email: student.email,
        password: null,
        status: 'pending',
      }, connection);

      await AuthModel.linkStudent(tutoringUserId, studentId, connection);
    }

    await connection.commit();
  } catch (txErr) {
    await connection.rollback();
    throw txErr;
  } finally {
    connection.release();
  }

  for (const student of studentsList) {
    await sendSignupEmail(() =>
      sendStudentRegistrationReceivedEmail({
        to: student.email,
        firstName: student.firstName,
      })
    );
  }

  await sendSignupEmail(() =>
    sendTutoringWelcomeEmail({
      to: email,
      firstName,
      students: studentsList,
      subject,
    })
  );

  // Notify all Admins about new tutoring registration
  try {
    const studentCount = studentsList.length;
    NotificationService.notifyRole('admin', {
      title: 'New Tutoring / Adult Registration 📋',
      body: `${firstName} ${lastName} registered for Tutoring / Adult program (${studentCount} student(s)) and is pending approval.`,
      type: 'approval',
      dataPayload: {
        userId: String(tutoringUserId),
        userEmail: String(email),
        role: 'tutoring',
        subject: String(subject),
      },
    }).catch((err) => console.error('[ADMIN_NEW_TUTORING_NOTIF_ERR]:', err.message));
  } catch (err) {
    console.error('[ADMIN_NOTIF_ERROR]:', err.message);
  }

  return {
    message: 'Tutoring enrollment submitted successfully and is pending approval',
    status: 'PENDING',
    userId: tutoringUserId,
  };
};

const signup = async (payload) => {
  if (!payload.role) {
    throw new ApiError(400, 'Role is required');
  }

  if (payload.role === 'parent') {
    return signupParent(payload);
  }

  if (payload.role === 'teacher') {
    return signupTeacher(payload);
  }

  if (payload.role === 'tutoring') {
    return signupTutoring(payload);
  }

  throw new ApiError(400, 'Invalid role');
};

const login = async (payload) => {
  if (!payload.email || !payload.password) {
    throw new ApiError(400, 'Email and password are required');
  }

  const user = await AuthModel.findByEmail(payload.email);

  if (user) {
    const match = await bcrypt.compare(payload.password, user.password);

    if (!match) {
      throw new ApiError(400, 'Invalid credentials');
    }

    if (user.approval_status !== 'active') {
      let message = 'Your account is pending admin approval';

      if (user.approval_status === 'inactive') {
        message = 'Your account has been deactivated by admin';
      }

      throw new ApiError(403, message);
    }

    const token = jwt.sign(
      {
        id: user.id,
        role: user.role,
      },
      getJwtSecret(),
      { expiresIn: '7d' }
    );

    return {
      token,
      role: user.role,
    };
  }

  const student = await AuthModel.findStudentByEmail(payload.email);

  if (!student || !student.password) {
    throw new ApiError(400, 'Invalid credentials');
  }

  const studentPasswordMatches = await bcrypt.compare(payload.password, student.password);

  if (!studentPasswordMatches) {
    throw new ApiError(400, 'Invalid credentials');
  }

  if (student.status !== 'active') {
    throw new ApiError(403, 'Your account is pending admin approval');
  }

  const parent = await AuthModel.findActiveParentByStudentId(student.id);

  if (!parent || parent.approval_status !== 'active') {
    throw new ApiError(403, 'Parent account is inactive.');
  }

  const isFirstLogin = Boolean(student.is_first_login);

  if (isFirstLogin) {
    await AuthModel.markStudentFirstLogin(student.id);
  }

  const token = jwt.sign(
    {
      id: student.id,
      role: 'student',
    },
    getJwtSecret(),
    { expiresIn: '7d' }
  );

  return {
    token,
    role: 'student',
    isFirstLogin,
    isPasswordGenerated: Boolean(student.is_password_generated),
  };
};

const formatUserProfile = (user) => ({
  id: user.id,
  role: user.role,
  firstName: user.first_name,
  lastName: user.last_name,
  fullName: `${user.first_name || ''} ${user.last_name || ''}`.trim(),
  phone: user.phone,
  email: user.email,
  profileImage: user.profile_image,
  approvalStatus: user.approval_status,
  createdAt: user.created_at,
});

const formatTeacherProfile = (profile) => {
  if (!profile) {
    return null;
  }

  return {
    id: profile.id,
    qualification: profile.qualification,
    specialization: profile.specialization,
    experienceYears: profile.experience_years,
    teachingGrade: profile.teaching_grade,
  };
};

const formatStudentProfile = (student) => ({
  id: student.id,
  firstName: student.first_name,
  lastName: student.last_name,
  fullName: `${student.first_name || ''} ${student.last_name || ''}`.trim(),
  dob: student.dob,
  gradeLevel: student.grade_level,
  academy: student.academy,
  email: student.email,
  status: student.status,
  profileImage: student.profile_image,
  isFirstLogin: Boolean(student.is_first_login),
  firstLoginAt: student.first_login_at,
  isPasswordGenerated: Boolean(student.is_password_generated),
});

const buildStudentSummary = (students) => {
  const gradeCounts = students.reduce((summary, student) => {
    const grade = student.gradeLevel || 'Unassigned';
    summary[grade] = (summary[grade] || 0) + 1;
    return summary;
  }, {});

  return {
    totalStudents: students.length,
    hasMultipleStudents: students.length > 1,
    gradeCounts,
  };
};

const getProfile = async (authUser) => {
  if (authUser.role === 'student') {
    const student = await AuthModel.findStudentById(authUser.id);

    if (!student) {
      throw new ApiError(404, 'Student not found');
    }

    const parent = await AuthModel.findParentInfoByStudentId(student.id);

    return {
      student: formatStudentProfile(student),
      parent: parent ? {
        id: parent.id,
        firstName: parent.first_name,
        lastName: parent.last_name,
        fullName: `${parent.first_name || ''} ${parent.last_name || ''}`.trim(),
        name: `${parent.first_name || ''} ${parent.last_name || ''}`.trim(),
        parentName: `${parent.first_name || ''} ${parent.last_name || ''}`.trim(),
        email: parent.email,
        emailAddress: parent.email,
        phone: parent.phone,
        phoneNumber: parent.phone,
        role: parent.role,
        profileImage: parent.profile_image,
      } : null,
    };
  }

  const user = await AuthModel.findById(authUser.id);

  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const profile = {
    user: formatUserProfile(user),
  };

  if (user.role === 'teacher') {
    const teacherProfile = await AuthModel.findTeacherProfileByUserId(user.id);

    return {
      ...profile,
      teacherProfile: formatTeacherProfile(teacherProfile),
    };
  }

  if (user.role === 'parent' || user.role === 'tutoring') {
    const students = await AuthModel.findStudentsByParentId(user.id);
    const formattedStudents = students.map(formatStudentProfile);

    return {
      ...profile,
      students: formattedStudents,
      studentSummary: buildStudentSummary(formattedStudents),
    };
  }

  return profile;
};

const getProfileImagePath = (file) => {
  if (!file) {
    return undefined;
  }

  return `/uploads/profiles/${file.filename}`;
};

const updateProfile = async ({ authUser, body, file }) => {
  const profileImage = getProfileImagePath(file);

  if (authUser.role === 'student') {
    validateStudentGrade(body.gradeLevel);
    validateStudentAcademy(body.academy);

    const student = await AuthModel.findStudentById(authUser.id);

    if (!student) {
      throw new ApiError(404, 'Student not found');
    }

    await AuthModel.updateStudentProfile({
      studentId: authUser.id,
      data: {
        firstName: body.firstName,
        lastName: body.lastName,
        dob: body.dob,
        gradeLevel: body.gradeLevel,
        academy: body.academy,
        profileImage,
      },
    });

    return getProfile(authUser);
  }

  const user = await AuthModel.findById(authUser.id);

  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  await AuthModel.updateUserProfile({
    userId: authUser.id,
    data: {
      firstName: body.firstName,
      lastName: body.lastName,
      phone: body.phone,
      profileImage,
    },
  });

  if (user.role === 'teacher') {
    if (body.teachingGrade && !ALLOWED_GRADES.includes(body.teachingGrade)) {
      throw new ApiError(
        400,
        `teachingGrade must be one of: ${ALLOWED_GRADES.join(', ')}`
      );
    }

    await AuthModel.updateTeacherProfile({
      userId: authUser.id,
      data: {
        qualification: body.qualification,
        specialization: body.specialization,
        experienceYears: body.experienceYears,
        teachingGrade: body.teachingGrade,
      },
    });
  }

  return getProfile(authUser);
};

const addParentStudent = async ({ authUser, body, file }) => {
  const parent = await ensureParent(authUser);

  if (!body.firstName || !body.lastName || !body.gradeLevel || !body.academy || !body.email) {
    throw new ApiError(400, 'firstName, lastName, gradeLevel, academy and email are required');
  }

  validateStudentGrade(body.gradeLevel);
  validateStudentAcademy(body.academy);
  await assertStudentEmailIsAvailable({
    email: body.email,
    parentEmail: parent.email,
  });

  const studentId = await AuthModel.createStudent({
    firstName: body.firstName,
    lastName: body.lastName,
    dob: body.dob,
    gradeLevel: body.gradeLevel,
    academy: body.academy,
    email: body.email,
    password: null,
  });

  await AuthModel.linkStudent(parent.id, studentId);

  const profileImage = getProfileImagePath(file);

  if (profileImage !== undefined) {
    await AuthModel.updateStudentProfile({
      studentId,
      data: { profileImage },
    });
  }

  await sendSignupEmail(() =>
    sendStudentRegistrationReceivedEmail({
      to: body.email,
      firstName: body.firstName,
    })
  );

  const student = await AuthModel.findStudentByParentIdAndStudentId({
    parentId: parent.id,
    studentId,
  });

  return {
    message: 'Student added successfully',
    student: formatStudentProfile(student),
  };
};

const updateParentStudentProfile = async ({ authUser, studentId, body, file }) => {
  const parent = await ensureParent(authUser);
  const numericStudentId = Number(studentId);

  if (!Number.isInteger(numericStudentId) || numericStudentId <= 0) {
    throw new ApiError(400, 'Valid student id is required');
  }

  const student = await AuthModel.findStudentByParentIdAndStudentId({
    parentId: parent.id,
    studentId: numericStudentId,
  });

  if (!student) {
    throw new ApiError(404, 'Student not found for this parent');
  }

  validateStudentGrade(body.gradeLevel);
  validateStudentAcademy(body.academy);

  if (body.email !== undefined) {
    if (!body.email) {
      throw new ApiError(400, 'email cannot be empty');
    }

    await assertStudentEmailIsAvailable({
      email: body.email,
      currentStudentId: numericStudentId,
      parentEmail: parent.email,
    });
  }

  await AuthModel.updateStudentProfile({
    studentId: numericStudentId,
    data: {
      firstName: body.firstName,
      lastName: body.lastName,
      dob: body.dob,
      gradeLevel: body.gradeLevel,
      academy: body.academy,
      email: body.email,
      profileImage: getProfileImagePath(file),
    },
  });

  const updatedStudent = await AuthModel.findStudentByParentIdAndStudentId({
    parentId: parent.id,
    studentId: numericStudentId,
  });

  return {
    message: 'Student profile updated successfully',
    student: formatStudentProfile(updatedStudent),
  };
};

const changePassword = async ({ authUser, oldPassword, newPassword }) => {
  if (!oldPassword || !newPassword) {
    throw new ApiError(400, 'oldPassword and newPassword are required');
  }

  if (authUser.role === 'student') {
    const student = await AuthModel.findStudentById(authUser.id);

    if (!student || !student.password) {
      throw new ApiError(404, 'Student not found');
    }

    const match = await bcrypt.compare(oldPassword, student.password);

    if (!match) {
      throw new ApiError(400, 'Old password is incorrect');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await AuthModel.updateStudentPassword({
      studentId: authUser.id,
      password: hashedPassword,
    });

    return {
      message: 'Password changed successfully',
    };
  }

  const user = await AuthModel.findById(authUser.id);

  if (!user || !user.password) {
    throw new ApiError(404, 'User not found');
  }

  const match = await bcrypt.compare(oldPassword, user.password);

  if (!match) {
    throw new ApiError(400, 'Old password is incorrect');
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);

  await AuthModel.updateUserPassword({
    userId: authUser.id,
    password: hashedPassword,
  });

  return {
    message: 'Password changed successfully',
  };
};

const changeStudentPassword = async ({ studentId, role, oldPassword, newPassword }) => {
  return changePassword({
    authUser: {
      id: studentId,
      role,
    },
    oldPassword,
    newPassword,
  });
};

const createStudentPassword = async ({ studentId, role, password }) => {
  if (role !== 'student') {
    throw new ApiError(403, 'Only students can create student password');
  }

  if (!password) {
    throw new ApiError(400, 'password is required');
  }

  const student = await AuthModel.findStudentById(studentId);

  if (!student) {
    throw new ApiError(404, 'Student not found');
  }

  if (student.status !== 'active') {
    throw new ApiError(403, 'Student account is not active');
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  await AuthModel.createStudentPassword({
    studentId,
    password: hashedPassword,
  });

  return {
    message: 'Student password created successfully',
    isPasswordGenerated: true,
  };
};

const forgotPassword = async (payload) => {
  if (!payload.email) {
    throw new ApiError(400, 'Email is required');
  }

  const normalizedEmail = String(payload.email).trim().toLowerCase();
  console.log(`\n[FORGOT-PASSWORD] Request received for: "${normalizedEmail}"`);

  let user = await AuthModel.findByEmail(normalizedEmail);
  let isStudent = false;

  if (!user) {
    const student = await AuthModel.findStudentByEmail(normalizedEmail);
    if (student) {
      user = student;
      isStudent = true;
      console.log(`[FORGOT-PASSWORD] Found student account (ID: ${student.id}, Name: ${student.first_name || ''})`);
    }
  } else {
    console.log(`[FORGOT-PASSWORD] Found user account (ID: ${user.id}, Role: ${user.role})`);
  }

  if (!user) {
    console.warn(`[FORGOT-PASSWORD] No user or student found for "${normalizedEmail}". Safe response returned.`);
    return {
      message: 'If this email exists, a reset link has been sent',
    };
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await AuthModel.createPasswordResetRequest({
    userId: user.id,
    email: user.email,
    token,
    expiresAt,
  });

  try {
    await sendPasswordResetLinkEmail({
      to: user.email,
      token,
      expiresAt,
    });
    console.log(`[FORGOT-PASSWORD] Reset email successfully dispatched to "${user.email}"\n`);
  } catch (error) {
    console.error(`[FORGOT-PASSWORD] Failed to send email to "${user.email}":`, error.message);
  }

  return {
    message: 'If this email exists, a reset link has been sent',
  };
};

const resetPassword = async (payload) => {
  if (!payload.token || !payload.password) {
    throw new ApiError(400, 'Token and password are required');
  }

  const resetRequest = await AuthModel.findPasswordResetRequestByToken(payload.token);

  if (!resetRequest) {
    throw new ApiError(400, 'Invalid reset token');
  }

  if (new Date(resetRequest.expires_at).getTime() <= Date.now()) {
    throw new ApiError(400, 'Reset token has expired');
  }

  if (resetRequest.status !== 'pending') {
    throw new ApiError(400, 'Reset token is already used or expired');
  }

  const hashedPassword = await bcrypt.hash(payload.password, 10);

  // Update in users table if matching user exists
  const user = await AuthModel.findByEmail(resetRequest.email);
  if (user) {
    await AuthModel.updateUserPassword({
      userId: user.id,
      password: hashedPassword,
    });
  }

  // Update in students table if matching student exists
  const student = await AuthModel.findStudentByEmail(resetRequest.email);
  if (student) {
    await AuthModel.createStudentPassword({
      studentId: student.id,
      password: hashedPassword,
    });
  }

  await AuthModel.markPasswordResetRequestUsed(payload.token);

  return {
    message: 'Password reset successfully',
  };
};

module.exports = {
  signup,
  login,
  getProfile,
  updateProfile,
  addParentStudent,
  updateParentStudentProfile,
  changePassword,
  changeStudentPassword,
  createStudentPassword,
  forgotPassword,
  resetPassword,
};
