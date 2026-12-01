import { readFile } from 'node:fs/promises';
import { readWeights, phonemizeWord } from '../src/protophone-es.js';
import { evaluate } from './eval-g2p.mjs';

const [modelPath, inputPath] = process.argv.slice(2);
const model = readWeights(await readFile(modelPath));
const lines = (await readFile(inputPath, 'utf8')).replace(/^\uFEFF/, '').trim().split(/\r?\n/);
if (lines.shift() !== 'word\treference') throw new Error('Expected word/reference TSV');
const rows = lines.map((line) => {
  const [word, reference] = line.split('\t');
  if (!word || !reference) throw new Error('Invalid row');
  return { word, reference, prediction: phonemizeWord(model, word) };
});
for (const row of rows.filter(r => r.reference !== r.prediction)) console.error(`${row.word}\t${row.reference}\t${row.prediction}`);
console.log(JSON.stringify(evaluate(rows), null, 2));
