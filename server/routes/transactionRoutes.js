const express = require('express');
const controller = require('../controllers/transactionController');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth); // every route below needs a logged-in user

router.post('/quote', controller.quote);
router.post('/cash-in', controller.cashIn);
router.post('/cash-out', controller.cashOut);
router.post('/send', controller.send);
router.get('/', controller.list);
router.get('/:reference', controller.receipt);

module.exports = router;
