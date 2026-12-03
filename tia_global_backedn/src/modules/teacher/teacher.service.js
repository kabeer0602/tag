const TeacherModel = require('./teacher.model');
const ApiError = require('../../utils/apiError');
const assignmentService = require('../assignments/assignment.service');

const getBaseUrl = (req) => {
  return `${req.protocol}://${req.get('host')}`;
};

const TeacherService = {
  createTeacherAssignment: async (teacherId, body, file) => {
    const { title, gradeLevel, subject, instructions, dueDate, attachmentUrl, totalPoints } = body;

    if (!title || !title.trim()) {
      throw new ApiError(400, 'title is required');
    }
    if (!gradeLevel) {
      throw new ApiError(400, 'gradeLevel is required (e.g. 1st Grade, Adult, Adult Learner / Tutoring)');
    }

    const cleanGrade = String(gradeLevel).trim().toLowerCase();
    const normalizedGrade = (cleanGrade.includes('adult') || cleanGrade.includes('tutoring'))
      ? 'Adult'
      : gradeLevel;

    const payload = {
      title: title.trim(),
      grade_level: normalizedGrade,
      subject: subject || 'Quran Recitation & Tajweed',
      description: instructions || body.description || null,
      due_date: dueDate ? new Date(dueDate) : null,
      total_points: totalPoints || 100,
      attachment_url: attachmentUrl || (file ? `/uploads/assignments/${file.filename}` : null),
    };

    const result = await assignmentService.createAssignment(teacherId, payload, file);

    return {
      id: `asg_${result.id}`,
      numericId: result.id,
      title: payload.title,
      gradeLevel: payload.grade_level,
      subject: payload.subject,
      instructions: payload.description,
      dueDate: dueDate || null,
      totalPoints: payload.total_points,
      attachmentUrl: payload.attachment_url,
    };
  },

  getTeacherSubmissions: async ({ teacherId, role, query }) => {
    const { gradeLevel, status, assignmentId, assignment_id } = query;
    const targetAssignmentId = assignmentId || assignment_id;

    const rows = await TeacherModel.getSubmissions({
      teacherId,
      role,
      targetAssignmentId,
      gradeLevel,
      status,
    });

    return rows.map((r) => ({
      id: `sub_${r.id}`,
      numericId: r.id,
      assignmentId: `asg_${r.assignment_id}`,
      assignmentTitle: r.assignment_title,
      subject: r.subject,
      gradeLevel: r.grade_level,
      studentId: `std_${r.student_id}`,
      studentName: r.student_name,
      studentEmail: r.student_email,
      submissionText: r.submission_text || '',
      attachmentUrl: r.attachment_url,
      status: r.status,
      score: r.marks_obtained ? `${r.marks_obtained}/${r.total_points || 100}` : null,
      marksObtained: r.marks_obtained,
      totalPoints: r.total_points || 100,
      grade: r.grade,
      feedback: r.feedback || '',
      submittedAt: r.submitted_at ? new Date(r.submitted_at).toISOString() : null,
      gradedAt: r.graded_at ? new Date(r.graded_at).toISOString() : null,
    }));
  },

  gradeSubmission: async ({ teacherId, role, rawId, score, feedback }) => {
    const numericId = parseInt(String(rawId).replace(/\D/g, ''), 10) || Number(rawId);

    if (score === undefined || score === null) {
      throw new ApiError(400, 'score is required (e.g. 98 or "98/100")');
    }

    const sub = await TeacherModel.findSubmissionForGrading(numericId);
    if (!sub) {
      throw new ApiError(404, `Submission with ID ${rawId} not found`);
    }

    if (sub.teacher_id && sub.teacher_id !== teacherId && role !== 'admin' && role !== 'teacher') {
      throw new ApiError(403, 'Unauthorized: You are not authorized to grade this submission');
    }

    let marksObtained = 100;
    if (typeof score === 'number') {
      marksObtained = score;
    } else if (typeof score === 'string') {
      const parsed = parseFloat(score.split('/')[0].trim());
      marksObtained = isNaN(parsed) ? 100 : parsed;
    }

    const gradeLetter = marksObtained >= 90 ? 'A' : marksObtained >= 80 ? 'B' : marksObtained >= 70 ? 'C' : marksObtained >= 60 ? 'D' : 'F';

    await TeacherModel.updateSubmissionGrade({
      marksObtained,
      gradeLetter,
      feedback,
      teacherId,
      submissionId: numericId,
    });

    return {
      id: `sub_${numericId}`,
      studentName: sub.student_name,
      assignmentTitle: sub.assignment_title,
      score: `${marksObtained}/100`,
      grade: gradeLetter,
      feedback: feedback || '',
      gradedAt: new Date().toISOString(),
    };
  },

  getTeacherStudents: async ({ query, req }) => {
    const { grade, gradeLevel, search } = query;
    const rows = await TeacherModel.getStudents({ grade, gradeLevel, search });
    const baseUrl = getBaseUrl(req);

    return rows.map((r, index) => {
      const rollNo = `STU-${1000 + r.id}`;
      const fullName = `${r.first_name || ''} ${r.last_name || ''}`.trim();
      const avatar = r.profile_image
        ? (r.profile_image.startsWith('http') ? r.profile_image : `${baseUrl}${r.profile_image}`)
        : `${baseUrl}/assets/img/boy.jpg`;

      return {
        sNo: index + 1,
        id: r.id,
        rollNo,
        rollNumber: rollNo,
        avatar,
        profileImage: avatar,
        name: fullName,
        firstName: r.first_name,
        lastName: r.last_name,
        grade: r.grade_level,
        gradeLevel: r.grade_level,
        dob: r.dob,
        dateOfBirth: r.dob ? new Date(r.dob).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }) : 'N/A',
        gender: r.gender || 'Male',
        academy: r.academy,
        email: r.email,
        status: r.status,
        parentName: `${r.parent_first_name || ''} ${r.parent_last_name || ''}`.trim() || 'N/A',
        parentEmail: r.parent_email || 'N/A',
        parentPhone: r.parent_phone || 'N/A',
      };
    });
  },

  getTeacherStudentById: async (rawId, req) => {
    const studentId = parseInt(String(rawId).replace(/\D/g, ''), 10) || Number(rawId);
    const r = await TeacherModel.findStudentDetails(studentId);

    if (!r) {
      throw new ApiError(404, `Student ${rawId} not found`);
    }

    const baseUrl = getBaseUrl(req);
    const rollNo = `STU-${1000 + r.id}`;
    const fullName = `${r.first_name || ''} ${r.last_name || ''}`.trim();
    const avatar = r.profile_image
      ? (r.profile_image.startsWith('http') ? r.profile_image : `${baseUrl}${r.profile_image}`)
      : `${baseUrl}/assets/img/boy.jpg`;

    const historyRows = await TeacherModel.findStudentSubmissionHistory(studentId);
    const history = historyRows.map((h) => ({
      id: h.id,
      title: h.title,
      subject: h.subject || 'General',
      status: (h.status || 'PENDING').toUpperCase(),
      score: h.marks_obtained ? `${h.marks_obtained}/${h.total_points || 100}` : '—',
      grade: h.grade || null,
      submittedAt: h.submitted_at ? new Date(h.submitted_at).toISOString().split('T')[0] : null,
    }));

    return {
      id: r.id,
      rollNo,
      rollNumber: rollNo,
      avatar,
      profileImage: avatar,
      name: fullName,
      firstName: r.first_name,
      lastName: r.last_name,
      grade: r.grade_level,
      gradeLevel: r.grade_level,
      dob: r.dob,
      dateOfBirth: r.dob ? new Date(r.dob).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }) : 'N/A',
      gender: r.gender || 'Male',
      academy: r.academy,
      email: r.email,
      status: r.status,
      parentName: `${r.parent_first_name || ''} ${r.parent_last_name || ''}`.trim() || 'N/A',
      parentEmail: r.parent_email || 'N/A',
      parentPhone: r.parent_phone || 'N/A',
      history,
    };
  }
};

module.exports = TeacherService;
