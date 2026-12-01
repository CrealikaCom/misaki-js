import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distance, evaluate } from '../scripts/eval-g2p.mjs';

test('phoneme comparison counts insertions, substitutions and Unicode consistently', () => {
  assert.equal(distance('niño', 'niño'), 0);
  assert.equal(distance('ˈkasa', 'kaˈsa'), 2);
  assert.equal(distance('hola', 'ola'), 1);
  assert.deepEqual(evaluate([
    { reference: 'ˈkasa', prediction: 'kaˈsa' },
    { reference: 'ola', prediction: 'ola' },
  ]), { words: 2, mismatches: 1, stressErrors: 1, edits: 2, referenceCharacters: 8, phonemeCharacterErrorRate: 0.25 });
});
