const express = require('express');
const { getAcademicDates } = require('./academicDates.controller');

const router = express.Router();

router.get('/', getAcademicDates);

module.exports = router;
