const express = require('express');
const {
  getAdminForms,
  getFormById,
  createForm,
  updateForm,
  updateFormStatus,
  deleteForm,
} = require('./forms.controller');
const { verifyAdminToken } = require('../../middlewares/admin.middleware');
const universalUpload = require('../../middlewares/universalUpload.middleware');

const router = express.Router();

router.use(verifyAdminToken);

const handleUpload = (req, res, next) => {
  const contentType = req.headers['content-type'] || '';
  if (contentType.includes('multipart/form-data')) {
    universalUpload.fields([
      { name: 'file', maxCount: 1 },
      { name: 'pdf', maxCount: 1 },
      { name: 'document', maxCount: 1 },
    ])(req, res, (err) => {
      if (err) return next(err);
      req.file = req.file || req.files?.file?.[0] || req.files?.pdf?.[0] || req.files?.document?.[0];
      next();
    });
  } else {
    next();
  }
};

// Admin forms CRUD: /api/admin/forms
router.get('/', getAdminForms);
router.get('/:id', getFormById);
router.post('/', handleUpload, createForm);
router.put('/:id', handleUpload, updateForm);
router.patch('/:id', handleUpload, updateForm);
router.patch('/:id/status', updateFormStatus);
router.delete('/:id', deleteForm);

module.exports = router;
