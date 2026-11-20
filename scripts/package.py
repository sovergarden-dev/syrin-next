from pathlib import Path
import base64
import json
import zipfile

root = Path(__file__).resolve().parent.parent
def package_manifest():
    manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))
    if 'development' in manifest.get('version_name', ''):
        pem = (root / 'scripts/beta-public-key.pem').read_text(encoding='ascii')
        key = ''.join(line for line in pem.splitlines() if not line.startswith('-----'))
        base64.b64decode(key, validate=True)
        manifest['key'] = key
        manifest['version_name'] = f"{manifest['version']} (development beta)"
    return manifest


def archive_path(manifest):
    suffix = '-beta' if 'development' in manifest.get('version_name', '') else ''
    return root / 'dist' / f"SyrinNext_{manifest['version']}{suffix}.zip"


files = [
    'manifest.json', 'background.js', 'shared.js', 'ui.js', 'storage.js', 'content.js',
    'facebook.js', 'media.js', 'features.js', 'library.js', 'popup.html', 'popup.js', 'popup.css',
    'options.html', 'options.js', 'options.css', 'theme.css', 'hud.css', 'privacy.html', 'help.html',
    'README.md', 'PRIVACY.md', 'CHANGELOG.md', 'LICENSE', 'docs/index.md',
    'docs/biz/product.md', 'docs/arch/runtime.md', 'docs/plan/done/syrin-next.md',
    'docs/research/syrin-next-verification.md',
    'docs/plan/beta-verification.md', 'docs/research/offline-collection-sync.md',
    'docs/ref/beta-install.md',
    'docs/ref/beta-test.vi.md', 'docs/ref/beta-test.en.md', 'docs/ref/beta-feedback.md',
    '_locales/en/messages.json', '_locales/vi/messages.json',
]
files += [str(path.relative_to(root)).replace('\\', '/') for path in sorted((root / 'icons').glob('*.png'))]

def verify_archive(archive, manifest):
    with zipfile.ZipFile(archive) as package:
        if package.testzip() is not None:
            raise SystemExit('Archive integrity check failed')
        if sorted(package.namelist()) != sorted(files):
            raise SystemExit('Archive file list does not match the current build')
        if json.loads(package.read('manifest.json')) != manifest:
            raise SystemExit('Archive manifest does not match the intended identity')
        for name in files:
            if name != 'manifest.json' and package.read(name) != (root / name).read_bytes():
                raise SystemExit('Archive differs from the current source: ' + name)

def main():
    manifest = package_manifest()
    for name in files:
        if not (root / name).is_file():
            raise SystemExit('Missing package file: ' + name)
    archive = archive_path(manifest)
    archive.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED) as package:
        for name in files:
            if name == 'manifest.json':
                package.writestr(name, json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
            else:
                package.write(root / name, name)
    verify_archive(archive, manifest)
    print(f"Created {archive.name}: {len(files)} files, {archive.stat().st_size} bytes")


if __name__ == '__main__':
    main()
