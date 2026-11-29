#!/usr/bin/env node
// Decides whether a push needs the end-to-end suite, from what changed since the last commit e2e passed on.
// A change that only touches comments or formatting compiles to the same code (esbuild strips both), so the
// dashboard behaves exactly as on the tested commit. Unknown or unparseable changes count as runtime (fail safe).
//   node tools/ci/classify-change.mjs <base-sha>   writes e2e=true|false and reason to $GITHUB_OUTPUT
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { transformSync } from "esbuild";

const CODE = /\.(ts|tsx|js|mjs|cjs|jsx)$/;
const LOADER = { ts: "ts", tsx: "tsx", js: "js", mjs: "js", cjs: "js", jsx: "jsx" };
const RUNTIME_CONFIG = /^(package\.json|package-lock\.json|tsconfig[^/]*\.json|\.github\/workflows\/e2e\.yml|\.github\/actions\/)/;
// Paths known not to affect the dashboard run; anything else unknown counts as runtime (fail safe).
const NOT_RUNTIME = /^(tools\/|\.claude\/|\.factory\/|\.github\/|eslint\.config\.[cm]?js$|vitest\.config\.ts$|\.gitignore$|\.gitattributes$|LICENSE$)/;

function stripped(path, code) {
  const ext = path.slice(path.lastIndexOf(".") + 1);
  return transformSync(code, { loader: LOADER[ext], minifyWhitespace: true, legalComments: "none" }).code;
}

/** One file's kind: docs, spec, unit-test, e2e, extension, comments, runtime or other. */
export function kindOf(path, before, after) {
  if (path.startsWith("openspec/")) return "spec";
  if (path.endsWith(".md") || path.startsWith("docs/")) return "docs";
  if (path.startsWith("e2e/")) return "e2e";
  if (/\.test\.(ts|tsx|mjs)$/.test(path)) return "unit-test";
  if (path.startsWith("apps/extension/")) return "extension";
  if (RUNTIME_CONFIG.test(path) || path.startsWith("supabase/")) return "runtime";
  if (path.startsWith("apps/web/") || path.startsWith("packages/shared/")) {
    if (before === null || after === null || !CODE.test(path)) return "runtime";
    try {
      return stripped(path, before) === stripped(path, after) ? "comments" : "runtime";
    } catch {
      return "runtime";
    }
  }
  return NOT_RUNTIME.test(path) ? "other" : "runtime";
}

export function decide(kinds) {
  const set = [...new Set(kinds)].sort();
  if (set.length === 0) return { e2e: false, reason: "no change since the last passing e2e" };
  const e2e = set.includes("runtime") || set.includes("e2e");
  return { e2e, reason: `${e2e ? "runs" : "skips"} e2e: changed ${set.join(", ")}` };
}

function main(base) {
  const git = (...args) =>
    execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  const show = (ref, path) => {
    try {
      return git("show", `${ref}:${path}`);
    } catch {
      return null;
    }
  };
  const paths = git("diff", "--name-only", base, "HEAD").split("\n").filter(Boolean);
  const kinds = paths.map((path) => kindOf(path, show(base, path), existsSync(path) ? readFileSync(path, "utf8") : null));
  const { e2e, reason } = decide(kinds);
  console.log(`${reason} (${paths.length} files since ${base.slice(0, 7)})`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `e2e=${e2e}\nreason=${reason}\n`);
}

if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("tools/ci/classify-change.mjs")) {
  const base = process.argv[2];
  if (!base) {
    console.error("usage: classify-change.mjs <base-sha>");
    process.exit(2);
  }
  main(base);
}
