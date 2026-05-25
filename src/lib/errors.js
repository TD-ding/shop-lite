// 统一的 API 错误类型 + 错误中间件
// Why: handler 抛出 ApiError 即可,errorHandler 负责转成统一 JSON 格式
class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const badRequest = (message, code = 'BAD_REQUEST') =>
  new ApiError(400, code, message);

const notFound = (message = 'resource not found', code = 'NOT_FOUND') =>
  new ApiError(404, code, message);

const internal = (message = 'internal server error', code = 'INTERNAL') =>
  new ApiError(500, code, message);

function notFoundHandler(req, res, next) {
  next(new ApiError(404, 'ROUTE_NOT_FOUND', `route not found: ${req.method} ${req.path}`));
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const status = err instanceof ApiError ? err.status : 500;
  const code = err instanceof ApiError ? err.code : 'INTERNAL';
  const message = err instanceof ApiError
    ? err.message
    : 'internal server error';

  if (status >= 500) {
    console.error('[error]', err);
  }

  res.status(status).json({ error: { code, message } });
}

module.exports = {
  ApiError, badRequest, notFound, internal,
  notFoundHandler, errorHandler,
};
