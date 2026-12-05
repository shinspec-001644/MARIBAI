require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const db = require('./db/connection');
const authRoutes = require('./routes/authRoutes');
const walletRoutes = require('./routes/walletRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const recipientRoutes = require('./routes/recipientRoutes');

// Refuse to start without a secret (never hardcode it in the code)
if (!process.env.JWT_SECRET) {
  console.error('Missing JWT_SECRET. Create a .env file (see instructions).');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'client')));

app.get('/api/health', (req, res) => {
  const row = db.prepare('SELECT COUNT(*) AS users FROM users').get();
  res.json({ status: 'ok', users: row.users });
});

app.use('/api/auth', authRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/recipients', recipientRoutes);

// Unknown routes
app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

// One place that turns errors into clean JSON responses
app.use((err, req, res, next) => {
  if (err.status) {
    return res.status(err.status).json({ error: err.message, fields: err.fields });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON in request.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
