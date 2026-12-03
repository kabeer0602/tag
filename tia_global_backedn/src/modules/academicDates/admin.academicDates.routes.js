const express = require('express');
const { updateAcademicDates, getAcademicDates } = require('./academicDates.controller');
const { verifyAdminToken } = require('../../middlewares/admin.middleware');

const router = express.Router();

router.use(verifyAdminToken);

router.get('/', getAcademicDates);
router.put('/', updateAcademicDates);
router.post('/', updateAcademicDates);
router.patch('/', updateAcademicDates);

module.exports = router;
