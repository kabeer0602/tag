const express = require('express');

const {
  getParents,
  getTeachers,
  getTeacherById,
  getTutoringUsers,
  getStudentEnrollments,
  getStudentEnrollmentById,
  getTeacherEnrollments,
  getTutoringEnrollments,
  getTutoringEnrollmentById,
  updateApprovalStatus,
  updateParentStatus,
  updateTutoringStatus,
  updateStudentStatus,
  getAdminDashboard,
} = require('./admin.users.controller');
const { verifyAdminToken } = require('../../../middlewares/admin.middleware');

const router = express.Router();

router.get('/dashboard', verifyAdminToken, getAdminDashboard);
router.post('/dashboard', verifyAdminToken, getAdminDashboard);

// Student Enrollment Routes
router.get('/student-enrollments', verifyAdminToken, getStudentEnrollments);
router.get('/student-enrollment', verifyAdminToken, getStudentEnrollments);
router.get('/students', verifyAdminToken, getStudentEnrollments);
router.get('/student-enrollments/:id', verifyAdminToken, getStudentEnrollmentById);
router.get('/students/:id', verifyAdminToken, getStudentEnrollmentById);
router.patch('/student-enrollments/:id/status', verifyAdminToken, updateStudentStatus);
router.patch('/students/:id/status', verifyAdminToken, updateStudentStatus);

// Teacher Enrollment Routes
router.get('/teacher-enrollments', verifyAdminToken, getTeacherEnrollments);
router.get('/teacher-enrollment', verifyAdminToken, getTeacherEnrollments);
router.get('/teachers', verifyAdminToken, getTeacherEnrollments);
router.get('/teachers/:id', verifyAdminToken, getTeacherById);
router.patch('/teachers/:id/status', verifyAdminToken, updateApprovalStatus);

// Tutoring Enrollment Routes
router.get('/tutoring-enrollments', verifyAdminToken, getTutoringEnrollments);
router.get('/tutoring-enrollment', verifyAdminToken, getTutoringEnrollments);
router.get('/tutoring', verifyAdminToken, getTutoringEnrollments);
router.get('/tutoring-enrollments/:id', verifyAdminToken, getTutoringEnrollmentById);
router.get('/tutoring/:id', verifyAdminToken, getTutoringEnrollmentById);
router.patch('/tutoring/:id/status', verifyAdminToken, updateTutoringStatus);
router.patch('/tutoring-enrollments/:id/status', verifyAdminToken, updateTutoringStatus);

// Legacy Parent & Universal Approval Routes
router.get('/parents', verifyAdminToken, getParents);
router.patch('/parents/:id/status', verifyAdminToken, updateParentStatus);
router.patch('/users/:userId/approval', verifyAdminToken, updateApprovalStatus);

module.exports = router;
