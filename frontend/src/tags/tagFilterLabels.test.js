import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatTagOption } from './tagFilterLabels.js';

test('tag selector shows a localized count, including zero', () => {
  const numberFormat = new Intl.NumberFormat('en-US');
  assert.equal(formatTagOption('Urgent', 0, numberFormat), 'Urgent (0)');
  assert.equal(formatTagOption('Travel', 1250, numberFormat), 'Travel (1,250)');
});

test('tag selector leaves the name alone until counts are loaded', () => {
  assert.equal(formatTagOption('Urgent', undefined), 'Urgent');
});
