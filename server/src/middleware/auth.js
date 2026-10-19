import { readToken } from '../auth.js';

export function requireAuth(req, res, next) {
  const header = req.get('authorization');
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'Authentication required' });
  try { req.user = readToken(header.slice(7)); next(); }
  catch { return res.status(401).json({ error: 'Invalid or expired token' }); }
}
