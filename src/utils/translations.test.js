import test from 'node:test';
import assert from 'node:assert/strict';
import { translateText } from './translations.js';

test('translates interface labels and preserves user-provided text', () => {
  assert.equal(translateText('İstatistik', 'en'), 'Statistics');
  assert.equal(translateText('Tamamlandı', 'en'), 'Completed');
  assert.equal(translateText('Dune', 'en'), 'Dune');
});

test('keeps Turkish as the default language', () => {
  assert.equal(translateText('Takvim'), 'Takvim');
});
