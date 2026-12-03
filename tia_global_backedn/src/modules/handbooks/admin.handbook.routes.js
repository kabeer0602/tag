const express = require('express');
const router = express.Router();
const { verifyAdminToken } = require('../../middlewares/admin.middleware');
const { uploadHandbook } = require('../../middlewares/handbookUpload.middleware');
const HandbookController = require('./handbook.controller');

router.use(verifyAdminToken);

router.get('/', HandbookController.getAdminHandbooks);
router.post('/', uploadHandbook.single('file'), HandbookController.addHandbook);
router.delete('/:id', HandbookController.deleteHandbook);

module.exports = router;
