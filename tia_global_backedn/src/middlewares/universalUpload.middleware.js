const multer = require('multer');
const path = require('path');
const fs = require('fs');
const ApiError = require('../utils/apiError');

const ALLOWED_FOLDERS = [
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
];

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const rawFolder = req.query.folder || req.body.folder || 'general';
    const folder = ALLOWED_FOLDERS.includes(rawFolder) ? rawFolder : 'general';
    const uploadsRoot = path.resolve(__dirname, '../../public/uploads');
    const uploadPath = path.resolve(uploadsRoot, folder);

    if (!uploadPath.startsWith(uploadsRoot)) {
      return cb(new ApiError(400, 'Invalid folder path'));
    }

    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const cleanBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 80);
    const safeExt = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.gif', '.doc', '.docx'].includes(ext) ? ext : '.bin';
    const uniqueName = `${Date.now()}_${cleanBase}${safeExt}`;
    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new ApiError(400, `Unsupported file type (${file.mimetype}). Only PDFs and images are allowed.`));
  }
};

const universalUpload = multer({
  storage,
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB limit
  },
  fileFilter,
});

module.exports = universalUpload;
