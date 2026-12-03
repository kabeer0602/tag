const express = require('express');
const {
  getParentOverview,
  getParentPayments,
  getParentHandbook,
  downloadParentHandbook,
} = require('./parent.controller');
const { verifyToken, authorizeRoles } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.use(verifyToken);
router.use(authorizeRoles('parent', 'tutoring', 'admin'));

router.get('/overview', getParentOverview);
router.get('/payments', getParentPayments);
router.get('/handbook', getParentHandbook);
router.get('/handbook/download', downloadParentHandbook);
router.get('/handbook/download/:id', downloadParentHandbook);

module.exports = router;
