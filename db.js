const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password',
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'bookhaven',
});

// Test connection
pool.on('connect', () => {
  console.log('🔗 Connected to the PostgreSQL database');
});

pool.on('error', (err) => {
  console.error('❌ Unexpected database error on idle client', err);
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
};
