const express = require('express');
const universalUpload = require('../../middlewares/universalUpload.middleware');
const ApiError = require('../../utils/apiError');
const { verifyToken } = require('../../middlewares/auth.middleware');
const { verifyAdminToken } = require('../../middlewares/admin.middleware');

const router = express.Router();

// Allow either user token or admin token
const verifyAnyToken = (req, res, next) => {
  verifyToken(req, res, (userErr) => {
    if (!userErr) return next();
    verifyAdminToken(req, res, (adminErr) => {
      if (!adminErr) return next();
      return next(new ApiError(401, 'Authorization token is required (Bearer <TOKEN>)'));
    });
  });
};

const path = require('path');
const fs = require('fs');

const formatSize = (bytes) => {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

router.post('/file', verifyAnyToken, universalUpload.single('file'), (req, res, next) => {
  try {
    if (!req.file) {
      throw new ApiError(400, 'No file uploaded. Please send a file in the "file" form field.');
    }

    const rawFolder = req.query.folder || req.body.folder || 'general';
    const targetFolder = [
      'forms',
      'receipts',
      'avatars',
      'worksheets',
      'handbooks',
      'submissions',
      'resumes',
      'general',
      'assignments',
      'profiles',
      'books',
    ].includes(rawFolder) ? rawFolder : 'general';

    const currentPath = req.file.path;
    const targetDir = path.join(__dirname, '../../../public/uploads', targetFolder);
    const targetPath = path.join(targetDir, req.file.filename);

    if (currentPath !== targetPath && fs.existsSync(currentPath)) {
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      fs.renameSync(currentPath, targetPath);
      req.file.path = targetPath;
      req.file.destination = targetDir;
    }

    const protocol = req.protocol;
    const host = req.get('host');
    const baseUrl = `${protocol}://${host}`;

    const fileKey = `${targetFolder}/${req.file.filename}`;
    const fileUrl = `${baseUrl}/uploads/${fileKey}`;

    return res.status(201).json({
      success: true,
      statusCode: 201,
      message: 'File uploaded successfully',
      data: {
        fileKey,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        fileSize: formatSize(req.file.size),
        fileUrl,
      },
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
