const adminUsersService = require('./admin.users.service');

const getTeachers = async (req, res, next) => {
  try {
    const data = await adminUsersService.getTeachers();

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const getTeacherById = async (req, res, next) => {
  try {
    const data = await adminUsersService.getTeacherById(req.params.id);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const getStudentEnrollments = async (req, res, next) => {
  try {
    const filters = {
      search: req.query.search,
      status: req.query.status,
    };
    const data = await adminUsersService.getStudentEnrollments(filters);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const getTeacherEnrollments = async (req, res, next) => {
  try {
    const filters = {
      search: req.query.search,
      status: req.query.status,
    };
    const data = await adminUsersService.getTeacherEnrollments(filters);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const getTutoringEnrollments = async (req, res, next) => {
  try {
    const filters = {
      search: req.query.search,
      status: req.query.status,
    };
    const data = await adminUsersService.getTutoringEnrollments(filters);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const getTutoringEnrollmentById = async (req, res, next) => {
  try {
    const protocol = req.protocol;
    const host = req.get('host');
    const baseUrl = `${protocol}://${host}`;
    const data = await adminUsersService.getTutoringEnrollmentById(req.params.id, baseUrl);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const getStudentEnrollmentById = async (req, res, next) => {
  try {
    const protocol = req.protocol;
    const host = req.get('host');
    const baseUrl = `${protocol}://${host}`;
    const data = await adminUsersService.getStudentEnrollmentById(req.params.id, baseUrl);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const getParents = async (req, res, next) => {
  try {
    const data = await adminUsersService.getParents();

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const getTutoringUsers = async (req, res, next) => {
  try {
    const filters = {
      search: req.query.search,
      status: req.query.status,
    };
    const data = await adminUsersService.getTutoringEnrollments(filters);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const updateApprovalStatus = async (req, res, next) => {
  try {
    const data = await adminUsersService.updateApprovalStatus({
      userId: Number(req.params.userId),
      role: req.body.role,
      status: req.body.status,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const updateParentStatus = async (req, res, next) => {
  try {
    const data = await adminUsersService.updateParentStatus({
      parentId: Number(req.params.id),
      status: req.body.status,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const updateTutoringStatus = async (req, res, next) => {
  try {
    const data = await adminUsersService.updateTutoringStatus({
      tutoringUserId: req.params.id || req.params.userId,
      status: req.body.status,
      notes: req.body.notes,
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

const updateStudentStatus = async (req, res, next) => {
  try {
    const data = await adminUsersService.updateStudentStatus({
      studentId: req.params.id,
      status: req.body.status,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: data.message,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const getAdminDashboard = async (req, res, next) => {
  try {
    const adminUser = req.admin || req.user || {};
    const data = await adminUsersService.getAdminDashboard(adminUser);

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getParents,
  getTeachers,
  getTeacherById,
  getTutoringUsers,
  getStudentEnrollments,
  getStudentEnrollmentById,
  getTeacherEnrollments,
  getTutoringEnrollments,
  getTutoringEnrollmentById,
  updateApprovalStatus,
  updateParentStatus,
  updateTutoringStatus,
  updateStudentStatus,
  getAdminDashboard,
};
