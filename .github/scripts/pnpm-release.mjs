// Source: spidercam/dotfiles .github/scripts/pnpm-release.mjs
// Sync local copies with scripts/sync-pnpm-release.py in dotfiles.
import { pathToFileURL } from "node:url";

export function selectPnpm12({ versions, time }, now = Date.now()) {
  const cutoff = now - 24 * 60 * 60 * 1000;
  const eligible = Object.keys(versions).filter(
    (v) =>
      /^12\.\d+\.\d+$/.test(v) &&
      !versions[v].deprecated &&
      Date.parse(time[v]) <= cutoff,
  );
  return (
    eligible
      .sort((a, b) => {
        const [, minorA, patchA] = a.split(".").map(Number);
        const [, minorB, patchB] = b.split(".").map(Number);
        return minorA - minorB || patchA - patchB;
      })
      .at(-1) ?? null
  );
}

export async function release() {
  const response = await fetch("https://registry.npmjs.org/pnpm", {
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error("npm registry HTTP " + response.status);
  const data = await response.json();
  const version = selectPnpm12(data);
  if (!version) throw new Error("No eligible stable pnpm 12 release");
  return { version, published: data.time[version] };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const result = await release();
  console.log(
    process.argv.includes("--json") ? JSON.stringify(result) : result.version,
  );
}
