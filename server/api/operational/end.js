import pg from 'pg';
import jwt from 'jsonwebtoken';

const allowedOrigins = new Set([
  'https://kkj-express-azure.vercel.app',
  'http://localhost:5173',
]);

function setCors(req, res) {
  const origin = req.headers.origin || '';
  let allowed = allowedOrigins.has(origin);
  try {
    const u = new URL(origin);
    allowed = allowed || (u.protocol === 'https:' && u.hostname.endsWith('.vercel.app') &&
      (u.hostname === 'kkj-express.vercel.app' || u.hostname.startsWith('kkj-express-')));
  } catch {}
  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
  return allowed;
}

function getRider(req, res) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  try {
    if (!token) throw new Error('missing token');
    const user = jwt.verify(token, process.env.JWT_SECRET);
    if (user.role !== 'rider') {
      res.status(403).json({ error: 'Fitur ini hanya untuk rider.' });
      return null;
    }
    return user;
  } catch {
    res.status(401).json({ error: 'Sesi tidak valid. Silakan login kembali.' });
    return null;
  }
}

function createPool() {
  return new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 10000,
    max: 1,
  });
}

export default async function handler(req, res) {
  const corsAllowed = setCors(req, res);
  if (req.method === 'OPTIONS') return res.status(corsAllowed ? 204 : 403).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method tidak diizinkan.' });
  if (!corsAllowed && req.headers.origin) return res.status(403).json({ error: 'Origin tidak diizinkan.' });
  const user = getRider(req, res);
  if (!user) return;
  if (!process.env.DATABASE_URL) return res.status(500).json({ error: 'Konfigurasi database belum tersedia.' });
  const pool = createPool();
  try {
    const result = await pool.query(
      'UPDATE operational_sessions SET ended_at=NOW() WHERE user_id=$1 AND ended_at IS NULL RETURNING id, started_at, ended_at',
      [user.id]
    );
    if (!result.rowCount) return res.status(409).json({ error: 'Belum ada operasional yang aktif.' });
    return res.status(200).json({ session: result.rows[0] });
  } catch (error) {
    console.error('Operational end failed:', error);
    return res.status(500).json({ error: 'Gagal mengakhiri operasional.', detail: error.message });
  } finally {
    await pool.end();
  }
}
