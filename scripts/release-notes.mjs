import fs from 'node:fs';

const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
const changelog = fs.readFileSync('CHANGELOG.md', 'utf8').replace(/\r\n/g, '\n');
const escaped = manifest.version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const match = new RegExp(`^## \\[${escaped}\\] - \\d{4}-\\d{2}-\\d{2}$`, 'm').exec(changelog);
if (!match) throw new Error('Missing release notes');
const headingEnd = changelog.indexOf('\n', match.index);
const next = headingEnd < 0 ? -1 : changelog.indexOf('\n## [', headingEnd);
const notes = headingEnd < 0 ? '' : changelog.slice(headingEnd, next < 0 ? undefined : next).trim();
if (!notes) throw new Error('Release notes section is empty');
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/release-notes.md', notes + '\n');
