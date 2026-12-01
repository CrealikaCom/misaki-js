# Spanish G2P experiment (CRL-156)

This is an experimental implementation, not a published release. `misaki-js/es`
exposes a Spanish word model and normalization for common text formats.
Dates, decimals, percentages, euro amounts, integers and uppercase initialisms
have preliminary handling. It deliberately rejects formats it cannot normalize.
Full sentence quality, sound quality, and commercial use of all evaluation data
have not yet been established.

## Model and implementation

The separate optional data package holds `packages/es-data/es-protophone.bin` from Phonemis revision
`5ec260e33127de044bda7147f52cea27a7e2e491`; its SHA-256 is
`8dc68946e12c1a233ac9153fd369f6418b930a3d731587ff64dc789f44d75a52`.
The model and upstream implementation are MIT licensed (see
`licenses/phonemis-MIT.txt`). The upstream authors say the Spanish weights were
trained on pronunciations produced by misaki's eSpeak backend, but contain no
eSpeak code or dictionaries. See `THIRD_PARTY_NOTICES.md`.
The upstream repository does not provide a complete training dataset or a
reproducible training recipe for these weights, so training overlap cannot be
ruled out. The original model is used as supplied; no local fine-tuning is claimed.

`src/protophone-es.js` implements the model in pure JavaScript, and
`scripts/protophone-reference.cpp` is a local reference harness for the upstream
C++ implementation. On 28 representative Spanish words the JS output matched
upstream C++ 28/28. This measures the port, not pronunciation quality.

For a preliminary word-level reference check, extract 500 words with seed 156
from the UD Spanish AnCora test split, revision
`3ea1f747220979d91787a6d04b85734a42bf22a4`. The corpus README and LICENSE
disagree about its license (GNU vs CC BY 4.0); the corpus is not redistributed
here. The upstream training set of the pretrained model is unknown, so this
sample is **not established to be held out**. For future training, the same
extractor also accepts a third argument containing words to exclude; this was
used to select 500 distinct words from the AnCora train split while excluding
all 500 evaluation words. Neither local set was used to train the supplied
weights. Reference is misaki revision
`fba1236595f2d2bf21d414ba6e57d25256afada3`, `phonemizer-fork` 3.3.2 and
`espeakng-loader` 0.2.4, using `EspeakG2P(language='es')` locally. There were
2/500 word differences, 10 character edits over 4453 reference characters
(0.225%): `office` and `pnv`. Agreement with eSpeak does not measure accuracy
against natural speech, and word-level output cannot validate context.
The repository also includes twelve newly written dialogue lines in
`test/corpus/spanish-dialogues.txt` to exercise names, punctuation, numeric
formats and addresses. These smoke examples are not human-annotated audio or an
independent native-speaker quality assessment.
An independently written minimal spelling/stress baseline
(`scripts/spanish-rules-baseline.mjs`) made 562 character edits (12.62%) on the
same 500 words. It is intentionally small and is not an optimized rules engine.
The neural model is therefore selected for the experiment, not declared superior
to all possible Spanish rule-based implementations.
An additional generated probe (`scripts/spanish-nonce-words.py`, seed 156)
contains 500 Spanish-like fictional names. There were 0/500 differences against
the same eSpeak reference (6,433 reference characters). Since the upstream
training data is unknown, this does not prove that the names were held out or
that the pronunciation of natural names is correct.

On the development machine, Node 22.15 loaded the 7,094,120-byte model in
25 ms and processed ten uncached example words in 488 ms; observed RSS was
52 MiB for that Node process. This is a local smoke measurement, not an iPhone
or low-end-device benchmark.
Headless Edge on Windows also loaded the model over local HTTP and matched Node's
output for `¡Hola, mundo!`. It is a smoke test, not a mobile browser benchmark.

Reproduce after separately obtaining the repositories and installing the local
reference dependencies:

