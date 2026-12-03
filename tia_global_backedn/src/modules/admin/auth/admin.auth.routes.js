const express = require('express');

const {
  changePassword,
  forgotPassword,
  getProfile,
  login,
  resetPassword,
  updateProfile,
} = require('./admin.auth.controller');
const { verifyAdminToken } = require('../../../middlewares/admin.middleware');
const { uploadProfileImage } = require('../../../middlewares/upload.middleware');
const { authRateLimiter } = require('../../../middlewares/rateLimit.middleware');

const router = express.Router();

router.post('/login', authRateLimiter, login);
router.post('/forgot-password', authRateLimiter, forgotPassword);
router.post('/reset-password', authRateLimiter, resetPassword);

router.get('/profile', verifyAdminToken, getProfile);
router.patch('/profile', verifyAdminToken, uploadProfileImage.single('profileImage'), updateProfile);
router.patch('/change-password', verifyAdminToken, changePassword);

module.exports = router;
