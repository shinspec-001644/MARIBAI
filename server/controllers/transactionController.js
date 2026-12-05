const walletService = require('../services/walletService');
const transactionService = require('../services/transactionService');
const { quote } = require('../services/feeService');

// Wraps a handler so errors go to the central error handler in server.js
const handle = (fn, status = 200) => (req, res, next) => {
  try {
    res.status(status).json(fn(req));
  } catch (err) {
    next(err);
  }
};

exports.getWallet = handle((req) => ({ wallet: walletService.getWallet(req.userId) }));

// Review-step numbers for any transaction type
exports.quote = handle((req) => {
  const { type, amount, channel, recipient } = req.body || {};
  if (type === 'send') return { quote: transactionService.quoteSend(req.userId, { recipient, amount }) };
  return { quote: quote(type, amount, channel) };
});

exports.lookupRecipient = handle((req) => transactionService.lookupRecipient(req.userId, req.query.q));
exports.cashIn = handle((req) => transactionService.cashIn(req.userId, req.body || {}), 201);
exports.cashOut = handle((req) => transactionService.cashOut(req.userId, req.body || {}), 201);
exports.send = handle((req) => transactionService.sendMoney(req.userId, req.body || {}), 201);
exports.list = handle((req) => transactionService.listTransactions(req.userId, req.query));
exports.receipt = handle((req) => ({ receipt: transactionService.getReceipt(req.userId, req.params.reference) }));
