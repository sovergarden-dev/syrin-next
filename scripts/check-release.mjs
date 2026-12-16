import fs from 'node:fs';

const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
const tag = process.env.RELEASE_TAG || '';
if (tag !== manifest.version) throw new Error('The release tag must match the bare manifest version.');
if (manifest.version_name?.includes('development')) throw new Error('Development builds cannot be published as releases.');
const changelog = fs.readFileSync('CHANGELOG.md', 'utf8').replace(/\r\n/g, '\n');
const escaped = manifest.version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const match = new RegExp(`^## \\[${escaped}\\] - \\d{4}-\\d{2}-\\d{2}$`, 'm').exec(changelog);
if (!match) throw new Error('The version has no dated changelog entry.');
const headingEnd = changelog.indexOf('\n', match.index);
const next = headingEnd < 0 ? -1 : changelog.indexOf('\n## [', headingEnd);
const body = headingEnd < 0 ? '' : changelog.slice(headingEnd, next < 0 ? undefined : next).trim();
if (!body) throw new Error('The changelog entry for this version is empty.');
console.log(`Release metadata verified: ${manifest.version}`);
