"""Generate reproducible synthetic Spanish-like names for an OOD probe.

No assertion is made that these strings are absent from third-party training.
This supplements, rather than replaces, held-out natural words and listening.
"""
import random
import sys
from pathlib import Path

rng = random.Random(156)
onsets = ['b','c','d','f','g','j','l','m','n','p','r','s','t','v','z','ch','ll','ñ','tr','br','cl']
vowels = ['a','e','i','o','u']
codas = ['', '', '', 'l', 'n', 'r', 's']
names = set()
while len(names) < 500:
    n = rng.randint(3, 5)
    word = ''.join(rng.choice(onsets) + rng.choice(vowels) + rng.choice(codas) for _ in range(n))
    if len(word) <= 20:
        names.add(word)
Path(sys.argv[1]).write_text('\n'.join(sorted(names)) + '\n', encoding='utf-8')
