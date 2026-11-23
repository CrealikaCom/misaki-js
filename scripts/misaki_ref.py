"""Python misaki reference for checking the port: lines (or JSONL paragraphs from spacy_tag.py) → JSONL
{"text", "us", "gb", "tokens": [[text, whitespace, tag], ...]}; phonemes as KPipeline.en_tokenize in kokoro
(misaki G2P with the BART fallback, unk='').
Usage: python scripts/misaki_ref.py <out.jsonl> <in.txt|in.jsonl> [--limit N]
"""
import argparse
import json

from misaki import en


def to_ps(tokens):
    return ''.join((t.phonemes or '') + (' ' if t.whitespace else '') for t in tokens).strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('src')
    ap.add_argument('--limit', type=int, default=0)
    a = ap.parse_args()
    if a.src.endswith('.jsonl'):
        texts = [json.loads(line)['text'] for line in open(a.src, encoding='utf-8')]
    else:
        texts = [line.strip() for line in open(a.src, encoding='utf-8') if line.strip()]
    if a.limit:
        texts = texts[:a.limit]
    us = en.G2P(british=False, unk='')
    gb = en.G2P(british=True, unk='')
    doc_tags = us.nlp
    with open(a.out, 'w', encoding='utf-8') as f:
        for text in texts:
            _, tus = us(text)
            _, tgb = gb(text)
            tags = [[t.text, t.whitespace_, t.tag_] for t in doc_tags(text)]
            f.write(json.dumps({'text': text, 'us': to_ps(tus), 'gb': to_ps(tgb), 'tokens': tags}, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    main()
