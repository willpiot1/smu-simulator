"""Phone-sized copies of the textures (src/assets/lite/): phones have a hard memory limit per page."""
import glob, os
from PIL import Image
root = os.path.join(os.path.dirname(__file__), '..', 'src'); out = os.path.join(root, 'assets', 'lite'); os.makedirs(out, exist_ok=True)
for f in sorted(glob.glob(root + '/assets/pbr/*.webp') + glob.glob(root + '/assets/people/*.webp') + glob.glob(root + '/assets/mustang-logo.webp') + glob.glob(root + '/data/imagery/*.webp')):
    im = Image.open(f); n = os.path.basename(f); s = 4 if n.startswith('mustang') else 2
    if max(im.size) <= 512: s = 1
    im.resize((im.width // s, im.height // s), Image.LANCZOS).save(os.path.join(out, n), quality=84, method=6)
