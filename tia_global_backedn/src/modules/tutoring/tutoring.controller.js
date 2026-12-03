const TutoringService = require('./tutoring.service');

exports.getTutoringProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const data = await TutoringService.getTutoringProfile(userId, req);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

exports.updateTutoringProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const data = await TutoringService.updateTutoringProfile(userId, req.body, req.file, req);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

exports.changeTutoringPassword = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { oldPassword, newPassword } = req.body;

    await TutoringService.changeTutoringPassword(userId, oldPassword, newPassword);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Password changed successfully',
    });
  } catch (error) {
    return next(error);
  }
};

exports.getTutoringPayments = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { learner, stats, formattedStatements } = await TutoringService.getTutoringPayments(userId, req.query, req);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Tutoring payments and statements retrieved successfully',
      data: {
        learner,
        stats,
        overview: stats,
        summary: stats,
        statements: formattedStatements,
        payments: formattedStatements,
        invoices: formattedStatements,
      },
    });
  } catch (error) {
    return next(error);
  }
};
