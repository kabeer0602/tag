const dashboardService = require('../dashboard/dashboard.service');
const StudentService = require('./student.service');

exports.getStudentDashboard = async (req, res, next) => {
  try {
    const studentId = req.user.id;
    const data = await dashboardService.getStudentDashboard(studentId);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getStudentBooks = async (req, res, next) => {
  try {
    const studentId = req.user.id;
    const books = await StudentService.getStudentBooks(studentId, req);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Student digital books retrieved successfully',
      data: books,
    });
  } catch (error) {
    return next(error);
  }
};

exports.submitAssignment = async (req, res, next) => {
  try {
    const data = await StudentService.submitAssignment({
      user: req.user,
      rawId: req.params.id,
      body: req.body,
      file: req.file,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Assignment submitted successfully',
      data,
    });
  } catch (error) {
    return next(error);
  }
};
