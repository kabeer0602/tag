const ApiError = require('../../utils/apiError');
const announcementsModel = require('./announcements.model');

// Public / User / Admin: Get announcements
exports.getAnnouncements = async (req, res, next) => {
  try {
    const { targetAudience, category } = req.query;
    const data = await announcementsModel.getAnnouncements({ targetAudience, category });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Announcements fetched successfully',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

// Admin: Create announcement
exports.createAnnouncement = async (req, res, next) => {
  try {
    const { title, category, content, targetAudience, publishDate } = req.body;

    if (!title || !title.trim()) {
      throw new ApiError(400, 'title is required');
    }
    if (!content || !content.trim()) {
      throw new ApiError(400, 'content is required');
    }

    const data = await announcementsModel.createAnnouncement({
      title: title.trim(),
      category: category ? category.trim() : 'General',
      content: content.trim(),
      targetAudience: targetAudience || 'ALL',
      publishDate: publishDate || new Date().toISOString().split('T')[0],
      author: req.admin?.name || 'Academy Admin',
    });

    return res.status(201).json({
      success: true,
      statusCode: 201,
      message: 'Announcement published successfully',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

// Admin: Edit announcement
exports.updateAnnouncement = async (req, res, next) => {
  try {
    const { id } = req.params;
    const data = await announcementsModel.updateAnnouncement(id, req.body);

    if (!data) {
      throw new ApiError(404, `Announcement with ID ${id} not found`);
    }

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Announcement updated successfully',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

// Admin: Delete announcement
exports.deleteAnnouncement = async (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = await announcementsModel.deleteAnnouncement(id);

    if (!deleted) {
      throw new ApiError(404, `Announcement with ID ${id} not found`);
    }

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Announcement deleted successfully',
      data: null,
    });
  } catch (error) {
    return next(error);
  }
};
