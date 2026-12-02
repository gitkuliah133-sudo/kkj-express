export default async function handler(req, res) {
  try {
    const { default: app } = await import('./src/index.js');
    return app(req, res);
  } catch (error) {
    console.error('KKJ API startup/invocation error:', error);
    if (!res.headersSent) {
      return res.status(500).json({
        error: 'API failed to start',
        message: error?.message || 'Unknown server error'
      });
    }
  }
}
