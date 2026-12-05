const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');

// Put this on any route that needs a logged-in user
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new AppError('Please log in to continue.', 401));

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = Number(payload.sub);
    next();
  } catch {
    next(new AppError('Your session has expired. Please log in again.', 401));
  }
}

module.exports = requireAuth;
