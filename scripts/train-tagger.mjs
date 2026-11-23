// Trains tagger.js: an averaged perceptron that reproduces spaCy en_core_web_sm tags from spacy_tag.py JSONL.
// Features are features() from src/tagger.js, so training and runtime compute them identically.
// Output: tagger.json {tags, tagdict, weights: {feature: {tag: weight}}}; weights are integers (×SCALE), small ones
// are dropped. Heteronyms of the misaki lexicons (pronunciation depends on the tag: wind, house, dove) stay out of
// the tagdict, and sentences with their rarer reading are repeated in training (up to OVERSAMPLE times); otherwise
// "to wind" becomes NN.
//   node --max-old-space-size=8192 scripts/train-tagger.mjs <out.json> <train.jsonl> <data dir> [eval.jsonl] [iterations]
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { parentTag } from '../src/lexicon.js';
import { createTagger, END, features, START } from '../src/tagger.js';

const SCALE = 1000;
const OVERSAMPLE = 5;
const MIN_WEIGHT = 2; // smaller weights barely matter: 2.5 MB gzipped instead of 10, accuracy −0.2 points

async function load(path) {
  const out = [];
  for await (const line of createInterface({ input: createReadStream(path, 'utf8'), crlfDelay: Infinity })) {
    if (!line) continue;
    const s = JSON.parse(line).tokens.map((t) => [t[0], t[2]]);
    if (s.length) out.push(s);
  }
  return out;
}

// "accent word" → {tag: pronunciation} from the us and gb gold lexicons where there is more than one pronunciation;
// function words (keys DT, None: that, the, to — only the stress changes) are left out
function heteronyms(dir) {
  const out = new Map();
  for (const accent of ['us', 'gb']) {
    for (const [w, ps] of Object.entries(JSON.parse(readFileSync(`${dir}/${accent}_gold.json`, 'utf8')))) {
      if (ps && typeof ps === 'object' && !ps.DT && !ps.None && new Set(Object.values(ps)).size > 1) out.set(`${accent} ${w.toLowerCase()}`, ps);
    }
  }
  return out;
}

const reading = (ps, tag) => {
  const t = Object.hasOwn(ps, tag) ? tag : parentTag(tag);
  return Object.hasOwn(ps, t) ? ps[t] : ps.DEFAULT;
};

// Sentences with a rarer heteronym reading → how many times to repeat them: the ratio of the usual reading to this
// one, at most OVERSAMPLE (wind: 744 NN to 21 VB gives ×5; increase: 94 to 66 gives no repeat).
function rareReadings(sents, het) {
  const counts = new Map();
  const each = (fn) => {
    for (const s of sents) {
      for (const [w, t] of s) {
        for (const accent of ['us', 'gb']) {
          const key = `${accent} ${w.toLowerCase()}`;
          const ps = het.get(key);
          if (ps) fn(s, key, reading(ps, t));
        }
      }
    }
  };
  each((s, key, r) => {
    let c = counts.get(key);
    if (!c) counts.set(key, (c = new Map()));
    c.set(r, (c.get(r) ?? 0) + 1);
  });
  const usual = new Map([...counts].map(([key, c]) => [key, Math.max(...c.values())]));
  const repeat = new Map();
  each((s, key, r) => {
    const k = Math.min(OVERSAMPLE, Math.round(usual.get(key) / counts.get(key).get(r)));
    if (k > 1) repeat.set(s, Math.max(k, repeat.get(s) ?? 1));
  });
  return repeat;
}

function makeTagdict(sents, skip, minFreq = 20, minShare = 0.97) {
  const counts = new Map();
  for (const s of sents) {
    for (const [w, t] of s) {
      if (skip.has(w.toLowerCase())) continue;
      let c = counts.get(w);
      if (!c) counts.set(w, (c = new Map()));
      c.set(t, (c.get(t) ?? 0) + 1);
    }
  }
  const d = {};
  for (const [w, c] of counts) {
    let total = 0;
    let best = null;
    let n = 0;
    for (const [t, k] of c) {
      total += k;
      if (k > n) [best, n] = [t, k];
    }
    if (total >= minFreq && n / total >= minShare) d[w] = best;
  }
  return d;
}

