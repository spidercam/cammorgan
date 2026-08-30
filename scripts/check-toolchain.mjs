import { readFileSync } from 'node:fs';

const mise = readFileSync('mise.toml', 'utf8');
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

const nodeMatch = mise.match(/^node\s*=\s*"([^"]+)"/m);
const pnpmMatch = mise.match(/^pnpm\s*=\s*"([^"]+)"/m);

if (!nodeMatch || !pnpmMatch) {
  console.error('check-toolchain: could not parse node/pnpm from mise.toml');
  process.exit(1);
}

const [pmName, pmVersion] = pkg.packageManager.split('@');
if (pmName !== 'pnpm' || !pmVersion) {
  console.error('check-toolchain: package.json packageManager must be pnpm@<version>');
  process.exit(1);
}

if (pnpmMatch[1] !== pmVersion) {
  console.error(
    `check-toolchain: pnpm version mismatch — mise.toml has "${pnpmMatch[1]}", package.json has "${pmVersion}"`,
  );
  process.exit(1);
}

const engineSpec = pkg.engines?.node;
const engineMin = engineSpec?.match(/>=\s*(\d+\.\d+\.\d+)/)?.[1];
if (!engineMin) {
  console.error('check-toolchain: package.json engines.node must use a >=x.y.z constraint');
  process.exit(1);
}

const miseNodeParts = nodeMatch[1].split('.');
while (miseNodeParts.length < 3) {
  miseNodeParts.push('0');
}
const miseNodeMin = miseNodeParts.slice(0, 3).join('.');

if (!gteVersion(miseNodeMin, engineMin)) {
  console.error(
    `check-toolchain: mise node "${nodeMatch[1]}" does not satisfy engines.node "${engineSpec}"`,
  );
  process.exit(1);
}

console.log(`check-toolchain: ok (node ${nodeMatch[1]}, pnpm ${pmVersion})`);

function gteVersion(left, right) {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);

  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }

  return true;
}
