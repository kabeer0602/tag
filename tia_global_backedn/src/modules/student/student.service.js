const StudentModel = require('./student.model');
const ApiError = require('../../utils/apiError');
const assignmentModel = require('../assignments/assignment.model');

const getBaseUrl = (req) => {
  return `${req.protocol}://${req.get('host')}`;
};

const StudentService = {
  getStudentBooks: async (studentId, req) => {
    const gradeLevel = await StudentModel.findStudentGrade(studentId);
    const rows = await StudentModel.findStudentBooks(gradeLevel);
    const baseUrl = getBaseUrl(req);

    return rows.map((r) => ({
      id: `bk_${r.id}`,
      assignmentId: r.id,
      title: r.book_title || r.title,
      subject: r.subject || 'Reading',
      gradeLevel: r.grade_level,
      requiredReading: Boolean(r.required_reading),
      instructions: r.reading_instructions || '',
      coverUrl: r.book_cover_url || `${baseUrl}/uploads/books/default_book.png`,
      dueDate: r.due_date ? new Date(r.due_date).toISOString().split('T')[0] : null,
    }));
  },

  submitAssignment: async ({ user, rawId, body, file }) => {
    let actualStudentId = user.id;
    if (user.role === 'tutoring' || user.role === 'parent') {
      const linkedId = await StudentModel.findLearnerStudentId(user.id);
      if (linkedId) {
        actualStudentId = linkedId;
      }
    }

    const numericId = parseInt(String(rawId).replace(/\D/g, ''), 10) || Number(rawId);
    const { studentNotes, submissionText, notes, text, attachmentUrl } = body;

    const assignment = await assignmentModel.findAssignmentById(numericId);
    if (!assignment) {
      throw new ApiError(404, `Assignment ${rawId} not found`);
    }

    const note = studentNotes || submissionText || notes || text || '';
    const fileUrl = attachmentUrl || (file ? `/uploads/submissions/${file.filename}` : null);

    await assignmentModel.upsertSubmission({
      assignment_id: numericId,
      student_id: actualStudentId,
      submission_text: note,
      attachment_url: fileUrl,
    });

    const submission = await assignmentModel.findSingleSubmission(numericId, actualStudentId);

    return {
      id: `sub_${submission.id}`,
      assignmentId: `asg_${numericId}`,
      studentId: `std_${actualStudentId}`,
      studentNotes: note,
      attachmentUrl: fileUrl,
      status: submission.status || 'submitted',
      submittedAt: submission.submitted_at || new Date().toISOString(),
    };
  }
};

module.exports = StudentService;
