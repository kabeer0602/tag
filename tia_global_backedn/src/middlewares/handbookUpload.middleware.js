const { createUploader } = require('./upload.middleware');

const uploadHandbook = createUploader({
  subfolder: 'handbooks',
  allowedMimeTypes: ['application/pdf'],
  maxSizeMB: 25,
});

module.exports = {
  uploadHandbook,
};
