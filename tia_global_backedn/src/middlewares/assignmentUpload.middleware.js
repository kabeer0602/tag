const { createUploader } = require('./upload.middleware');

const uploadAssignmentFile = createUploader({
  subfolder: 'assignments',
  maxSizeMB: 15,
});

module.exports = {
  uploadAssignmentFile,
};
