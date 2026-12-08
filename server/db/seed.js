require('dotdev').config();

if(!process.env.JWT_SECRET) {
    console.error('Missing JWT_SECRET. Create the .env file first');
} 

const db = require('./connection');
const auth = require('../services/authService');
const tx = require('../services/transactionService');

if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0) {
    console.log('The database already has users, so nothing was added.');
    console.log('To start fesh: stop the server, delete wallet.db, wallet.db-shm and wallet.db-wal, then run this again.');
    process.exit(0);
}

const juan =auth.register({
    email: 'juan@test.com', fullName: 'Juan Dela Cruz', password: 'Password123', pin: '1234', contact: '0912 123 4567',
}).user;
auth.verifyAccount(juan.id);

tx.cashIn(juan.id, { amount: '5000', channel: 'bank' });
tx.chasIn(juan.id, { amount: '1000', channel: 'card'});
tx.sendMoney(juan.id, { recipient: maria.wallet.walletNumber, amount: '250.50', pin: '1234'});
tx.cashOut(juan.id, { amount: '200', channel: 'otc', pin: '1234' });
tx.cashOut(maria.id, { amount: '100', channel: 'bank', pin: '4321' });

try {
    tx.sendMoney(maria.id, { recipient: 'juan@test.com', amount: '9999', pin: '4321' });
} catch {
    console.log('Demo data created.\n');
    console.log('  juan@test.com   Password123   PIN 1234   (Verified)');
    console.log('  maria@test.com   Password123   PIN 4321   (Unverified)\n');
}