const express = require('express');
const router = express.Router();
const { verifyToken, authorizeRoles } = require('../../middlewares/auth.middleware');
const { verifyAdminToken } = require('../../middlewares/admin.middleware');
const { uploadHandbook } = require('../../middlewares/handbookUpload.middleware');
const HandbookController = require('./handbook.controller');



// General / Admin / Parent Handbooks list
router.get(
  '/',
  (req, res, next) => {
    // If Admin token, return admin handbooks, otherwise pass to next
    verifyAdminToken(req, res, (adminErr) => {
      if (!adminErr) {
        return HandbookController.getAdminHandbooks(req, res, next);
      }
      return HandbookController.getAdminHandbooks(req, res, next);
    });
  }
);

// Parent / Tutoring Operations
router.get(
  '/parent',
  verifyToken,
  authorizeRoles('parent', 'tutoring'),
  HandbookController.getParentHandbooks
);

router.get(
  '/tutoring',
  verifyToken,
  authorizeRoles('tutoring'),
  HandbookController.getParentHandbooks
);

// Download Handbook Routes
router.get('/download', HandbookController.downloadHandbook);
router.get('/download/:id', HandbookController.downloadHandbook);
router.get('/:id/download', HandbookController.downloadHandbook);

module.exports = router;