// Perceptron: a (feature, tag) slot is an index into typed arrays of weight, running total and timestamp.
function createModel(tags) {
  const feats = new Map();
  let cap = 1 << 20;
  let size = 0;
  let w = new Float64Array(cap);
  let total = new Float64Array(cap);
  let stamp = new Float64Array(cap);
  let clock = 0;

  const slot = (f, t) => {
    let m = feats.get(f);
    if (!m) feats.set(f, (m = new Map()));
    let s = m.get(t);
    if (s === undefined) {
      if (size === cap) {
        cap *= 2;
        for (const name of ['w', 'total', 'stamp']) {
          const a = new Float64Array(cap);
          a.set(name === 'w' ? w : name === 'total' ? total : stamp);
          if (name === 'w') w = a;
          else if (name === 'total') total = a;
          else stamp = a;
        }
      }
      s = size++;
      m.set(t, s);
    }
    return s;
  };

  return {
    predict(fs) {
      const scores = new Float64Array(tags.length);
      for (const f of fs) {
        const m = feats.get(f);
        if (m) for (const [t, s] of m) scores[t] += w[s];
      }
      let best = 0;
      for (let k = 1; k < tags.length; k++) if (scores[k] >= scores[best]) best = k;
      return best;
    },
    update(truth, guess, fs) {
      clock++;
      if (truth === guess) return;
      for (const f of fs) {
        for (const [t, d] of [[truth, 1], [guess, -1]]) {
          const s = slot(f, t);
          total[s] += (clock - stamp[s]) * w[s];
          stamp[s] = clock;
          w[s] += d;
        }
      }
    },
    export() {
      const out = {};
      let kept = 0;
      for (const [f, m] of feats) {
        let o = null;
        for (const [t, s] of m) {
          const avg = (total[s] + (clock - stamp[s]) * w[s]) / clock;
          if (Math.abs(avg) < MIN_WEIGHT) continue;
          (o ??= {})[tags[t]] = Math.round(avg * SCALE);
          kept++;
        }
        if (o) out[f] = o;
      }
      return { weights: out, kept, features: feats.size, slots: size };
    },
  };
}

function shuffle(a, seed) {
  let x = seed + 1;
  for (let i = a.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) % 2147483648;
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
}

const [out, trainPath, g2pDir, evalPath, itersArg] = process.argv.slice(2);
const iters = Number(itersArg ?? 6);
const train = await load(trainPath);
const het = heteronyms(g2pDir);
const tagdict = makeTagdict(train, new Set([...het.keys()].map((k) => k.slice(3))));
const rare = rareReadings(train, het);
for (const [s, k] of rare) for (let i = 1; i < k; i++) train.push(s);
console.log(`${het.size} heteronym entries, ${rare.size} sentences with rare readings repeated (≤ ×${OVERSAMPLE})`);
const tags = [...new Set(train.flatMap((s) => s.map((x) => x[1])))].sort();
const index = new Map(tags.map((t, i) => [t, i]));
const model = createModel(tags);
console.log(`${train.length} sentences, ${train.reduce((a, s) => a + s.length, 0)} tokens, ${tags.length} tags, tagdict ${Object.keys(tagdict).length}`);

for (let it = 0; it < iters; it++) {
  shuffle(train, it);
  let right = 0;
  let n = 0;
  const t0 = Date.now();
  for (const s of train) {
    const padded = [...START, ...s.map((x) => x[0]), ...END];
    let [p1, p2] = START;
    s.forEach(([w, truth], i) => {
      let guess = tagdict[w];
      if (guess === undefined) {
        const fs = features(padded, i, p1, p2);
        const g = model.predict(fs);
        model.update(index.get(truth), g, fs);
        guess = tags[g];
      }
      p2 = p1;
      p1 = guess;
      right += guess === truth;
      n++;
    });
  }
  console.log(`iter ${it}: train ${(right / n).toFixed(4)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}

const { weights, kept, features: nf, slots } = model.export();
const result = { scale: SCALE, source: 'averaged perceptron, labels: spaCy en_core_web_sm on Project Gutenberg', tags, tagdict, weights };
writeFileSync(out, JSON.stringify(result));
console.log(`${nf} features, ${slots} slots, kept ${kept} weights`);

if (evalPath) {
  const tag = createTagger(result);
  let right = 0;
  let n = 0;
  for (const s of await load(evalPath)) {
    const g = tag(s.map((x) => x[0]));
    s.forEach(([, t], i) => {
      right += g[i] === t;
      n++;
    });
  }
  console.log(`eval ${(right / n).toFixed(4)} (${n} tokens, exported weights)`);
}
