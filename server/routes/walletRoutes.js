const express = require('express');
const controller = require('../controllers/transactionController');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.get('/', requireAuth, controller.getWallet);

module.exports = router;
