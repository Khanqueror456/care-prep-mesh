import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [labRaw, pharmacyRaw, clinicRaw] = process.argv.slice(2);
if (!labRaw || !pharmacyRaw || !clinicRaw) {
  console.error('Usage: node scripts/set-live-urls.mjs <lab-url> <pharmacy-url> <clinic-url>');
  process.exit(1);
}

const stripSlash = (u) => u.trim().replace(/\/+$/, '');
const replacements = [
  ['http://127.0.0.1:8081', stripSlash(labRaw)],
  ['http://localhost:8082', stripSlash(pharmacyRaw)],
  ['http://[::1]:8083', stripSlash(clinicRaw)]
];

for (const [, target] of replacements) {
  if (!target.startsWith('https://')) {
    console.error(`Expected https:// URL, got: ${target}`);
    process.exit(1);
  }
}

const files = [
  'sites/lab/agent-manifest.json',
  'sites/lab/clearprep_lab.hocon',
  'sites/lab/site-actions.js',
  'sites/lab/index.html',
  'sites/pharmacy/agent-manifest.json',
  'sites/pharmacy/medmatch_pharmacy.hocon',
  'sites/pharmacy/site-actions.js',
  'sites/pharmacy/bridge/bridge-actions.js',
  'sites/pharmacy/index.html',
  'sites/clinic/site-actions.js',
  'sites/clinic/bridge/bridge-actions.js',
  'sites/clinic/index.html'
];

for (const relPath of files) {
  const fullPath = resolve(relPath);
  let text = readFileSync(fullPath, 'utf8');
  let changed = false;
  for (const [from, to] of replacements) {
    if (text.includes(from)) {
      text = text.replaceAll(from, to);
      changed = true;
    }
  }
  if (changed) {
    writeFileSync(fullPath, text, 'utf8');
    console.log(`Updated ${relPath}`);
  }
}