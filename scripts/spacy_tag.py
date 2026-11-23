"""Text paragraphs → spaCy en_core_web_sm tokens and tags (tok2vec + tagger, as in misaki), JSONL.

Output line: {"text": paragraph, "tokens": [[text, whitespace after, tag], ...]}. Used to check src/tokenizer.js and
to train src/tagger.js (scripts/train-tagger.mjs). Input: UTF-8 texts; Project Gutenberg header and license are cut.
Usage: python scripts/spacy_tag.py <out.jsonl> <file>...
"""
import json
import re
import sys

import spacy

START = re.compile(r'\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG.*?\*\*\*', re.S)
END = re.compile(r'\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG', re.S)


def paragraphs(path):
    text = open(path, encoding='utf-8', errors='replace').read().replace('\r\n', '\n').lstrip('﻿')
    m = START.search(text)
    if m:
        text = text[m.end():]
    m = END.search(text)
    if m:
        text = text[:m.start()]
    for block in re.split(r'\n\s*\n', text):
        p = ' '.join(block.split())
        if len(p) >= 2:
            yield p


def main(out, files):
    nlp = spacy.load('en_core_web_sm', enable=['tok2vec', 'tagger'])
    with open(out, 'w', encoding='utf-8') as f:
        for path in files:
            paras = list(paragraphs(path))
            for p, doc in zip(paras, nlp.pipe(paras, batch_size=256)):
                f.write(json.dumps({'text': p, 'tokens': [[t.text, t.whitespace_, t.tag_] for t in doc]}, ensure_ascii=False))
                f.write('\n')
            print(path, len(paras), file=sys.stderr)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
