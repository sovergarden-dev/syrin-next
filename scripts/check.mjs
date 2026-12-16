import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';

const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
const scripts = fs.readdirSync('.').filter(file => file.endsWith('.js'));
for (const file of scripts) parse(fs.readFileSync(file, 'utf8'), { ecmaVersion: 2023, sourceType: 'script' });
const moduleScripts = fs.existsSync('scripts') ? fs.readdirSync('scripts').filter(file => file.endsWith('.mjs')).map(file => path.join('scripts', file)) : [];
for (const file of moduleScripts) parse(fs.readFileSync(file, 'utf8'), { ecmaVersion: 2023, sourceType: 'module' });

const referenced = [
  manifest.background.service_worker,
  manifest.action.default_popup,
  manifest.options_ui.page,
  ...Object.values(manifest.icons || {}),
  ...Object.values(manifest.action?.default_icon || {}),
  ...manifest.content_scripts.flatMap(script => script.js),
  ...manifest.web_accessible_resources.flatMap(resource => resource.resources)
];
for (const file of new Set(referenced)) if (!fs.existsSync(file)) throw new Error(`Manifest references missing file: ${file}`);

const manifestMessages = [...JSON.stringify(manifest).matchAll(/__MSG_([A-Za-z0-9_@]+)__/g)].map(match => match[1]);
for (const locale of ['en', 'vi']) {
  const localePath = path.join('_locales', locale, 'messages.json');
  if (!fs.existsSync(localePath)) throw new Error(`Missing locale file: ${localePath}`);
  const messages = JSON.parse(fs.readFileSync(localePath, 'utf8'));
  for (const key of new Set(manifestMessages)) {
    if (typeof messages[key]?.message !== 'string' || !messages[key].message.trim()) throw new Error(`${localePath} missing message: ${key}`);
  }
}

for (const file of fs.readdirSync('.').filter(file => file.endsWith('.html'))) {
  const source = fs.readFileSync(file, 'utf8');
  for (const match of source.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const value = match[1];
    if (value.startsWith('#') || /^[a-z]+:/i.test(value)) continue;
    const target = value.split('#')[0];
    if (target && !fs.existsSync(path.resolve(path.dirname(file), target))) throw new Error(`${file} references missing file: ${value}`);
  }
}

const uiSource = fs.readFileSync('ui.js', 'utf8');
const labelsMatch = uiSource.match(/const labels = \{([\s\S]*?)\n  \};/);
if (!labelsMatch) throw new Error('Could not locate labels table in ui.js');
const uiKeys = new Set([...labelsMatch[1].matchAll(/(?:'([^']+)'|([A-Za-z0-9_]+)):\s*\[/g)].map(match => match[1] || match[2]));
for (const file of ['popup.html', 'options.html', 'features.js']) {
  const source = fs.readFileSync(file, 'utf8');
  for (const match of source.matchAll(/data-i18n(?:-[a-z]+)?="([^"]+)"/g)) {
    if (!uiKeys.has(match[1])) throw new Error(`${file} references unknown ui.js i18n key: ${match[1]}`);
  }
}

if (manifest.permissions.includes('tabs') || manifest.permissions.includes('downloads')) throw new Error('Unexpected always-on permission');
console.log(`Validated ${scripts.length} runtime scripts, ${moduleScripts.length} tooling modules, locales, i18n keys, manifest assets and local page links.`);
