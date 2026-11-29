import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// A server module may render a client component, but calling a plain function exported from a
// "use client" module throws at runtime in Next.js. Unit tests render outside that boundary, so the
// Categories page passed its tests and failed in production (#212). This guard checks the imports.
const src = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const isClient = (path: string) => /^\s*["']use client["']/.test(readFileSync(path, "utf8"));

function resolveImport(from: string, spec: string): string | null {
  if (!spec.startsWith(".")) return null;
  const base = resolve(dirname(from), spec);
  return [`${base}.tsx`, `${base}.ts`, join(base, "index.tsx"), join(base, "index.ts")].find(existsSync) ?? null;
}

export function boundaryViolations(): string[] {
  const out: string[] = [];
  for (const file of files(src).filter((f) => !isClient(f))) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/import\s+(?!type\b)\{([^}]*)\}\s+from\s+["']([^"']+)["']/g)) {
      const target = resolveImport(file, m[2] ?? "");
      if (!target || !isClient(target)) continue;
      const names = (m[1] ?? "")
        .split(",")
        .map((n) => n.trim())
        .filter((n) => n && !n.startsWith("type "))
        .map((n) => n.split(/\s+as\s+/)[0]?.trim() ?? "");
      for (const name of names) if (!/^[A-Z]/.test(name)) out.push(`${file.slice(src.length + 1)} imports ${name} from a client module`);
    }
  }
  return out;
}

describe("server and client boundary", () => {
  it("server modules import only components from client modules", () => {
    expect(boundaryViolations()).toEqual([]);
  });
});
