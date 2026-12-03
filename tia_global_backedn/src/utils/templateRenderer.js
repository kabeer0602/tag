const fs = require('fs');
const path = require('path');

const templatesDir = path.resolve(__dirname, '../../templates');

const renderTemplate = (templateName, data = {}) => {
  const filePath = path.join(templatesDir, `${templateName}.html`);
  if (!fs.existsSync(filePath)) {
    return '';
  }
  let content = fs.readFileSync(filePath, 'utf8');
  for (const [key, value] of Object.entries(data)) {
    const placeholder = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
    content = content.replace(placeholder, value !== undefined && value !== null ? String(value) : '');
  }
  return content;
};

module.exports = {
  renderTemplate,
};
