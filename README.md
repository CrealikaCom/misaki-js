# misaki-js

English grapheme-to-phoneme (G2P) conversion for [Kokoro TTS](https://huggingface.co/hexgrad/Kokoro-82M) in pure
JavaScript: a port of [misaki](https://github.com/hexgrad/misaki), the G2P by Kokoro's author, that runs in
browsers and Node.js with **no eSpeak NG and no GPL code**.

```js
import { fromUrl } from 'misaki-js';

const g2p = fromUrl('https://cdn.jsdelivr.net/npm/misaki-js@0.1.0/data/');
const phonemize = await g2p('us'); // 'us' for Kokoro voices a*, 'gb' for b*
phonemize('The wind was strong, so we had to wind the rope. I read 3 books in 2023.');
// → 'ðə wˈɪnd wʌz stɹˈɔŋ, sˌO wi hæd tə wˈInd ðə ɹˈOp. ˌI ɹˈɛd θɹˈi bˈʊks ɪn twˈɛnti twˈɛnti θɹˈi.'
```

The output is Kokoro's own phoneme alphabet, the same as `KPipeline` in the Python `kokoro` package produces, so it
goes straight to the model.

## Why

Kokoro in JavaScript usually gets its phonemes from eSpeak NG compiled to WebAssembly. eSpeak NG is GPL-3.0, which
is a problem for shipping Kokoro inside non-GPL apps and websites, and it is not what Kokoro was trained on: Kokoro's
author wrote misaki for it. misaki is Python and depends on spaCy. misaki-js reimplements the whole pipeline in
JavaScript:

| Step | File | What it does |
| --- | --- | --- |
| Normalization | `src/normalize.js` | spells out times, ratios, web and mail addresses, fractions, St./Mt./Ft., unspaced dashes (an addition to misaki) |
| Tokenizer | `src/tokenizer.js` | spaCy's tokenizer algorithm on rules exported from en_core_web_sm |
| Part-of-speech tagger | `src/tagger.js` | an averaged perceptron trained to reproduce spaCy's tags (~3 MB gzipped instead of spaCy) |
| Lexicon and rules | `src/lexicon.js`, `src/g2p.js` | misaki's gold/silver lexicons, heteronyms by part of speech, -s/-ed/-ing, numbers, currencies, acronyms, function words |
| Unknown words | `src/bart.js` | misaki's BART fallback network (752k weights) in plain JavaScript, no ONNX Runtime |

## Install

```sh
npm install misaki-js
```

The package includes its data files (`data/`, 28 MB, ~7 MB gzipped per accent). In the browser, serve them
yourself or take them from a CDN; they are loaded once per accent and are immutable for a given version.

## Usage

### Browser

```js
import { fromUrl } from 'misaki-js'; // or https://cdn.jsdelivr.net/npm/misaki-js@0.1.0/src/index.js

const g2p = fromUrl('/static/misaki-js/data/'); // a URL of the data directory, ending with '/'
const us = await g2p('us');
us('Hello, world!'); // 'həlˈO, wˈɜɹld!'
```

Run it in a Web Worker next to the model: loading an accent parses ~10 MB of JSON (about 1 s); after that a sentence
takes a few milliseconds.

### Node.js

```js
import { fromDir } from 'misaki-js'; // loads the package's own data/ by default

const gb = await fromDir()('gb');
gb('Hello, world!'); // 'həlˈQ, wˈɜːld!'
```

### With kokoro-js

```js
import { KokoroTTS } from 'kokoro-js';
import { fromDir } from 'misaki-js';

const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8' });
const phonemize = await fromDir()('us');
const { input_ids } = tts.tokenizer(phonemize('We had to wind the rope.'), { truncation: true });
const audio = await tts.generate_from_ids(input_ids, { voice: 'af_heart' });
audio.save('out.wav');
```

This replaces kokoro-js's phonemes with misaki's, but kokoro-js still bundles its eSpeak-based phonemizer. For a
build with no GPL code at all, run the model with onnxruntime-web directly, as in
[`examples/browser.html`](examples/browser.html): it is about 30 lines.

### Lower-level API

`createEnglishG2P({json, binary})` takes your own file loaders. The building blocks are exported too:
`createTokenizer`, `createTagger`, `createG2P`, `Lexicon`, `createBart`, `normalize`.

## Accuracy

Checked against Python misaki (commit fba1236) with spaCy en_core_web_sm 3.8.0 and num2words 0.5.14:

| Check | us | gb |
| --- | --- | --- |
| Tokenizer = spaCy, 1M tokens of book paragraphs | 100 % | — |
| BART in JS = PyTorch, 20 words incl. long words and names | 100 % | 100 % |
| Rules with spaCy's tags = misaki, 108 hard sentences (`test/corpus/sentences.txt`) | 108/108 | 108/108 |
| Rules with spaCy's tags = misaki, 3,000 held-out book paragraphs | 3000/3000 | 3000/3000 |
| Whole pipeline with the own tagger = misaki, words in those 3,000 paragraphs | 99.5 % | 99.5 % |
| Heteronyms read by meaning, 101 hand-labelled cases (`test/corpus/homographs.tsv`) | 99/101 (spaCy's tags: 99) | — |

Listening by machine (phonemes → Kokoro af_heart → Whisper small.en), word error rate on 100 book paragraphs:
eSpeak NG 5.10 %, Python misaki 5.57 %, misaki-js 5.57 %. misaki reads heteronyms (wind, read), Roman numerals and
acronyms better than eSpeak; it reads rare names worse (Nguyen, Aoife), as that is left to the small BART network.

## Differences from misaki

- The BART fallback is not cut at 20 output tokens, so long unknown words are not truncated.
- `src/normalize.js` is an addition: misaki sends times like `3:30`, addresses and unspaced dashes to BART whole.
- misaki's `[text](/phonemes/)` markup is not supported.
- The tagger is not spaCy: it reproduces spaCy's tags on 97.3 % of tokens of held-out books. Its training keeps
  heteronyms (wind, house, dove) out of the tag dictionary and repeats their rarer readings.

## Data files and scripts

`data/` is built with the scripts in `scripts/` (Python environment: `scripts/requirements.txt`):

- `us_*`, `gb_*` lexicons: copied from `misaki/data` at commit fba1236;
- `bart-*.json`, `bart-*.bin`: `python scripts/export_bart.py data`;
- `spacy-tokenizer.json`: `python scripts/export_spacy.py data`;
- `tagger.json`: `python scripts/spacy_tag.py` over Project Gutenberg books, then `node scripts/train-tagger.mjs`.

`scripts/misaki_ref.py` produces the Python reference for the tests; `scripts/asr_check.py` runs the Whisper check
(it needs `scripts/requirements-asr.txt`, which pulls GPL packages; it is a local tool and is not shipped).

```sh
npm test
```

## Spanish support

Experimental support for Spanish as spoken in Spain (`es-ES`) is available through
`misaki-js/es`. The module loads the Spanish model on demand. The evaluation and
known limitations are documented in [ES-EXPERIMENT.md](ES-EXPERIMENT.md).

### Browser

```js
import { fromUrl } from 'misaki-js/es';
const spanish = await fromUrl('/static/misaki-js-es-data/es-protophone.bin');
console.log(spanish('¡Hola, mundo!'));
```

### Node.js

```sh
npm install misaki-js misaki-js-es-data
```

```js
import { fromDir } from 'misaki-js/es';
const spanish = await fromDir();
console.log(spanish('¡Hola, mundo!'));
```

The optional `misaki-js-es-data` package contains the Spanish model weights.
Pass a directory to `fromDir` to use your own copy. Unsupported numeric or symbol
formats raise an error.

## License

Apache-2.0. misaki-js is a port of [misaki](https://github.com/hexgrad/misaki) (Apache-2.0, © hexgrad); the
tokenizer follows [spaCy](https://github.com/explosion/spaCy) (MIT). See [NOTICE](NOTICE) and
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the data files.

Made by [Crealika](https://crealika.com).
