import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['audit', '--json'], {
  encoding: 'utf8', shell: process.platform === 'win32',
});
let report;
try { report = JSON.parse(result.stdout); }
catch {
  console.error(result.stderr || 'npm audit did not return a JSON report');
  process.exit(2);
}
mkdirSync('.checks', { recursive: true });
writeFileSync('.checks/npm-audit.json', JSON.stringify(report, null, 2));
const counts = report.metadata?.vulnerabilities;
if (!counts) {
  console.error(report.error?.summary || 'npm audit report is missing vulnerability metadata');
  process.exit(2);
}
console.log(`npm audit: ${counts.total} total (${counts.moderate} moderate, ${counts.high} high, ${counts.critical} critical).`);
if (counts.high || counts.critical) process.exit(1);
