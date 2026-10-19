import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const secret = process.env.JWT_SECRET;
export function assertAuthConfig() { if (!secret || secret.length < 32) throw new Error('JWT_SECRET must be configured with at least 32 characters'); }
export async function hashPassword(password) { return bcrypt.hash(password, 12); }
export async function verifyPassword(password, hash) { return bcrypt.compare(password, hash); }
export function createToken(user) { return jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '2h' }); }
export function readToken(token) { return jwt.verify(token, secret); }
