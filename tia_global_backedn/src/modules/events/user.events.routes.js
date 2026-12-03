const express = require('express');
const router = express.Router();

const { verifyToken, authorizeRoles } = require('../../middlewares/auth.middleware');
const { getParentEvents, getTeacherEvents, getStudentEvents } = require('./user.events.controller');
const { getEvents } = require('../admin/events/admin.events.controller');

// Public events endpoint (e.g. GET /api/events or GET /api/school-events)
router.get('/', getEvents);

// Protect portal event routes with JWT verification
router.use(verifyToken);

// Parent & Tutoring events route
router.get(
  '/parent',
  authorizeRoles('parent', 'tutoring'),
  getParentEvents
);

router.get(
  '/tutoring',
  authorizeRoles('tutoring'),
  getParentEvents
);

// Teacher events route
router.get(
  '/teacher',
  authorizeRoles('teacher'),
  getTeacherEvents
);

// Student events route
router.get(
  '/student',
  authorizeRoles('student'),
  getStudentEvents
);

module.exports = router;
