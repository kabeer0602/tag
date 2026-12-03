const express = require('express');
const {
  getTutoringProfile,
  updateTutoringProfile,
  changeTutoringPassword,
  getTutoringPayments,
} = require('./tutoring.controller');
const { verifyToken, authorizeRoles } = require('../../middlewares/auth.middleware');
const { uploadProfileImage } = require('../../middlewares/upload.middleware');

const router = express.Router();

router.use(verifyToken);
router.use(authorizeRoles('tutoring', 'parent', 'admin'));

// Tuition & Fee Statements / Payments Routes
router.get('/payments', getTutoringPayments);
router.get('/fee-statements', getTutoringPayments);
router.get('/statements', getTutoringPayments);
router.get('/billing', getTutoringPayments);

// Profile Routes
router.get('/profile', getTutoringProfile);
router.patch('/profile', uploadProfileImage.single('profileImage'), updateTutoringProfile);
router.put('/profile', uploadProfileImage.single('profileImage'), updateTutoringProfile);

// Change Password Routes
router.patch('/change-password', changeTutoringPassword);
router.post('/change-password', changeTutoringPassword);

module.exports = router;
