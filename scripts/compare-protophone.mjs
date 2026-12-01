// Compare the JS experiment with upstream C++ inference; no model is shipped.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { graphemes, phones, phonemizeWord, readWeights } from '../src/protophone-es.js';

const words = ['hola','mundo','corazón','españa','pingüino','guitarra','ferrocarril','queso','cigüeña',
  'muchacho','vergüenza','reloj','veintidós','extraordinario','mañana','acción','doctor','agüita',
  'buenos','días','habitación','lectura','bailar','familia','gracias','ciencia','yo','aeropuerto'];
const input = words.map(w => [...w].map(c => graphemes.indexOf(c) + 1).join(' ')).join('\n') + '\n';
const upstream = execFileSync(process.argv[2], [process.argv[3]], { input, encoding: 'utf8' }).trim().split('\n');
const model = readWeights(await readFile(process.argv[3]));
let failures = 0;
for (let i = 0; i < words.length; i++) {
  const expected = upstream[i].trim().split(/\s+/).filter(Boolean).map(n => [...phones][Number(n) - 1]).join('');
  const actual = phonemizeWord(model, words[i]);
  if (actual !== expected) { failures++; console.error(words[i], { expected, actual }); }
}
console.log(`${words.length - failures}/${words.length} words match upstream C++`);
if (failures) process.exitCode = 1;
