// The port against the Python reference: corpus/sentences.misaki.jsonl holds misaki@fba1236 output (spaCy
// en_core_web_sm 3.8.0 tags, num2words 0.5.14) for corpus/sentences.txt, made with scripts/misaki_ref.py.
// The tokenizer and the rules must match it exactly; the own tagger is checked by share of matching sentences.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { createBart, createG2P, createTagger, createTokenizer, DATA_DIR, fromDir, Lexicon, normalize } from '../src/node.js';
import { cardinal, decimal, ordinal, year } from '../src/num2words-en.js';

const HOMOGRAPH_MISSES = 2; // spaCy's own tags miss the same number on these sentences: 2 of 101
const data = (name) => fs.readFileSync(`${DATA_DIR}/${name}`);
const json = (name) => JSON.parse(data(name).toString('utf8'));
const corpus = (name) => fs.readFileSync(new URL(`./corpus/${name}`, import.meta.url), 'utf8');
const reference = corpus('sentences.misaki.jsonl').split('\n').filter(Boolean).map((l) => JSON.parse(l));

function g2pFor(accent) {
  const b = data(`bart-${accent}.bin`);
  return createG2P({
    lexicon: new Lexicon({ gold: json(`${accent}_gold.json`), silver: json(`${accent}_silver.json`), british: accent === 'gb' }),
    // the reference was made with transformers 5, whose generate() cuts the output at 21 tokens
    fallback: createBart(json(`bart-${accent}.json`), new Float32Array(b.buffer, b.byteOffset, b.length / 4), { maxLength: 21 }),
  });
}

test('num2words: the subset misaki uses, as num2words 0.5.14', () => {
  assert.equal(cardinal(1001), 'one thousand and one');
  assert.equal(cardinal(1234567), 'one million, two hundred and thirty-four thousand, five hundred and sixty-seven');
  assert.equal(cardinal(2000005), 'two million and five');
  assert.equal(ordinal(21), 'twenty-first');
  assert.equal(ordinal(12), 'twelfth');
  assert.equal(ordinal(40), 'fortieth');
  assert.deepEqual([1984, 2023, 1900, 1905, 2000, 2005, 1080].map(year),
    ['nineteen eighty-four', 'twenty twenty-three', 'nineteen hundred', 'nineteen oh-five', 'two thousand', 'two thousand and five', 'ten eighty']);
  assert.equal(decimal('2.0'), 'two');
  assert.equal(decimal('1.05'), 'one point zero five');
  assert.equal(decimal('-3.5'), 'minus three point five');
});

test('normalize: time, ratios, sites and mail in words; decimals and initials stay', () => {
  assert.equal(normalize('Starts at 3:30 p.m., ends at 5:00 or 06:05.'), "Starts at 3 30 p.m., ends at 5 o'clock or 6 oh 5.");
  assert.equal(normalize('The ratio is 3:2.'), 'The ratio is 3 to 2.');
  assert.equal(normalize('Visit https://www.example.org/docs now.'), 'Visit w w w dot example dot org slash docs now.');
  assert.equal(normalize('Mail jane.doe@university.edu, please.'), 'Mail jane dot doe at university dot edu, please.');
  assert.equal(normalize('The U.S. grew 2.5% (Ph.D. data).'), 'The U.S. grew 2.5% (Ph.D. data).');
  assert.equal(normalize('St. Petersburg, Mt. Everest, 10 Downing St.'), 'Saint Petersburg, Mount Everest, 10 Downing Street.');
  assert.equal(normalize('Add 1/2 cup, 3/4 spoon; not 12/25/2023 or 50/50.'), 'Add 1 half cup, 3 quarters spoon; not 12/25/2023 or 50/50.');
  assert.equal(normalize('Is it Bob?—or what—is it?'), 'Is it Bob? — or what — is it?');
});

test('tokenizer: spaCy tokens on the reference sentences', () => {
  const tokenize = createTokenizer(json('spacy-tokenizer.json'));
  for (const r of reference) {
    assert.deepEqual(tokenize(r.text).map((t) => [t.text, t.whitespace]), r.tokens.map((t) => [t[0], t[1]]), r.text);
  }
});

test('g2p: equals Python misaki given spaCy tags (us, gb)', () => {
  for (const accent of ['us', 'gb']) {
    const g2p = g2pFor(accent);
    for (const r of reference) {
      const tokens = r.tokens.map(([text, whitespace, tag]) => ({ text, whitespace, tag }));
      assert.equal(g2p(tokens).phonemes, r[accent], `${accent}: ${r.text}`);
    }
  }
});

test('tagger: phonemes with own tags match misaki on most sentences', () => {
  const tokenize = createTokenizer(json('spacy-tokenizer.json'));
  const tag = createTagger(json('tagger.json'));
  const g2p = g2pFor('us');
  let same = 0;
  for (const r of reference) {
    const tokens = tokenize(r.text);
    const tags = tag(tokens.map((t) => t.text));
    if (g2p(tokens.map((t, i) => ({ ...t, tag: tags[i] }))).phonemes === r.us) same++;
  }
  assert.ok(same / reference.length >= 0.9, `${same}/${reference.length}`);
});

// corpus/homographs.tsv: sentence, word, its readings by meaning (us) in order of occurrence
test('tagger: homographs read by meaning (to wind, the dove dove)', () => {
  const rows = corpus('homographs.tsv').split('\n').filter(Boolean).map((l) => l.trim().split('\t'));
  const tokenize = createTokenizer(json('spacy-tokenizer.json'));
  const tag = createTagger(json('tagger.json'));
  const g2p = g2pFor('us');
  const wrong = [];
  let total = 0;
  for (const [text, word, want] of rows) {
    const tokens = tokenize(text);
    const tags = tag(tokens.map((t) => t.text));
    const got = g2p(tokens.map((t, i) => ({ ...t, tag: tags[i] }))).tokens
      .filter((t) => t.text.toLowerCase() === word).map((t) => t.phonemes);
    want.split(' ').forEach((w, i) => {
      total++;
      if (got[i] !== w) wrong.push(`${text} (${word}: ${got[i]} ≠ ${w})`);
    });
  }
  assert.ok(wrong.length <= HOMOGRAPH_MISSES, `${total - wrong.length}/${total}:\n${wrong.join('\n')}`);
});

test('entry point: text → phonemes by accent', async () => {
  const load = fromDir();
  const text = 'Hello, world! I read 3 books in 2023.';
  assert.equal((await load('us'))(text), 'həlˈO, wˈɜɹld! ˌI ɹˈɛd θɹˈi bˈʊks ɪn twˈɛnti twˈɛnti θɹˈi.');
  assert.equal((await load('gb'))(text), 'həlˈQ, wˈɜːld! ˌI ɹˈɛd θɹˈiː bˈʊks ɪn twˈɛnti twˈɛnti θɹˈiː.');
  await assert.rejects(load('au'), /unknown accent/);
});
