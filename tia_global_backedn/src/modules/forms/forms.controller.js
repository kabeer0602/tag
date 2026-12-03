const ApiError = require('../../utils/apiError');
const formsModel = require('./forms.model');
const env = require('../../config/env');

// Helper: Get base URL for file URLs (use .env BASE_URL if set, else req-derived)
const getBaseUrl = (req) => {
  if (env.baseUrl && env.baseUrl.trim()) return env.baseUrl.trim().replace(/\/$/, '');
  return `${req.protocol}://${req.get('host')}`;
};

// Public: Get all active forms (optional ?category=... & ?search=...)
exports.getPublicForms = async (req, res, next) => {
  try {
    const { category, search } = req.query;
    const forms = await formsModel.getPublicForms({ category, search });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Forms fetched successfully',
      data: forms,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return next(error);
  }
};

// Admin: List all forms (including inactive)
exports.getAdminForms = async (req, res, next) => {
  try {
    const { category, search } = req.query;
    const forms = await formsModel.getAdminForms({ category, search });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Forms fetched successfully',
      data: forms,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return next(error);
  }
};

// Admin: Get single form
exports.getFormById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const form = await formsModel.getFormByIdOrCode(id);

    if (!form) {
      throw new ApiError(404, `Form with ID ${id} not found`);
    }

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data: form,
    });
  } catch (error) {
    return next(error);
  }
};

// Admin: Create new form
exports.createForm = async (req, res, next) => {
  try {
    const baseUrl = getBaseUrl(req);

    let fileUrl = req.body.fileUrl;
    let fileName = req.body.fileName;
    let fileSize = req.body.fileSize;

    if (req.file) {
      fileUrl = `${baseUrl}/uploads/forms/${req.file.filename}`;
      fileName = req.file.originalname;
      const bytes = req.file.size || 0;
      fileSize = bytes >= 1024 * 1024
        ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.round(bytes / 1024)} KB`;
    }

    const { title, category, description, active } = req.body;

    if (!title || !title.trim()) {
      throw new ApiError(400, 'title is required');
    }
    if (!category || !category.trim()) {
      throw new ApiError(400, 'category is required (e.g. Admission, Fee & Financial, Health & Dental, General)');
    }
    if (!fileUrl || !fileUrl.trim()) {
      throw new ApiError(400, 'file or fileUrl is required');
    }

    const newForm = await formsModel.createForm({
      title: title.trim(),
      category: category.trim(),
      description: description ? description.trim() : null,
      active: active !== undefined ? (String(active) === 'true' || active === true || active === 1) : true,
      fileUrl: fileUrl.trim(),
      fileName: (fileName || 'document.pdf').trim(),
      fileSize: fileSize || '1.0 MB',
    });

    return res.status(201).json({
      success: true,
      statusCode: 201,
      message: 'PDF Form created and published successfully',
      data: newForm,
    });
  } catch (error) {
    return next(error);
  }
};

// Admin: Update form metadata
exports.updateForm = async (req, res, next) => {
  try {
    const { id } = req.params;
    const baseUrl = getBaseUrl(req);

    const updatePayload = { ...req.body };

    if (req.file) {
      updatePayload.fileUrl = `${baseUrl}/uploads/forms/${req.file.filename}`;
      updatePayload.fileName = req.file.originalname;
      const bytes = req.file.size || 0;
      updatePayload.fileSize = bytes >= 1024 * 1024
        ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.round(bytes / 1024)} KB`;
    }

    if (updatePayload.active !== undefined) {
      updatePayload.active = String(updatePayload.active) === 'true' || updatePayload.active === true || updatePayload.active === 1;
    }

    const updated = await formsModel.updateForm(id, updatePayload);

    if (!updated) {
      throw new ApiError(404, `Form with ID ${id} not found`);
    }

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Form updated successfully',
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
};

// Admin: Toggle active/inactive status
exports.updateFormStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { active, isActive } = req.body;

    const targetActive = active !== undefined ? Boolean(active) : Boolean(isActive);
    const updated = await formsModel.updateFormStatus(id, targetActive);

    if (!updated) {
      throw new ApiError(404, `Form with ID ${id} not found`);
    }

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: `Form status updated to ${targetActive ? 'active' : 'inactive'}`,
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
};

// Admin: Delete form
exports.deleteForm = async (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = await formsModel.deleteForm(id);

    if (!deleted) {
      throw new ApiError(404, `Form with ID ${id} not found`);
    }

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Form deleted successfully',
      data: null,
    });
  } catch (error) {
    return next(error);
  }
};
