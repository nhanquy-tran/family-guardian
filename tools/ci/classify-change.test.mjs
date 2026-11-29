import { describe, expect, it } from "vitest";
import { decide, kindOf } from "./classify-change.mjs";

const TS = "export function add(a: number, b: number): number {\n  return a + b;\n}\n";

describe("kindOf", () => {
  it("a comment-only or formatting-only change in dashboard or shared code is comments", () => {
    const commented = "// adds two numbers\nexport function add(a: number, b: number): number {\n  /* sum */ return a + b;\n}\n";
    const reformatted = "export function add(a: number,b: number): number { return a + b }";
    expect(kindOf("packages/shared/src/math.ts", TS, commented)).toBe("comments");
    expect(kindOf("apps/web/src/lib/math.ts", TS, reformatted)).toBe("comments");
    expect(kindOf("apps/web/src/components/x.tsx", "export const X = () => <p>hi</p>;", "/** label */\nexport const X = () => <p>hi</p>;")).toBe("comments");
  });

  it("a logic change, a new file or a deleted file is runtime", () => {
    expect(kindOf("packages/shared/src/math.ts", TS, TS.replace("a + b", "a - b"))).toBe("runtime");
    expect(kindOf("apps/web/src/lib/new.ts", null, TS)).toBe("runtime");
    expect(kindOf("apps/web/src/lib/old.ts", TS, null)).toBe("runtime");
    expect(kindOf("apps/web/src/lib/broken.ts", TS, "export function (")).toBe("runtime");
    expect(kindOf("apps/web/src/app/globals.css", "a{}", "a{color:red}")).toBe("runtime");
  });

  it("tests, docs, specs and other areas are sorted by path", () => {
    expect(kindOf("apps/web/src/lib/math.test.ts", TS, TS + "\n")).toBe("unit-test");
    expect(kindOf("supabase/tests/rls.test.ts", null, TS)).toBe("unit-test");
    expect(kindOf("e2e/tests/stages/3-week.spec.ts", TS, TS + "//")).toBe("e2e");
    expect(kindOf("docs/architecture.md", "a", "b")).toBe("docs");
    expect(kindOf("apps/web/CLAUDE.md", "a", "b")).toBe("docs");
    expect(kindOf("openspec/specs/x/spec.md", "a", "b")).toBe("spec");
    expect(kindOf("apps/extension/lib/limits.ts", TS, TS.replace("+", "-"))).toBe("extension");
    expect(kindOf("supabase/migrations/20261130000000_x.sql", null, "select 1;")).toBe("runtime");
    expect(kindOf("package-lock.json", "{}", "{ }")).toBe("runtime");
    expect(kindOf(".github/workflows/e2e.yml", "a", "b")).toBe("runtime");
    expect(kindOf("tools/ci/classify-change.mjs", "a", "b")).toBe("other");
    expect(kindOf(".claude/agents/x.md", "a", "b")).toBe("docs");
    expect(kindOf(".github/workflows/ci.yml", "a", "b")).toBe("other");
    expect(kindOf("eslint.config.mjs", "a", "b")).toBe("other");
    expect(kindOf("vitest.config.ts", "a", "b")).toBe("other");
  });

  it("unknown paths count as runtime (fail safe)", () => {
    expect(kindOf(".nvmrc", "22", "24")).toBe("runtime");
    expect(kindOf("turbo.json", "{}", "{ }")).toBe("runtime");
    expect(kindOf("scripts/build.sh", "a", "b")).toBe("runtime");
  });
});

describe("decide", () => {
  it("runs e2e only when runtime or e2e files changed", () => {
    expect(decide(["comments", "unit-test", "docs", "spec", "extension", "other"]).e2e).toBe(false);
    expect(decide(["comments", "runtime"]).e2e).toBe(true);
    expect(decide(["e2e"]).e2e).toBe(true);
    expect(decide([]).e2e).toBe(false);
  });

  it("names why", () => {
    expect(decide(["comments", "unit-test"]).reason).toMatch(/comments, unit-test/);
    expect(decide([]).reason).toMatch(/no change/);
  });
});
