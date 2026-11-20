from pathlib import Path
import hashlib
import base64
import zipfile
from package import archive_path, package_manifest, verify_archive


root = Path(__file__).resolve().parent.parent
manifest = package_manifest()
extension = archive_path(manifest)
verify_archive(extension, manifest)
files = {
    extension.name: extension,
    'README.vi.md': root / 'docs/ref/beta-test.vi.md',
    'README.en.md': root / 'docs/ref/beta-test.en.md',
    'feedback.md': root / 'docs/ref/beta-feedback.md',
}
output = root / 'dist' / f"SyrinNext_{manifest['version']}-test-kit.zip"
contents = {name: source.read_bytes() for name, source in files.items()}
digest = hashlib.sha256(contents[extension.name]).hexdigest()
key_hash = hashlib.sha256(base64.b64decode(manifest['key'])).hexdigest()[:32]
identity = ''.join(chr(ord('a') + int(char, 16)) for char in key_hash)
contents['BUILD.txt'] = f"Build code / Ma goi: {digest[:12]}\nVersion: {manifest['version_name']}\nExtension ID: {identity}\nExtension SHA256: {digest}\n".encode('utf-8')
with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
    for name, content in contents.items():
        archive.writestr(name, content)
    checksums = ''.join(f'{hashlib.sha256(content).hexdigest()}  {name}\n' for name, content in contents.items())
    archive.writestr('SHA256SUMS.txt', checksums)
with zipfile.ZipFile(output) as archive:
    assert archive.testzip() is None
    assert archive.read(extension.name) == extension.read_bytes()
print(f'{output.name}: {output.stat().st_size} bytes; extension SHA256 {digest}')
