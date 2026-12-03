const { createUploader } = require('./upload.middleware');

const uploadChatAttachment = createUploader({
  subfolder: 'chat',
  maxSizeMB: 15,
});

module.exports = {
  uploadChatAttachment,
};
