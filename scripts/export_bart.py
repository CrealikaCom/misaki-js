"""misaki's BART G2P weights (PeterReid/graphemes_to_phonemes_en_{us,gb}, Apache-2.0) → bart-<accent>.json + .bin.

.bin holds float32 little-endian values back to back; .json is {config, tensors: {name: {offset, shape}}} with offsets
counted in floats. Read by src/bart.js. Usage: python scripts/export_bart.py <out dir>
"""
import json
import sys
from pathlib import Path

import numpy as np
from transformers import BartForConditionalGeneration

REPOS = {
    'us': 'PeterReid/graphemes_to_phonemes_en_us',
    'gb': 'PeterReid/graphemes_to_phonemes_en_gb',
}
CONFIG_KEYS = ['d_model', 'encoder_layers', 'decoder_layers', 'encoder_attention_heads', 'decoder_attention_heads',
               'encoder_ffn_dim', 'decoder_ffn_dim', 'grapheme_chars', 'phoneme_chars']


def export(accent, out):
    model = BartForConditionalGeneration.from_pretrained(REPOS[accent]).eval()
    state = model.state_dict()
    tensors, chunks, offset = {}, [], 0
    for name, value in state.items():
        if name == 'lm_head.weight' or name.endswith('embed_tokens.weight'):
            continue  # tied to model.shared.weight
        arr = value.detach().cpu().numpy().astype('<f4')
        tensors[name] = {'offset': offset, 'shape': list(arr.shape)}
        chunks.append(arr.ravel())
        offset += arr.size
    config = {k: getattr(model.config, k) for k in CONFIG_KEYS}
    (out / f'bart-{accent}.bin').write_bytes(np.concatenate(chunks).tobytes())
    (out / f'bart-{accent}.json').write_text(json.dumps({'source': REPOS[accent], 'config': config, 'tensors': tensors}))
    print(accent, offset, 'floats')


if __name__ == '__main__':
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for accent in REPOS:
        export(accent, out)
