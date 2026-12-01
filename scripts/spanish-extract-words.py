"""Extract a reproducible exploratory word sample from a CoNLL-U test split.

This is not a proven held-out set for third-party pretrained models.
"""
import random
import re
import sys
from pathlib import Path

source, target = map(Path, sys.argv[1:3])
exclude = set(Path(sys.argv[3]).read_text(encoding='utf-8').splitlines()) if len(sys.argv) > 3 else set()
words = set()
for line in source.read_text(encoding='utf-8').splitlines():
    fields = line.split('\t')
    if len(fields) != 10 or not fields[0].isdigit():
        continue
    word = fields[1].lower()
    if re.fullmatch(r'[a-záéíóúüñ]{3,20}', word):
        if word not in exclude:
            words.add(word)
sample = random.Random(156).sample(sorted(words), min(500, len(words)))
target.write_text('\n'.join(sample) + '\n', encoding='utf-8')
print(f'{len(sample)} words from {len(words)} unique words')
