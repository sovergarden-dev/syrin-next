import fs from 'node:fs';

const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
const changelog = fs.readFileSync('CHANGELOG.md', 'utf8');
const start = changelog.indexOf(`## [${manifest.version}] - `);
if (start < 0) throw new Error('Missing release notes');
const headingEnd = changelog.indexOf('\n', start);
const next = changelog.indexOf('\n## [', headingEnd);
const notes = changelog.slice(headingEnd, next < 0 ? undefined : next).trim();
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/release-notes.md', notes + '\n');
