"""Local-only Spanish comparison: identical Kokoro and Whisper for both paths.

Input is JSON from spanish-eval-sentences.mjs. Model paths are local; no GPL
dependency or research corpus is included in the npm package.
"""
import argparse
import json
import re
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from faster_whisper import WhisperModel
from kokoro import KModel
from scipy.signal import resample_poly


def norm(text):
    return re.findall(r'[^\W_]+', text.lower(), re.UNICODE)


def edit_distance(a, b):
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        row = [i]
        for j, y in enumerate(b, 1):
            row.append(min(row[-1] + 1, prev[j] + 1, prev[j - 1] + (x != y)))
        prev = row
    return prev[-1]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('input')
    ap.add_argument('model_dir', type=Path)
    ap.add_argument('whisper_dir')
    ap.add_argument('output_dir', type=Path)
    ap.add_argument('--voice', default='ef_dora')
    ap.add_argument('--limit', type=int, default=200)
    ap.add_argument('--start', type=int, default=0)
    ap.add_argument('--threads', type=int, default=4)
    ap.add_argument('--beam-size', type=int, default=5)
    ap.add_argument('--faster-dir', type=Path, help='optional current faster-kokoro ONNX and tokenizer')
    args = ap.parse_args()
    args.output_dir.mkdir(parents=True, exist_ok=True)
    rows = json.loads(Path(args.input).read_text(encoding='utf-8'))[args.start:args.start + args.limit]
    torch.set_num_threads(args.threads)
    if args.faster_dir:
        import onnxruntime as ort
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = args.threads
        model = ort.InferenceSession(str(args.faster_dir / 'model_q8.onnx'), opts, providers=['CPUExecutionProvider'])
        vocab = json.loads((args.faster_dir / 'tokenizer.json').read_text(encoding='utf-8'))['model']['vocab']
    else:
        model = KModel(config=str(args.model_dir / 'config.json'), model=str(args.model_dir / 'kokoro-v1_0.pth')).eval()
    pack = torch.load(args.model_dir / 'voices' / f'{args.voice}.pt', map_location='cpu', weights_only=True)
    asr = WhisperModel(args.whisper_dir, device='cpu', compute_type='int8', cpu_threads=args.threads)
    totals = {key: 0 for key in ('reference', 'prediction')}
    total_words = 0
    results = []
    for i, row in enumerate(rows):
        expected = norm(row['text'])
        total_words += len(expected)
        result = {'text': row['text']}
        for path in totals:
            phonemes = row[path]
            if not phonemes or len(phonemes) > 510:
                raise ValueError(f'Invalid phoneme length at {i} ({path})')
            with torch.no_grad():
                torch.manual_seed(156 + args.start + i)
                if args.faster_dir:
                    # Kokoro silently drops inverted punctuation; keep that same
                    # behavior only for the official reference, reject other gaps.
                    unknown = {c for c in phonemes if c not in vocab}
                    if unknown - ({'¡', '¿'} if path == 'reference' else set()):
                        raise ValueError(f'Unsupported phoneme at {i} ({path}): {unknown}')
                    ids = [vocab[c] for c in phonemes if c in vocab]
                    samples = model.run(None, {'input_ids': np.array([[0, *ids, 0]], dtype=np.int64),
                                               'style': pack[min(len(ids), 509)].numpy(),
                                               'speed': np.array([1.0], dtype=np.float32)})[0].reshape(-1)
                else:
                    samples = model(phonemes, pack[len(phonemes) - 1], 1.0).numpy()
            if not len(samples) or not np.isfinite(samples).all():
                raise ValueError(f'Empty or non-finite audio at {i} ({path})')
            if i < 3:
                sf.write(args.output_dir / f'{args.voice}-{args.start + i}-{path}.wav', samples, 24000)
            wav = resample_poly(samples, 2, 3).astype(np.float32)
            segments, _ = asr.transcribe(wav, language='es', beam_size=args.beam_size, condition_on_previous_text=False)
            recognized = ' '.join(s.text.strip() for s in segments)
            errors = edit_distance(expected, norm(recognized))
            totals[path] += errors
            result[path] = {'phonemes': phonemes, 'recognized': recognized, 'errors': errors}
        results.append(result)
        print(f'{args.voice} {i + 1}/{len(rows)}: {totals}', flush=True)
        (args.output_dir / f'{args.voice}-{args.start}.json').write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'voice': args.voice, 'reference_words': total_words,
                      'word_error_rates': {k: v / total_words for k, v in totals.items()}}, ensure_ascii=False))


if __name__ == '__main__':
    main()
