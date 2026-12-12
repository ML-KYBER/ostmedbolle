import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent.parent
src = Path(sys.argv[1])
out = ROOT / 'site' / 'assets'
for f in sorted(src.glob('bolle-*.png')):
    im = Image.open(f).convert('RGBA').resize((400, 284), Image.LANCZOS)
    dst = out / (f.stem + '.webp')
    im.save(dst, 'WEBP', quality=86, method=6, alpha_quality=90)
    print(dst.name, dst.stat().st_size, 'bytes')
