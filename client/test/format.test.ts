import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompletionPct, formatMinutesAsHours, formatTimerDisplay } from '../src/utils/format.ts';

test('formatTimerDisplay formats mm:ss and hh:mm:ss cleanly', () => {
  assert.equal(formatTimerDisplay(0), '00:00');
  assert.equal(formatTimerDisplay(65), '01:05');
  assert.equal(formatTimerDisplay(3661), '1:01:01');
  assert.equal(formatTimerDisplay(-10), '00:00');
});

test('formatMinutesAsHours formats hours to one decimal place', () => {
  assert.equal(formatMinutesAsHours(90), '1.5h');
  assert.equal(formatMinutesAsHours(0), '0.0h');
});

test('calculateCompletionPct clamps between 0 and 100', () => {
  assert.equal(calculateCompletionPct(5, 0), 0);
  assert.equal(calculateCompletionPct(10, 20), 50);
  assert.equal(calculateCompletionPct(25, 20), 100);
});
