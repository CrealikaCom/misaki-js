// Compare independent word-level references with G2P output. Input: UTF-8 TSV
// word<TAB>reference<TAB>prediction, with a header. Stress is scored separately.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function distance(a, b) {
  const left = Array.from(a.normalize('NFC'));
  const right = Array.from(b.normalize('NFC'));
  let prev = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i++) {
    const row = [i];
    for (let j = 1; j <= right.length; j++) {
      row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[right.length];
}

// Position measured in non-stress Unicode code points, so a misplaced stress
// does not disappear merely because both strings contain the same marker.
function stressPositions(s) {
  let pos = 0;
  const result = [];
  for (const c of s.normalize('NFC')) {
    if (c === 'ˈ' || c === 'ˌ') result.push(`${c}:${pos}`);
    else pos++;
  }
  return result.join(',');
}

export function evaluate(rows) {
  let edits = 0, characters = 0, mismatches = 0, stressErrors = 0;
  for (const { reference, prediction } of rows) {
    const ref = reference.normalize('NFC');
    const pred = prediction.normalize('NFC');
    edits += distance(ref, pred);
    characters += Array.from(ref).length;
    mismatches += Number(ref !== pred);
    stressErrors += Number(stressPositions(ref) !== stressPositions(pred));
  }
  return { words: rows.length, mismatches, stressErrors, edits, referenceCharacters: characters,
    phonemeCharacterErrorRate: characters ? edits / characters : null };
}

async function main(path) {
  const lines = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines.shift() !== 'word\treference\tprediction') throw new Error('Expected word, reference, prediction TSV header');
  const rows = lines.filter(Boolean).map((line, i) => {
    const fields = line.split('\t');
    if (fields.length !== 3 || !fields[0] || !fields[1]) throw new Error(`Invalid row ${i + 2}`);
    return { word: fields[0], reference: fields[1], prediction: fields[2] };
  });
  if (!rows.length) throw new Error('No examples');
  console.log(JSON.stringify(evaluate(rows), null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch((e) => { console.error(e.message); process.exitCode = 1; });
}
