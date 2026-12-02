import pg from 'pg';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const allowedOrigins = new Set([
  'https://kkj-express-azure.vercel.app',
  'http://localhost:5173'
]);

export default async function handler(req, res) {
  const origin = req.headers.origin;
  if (origin && (allowedOrigins.has(origin) || /^https:\/\/kkj-express-[a-z0-9-]+\.vercel\.app$/.test(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  if (!process.env.DATABASE_URL || !process.env.JWT_SECRET) {
    return res.status(500).json({
      error: 'Konfigurasi server belum lengkap.',
      databaseUrlConfigured: Boolean(process.env.DATABASE_URL),
      jwtSecretConfigured: Boolean(process.env.JWT_SECRET)
    });
  }

  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 8000,
    max: 1
  });

  try {
    const { identity, password } = req.body || {};
    if (!identity || !password) return res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });

    const result = await pool.query(
      'SELECT id, name, email, password_hash, role FROM users WHERE lower(email) = lower($1)',
      [String(identity).trim()]
    );
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(String(password), user.password_hash))) {
      return res.status(401).json({ error: 'Email atau kata sandi salah.' });
    }

    const token = jwt.sign(
      { id: user.id, name: user.name, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '12h' }
    );
    return res.status(200).json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role }
    });
  } catch (error) {
    console.error('KKJ standalone login failed:', error);
    return res.status(500).json({ error: 'Login gagal di server.', detail: error?.message || 'Unknown error' });
  } finally {
    await pool.end();
  }
}
