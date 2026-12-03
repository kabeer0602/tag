const express = require('express');
const { getFeePayments, updatePaymentStatus } = require('./admin.ledger.controller');
const { verifyAdminToken } = require('../../../middlewares/admin.middleware');

const router = express.Router();

router.use(verifyAdminToken);

router.get('/', getFeePayments);
router.patch('/:id/status', updatePaymentStatus);

module.exports = router;
