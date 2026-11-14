from pathlib import Path
import json
import os
import subprocess
import sys
import tempfile
import zipfile
from package import archive_path, package_manifest

root = Path(__file__).resolve().parent.parent
manifest = package_manifest()
archive = archive_path(manifest)
with tempfile.TemporaryDirectory(prefix='syrin-next-package-') as temporary:
    target = Path(temporary).resolve()
    with zipfile.ZipFile(archive) as package:
        if json.loads(package.read('manifest.json')) != manifest:
            raise SystemExit('Archive manifest does not match the intended identity')
        for member in package.namelist():
            if not (target / member).resolve().is_relative_to(target):
                raise SystemExit('Unsafe path in package: ' + member)
        package.extractall(target)
    environment = dict(os.environ)
    environment['SYRIN_EXTENSION_PATH'] = str(target)
    command = ['node', str(root / 'node_modules' / '@playwright' / 'test' / 'cli.js'), 'test', *sys.argv[1:]]
    result = subprocess.run(command, cwd=root, env=environment, check=False)
    if result.returncode:
        raise SystemExit(result.returncode)
print('Packaged extension passed isolated Chromium checks.')
