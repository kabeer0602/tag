const express = require('express');
const {
  createTicket,
  getUserTickets,
  getTicketDetails,
  sendReply,
} = require('./support.controller');
const { verifyToken, authorizeRoles } = require('../../middlewares/auth.middleware');
const universalUpload = require('../../middlewares/universalUpload.middleware');

const router = express.Router();

router.use(verifyToken);
router.use(authorizeRoles('parent', 'student', 'teacher', 'tutoring', 'admin'));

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

// Create a new support ticket / message to admin
router.post('/', handleUpload, createTicket);
router.post('/tickets', handleUpload, createTicket);
router.post('/create', handleUpload, createTicket);
router.post('/message', handleUpload, createTicket);

// Get my support tickets list & stats
router.get('/', getUserTickets);
router.get('/tickets', getUserTickets);
router.get('/my-tickets', getUserTickets);

// Get single ticket conversation thread
router.get('/:id', getTicketDetails);
router.get('/tickets/:id', getTicketDetails);

// Reply to a support ticket
router.post('/:id/reply', handleUpload, sendReply);
router.post('/tickets/:id/reply', handleUpload, sendReply);

module.exports = router;
