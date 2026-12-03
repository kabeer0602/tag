const dashboardService = require('../dashboard/dashboard.service');
const TeacherService = require('./teacher.service');

exports.getTeacherDashboard = async (req, res, next) => {
  try {
    const teacherId = req.user.id;
    const data = await dashboardService.getTeacherDashboard(teacherId);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

exports.createTeacherAssignment = async (req, res, next) => {
  try {
    const teacherId = req.user.id;
    const data = await TeacherService.createTeacherAssignment(teacherId, req.body, req.file);

    return res.status(201).json({
      success: true,
      statusCode: 201,
      message: 'Tutoring assignment created successfully',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getTeacherSubmissions = async (req, res, next) => {
  try {
    const teacherId = req.user.id;
    const role = req.user.role;
    const data = await TeacherService.getTeacherSubmissions({
      teacherId,
      role,
      query: req.query,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

exports.gradeSubmission = async (req, res, next) => {
  try {
    const teacherId = req.user.id;
    const role = req.user.role;
    const { score, feedback } = req.body;

    const data = await TeacherService.gradeSubmission({
      teacherId,
      role,
      rawId: req.params.id,
      score,
      feedback,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Submission graded successfully',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getTeacherStudents = async (req, res, next) => {
  try {
    const data = await TeacherService.getTeacherStudents({
      query: req.query,
      req,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      total: data.length,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getTeacherStudentById = async (req, res, next) => {
  try {
    const data = await TeacherService.getTeacherStudentById(req.params.id, req);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};
