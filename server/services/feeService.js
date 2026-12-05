const AppError = require('../utils/AppError');
const { parsePesos } = require('../utils/money');

// All fees are in centavos. Change the rules here and everything follows.
const SEND_FEE = 0; // peer-to-peer transfers are free
const CHANNELS = {
  cash_in: {
    bank: { label: 'Linked bank account', fee: () => 0 },
    card: { label: 'Debit / credit card', fee: (a) => Math.floor((a * 2 + 50) / 100) }, // 2%, rounded
    otc: { label: 'Over-the-counter partner', fee: () => 1000 }, // PHP 10.00
  },
  cash_out: {
    bank: { label: 'Bank transfer (1-3 business days)', fee: () => 1500, status: 'pending' },
    otc: { label: 'Over-the-counter pickup', fee: () => 2000, status: 'completed' },
  },
};

function getChannel(type, key) {
  const channel = CHANNELS[type] && CHANNELS[type][key];
  if (!channel) throw AppError.field('channel', 'Choose a valid channel.');
  return channel;
}

// The review-step numbers. The frontend shows these BEFORE the user confirms,
// and the real transaction uses the same function, so they always match.
function quote(type, amountInput, channelKey) {
  if (!CHANNELS[type]) throw new AppError('Unsupported transaction type.', 400);
  const amount = parsePesos(amountInput);
  const channel = getChannel(type, channelKey);
  const fee = channel.fee(amount);
  return {
    type,
    amount,
    fee,
    total: amount + fee, // cash_in: what you pay. cash_out: what leaves your wallet.
    channel: channelKey,
    channelLabel: channel.label,
    status: channel.status || 'completed',
  };
}

module.exports = { CHANNELS, SEND_FEE, quote };
