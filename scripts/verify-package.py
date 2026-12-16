from pathlib import Path
import os
import subprocess
import sys
import tempfile
import zipfile
from package import archive_path, package_manifest, verify_archive

root = Path(__file__).resolve().parent.parent
internal_doc_prefixes = ('docs/plan/', 'docs/research/', 'docs/arch/', 'docs/biz/')
manifest = package_manifest()
archive = archive_path(manifest)
verify_archive(archive, manifest)
with tempfile.TemporaryDirectory(prefix='syrin-next-package-') as temporary:
    target = Path(temporary).resolve()
    with zipfile.ZipFile(archive) as package:
        for member in package.namelist():
            if member.startswith(internal_doc_prefixes):
                raise SystemExit('Internal documentation must not be shipped in extension package: ' + member)
            if not (target / member).resolve().is_relative_to(target):
                raise SystemExit('Unsafe path in package: ' + member)
        package.extractall(target)
    environment = dict(os.environ)
    environment['SYRIN_EXTENSION_PATH'] = str(target)
    environment.setdefault('PLAYWRIGHT_DISABLE_SERVICE_WORKER_NETWORK', '1')
    command = ['node', str(root / 'node_modules' / '@playwright' / 'test' / 'cli.js'), 'test', *sys.argv[1:]]
    result = subprocess.run(command, cwd=root, env=environment, check=False)
    if result.returncode:
        raise SystemExit(result.returncode)
print('Packaged extension passed isolated Chromium checks.')
