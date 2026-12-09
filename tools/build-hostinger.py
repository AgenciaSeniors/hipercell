"""Build the static hosting ZIP without SQL, tests or development dependencies."""
from pathlib import Path
import argparse
import hashlib
import json
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--output', type=Path, default=ROOT / 'dist/Hipercell-para-Hostinger.zip')
args = parser.parse_args()
paths = [p for p in ROOT.iterdir() if p.is_file() and p.suffix in ('.html', '.js', '.css')]
paths += [p for folder in ('assets', 'vendor') for p in (ROOT / folder).rglob('*') if p.is_file()]
files = {p.relative_to(ROOT).as_posix(): p.read_bytes() for p in paths}
sha256 = lambda data: hashlib.sha256(data).hexdigest()
mapping = {name: str(Path(name).with_name(Path(name).stem + '.' + sha256(data)[:12] + Path(name).suffix)).replace('\\', '/')
           for name, data in files.items() if name.endswith(('.js', '.css'))}
for name, data in list(files.items()):
    if name.endswith('.html'):
        def replace(match):
            return match.group(1) + mapping.get(match.group(2), match.group(2)) + match.group(3)
        files[name] = re.sub(r'((?:src|href)=")([^"?#]+)(")', replace, data.decode('utf-8')).encode('utf-8')
files = {mapping.get(name, name): data for name, data in files.items()}
files['.htaccess'] = b'''# Hipercell: renovar el HTML, conservar los recursos con huella.
<IfModule mod_headers.c>
  <FilesMatch "^(index|admin|fotos)\\.html$">
    Header set Cache-Control "no-store"
  </FilesMatch>
</IfModule>
'''
for name, data in files.items():
    if not name.endswith('.html'):
        continue
    for target in re.findall(r'(?:src|href)="([^"?#]+)', data.decode('utf-8')):
        if not re.match(r'^[a-z]+:|^//|^#', target) and target not in files:
            raise ValueError(f'{name}: recurso ausente: {target}')
args.output.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(args.output, 'w', zipfile.ZIP_DEFLATED) as archive:
    for name, data in sorted(files.items()):
        archive.writestr(name, data)
with zipfile.ZipFile(args.output) as archive:
    if archive.testzip() is not None:
        raise ValueError('El ZIP no pasó su comprobación de integridad')
print(json.dumps({'zip': str(args.output), 'archivos': len(files), 'sha256': sha256(args.output.read_bytes())}))
