#!/usr/bin/env python3
"""Pack the models and sky lighting into JavaScript files, which is what the game loads.

Some hosts do not serve .glb and .hdr files to public visitors. Run this from the
game folder after changing a file in assets/model or an .hdr in assets/sky:

    python3 tools/pack.py
"""
import base64
from pathlib import Path

root = Path(__file__).resolve().parent.parent / 'assets'
for src in sorted([*root.glob('model/*.glb'), *root.glob('sky/*.hdr')]):
    text = base64.b64encode(src.read_bytes()).decode()
    lines = ',\n'.join(f"'{text[i:i + 4000]}'" for i in range(0, len(text), 4000))
    out = root / 'packed' / (src.stem + '.js')
    out.write_text(f'// Made by tools/pack.py from {src.relative_to(root)}. Do not edit.\nexport default [\n{lines},\n].join(\'\');\n')
    print(out.relative_to(root), out.stat().st_size)
