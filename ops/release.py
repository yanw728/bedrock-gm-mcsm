"""Package only generic artifacts after npm test and npm run build."""
import hashlib,json,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
dist=root/'dist'
version=json.loads((root/'package.json').read_text())['version']
with zipfile.ZipFile(dist/'bedrock-gm.zip') as z:
    if b'__INSTANCE__' not in z.read('web/players.js'):raise ValueError('Site-specific package')
    for line in z.read('SHA256SUMS').decode().splitlines():
        checksum,name=line.split('  ',1)
        if hashlib.sha256(z.read(name)).hexdigest()!=checksum:raise ValueError(name)
demo=dist/'bedrock-gm-demo.zip'
with zipfile.ZipFile(demo,'w',zipfile.ZIP_DEFLATED) as z:
    for f in ['demo.html','GM演示.html']:z.write(dist/f,f)
artifacts=[dist/'bedrock-gm.zip',demo]
(dist/'SHA256SUMS').write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in artifacts))
print('v'+version,*(p.name for p in artifacts))
