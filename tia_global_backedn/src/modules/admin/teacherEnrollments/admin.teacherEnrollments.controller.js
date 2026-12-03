const ApiError = require('../../../utils/apiError');
const adminUsersService = require('../users/admin.users.service');

exports.getTeacherEnrollments = async (req, res, next) => {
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

exports.getTeacherEnrollmentById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const data = await adminUsersService.getTeacherEnrollmentById(id, baseUrl);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

exports.updateTeacherEnrollmentStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;

    if (!status) {
      throw new ApiError(400, 'status is required (APPROVED, REJECTED, PENDING)');
    }

    const numericId = parseInt(String(id).replace(/\D/g, ''), 10) || Number(id);
    const normalizedStatus = status.toLowerCase() === 'approved' ? 'active' : status.toLowerCase() === 'rejected' ? 'inactive' : 'pending';

    await adminUsersService.updateApprovalStatus({
      userId: numericId,
      role: 'teacher',
      status: normalizedStatus,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: `Teacher application updated to ${status.toUpperCase()} successfully`,
      data: {
        id,
        status: status.toUpperCase(),
        notes: notes || null,
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    return next(error);
  }
};
