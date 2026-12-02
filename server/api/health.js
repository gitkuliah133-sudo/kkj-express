export default function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.status(200).send(JSON.stringify({ status: 'ok', service: 'KKJ Express API', runtime: 'vercel-function' }));
}
