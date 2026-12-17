"""Optional offline check for the GitHub kit. Run from a reviewed checkout."""
import hashlib
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
kit = root / 'kits/memora-protect-github.zip'
checker = (root / 'memora-protect/scripts/protect.mjs').read_bytes()
workflow = '.github/workflows/memora-protect.yml'
required = {workflow, '.memora/protect.mjs', '.memora/LICENSE', '.memora/NOTICE',
            'MEMORA-GITHUB.md', 'MEMORA-GITHUB.es.md'}
if not __debug__:
    raise SystemExit('Run with assertions enabled')
with ZipFile(kit) as package:
    assert len(package.infolist()) == len(required)
    assert set(package.namelist()) == required
    assert all(x.file_size < 65536 and x.external_attr >> 16 == 0o100644
               for x in package.infolist())
    assert package.testzip() is None
    assert package.read('.memora/protect.mjs') == checker
    assert hashlib.sha256(checker).hexdigest() in package.read(workflow).decode()
    for name in ('NOTICE', 'LICENSE'):
        assert package.read('.memora/' + name) == (root.parent / name).read_bytes()
for guide in ('README.md', 'README.es.md'):
    text = (root / guide).read_text()
    assert kit.name in text and hashlib.sha256(kit.read_bytes()).hexdigest() in text
print('PASS · GitHub kit, checker, license, notice and both download guides')
