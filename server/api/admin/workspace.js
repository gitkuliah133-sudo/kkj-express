import pg from 'pg';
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
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return res.status(401).json({ error: 'Sesi tidak valid. Silakan login kembali.' });
    const user = jwt.verify(token, process.env.JWT_SECRET);
    if (user.role !== 'admin') return res.status(403).json({ error: 'Akses khusus admin.' });
  } catch (error) {
    return res.status(401).json({ error: 'Sesi tidak valid. Silakan login kembali.' });
  }

  if (!process.env.DATABASE_URL) return res.status(500).json({ error: 'DATABASE_URL belum dikonfigurasi.' });

  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 8000,
    max: 1
  });

  try {
    const start = String(req.query.start || new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10));
    const end = String(req.query.end || new Date().toISOString().slice(0, 10));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
      return res.status(400).json({ error: 'Format tanggal tidak valid.' });
    }

    const [tx, ex, pr, ing, reqs, riders, carts, daily, payment, attendance, forecastResult] = await Promise.all([
      pool.query("SELECT t.*,u.name AS rider_name,c.code AS cart_code,COALESCE((SELECT json_agg(json_build_object('product_name',ti.product_name,'quantity',ti.quantity,'unit_price',ti.unit_price,'line_total',ti.line_total) ORDER BY ti.id) FROM transaction_items ti WHERE ti.transaction_id=t.id),'[]'::json) AS items FROM transactions t LEFT JOIN users u ON u.id=t.user_id LEFT JOIN carts c ON c.id=t.cart_id WHERE t.created_at >= $1::date AND t.created_at < ($2::date + INTERVAL '1 day') ORDER BY t.created_at DESC LIMIT 1000", [start, end]),
      pool.query('SELECT * FROM expenses WHERE expense_date BETWEEN $1::date AND $2::date ORDER BY expense_date DESC,created_at DESC', [start, end]),
      pool.query('SELECT id,name,category,price,stock,minimum_stock,active FROM products ORDER BY id'),
      pool.query('SELECT id,name,unit,stock,minimum_stock FROM ingredients ORDER BY id'),
      pool.query("SELECT sr.*,u.name AS rider_name,c.code AS cart_code,i.name AS ingredient_name,i.unit FROM stock_requests sr JOIN users u ON u.id=sr.user_id JOIN carts c ON c.id=sr.cart_id JOIN ingredients i ON i.id=sr.ingredient_id WHERE sr.created_at >= $1::date AND sr.created_at < ($2::date + INTERVAL '1 day') ORDER BY sr.created_at DESC LIMIT 300", [start, end]),
      pool.query("SELECT u.id,u.name,u.email,c.code AS cart_code,EXISTS(SELECT 1 FROM operational_sessions os WHERE os.user_id=u.id AND os.ended_at IS NULL) AS active_session FROM users u LEFT JOIN carts c ON c.rider_id=u.id WHERE u.role='rider' ORDER BY u.name"),
      pool.query('SELECT c.id,c.name,c.code,COUNT(ci.id)::int AS inventory_count FROM carts c LEFT JOIN cart_inventory ci ON ci.cart_id=c.id GROUP BY c.id ORDER BY c.code'),
      pool.query("SELECT d.day::date AS date,COALESCE(SUM(t.total) FILTER(WHERE t.status='Berhasil'),0)::int AS revenue,COUNT(t.id) FILTER(WHERE t.status='Berhasil')::int AS count,COALESCE(SUM(t.total) FILTER(WHERE t.status='Berhasil' AND t.payment_method='Tunai'),0)::int AS cash,COALESCE(SUM(t.total) FILTER(WHERE t.status='Berhasil' AND t.payment_method='QRIS'),0)::int AS qris,COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.expense_date=d.day::date),0)::int AS expenses FROM generate_series($1::date,$2::date,INTERVAL '1 day') d(day) LEFT JOIN transactions t ON t.created_at>=d.day AND t.created_at<d.day+INTERVAL '1 day' GROUP BY d.day ORDER BY d.day", [start, end]),
      pool.query("SELECT payment_method,COUNT(*)::int AS count,COALESCE(SUM(total) FILTER(WHERE status='Berhasil'),0)::int AS total FROM transactions WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day') AND status='Berhasil' GROUP BY payment_method", [start, end]),
      pool.query("SELECT os.id,u.name,c.code AS cart_code,os.started_at,os.ended_at,GREATEST(0,FLOOR(EXTRACT(EPOCH FROM(COALESCE(os.ended_at,NOW())-os.started_at))/60))::int AS duration_minutes FROM operational_sessions os JOIN users u ON u.id=os.user_id LEFT JOIN carts c ON c.rider_id=u.id WHERE os.started_at >= $1::date AND os.started_at < ($2::date + INTERVAL '1 day') ORDER BY os.started_at DESC LIMIT 1000", [start, end]),
      pool.query("SELECT i.id,i.name,i.unit,i.stock,i.minimum_stock,COALESCE(SUM(sm.quantity) FILTER(WHERE sm.movement_type IN ('out','usage','consumption') AND sm.created_at>=NOW()-INTERVAL '7 days'),0)::numeric(12,2) AS used,ROUND(COALESCE(SUM(sm.quantity) FILTER(WHERE sm.movement_type IN ('out','usage','consumption') AND sm.created_at>=NOW()-INTERVAL '7 days'),0)::numeric,2) AS projected FROM ingredients i LEFT JOIN stock_movements sm ON sm.ingredient_id=i.id GROUP BY i.id ORDER BY i.name")
    ]);

    const forecast = forecastResult.rows.map(i => {
      const projected = Number(i.projected);
      const target = Math.ceil(projected * 1.1 * 10) / 10;
      return { ...i, used: Number(i.used), projected, target, recommendation: Math.max(0, Math.ceil((target - Number(i.stock)) * 10) / 10) };
    });

    return res.status(200).json({
      transactions: tx.rows, expenses: ex.rows, products: pr.rows,
      ingredients: ing.rows, requests: reqs.rows, riders: riders.rows,
      carts: carts.rows, daily: daily.rows, payment: payment.rows,
      attendance: attendance.rows, forecast
    });
  } catch (error) {
    console.error('KKJ owner workspace failed:', error);
    return res.status(500).json({ error: 'Gagal memuat data Owner dari database.', detail: error?.message || 'Unknown database error' });
  } finally {
    await pool.end();
  }
}
