// Source: spidercam/dotfiles .github/scripts/site-check.mjs
import AxeBuilder from "@axe-core/playwright";
import { appendFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";

const config = JSON.parse(readFileSync(".github/site-budget.json"));
const { chromium } = await import(config.driver || "playwright");
const root = resolve(config.output || "dist");
const origin = "https://site.test";
const errors = [];
const rows = [
  "### Production build checks",
  "",
  "| Page | Metric | Actual | Limit |",
  "|---|---|---:|---:|",
];
function record(label, metric, value, limit) {
  console.log(label, metric, value, "/", limit);
  rows.push(`| ${label} | ${metric} | ${value} | ${limit} |`);
  if (!Number.isFinite(limit) || value > limit)
    errors.push(`${label} ${metric}: ${value} exceeds ${limit}`);
}

let bytes = 0;
for (const entry of readdirSync(root, {
  recursive: true,
  withFileTypes: true,
})) {
  if (entry.isFile() && !entry.parentPath.split(sep).includes(".git"))
    bytes += statSync(resolve(entry.parentPath, entry.name)).size;
}
if (process.env.SITE_BUILD_SECONDS)
  record(
    "build",
    "seconds",
    Number(process.env.SITE_BUILD_SECONDS),
    config.buildSeconds,
  );
record("export", "KiB", Math.ceil(bytes / 1024), config.exportKiB);

async function check(path, width, limits, browser) {
  const label = path + "@" + width;
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    serviceWorkers: "block",
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", (error) => errors.push(label + " " + error.message));
    const resources = new Map();
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const file = resolve(
        root,
        "." + decodeURIComponent(url.pathname),
        url.pathname.endsWith("/") ? "index.html" : "",
      );
      if (!file.startsWith(root + sep)) return route.abort();
      try {
        const body = readFileSync(file);
        resources.set(file, { type: route.request().resourceType(), body });
      } catch {
        errors.push(label + " missing " + url.pathname);
        return route.fulfill({ status: 404 });
      }
      return route.fulfill({ path: file });
    });
    const start = performance.now();
    await page.goto(origin + path);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(
      () =>
        document.body.innerText.trim() ||
        document.querySelector("h1 img")?.naturalWidth,
    );
    const loadMs = Math.ceil(performance.now() - start);
    await page.waitForLoadState("networkidle");
    const totals = {
      jsKiB: 0,
      cssKiB: 0,
      imageKiB: 0,
      fontKiB: 0,
      totalKiB: 0,
    };
    for (const [file, { type, body }] of resources) {
      const size = /\.(js|mjs|css|html|json|svg|txt)$/.test(file)
        ? gzipSync(body).length
        : body.length;
      totals.totalKiB += size;
      if (type === "script") totals.jsKiB += size;
      if (type === "stylesheet") totals.cssKiB += size;
      if (type === "image") totals.imageKiB = Math.max(totals.imageKiB, size);
      if (type === "font") totals.fontKiB = Math.max(totals.fontKiB, size);
    }
    for (const [key, size] of Object.entries(totals))
      record(label, key, Math.ceil(size / 1024), limits[key]);
    record(label, "loadMs", loadMs, config.loadMs);
    if (
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      )
    )
      errors.push(label + " horizontal overflow");
    if (
      await page.evaluate(() =>
        Array.from(document.images).some(
          (img) => img.loading !== "lazy" && !img.naturalWidth,
        ),
      )
    )
      errors.push(label + " broken image");
    if (
      await page
        .locator(
          "a[href]:visible, button:visible:enabled, input:visible:enabled",
        )
        .count()
    ) {
      await page.keyboard.press("Tab");
      if (!(await page.locator(":focus-visible").count()))
        errors.push(label + " Tab did not reach a focus-visible element");
    }
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    record(label, "axe violations", violations.length, 0);
    for (const v of violations)
      errors.push(
        label +
          " " +
          v.id +
          " " +
          v.nodes
            .slice(0, 3)
            .map((n) => n.target + ": " + n.failureSummary)
            .join("; "),
      );
    if (path === "/" && config.search && width === 1440) {
      const { open, input, query, result } = config.search;
      if (open) await page.locator(open).click();
      const before = performance.now();
      await page.locator(input).fill(query);
      await page.locator(result).first().waitFor();
      record(
        label,
        "searchMs",
        Math.ceil(performance.now() - before),
        config.search.limitMs,
      );
    }
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({ channel: config.channel });
try {
  for (const [path, limits] of Object.entries(config.routes))
    for (const width of [390, 1440]) await check(path, width, limits, browser);
} finally {
  await browser.close();
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, rows.join("\n") + "\n");
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
}
