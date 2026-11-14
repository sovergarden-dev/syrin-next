import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';

const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
const scripts = fs.readdirSync('.').filter(file => file.endsWith('.js'));
for (const file of scripts) parse(fs.readFileSync(file, 'utf8'), { ecmaVersion: 2023, sourceType: 'script' });
const referenced = [manifest.background.service_worker, manifest.action.default_popup, manifest.options_ui.page, ...Object.values(manifest.icons), ...manifest.content_scripts.flatMap(script => script.js), ...manifest.web_accessible_resources.flatMap(resource => resource.resources)];
for (const file of new Set(referenced)) if (!fs.existsSync(file)) throw new Error(`Manifest references missing file: ${file}`);
for (const file of fs.readdirSync('.').filter(file => file.endsWith('.html'))) {
  const source = fs.readFileSync(file, 'utf8');
  for (const match of source.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    const value = match[1];
    if (/^[a-z]+:/.test(value)) continue;
    if (!fs.existsSync(path.resolve(path.dirname(file), value.split('#')[0]))) throw new Error(`${file} references missing file: ${value}`);
  }
}
if (manifest.permissions.includes('tabs') || manifest.permissions.includes('downloads')) throw new Error('Unexpected always-on permission');
console.log(`Validated ${scripts.length} JavaScript files, manifest assets and local page links.`);
