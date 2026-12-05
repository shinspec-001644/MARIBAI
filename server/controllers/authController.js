const authService = require('../services/authService');

// Controllers only handle the request/response. Logic lives in the service.
exports.register = (req, res, next) => {
  try {
    res.status(201).json(authService.register(req.body || {}));
  } catch (err) {
    next(err);
  }
};

exports.login = (req, res, next) => {
  try {
    res.json(authService.login(req.body || {}));
  } catch (err) {
    next(err);
  }
};

exports.me = (req, res, next) => {
  try {
    res.json({ user: authService.getProfile(req.userId) });
  } catch (err) {
    next(err);
  }
};

exports.updateProfile = (req, res, next) => {
  try {
    res.json({ user: authService.updateProfile(req.userId, req.body || {}) });
  } catch (err) {
    next(err);
  }
};

exports.verify = (req, res, next) => {
  try {
    res.json({ user: authService.verifyAccount(req.userId) });
  } catch (err) {
    next(err);
  }
};
