import { readFile, writeFile } from 'node:fs/promises';
import { createSpanishG2P } from '../src/es.js';
import { evaluate } from './eval-g2p.mjs';

const [modelPath, inputPath, outputPath] = process.argv.slice(2);
const phonemize = createSpanishG2P(await readFile(modelPath));
const lines = (await readFile(inputPath, 'utf8')).replace(/^\uFEFF/, '').trim().split(/\r?\n/);
if (lines.shift() !== 'word\treference') throw new Error('Expected text/reference TSV');
const rows = lines.map((line) => {
  const [text, reference] = line.split('\t');
  return { text, reference, prediction: phonemize(text) };
});
await writeFile(outputPath, JSON.stringify(rows, null, 2));
console.log(JSON.stringify(evaluate(rows), null, 2));
