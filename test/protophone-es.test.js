import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertKokoroPhonemes, readWeights, phonemizeWord } from '../src/protophone-es.js';

test('Spanish model matches upstream output for representative words', async () => {
  const model = readWeights(await readFile(new URL('../packages/es-data/es-protophone.bin', import.meta.url)));
  assert.equal(phonemizeWord(model, 'hola'), 'ˈola');
  assert.equal(phonemizeWord(model, 'mundo'), 'mˈundo');
  assert.equal(phonemizeWord(model, 'corazo\u0301n'), 'kˌoɾaθˈon');
  assert.equal(phonemizeWord(model, 'España'), 'espˈaɲa');
  assert.throws(() => phonemizeWord(model, '😊'), /unsupported grapheme/);
  assert.ok(phonemizeWord(model, 'electroencefalografista').length > 0);
});

test('truncated model is rejected', () => {
  assert.throws(() => readWeights(new Uint8Array(0)));
  assert.throws(() => assertKokoroPhonemes('ʑ'), /unsupported Kokoro phoneme/);
});
