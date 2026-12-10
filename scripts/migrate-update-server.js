#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

async function migrate() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }

  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const migrationsDir = path.join(__dirname, '..', 'db', 'migrations');
    const migrations = fs.readdirSync(migrationsDir).filter((file) => file.endsWith('.sql')).sort();

    await pool.query('BEGIN');
    for (const migration of migrations) {
      await pool.query(fs.readFileSync(path.join(migrationsDir, migration), 'utf8'));
    }
    await pool.query('COMMIT');
    console.log(`Applied ${migrations.length} migration(s)`);
  } catch (error) {
    await pool.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  migrate().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = migrate;
