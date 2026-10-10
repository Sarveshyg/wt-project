import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSession } from '../src/validation.js';

test('accepts a complete study session', () => {
  assert.deepEqual(validateSession({ subjectId: 1, minutes: 45, studiedOn: '2026-10-22' }), { valid: true });
});

test('rejects missing or invalid duration', () => {
  assert.equal(validateSession({ subjectId: 1, minutes: 0, studiedOn: '2026-10-22' }).valid, false);
  assert.equal(validateSession({ subjectId: 1, minutes: 'many', studiedOn: '2026-10-22' }).valid, false);
});
