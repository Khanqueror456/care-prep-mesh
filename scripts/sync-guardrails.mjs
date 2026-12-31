import { cpSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const srcDir = resolve('packages/action-guardrails/src');
const sites = ['lab', 'pharmacy', 'clinic'];

for (const site of sites) {
  const destDir = resolve(`sites/${site}/lib/action-guardrails`);
  mkdirSync(destDir, { recursive: true });
  cpSync(srcDir, destDir, { recursive: true });
  console.log(`Synced action-guardrails -> sites/${site}/lib/action-guardrails`);
}