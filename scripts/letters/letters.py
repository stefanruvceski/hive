"""The outlines of some letters, for what Hive draws itself: big words on an e-reader, the base of a figurine.

    pip install fonttools skia-pathops
    python letters.py Inter_800ExtraBold.ttf  ->  ../../assets/letters/letters.json

The font is Inter (SIL Open Font License, assets/letters/OFL.txt). Curves become short straight lines, in
thousandths of the letter's height, y up; outer lines run counterclockwise and holes clockwise.
"""
import json
import sys
from pathlib import Path

from fontTools.pens.recordingPen import RecordingPen
from fontTools.ttLib import TTFont
from pathops import Path as Outline, simplify

LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZČĆŠŽĐ0123456789.,:;!?-–·×/+&%\'"()'
# A line may be this far from its curve: a hundredth of a stroke.
CLOSE = 2


def flattened(path):
    """Loops of points; quadratic curves are cut until the cut is close enough."""
    pen = RecordingPen()
    path.draw(pen)
    loops, here = [], None
    for step, points in pen.value:
        if step == 'moveTo':
            loops.append([points[0]])
        elif step == 'lineTo':
            loops[-1].append(points[0])
        elif step == 'qCurveTo':
            controls, end = list(points[:-1]), points[-1]
            for i, control in enumerate(controls):
                last = i == len(controls) - 1
                to = end if last else tuple((a + b) / 2 for a, b in zip(control, controls[i + 1]))
                off = max(abs(here[k] - 2 * control[k] + to[k]) for k in (0, 1)) / 4
                count = max(1, round((off / CLOSE) ** 0.5 + 0.5))
                for n in range(1, count + 1):
                    t = n / count
                    loops[-1].append(tuple((1 - t) ** 2 * here[k] + 2 * t * (1 - t) * control[k] + t * t * to[k] for k in (0, 1)))
                here = to
        here = points[-1] if points and step != 'closePath' else here
    return loops


font = TTFont(sys.argv[1])
glyphs, names = font.getGlyphSet(), font.getBestCmap()
# The height of a capital, without what is above it.
height = font['OS/2'].sCapHeight
out = {}
for letter in LETTERS:
    path = Outline()
    glyphs[names[ord(letter)]].draw(path.getPen(glyphSet=glyphs))
    path = simplify(path, fix_winding=True, keep_starting_points=False, clockwise=False)
    loops = []
    for loop in flattened(path):
        points = [[round(x * 1000 / height), round(y * 1000 / height)] for x, y in loop]
        points = [p for i, p in enumerate(points) if p != points[i - 1]]
        loops.append([value for point in points for value in point])
    out[letter] = {'width': round(glyphs[names[ord(letter)]].width * 1000 / height), 'loops': loops}
out[' '] = {'width': round(glyphs['space'].width * 1000 / height), 'loops': []}
target = Path(__file__).resolve().parents[2] / 'assets' / 'letters' / 'letters.json'
target.write_text('{\n' + ',\n'.join(f'{json.dumps(k, ensure_ascii=False)}:{json.dumps(v, separators=(",", ":"))}' for k, v in out.items()) + '\n}\n')