```
python scripts/spanish-extract-words.py <ancora-test.conllu> <words.txt>
python scripts/spanish-reference.py <misaki-checkout> <words.txt> <reference.tsv>
node scripts/spanish-eval-words.mjs packages/es-data/es-protophone.bin <reference.tsv>
```

Remaining limitations are native-speaker listening, unknown overlap with the
upstream model's training set, unimplemented normalization formats and mobile
performance. The two npm packages are prepared and locally verified; do not
publish them until those limitations are reviewed.

## Preliminary sentence check and ASR gate

On 200 test-split sentences selected with seed 156, the word-only first version
had 1,514 phoneme-character edits over 18,508 reference characters (8.18%).
After context rules the same set had 439 edits (2.37%). These character metrics
are diagnostic, not WER or a human quality rating. A separate dev split was used
when adding context rules. Training overlap is unknown.
One test sentence was an entirely uppercase headline and revealed that the
acronym rule spelled out every word. After correcting that specific bug, the
same 200-sentence set had 351 edits (1.90%). This last score is no longer a
strictly untouched test result because it includes that correction.
Another 200 distinct AnCora test sentences were then selected with the same
seed after excluding the original 200. This new set produced 470 edits over
18,706 reference phoneme characters (2.51%). It was not used for tuning these
context rules; overlap with the pretrained model's unknown training set remains
unresolved. Its completed end-to-end ASR check (same configuration and predeclared
gate below) contained 2,755 reference words: the reference had 120 errors
(WER 4.36%) and the proposed path had 122 (WER 4.43%), a 0.073 percentage-point
increase. The generated phoneme output was rechecked after the code changes and
matched the ASR input byte for byte.

Before running ASR, set the experimental pass threshold: corpus-level WER for
the proposed G2P may exceed the reference by at most 2 percentage points, using
the same stock Kokoro, voice, Whisper small, Spanish decoding and normalization.
Inspect the cases where ASR disagrees and review the audio with a Spanish speaker.
The threshold is a provisional engineering criterion, not a claim of naturalness.
The reference emits `¡` once in this corpus; that character is absent from
Kokoro's tokenizer and the stock model drops it. The proposed output contains no
out-of-vocabulary symbols in this corpus and checks its output at runtime.

A three-sentence smoke test (49 reference words) successfully generated audio
for all three stock Kokoro voices. Whisper small WER, reference/proposed:
Dora 4.08%/4.08%, Alex 6.12%/8.16%, Santa 8.16%/8.16%. These tiny samples
are insufficient to establish a quality claim. A first faster-kokoro q8 run
used an incorrect voice-vector index and was discarded. A corrected run using
Voice's indexing on three final-evaluation sentences (49 reference words) gave
reference/new WER 2.04%/2.04% for Dora, 2.04%/2.04% for Alex and 4.08%/4.08%
for Santa. This is a smoke test, not a per-voice quality estimate. The ONNX SHA-256 is
`4fde1fc1c0165fc9f24c2209a436f70f8aeed236af31a390fcf3315f39c82c1e`.

The 200-sentence stock Kokoro check completed with Dora and Whisper small:
2,747 reference words, 103 errors for the eSpeak reference (WER 3.75%) and
106 errors for the proposed path (WER 3.86%), a 0.11 percentage-point increase.
That is below the predeclared 2-point threshold. One uppercase headline was
fixed after inspecting the test run and re-synthesized; only that row changed.
Thus this is an exploratory result, not an untouched independent test. One
example, `se les den`, was merged into `selesden` by ASR for the proposed path;
this and the uppercase correction are cases for subsequent listening review.

ASR configuration: stock `hexgrad/Kokoro-82M` revision `f3ff3571791e39611d31c381e3a41a3af07b4987`,
`ef_dora`, PyTorch 2.15.0, `faster-whisper` 1.2.1, Whisper small revision
`536b0662742c02347bc0e980a01041f333bce120`, Spanish decoding, beam 5,
lowercase Unicode word normalization. Identical noise seeds were used for each
pair. Native-speaker listening has not been performed.
