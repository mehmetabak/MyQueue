import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createManualEntry,
  mergeManualEntries,
  readManualEntries
} from '../src/utils/manualEntry.js';

test('creates a normalized manual item with compatible completed status', () => {
  const entry = createManualEntry({
    title: '  Dune  ',
    type: 'book',
    status: 'completed',
    date: '2026-12-01'
  });

  assert.equal(entry.title, 'Dune');
  assert.equal(entry.status, 'read');
  assert.equal(entry.date, '2026-12-01');
  assert.equal(entry.isManual, true);
});

test('stores optional genre and completed-item time metadata', () => {
  const entry = createManualEntry({
    title: 'Dune',
    type: 'book',
    status: 'completed',
    genre: '  Science fiction ',
    timeSpentMinutes: '95'
  });

  assert.equal(entry.genre, 'Science fiction');
  assert.equal(entry.timeSpentMinutes, 95);
});

test('rejects invalid titles, types, and dates', () => {
  assert.throws(() => createManualEntry({ title: ' ', type: 'movie' }));
  assert.throws(() => createManualEntry({ title: 'Movie', type: 'podcast' }));
  assert.throws(() => createManualEntry({
    title: 'Movie',
    type: 'movie',
    date: '2026-02-31'
  }));
  assert.throws(() => createManualEntry({
    title: 'Movie',
    type: 'movie',
    timeSpentMinutes: '30'
  }));
  assert.throws(() => createManualEntry({
    title: 'Movie',
    type: 'movie',
    status: 'completed',
    timeSpentMinutes: '1.5'
  }));
});

test('loads only manual entries and preserves them when synced data is merged', () => {
  const stored = JSON.stringify([
    { id: 'manual-1', title: 'Dune', type: 'book', isManual: true },
    { id: 'other', title: 'Ignored', type: 'movie' }
  ]);
  const manual = readManualEntries(stored);
  const merged = mergeManualEntries([{ id: 'source-1', title: 'Film' }], manual);

  assert.deepEqual(manual.map((entry) => entry.id), ['manual-1']);
  assert.deepEqual(merged.map((entry) => entry.id), ['source-1', 'manual-1']);
});
