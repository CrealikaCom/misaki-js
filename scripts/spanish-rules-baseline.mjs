// Minimal independent spelling baseline, not a production Spanish G2P.
// Used to gauge the pretrained model against ordinary letter conversion.
import { readFile } from 'node:fs/promises';
import { evaluate } from './eval-g2p.mjs';

export function rules(word) {
  const s = word.toLowerCase().normalize('NFC');
  const vowelPositions = [...s.matchAll(/[aeiouáéíóúü]+/gu)].map(m => m.index);
  const accented = s.search(/[áéíóú]/u);
  let stressAt = accented;
  if (stressAt < 0 && vowelPositions.length) {
    const fromEnd = /[aeiouns]$/u.test(s) && vowelPositions.length > 1 ? 2 : 1;
    stressAt = vowelPositions.at(-fromEnd);
  }
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i === stressAt) out += 'ˈ';
    let c = s[i], next = s[i + 1] ?? '';
    if (c === 'h') continue;
    if (c === 'q' && next === 'u') { out += 'k'; i++; continue; }
    if (c === 'c' && next === 'h') { out += 'ʧ'; i++; continue; }
    if (c === 'l' && next === 'l') { out += 'ʝ'; i++; continue; }
    if (c === 'r' && next === 'r') { out += 'r'; i++; continue; }
    if (c === 'g' && next === 'u' && /[ei]/u.test(s[i + 2] ?? '')) { out += 'ɡ'; i++; continue; }
    const prevVowel = i > 0 && /[aeiouáéíóúü]/u.test(s[i - 1]);
    if (c === 'c') out += /[eiéí]/u.test(next) ? 'θ' : 'k';
    else if (c === 'z') out += 'θ';
    else if (c === 'j' || (c === 'g' && /[eiéí]/u.test(next))) out += 'x';
    else if (c === 'g') out += prevVowel ? 'ɣ' : 'ɡ';
    else if (c === 'b' || c === 'v') out += prevVowel ? 'β' : 'b';
    else if (c === 'd') out += prevVowel ? 'ð' : 'd';
    else if (c === 'r') out += i === 0 || /[lns]/u.test(s[i - 1]) ? 'r' : 'ɾ';
    else if (c === 'ñ') out += 'ɲ';
    else if (c === 'y') out += i === s.length - 1 ? 'i' : 'ʝ';
    else out += ({á:'a',é:'e',í:'i',ó:'o',ú:'u',ü:'u'})[c] ?? c;
  }
  return out;
}

if (process.argv[2]) {
  const lines = (await readFile(process.argv[2], 'utf8')).trim().split(/\r?\n/);
  if (lines.shift() !== 'word\treference') throw new Error('Expected word/reference TSV');
  const rows = lines.map(line => { const [word, reference] = line.split('\t'); return {word, reference, prediction: rules(word)}; });
  console.log(JSON.stringify(evaluate(rows), null, 2));
}
