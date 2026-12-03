const academicDatesModel = require('./academicDates.model');

// Public: GET /api/academic-dates or /api/public/academic-dates
exports.getAcademicDates = async (req, res, next) => {
  try {
    const data = await academicDatesModel.getAcademicDates();

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Academic dates retrieved successfully',
      data,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return next(error);
  }
};

// Admin: PUT /api/admin/academic-dates
exports.updateAcademicDates = async (req, res, next) => {
  try {
    const data = await academicDatesModel.updateAcademicDates(req.body);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Academic dates updated successfully',
      data,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return next(error);
  }
};
