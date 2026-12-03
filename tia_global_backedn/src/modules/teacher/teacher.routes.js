const express = require('express');
const {
  getTeacherDashboard,
  getTeacherStudents,
  getTeacherStudentById,
  createTeacherAssignment,
  getTeacherSubmissions,
  gradeSubmission,
} = require('./teacher.controller');
const { verifyToken, authorizeRoles } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.use(verifyToken);
router.use(authorizeRoles('teacher', 'admin'));

router.get('/dashboard', getTeacherDashboard);
router.get('/students', getTeacherStudents);
router.get('/students/:id', getTeacherStudentById);
router.post('/assignments', createTeacherAssignment);
router.get('/submissions', getTeacherSubmissions);
router.patch('/submissions/:id/grade', gradeSubmission);

module.exports = router;
