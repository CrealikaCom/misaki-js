"""Listening test by machine: phonemes → Kokoro-82M (one voice) → Whisper → word error rate (WER).

Compares G2P paths on the same sentences: each input is JSONL {"text", "us"/"gb": phonemes}. Prints WER per path
over the corpus and writes per-sentence results. Evaluation only; needs requirements-asr.txt.
Usage: python scripts/asr_check.py <out.jsonl> --voice af_heart --path misaki=a.jsonl --path espeak=b.jsonl
"""
import argparse
import json
import re

import jiwer
import numpy as np
import torch
from faster_whisper import WhisperModel
from kokoro import KModel, KPipeline
from scipy.signal import resample_poly


def norm(s):
    s = s.lower().replace('’', "'").replace('—', ' ').replace('-', ' ')
    s = re.sub(r"[^a-z0-9' ]+", ' ', s)
    return ' '.join(s.split())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--voice', default='af_heart')
    ap.add_argument('--path', action='append', required=True, help='name=file.jsonl')
    ap.add_argument('--whisper', default='small.en')
    a = ap.parse_args()
    accent = 'gb' if a.voice[0] == 'b' else 'us'
    paths = {}
    for p in a.path:
        name, file = p.split('=', 1)
        paths[name] = [json.loads(line) for line in open(file, encoding='utf-8') if line.strip()]
    texts = [r['text'] for r in next(iter(paths.values()))]
    model = KModel().eval()
    pack = KPipeline(lang_code=a.voice[0], model=False).load_voice(a.voice)
    asr = WhisperModel(a.whisper, device='cpu', compute_type='int8')
    rows = []
    for i, text in enumerate(texts):
        row = {'text': text}
        for name, recs in paths.items():
            ps = recs[i][accent][:510]
            with torch.no_grad():
                audio = model(ps, pack[len(ps) - 1], 1.0).numpy()
            wav16 = resample_poly(audio, 2, 3).astype(np.float32)
            segs, _ = asr.transcribe(wav16, language='en', beam_size=5, condition_on_previous_text=False)
            hyp = ' '.join(s.text.strip() for s in segs)
            row[name] = {'ps': ps, 'asr': hyp, 'wer': jiwer.wer(norm(text), norm(hyp) or '-')}
        rows.append(row)
        print(i, {n: round(row[n]['wer'], 3) for n in paths}, flush=True)
    with open(a.out, 'w', encoding='utf-8') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
    refs = [norm(r['text']) for r in rows]
    for name in paths:
        hyps = [norm(r[name]['asr']) or '-' for r in rows]
        print(f'{name}: WER {jiwer.wer(refs, hyps):.4f}')


if __name__ == '__main__':
    main()
