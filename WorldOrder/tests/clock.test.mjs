import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceClockDays, createClock, isValidDate, tickClock } from '../src/clock.js';

test('advances calendar boundaries and leap years in UTC', () => {
  assert.equal(advanceClockDays('2024-02-28', 1), '2024-02-29');
  assert.equal(advanceClockDays('2024-12-31', 1), '2025-01-01');
  assert.equal(isValidDate('2025-02-29'), false);
});

test('pause freezes the date and running speed advances whole and fractional days', () => {
  const paused = tickClock(createClock(), 20, 0.5);
  assert.equal(paused.clock.date, '2025-01-01');
  const running = tickClock(createClock('2025-01-01', false, 2), 0.8, 0.5);
  assert.equal(running.clock.date, '2025-01-03');
  assert.equal(running.wholeDays, 2);
  assert.ok(Math.abs(running.fractionalDays - 0.1) < 1e-9);
});

test('rejects unsupported clock speed and invalid elapsed time', () => {
  assert.throws(() => createClock('2025-01-01', false, 3));
  assert.throws(() => tickClock(createClock('2025-01-01', false, 1), -1));
});
