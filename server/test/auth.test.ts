import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createToken, hashPassword, readToken, verifyPassword } = await import('../src/auth.js');

test('passwords are hashed and can be verified', async () => {
  const hash = await hashPassword('correct horse battery staple');
  assert.notEqual(hash, 'correct horse battery staple');
  assert.equal(await verifyPassword('correct horse battery staple', hash), true);
  assert.equal(await verifyPassword('wrong password', hash), false);
});

test('JWT includes the authenticated user identity', () => {
  const token = createToken({ id: 42, role: 'student' });
  const claims = readToken(token);
  assert.equal(claims.sub, 42);
  assert.equal(claims.role, 'student');
});
