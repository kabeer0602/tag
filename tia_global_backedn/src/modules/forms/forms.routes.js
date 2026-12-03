const express = require('express');
const { getPublicForms } = require('./forms.controller');

const router = express.Router();

// Public: GET /api/forms or GET /api/public/forms
router.get('/', getPublicForms);

module.exports = router;
