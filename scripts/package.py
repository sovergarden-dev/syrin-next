from pathlib import Path
import base64
import json
import zipfile

root = Path(__file__).resolve().parent.parent
FIXED_TIME = (1980, 1, 1, 0, 0, 0)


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


def file_bytes(name):
    raw = (root / name).read_bytes()
    return raw if name.endswith(('.png', '.zip')) else raw.replace(b'\r\n', b'\n')


def write_entry(archive, name, data):
    info = zipfile.ZipInfo(name, date_time=FIXED_TIME)
    info.compress_type = zipfile.ZIP_DEFLATED
    info.create_system = 3
    info.external_attr = 0o644 << 16
    archive.writestr(info, data)


files = [
    'manifest.json', 'background.js', 'shared.js', 'ui.js', 'storage.js', 'content.js',
    'facebook.js', 'media.js', 'features.js', 'library.js', 'popup.html', 'popup.js', 'popup.css',
    'options.html', 'options.js', 'options.css', 'theme.css', 'hud.css', 'privacy.html', 'help.html',
    'README.md', 'README.vi.md', 'PRIVACY.md', 'LICENSE',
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
            if name != 'manifest.json' and package.read(name) != file_bytes(name):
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
                write_entry(package, name, (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode('utf-8'))
            else:
                write_entry(package, name, file_bytes(name))
    verify_archive(archive, manifest)
    print(f"Created {archive.name}: {len(files)} files, {archive.stat().st_size} bytes")


if __name__ == '__main__':
    main()
