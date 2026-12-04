import test from 'node:test';
import assert from 'node:assert/strict';
import { getMediaStats } from './mediaStats.js';

test('summarizes queue states, media types, and the latest six months', () => {
  const stats = getMediaStats([
    { type: 'movie', status: 'watched', date: '2026-12-03' },
    { type: 'book', status: 'read', date: '2026-11-14' },
    { type: 'series', status: 'planned', date: '2027-01-03' },
    { type: 'movie', status: 'planned' }
  ], new Date(2026, 11, 4));

  assert.equal(stats.total, 4);
  assert.equal(stats.completed, 2);
  assert.equal(stats.planned, 2);
  assert.deepEqual(stats.byType, { movie: 2, series: 1, book: 1 });
  assert.equal(stats.months.at(-1).key, '2026-12');
  assert.equal(stats.months.at(-1).count, 1);
});

test('handles empty or malformed item collections', () => {
  const stats = getMediaStats(null, new Date(2026, 0, 1));
  assert.equal(stats.total, 0);
  assert.equal(stats.completed, 0);
  assert.equal(stats.months.length, 6);
});
