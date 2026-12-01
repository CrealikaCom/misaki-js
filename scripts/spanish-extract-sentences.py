"""Select sentences for exploratory synthesis comparison, reproducibly."""
import random
import re
import sys
from pathlib import Path

source, target = map(Path, sys.argv[1:3])
exclude = set(Path(sys.argv[3]).read_text(encoding='utf-8').splitlines()) if len(sys.argv) > 3 else set()
sentences = []
for line in source.read_text(encoding='utf-8').splitlines():
    if not line.startswith('# text = '):
        continue
    text = line[len('# text = '):]
    if text not in exclude and 20 <= len(text) <= 140 and re.fullmatch(r'[A-Za-zÁÉÍÓÚÜÑáéíóúüñ ¿¡!?.,;:—()«»"\s]+', text):
        if all(len(word) <= 20 for word in re.findall(r'[^\W\d_]+', text)):
            sentences.append(text)
sample = random.Random(156).sample(sorted(set(sentences)), 200)
target.write_text('\n'.join(sample) + '\n', encoding='utf-8')
print(f'{len(sample)} sentences from {len(sentences)} candidates')
