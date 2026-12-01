import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createSpanishG2P, fromUrl } from '../src/es.js';
import { fromDir } from '../src/es-node.js';

test('Spanish entry point works with file bytes and a browser-style fetch', async () => {
  const bytes = await readFile(new URL('../packages/es-data/es-protophone.bin', import.meta.url));
  const es = createSpanishG2P(bytes);
  assert.equal(es('¡Hola, mundo!'), 'ˈola, mˈundo!');
  assert.throws(() => es('12.34'), /context-aware/);
  assert.throws(() => es('3,123 €'), /unsupported symbol/);
  const response = new Response(bytes);
  let fetches = 0;
  const browser = await fromUrl('/model', { fetch: async () => { fetches++; return response; } });
  assert.equal(browser('¡Hola, mundo!'), es('¡Hola, mundo!'));
  assert.equal(browser('¡Hola, mundo!'), es('¡Hola, mundo!'));
  assert.equal(fetches, 1);
  const node = await fromDir(fileURLToPath(new URL('../packages/es-data/', import.meta.url)));
  assert.equal(node('¡Hola, mundo!'), es('¡Hola, mundo!'));
  for (const sentence of [
    'Mañana llegarán 21 personas.',
    'La reunión será el 29/2/2024 a las 12:00.',
    'El billete cuesta 1,25 € y pesa 1,5 kg.',
    'El Sr. García vive a 21 km de aquí.',
    'Escríbeme a a@x.es.',
    '¿Cómo se pronuncia la palabra pingüino?',
    'La 2.ª edición tiene -5 grados.',
  ]) assert.ok(es(sentence), sentence);
  const dialogues = await readFile(new URL('./corpus/spanish-dialogues.txt', import.meta.url), 'utf8');
  for (const line of dialogues.trim().split('\n')) assert.ok(es(line), line);
});
