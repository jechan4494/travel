import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const paths = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\0').filter(Boolean);
const rules = [
  ['Google API key', /AIza[0-9A-Za-z_-]{30,}/],
  ['Claude API key', /sk-ant-[0-9A-Za-z_-]{20,}/],
  ['Supabase secret/service role key', /(?:sb_secret_[A-Za-z0-9_-]{20,}|service_role\s*[:=]\s*["']?eyJ[A-Za-z0-9._-]{30,})/i],
  ['Private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['AWS access key', /AKIA[0-9A-Z]{16}/],
];
const hits = [];
for (const path of paths) {
  if (/^(?:package-lock\.json|.*\.(?:png|jpe?g|gif|webp|ico|pdf|zip))$/i.test(path)) continue;
  let content;
  try { content = readFileSync(path, 'utf8'); } catch { continue; }
  for (const [label, pattern] of rules) {
    if (pattern.test(content)) hits.push(`${path}: possible ${label}`);
  }
}
if (hits.length) {
  console.error(hits.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Scanned ${paths.length} repository files; no known secret patterns found.`);
}
