const express = require('express');
const controller = require('../controllers/authController');
const requireAuth = require('../middleware/auth');

const router = express.Router();

router.post('/register', controller.register);
router.post('/login', controller.login);
router.get('/me', requireAuth, controller.me); // protected
router.patch('/profile', requireAuth, controller.updateProfile);
router.post('/verify', requireAuth, controller.verify);

module.exports = router;
