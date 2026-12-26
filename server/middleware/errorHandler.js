class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const notFoundHandler = (req, res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
};

const errorHandler = (err, req, res, _next) => {
  let statusCode = err?.statusCode || 500;
  let code = err?.code || 'INTERNAL_ERROR';
  let message = err?.isOperational ? err.message : 'An unexpected error occurred';
  let details = err?.details || undefined;

  if (err?.name === 'ValidationError' && err?.errors) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = Object.values(err.errors).map((entry) => ({
      field: entry.path,
      message: entry.message,
    }));
  } else if (err?.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `Invalid ${err.path || 'identifier'}`;
  } else if (err?.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    message = fields.length
      ? `A record with that ${fields.join(', ')} already exists`
      : 'Resource already exists';
  } else if (err?.name === 'MulterError') {
    statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    code = err.code || 'UPLOAD_ERROR';
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'File size exceeds the allowed limit'
        : err.message || 'File upload failed';
  } else if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'UNAUTHORIZED';
    message = 'Authentication required';
  }

  if (statusCode >= 500) {
    console.error('[Tasks API Error]', {
      method: req?.method,
      path: req?.originalUrl,
      message: err?.message,
      stack: process.env.NODE_ENV === 'production' ? undefined : err?.stack,
    });
  }

  res.status(statusCode).json({
    success: false,
    error: message,
    code,
    ...(details ? { details } : {}),
  });
};

module.exports = {
  AppError,
  asyncHandler,
  notFoundHandler,
  errorHandler,
};
