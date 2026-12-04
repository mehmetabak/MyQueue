import test from 'node:test';
import assert from 'node:assert/strict';
import { distributeContent } from './scheduler.js';

const createStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
  };
};

test('does not make up completion dates when an IMDb rating has no watch date', async () => {
  globalThis.localStorage = createStorage();
  const [item] = await distributeContent([{
    id: 'tt0133093',
    title: 'The Matrix',
    type: 'movie',
    status: 'watched',
    date: null,
    dateUnknown: true,
    poster: null
  }], [], new Date(2026, 11, 4));

  assert.equal(item.date, null);
  assert.deepEqual(JSON.parse(localStorage.getItem('media_watched_dates') || '{}'), {});
});

test('keeps already assigned plan dates stable across repeated syncs', async () => {
  globalThis.localStorage = createStorage();
  const sourceItems = [{
    id: 'tt0133093',
    title: 'The Matrix',
    type: 'movie',
    status: 'planned',
    poster: 'https://example.test/poster.jpg'
  }];
  const today = new Date(2026, 11, 4);
  const firstSync = await distributeContent(sourceItems, [], today);
  const nextSync = await distributeContent(sourceItems, firstSync, today);

  assert.ok(firstSync[0].date > '2026-12-04');
  assert.equal(nextSync[0].date, firstSync[0].date);
});

test('uses a future IMDb release date instead of scheduling before release', async () => {
  globalThis.localStorage = createStorage();
  const [item] = await distributeContent([{
    id: 'tt0133093',
    title: 'The Matrix',
    type: 'movie',
    status: 'planned',
    airDate: '2027-01-15',
    poster: null
  }], [], new Date(2026, 11, 4));

  assert.equal(item.date, '2027-01-15');
  assert.equal(item.isRescheduled, false);
});
