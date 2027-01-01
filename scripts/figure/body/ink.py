"""The body for paper: how dark each point of it is, and which muscle it belongs to.

On an e-reader the figure is drawn without textures (src/modules/health/figure/ink.ts), so what it needs
of them is read here once, at every point of the mesh.

    python ink.py    ../../../assets/figure/*  ->  ../../../assets/figure/ink.json
"""
import base64
import json
from pathlib import Path

import numpy as np
from PIL import Image

FIGURE = Path(__file__).resolve().parents[3] / 'assets' / 'figure'


def at(picture, uv):
    """The pixel under each point; v goes up in the mesh and down in a picture."""
    height, width = picture.shape[:2]
    x = np.clip((uv[:, 0] * width).astype(int), 0, width - 1)
    y = np.clip(((1 - uv[:, 1]) * height).astype(int), 0, height - 1)
    return picture[y, x]


def packed(values):
    return base64.b64encode(values.astype(np.uint8).tobytes()).decode()


body = json.loads((FIGURE / 'body.json').read_text())
uv = np.frombuffer(base64.b64decode(body['uvs']), dtype='<u2').reshape(-1, 2) / 65535
# A little blur: one dark pore under a point would make a dark patch.
skin = np.asarray(Image.open(FIGURE / 'skin.jpg').convert('L').reduce(4))
muscles = np.asarray(Image.open(FIGURE / 'muscles.png').convert('L'))

(FIGURE / 'ink.json').write_text(
    json.dumps({'tones': packed(at(skin, uv)), 'muscles': packed(at(muscles, uv))}) + '\n'
)
