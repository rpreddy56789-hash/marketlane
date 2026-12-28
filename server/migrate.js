require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const pool = require('./db');

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
    const directory = path.join(__dirname, 'migrations');
    const files = fs.readdirSync(directory).filter(file => file.endsWith('.sql')).sort();
    for (const file of files) {
      const existing = await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [file]);
      if (existing.rowCount) {
        console.log('Already applied:', file);
        continue;
      }
      console.log('Applying:', file);
      await client.query('BEGIN');
      try {
        await client.query(fs.readFileSync(path.join(directory, file), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch(error => {
  console.error('Database migration failed:', error.message);
  process.exitCode = 1;
});
