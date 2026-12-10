"""Save evidence screenshots from recorded frames (before encode.ts deletes them).

Usage: python3 record/stills.py <out_dir> <scene>:<marker>[+sec]:<name> ...
Writes <out_dir>/<name>.png at 1920 px wide.
"""
import json
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
for spec in sys.argv[2:]:
    scene, marker, name = spec.split(':')
    off = 0.0
    m = re.match(r'(.+?)([+-][\d.]+)$', marker)
    if m:
        marker, off = m.group(1), float(m.group(2))
    events = json.loads((ROOT / 'public/clips' / f'{scene}.json').read_text())['events']
    t = [e['t'] for e in events if e.get('name') == marker or e.get('label') == marker][0] + off
    frames = ROOT / 'raw/frames' / scene
    acc, pick = 0.0, None
    cur = None
    for line in (frames / 'list.ffconcat').read_text().splitlines():
        fm = re.match(r"file '(.+)'", line)
        if fm:
            cur = fm.group(1)
        dm = re.match(r'duration ([\d.]+)', line)
        if dm and cur:
            if acc <= t:
                pick = cur
            acc += float(dm.group(1))
    im = Image.open(frames / pick)
    im.thumbnail((1920, 1080))
    im.save(out / f'{name}.png', optimize=True)
    print(f'{name}.png <- {scene} @ {t:.1f}s')
