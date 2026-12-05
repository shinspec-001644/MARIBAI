const express = require('express');
const controller = require('../controllers/transactionController');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.get('/lookup', requireAuth, controller.lookupRecipient); // GET /api/recipients/lookup?q=...

module.exports = router;
