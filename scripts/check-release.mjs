import fs from 'node:fs';

const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
const tag = process.env.RELEASE_TAG || '';
if (tag !== manifest.version) throw new Error('The release tag must match the bare manifest version.');
if (manifest.version_name?.includes('development')) throw new Error('Development builds cannot be published as releases.');
const changelog = fs.readFileSync('CHANGELOG.md', 'utf8');
if (!changelog.includes(`## [${manifest.version}] - `)) throw new Error('The version has no dated changelog entry.');
console.log(`Release metadata verified: ${manifest.version}`);
