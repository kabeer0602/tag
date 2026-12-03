const express = require('express');
const {
  getAdminTickets,
  getTicketDetails,
  sendReply,
  updateTicketStatus,
} = require('./support.controller');
const { verifyAdminToken } = require('../../middlewares/admin.middleware');
const universalUpload = require('../../middlewares/universalUpload.middleware');

const router = express.Router();

router.use(verifyAdminToken);

const handleUpload = (req, res, next) => {
  const contentType = req.headers['content-type'] || '';
  if (contentType.includes('multipart/form-data')) {
    universalUpload.fields([
      { name: 'attachment', maxCount: 1 },
      { name: 'file', maxCount: 1 },
    ])(req, res, (err) => {
      if (err) return next(err);
      req.file = req.file || req.files?.attachment?.[0] || req.files?.file?.[0];
      next();
    });
  } else {
    next();
  }
};

// Admin Support Ticket Management: /api/admin/support
router.get('/', getAdminTickets);
router.get('/tickets', getAdminTickets);
router.get('/:id', getTicketDetails);
router.get('/tickets/:id', getTicketDetails);

// Admin reply to ticket
router.post('/:id/reply', handleUpload, sendReply);
router.post('/tickets/:id/reply', handleUpload, sendReply);

// Admin update ticket status
router.patch('/:id/status', updateTicketStatus);
router.patch('/tickets/:id/status', updateTicketStatus);
router.put('/:id/status', updateTicketStatus);

module.exports = router;
