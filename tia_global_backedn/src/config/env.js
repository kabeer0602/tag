require('dotenv').config();

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  debug: process.env.DEBUG === 'true',
  baseUrl: process.env.BASE_URL || null,

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'tiaglobal',
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 25,
  },
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure:
      process.env.SMTP_SECURE === 'true' ||
      Number(process.env.SMTP_PORT) === 465,
    user: process.env.SMTP_USER,
    password: process.env.SMTP_PASSWORD
      ? process.env.SMTP_PASSWORD.replace(/\s/g, '')
      : undefined,
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
  },
  admin: {
    email: process.env.ADMIN_EMAIL,
    resetApprovalSecret: process.env.ADMIN_RESET_APPROVAL_SECRET,
    jwtSecret: process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET || 'tia_admin_secret_key_fallback_2026',
  },
  jwtSecret: process.env.JWT_SECRET || 'tia_global_secret_key_fallback_2026',
  frontend: {
    resetPasswordUrl:
      process.env.FRONTEND_RESET_PASSWORD_URL ||
      `http://localhost:${Number(process.env.PORT) || 5000}/reset-password`,
  },
};

// Safe security validation check
if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'your_jwt_secret_key')) {
  console.warn('\x1b[33m[SECURITY WARNING] JWT_SECRET is unset or using a default placeholder in production! Please set a strong secret in .env\x1b[0m');
}

