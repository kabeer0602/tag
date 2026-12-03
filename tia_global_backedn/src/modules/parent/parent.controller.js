const ParentService = require('./parent.service');

exports.getParentOverview = async (req, res, next) => {
  try {
    const parentId = req.user.id;
    const data = await ParentService.getParentOverview(parentId);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getParentPayments = async (req, res, next) => {
  try {
    const parentId = req.user.id;
    const result = await ParentService.getParentPayments(parentId, req.query, req);

    if (result.isEmpty) {
      return res.status(200).json({
        success: true,
        statusCode: 200,
        message: 'No children linked to parent account',
        data: {
          children: [],
          selected_student: null,
          stats: result.stats,
          payments: [],
          invoices: [],
        },
      });
    }

    const { childrenFormatted, selectedStudentPayload, stats, payments } = result;

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Parent payments and tuition retrieved successfully',
      data: {
        children: childrenFormatted,
        selected_student: selectedStudentPayload,
        stats,
        overview: stats,
        summary: stats,
        payments,
        invoices: payments,
      },
      children: childrenFormatted,
      stats,
      payments,
      invoices: payments,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getParentHandbook = async (req, res, next) => {
  try {
    const parentId = req.user.id;
    const result = await ParentService.getParentHandbook(parentId, req);

    if (result.isUnlocked) {
      return res.status(200).json({
        success: true,
        statusCode: 200,
        message: 'Handbook access granted',
        data: result.data,
      });
    }

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Handbook is locked. Please settle any overdue tuition payments to unlock access.',
      data: result.data,
    });
  } catch (error) {
    return next(error);
  }
};

exports.downloadParentHandbook = async (req, res, next) => {
  try {
    const { filePath, downloadName } = await ParentService.getHandbookFilePath();
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    return res.download(filePath, downloadName);
  } catch (error) {
    return next(error);
  }
};
