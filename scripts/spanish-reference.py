"""Local-only Kokoro/misaki eSpeak reference; never part of npm package.

Usage: python spanish-reference.py <misaki-checkout> <words.txt> <output.tsv>
Run with a separate environment containing phonemizer-fork and espeakng-loader.
"""
import importlib.util
import sys
from pathlib import Path

source, words_path, output_path = map(Path, sys.argv[1:])
spec = importlib.util.spec_from_file_location('reference_espeak', source / 'misaki' / 'espeak.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
g2p = module.EspeakG2P(language='es')
words = words_path.read_text(encoding='utf-8').splitlines()
with output_path.open('w', encoding='utf-8', newline='\n') as out:
    out.write('word\treference\n')
    for word in words:
        if word.strip():
            phonemes, _ = g2p(word.strip())
            out.write(f'{word.strip()}\t{phonemes}\n')
