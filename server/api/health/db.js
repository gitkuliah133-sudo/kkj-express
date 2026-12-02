import pg from 'pg';

export default async function handler(req, res) {
  const databaseUrlConfigured = Boolean(process.env.DATABASE_URL);
  const jwtSecretConfigured = Boolean(process.env.JWT_SECRET);
  if (!databaseUrlConfigured) {
    return res.status(500).json({ status: 'error', database: 'DATABASE_URL missing', databaseUrlConfigured, jwtSecretConfigured });
  }
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 8000,
    max: 1
  });
  try {
    await pool.query('SELECT 1');
    return res.status(200).json({ status: 'ok', database: 'connected', databaseUrlConfigured, jwtSecretConfigured });
  } catch (error) {
    console.error('KKJ DB diagnostic failed:', error);
    return res.status(500).json({ status: 'error', database: 'connection_failed', databaseUrlConfigured, jwtSecretConfigured, detail: error?.message || 'Unknown database error' });
  } finally {
    await pool.end();
  }
}
