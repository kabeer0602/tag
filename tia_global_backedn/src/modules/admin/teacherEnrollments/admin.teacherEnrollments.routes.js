const express = require('express');
const {
  getTeacherEnrollments,
  getTeacherEnrollmentById,
  updateTeacherEnrollmentStatus,
} = require('./admin.teacherEnrollments.controller');
const { verifyAdminToken } = require('../../../middlewares/admin.middleware');

const router = express.Router();

router.use(verifyAdminToken);

router.get('/', getTeacherEnrollments);
router.get('/:id', getTeacherEnrollmentById);
router.patch('/:id/status', updateTeacherEnrollmentStatus);

module.exports = router;
