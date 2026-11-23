"""spaCy en_core_web_sm tokenizer rules (MIT, © Explosion) → spacy-tokenizer.json for src/tokenizer.js.

Special cases (exceptions: "don't" → do + n't, abbreviations) and the prefix, suffix, infix and URL regular
expressions of the tokenizer misaki splits text with. Usage: python scripts/export_spacy.py <out dir>
"""
import json
import sys
from pathlib import Path

import spacy
from spacy.symbols import ORTH


def main(out):
    nlp = spacy.load('en_core_web_sm')
    tok = nlp.tokenizer
    specials = {k: [t[ORTH] for t in v] for k, v in tok.rules.items()}
    # special cases the tokenizer completes by matching already split tokens (_special_matcher)
    affixed = [k for k in specials
               if tok.prefix_search(k) or tok.suffix_search(k) or list(tok.infix_finditer(k)) or ' ' in k]
    data = {
        'source': f'spacy {spacy.__version__}, en_core_web_sm {nlp.meta["version"]}',
        'prefix': tok.prefix_search.__self__.pattern,
        'suffix': tok.suffix_search.__self__.pattern,
        'infix': tok.infix_finditer.__self__.pattern,
        'url': tok.url_match.__self__.pattern if tok.url_match else None,
        'token': tok.token_match.__self__.pattern if tok.token_match else None,
        'specials': specials,
        'affixed': affixed,
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / 'spacy-tokenizer.json').write_text(json.dumps(data, ensure_ascii=False))
    print(len(specials), 'specials,', len(affixed), 'affixed')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
