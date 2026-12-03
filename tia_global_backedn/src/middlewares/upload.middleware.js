const fs = require('fs');
const path = require('path');
const multer = require('multer');
const ApiError = require('../utils/apiError');

/**
 * Reusable Upload Middleware Factory
 * @param {Object} options
 * @param {string} options.subfolder - Uploads subdirectory (e.g., 'profiles', 'assignments', 'chat', 'handbooks')
 * @param {string[]} [options.allowedMimeTypes] - Allowed MIME types array or string prefix (e.g. 'image/')
 * @param {number} [options.maxSizeMB] - Maximum file size in MB (default: 10)
 */
const createUploader = ({ subfolder = 'general', allowedMimeTypes = null, maxSizeMB = 10 } = {}) => {
  const uploadDir = path.resolve(__dirname, '../../public/uploads', subfolder);

  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const cleanBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 80);
      const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}_${cleanBase}${ext}`;
      cb(null, uniqueName);
    },
  });

  const fileFilter = (req, file, cb) => {
    if (!allowedMimeTypes) {
      return cb(null, true);
    }

    if (Array.isArray(allowedMimeTypes)) {
      if (allowedMimeTypes.includes(file.mimetype)) {
        return cb(null, true);
      }
      return cb(new ApiError(400, `Unsupported file type (${file.mimetype}). Allowed types: ${allowedMimeTypes.join(', ')}`));
    }

    if (typeof allowedMimeTypes === 'string' && file.mimetype.startsWith(allowedMimeTypes)) {
      return cb(null, true);
    }

    return cb(new ApiError(400, `Invalid file type. Must be of type ${allowedMimeTypes}`));
  };

  return multer({
    storage,
    fileFilter,
    limits: {
      fileSize: maxSizeMB * 1024 * 1024,
    },
  });
};

// Profile images uploader
const uploadProfileImage = createUploader({
  subfolder: 'profiles',
  allowedMimeTypes: 'image/',
  maxSizeMB: 5,
});

module.exports = {
  createUploader,
  uploadProfileImage,
};
