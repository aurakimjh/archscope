#!/usr/bin/env node
// Documentation-only renderer. Mermaid CLI stays outside product dependencies.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = process.env.MERMAID_CLI || "mmdc";
const version = execFileSync(cli, ["--version"], { encoding: "utf8" }).trim();
if (version !== "11.12.0") throw new Error(`Expected Mermaid CLI 11.12.0, received ${version}`);
const check = process.argv.includes("--check");
const expected = ["01-overview", "02-components", "03-analysis-flow", "04-case-lifecycle", "05-data-boundaries", "06-distribution"];
const temporary = mkdtempSync(path.join(tmpdir(), "archscope-architecture-"));
const outputs = [];
try {
  for (const lang of ["en", "ko"]) {
    const source = readFileSync(path.join(root, "docs", lang, "ARCHITECTURE.md"), "utf8");
    const diagrams = [...source.matchAll(/<!-- architecture-diagram: ([\w-]+) -->\s*```mermaid\n([\s\S]*?)\n```/g)];
    if (diagrams.map(match => match[1]).join() !== expected.join()) throw new Error(`Unexpected diagram inventory: ${lang}`);
    for (const [, id, diagram] of diagrams) {
      const base = path.join(temporary, `${lang}-${id}`);
      writeFileSync(`${base}.mmd`, diagram + "\n");
      writeFileSync(`${base}.json`, JSON.stringify({
        theme: "base",
        securityLevel: "strict",
        htmlLabels: false,
        deterministicIds: true,
        deterministicIDSeed: `${lang}-${id}`,
        fontFamily: "Apple SD Gothic Neo, Malgun Gothic, Noto Sans CJK KR, Arial, sans-serif",
        themeVariables: {
          fontSize: "18px", primaryColor: "#eaf2fc", primaryTextColor: "#172b4d",
          primaryBorderColor: "#50739b", lineColor: "#455e7e",
          secondaryColor: "#edf7f2", tertiaryColor: "#f7f9fc",
          clusterBkg: "#f7f9fc", clusterBorder: "#a5b5c9",
        },
        flowchart: { htmlLabels: false, curve: "linear", nodeSpacing: 28, rankSpacing: 42 },
        sequence: { actorFontSize: 18, messageFontSize: 17, noteFontSize: 16, wrap: true },
      }));
      const args = ["-i", `${base}.mmd`, "-o", `${base}.svg`, "-c", `${base}.json`, "-b", "white", "-w", "1800"];
      if (process.env.MERMAID_PUPPETEER_CONFIG) args.push("-p", process.env.MERMAID_PUPPETEER_CONFIG);
      try {
        execFileSync(cli, args, { stdio: "pipe", encoding: "utf8", timeout: 60_000 });
      } catch (error) {
        throw new Error(`Cannot render ${lang}/${id}: ${error.stderr || error.message}`);
      }
      const svg = readFileSync(`${base}.svg`, "utf8");
      if (!svg.includes("<svg") || svg.includes("<foreignObject")) throw new Error(`Nonportable SVG: ${lang}/${id}`);
      const digest = createHash("sha256").update(diagram + "\n").digest("hex");
      writeFileSync(`${base}.svg`, `<!-- Mermaid source SHA-256: ${digest} -->\n${svg}\n`);
      outputs.push({ input: `${base}.svg`, target: path.join(root, "docs", lang, "diagrams", "architecture", `${id}.svg`) });
    }
  }
  // Publish only after every source diagram has rendered successfully.
  for (const { input, target } of outputs) {
    if (check) {
      if (!readFileSync(input).equals(readFileSync(target))) throw new Error(`Stale diagram: ${target}`);
    } else {
      mkdirSync(path.dirname(target), { recursive: true });
      copyFileSync(input, target);
    }
  }
  console.log(`${check ? "Verified" : "Rendered"} ${outputs.length} architecture SVG diagrams`);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
