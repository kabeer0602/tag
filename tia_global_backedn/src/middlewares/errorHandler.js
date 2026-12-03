const errorHandler = (error, req, res, next) => {
  let statusCode = error.statusCode || 500;
  let message = error.message || 'Internal server error';

  if (error.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authorization token';
  } else if (error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Authorization token has expired';
  } else if (error.name === 'MulterError') {
    statusCode = 400;
    message = error.code === 'LIMIT_FILE_SIZE' ? 'File size exceeds maximum allowed limit' : error.message;
  } else if (statusCode === 500 && process.env.NODE_ENV === 'production') {
    console.error('[UNHANDLED_ERROR]:', error);
    message = 'An unexpected server error occurred. Please try again later.';
  }

  res.status(statusCode).json({
    success: false,
    message,
  });
};

module.exports = errorHandler;
