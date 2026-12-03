const express = require('express');
const {
  getStudentDashboard,
  getStudentBooks,
  submitAssignment,
} = require('./student.controller');
const { verifyToken, authorizeRoles } = require('../../middlewares/auth.middleware');

const { uploadAssignmentFile } = require('../../middlewares/assignmentUpload.middleware');

const router = express.Router();

router.use(verifyToken);
router.use(authorizeRoles('student', 'tutoring', 'parent'));

router.get('/dashboard', getStudentDashboard);
router.get('/books', getStudentBooks);
router.post('/assignments/:id/submit', uploadAssignmentFile.single('attachment'), submitAssignment);

module.exports = router;
