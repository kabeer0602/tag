const express = require('express');
const {
  getAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
} = require('./announcements.controller');
const { verifyAdminToken } = require('../../middlewares/admin.middleware');

const router = express.Router();

router.use(verifyAdminToken);

router.get('/', getAnnouncements);
router.post('/', createAnnouncement);
router.put('/:id', updateAnnouncement);
router.delete('/:id', deleteAnnouncement);

module.exports = router;
