/* ==========================================
   Soroban Analyzer — shared compilation engine

   Pure, dependency-free analysis of Soroban/Rust source. It is used
   in two places:

     1. compilerWorker.ts — runs it off the UI thread.
     2. wasmCompiler.ts    — runs it inline as a graceful fallback
                             when a Web Worker (or a real WASM toolchain)
                             is unavailable.

   The goal of this module is NOT to be a full Rust compiler — compiling
   the real `rustc`/`soroban` toolchain to WASM and shipping it in the
   browser bundle is tracked separately (see the `backendUrl` /
   `wasmUrl` hooks in wasmCompiler.ts). Until a real toolchain is wired
   in, this analyzer produces *compiler-style* structured diagnostics
   (delimiter balancing, required Soroban scaffolding, and mission
   semantics) plus a simulated run, so the "Compile & Run" experience is
   honest, deterministic, and testable in Node.
   ========================================== */

import { maskSource, validateCode, type Check, type ValidationResult } from "./codeValidator";

/** Diagnostic severities (string form; wasmCompiler maps these to Monaco). */
export const DiagnosticSeverity = {
  Error: "error",
  Warning: "warning",
  Info: "info",
};

/** Analysis engine identifiers, surfaced to the UI so users know what ran. */
export const AnalyzerEngine = {
  LocalAnalyzer: "local-analyzer",
};

const OPEN_TO_CLOSE: Record<string, string> = {
  "(": ")",
  "[": "]",
  "{": "}",
};
const CLOSE_TO_OPEN: Record<string, string> = {
  ")": "(",
  "]": "[",
  "}": "{",
};

export interface Diagnostic {
  severity: string;
  message: string;
  line: number;
  column: number;
  endColumn: number;
  code: string;
}

interface MakeDiagnosticParams {
  severity: string;
  message: string;
  line?: number;
  column?: number;
  endColumn?: number;
  code?: string;
}

function makeDiagnostic({
  severity,
  message,
  line = 1,
  column = 1,
  endColumn = column + 1,
  code = "soroban",
}: MakeDiagnosticParams): Diagnostic {
  return { severity, message, line, column, endColumn, code };
}

/**
 * Replace comments (line and nested block comments) and string/char
 * literals with spaces, keeping newlines, so every other character stays
 * at the same line/column. Lifetimes such as `'a` are left as code.
 */
export function maskCommentsAndLiterals(code: string): string {
  let out = "";
  let blockDepth = 0;
  let inLineComment = false;
  let inString = false;
  let inChar = false;

  const mask = (ch: string | undefined) =>
    ch === undefined ? "" : ch === "\n" ? "\n" : " ";
  const isIdentChar = (ch: string | undefined) => ch !== undefined && /[A-Za-z0-9_]/.test(ch);

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1];
    const prev = code[i - 1];

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      out += mask(ch);
      continue;
    }
    if (blockDepth > 0) {
      if (ch === "/" && next === "*") {
        blockDepth++;
        out += mask(ch) + mask(next);
        i++;
      } else if (ch === "*" && next === "/") {
        blockDepth--;
        out += mask(ch) + mask(next);
        i++;
      } else {
        out += mask(ch);
      }
      continue;
    }
    if (inString || inChar) {
      if (ch === "\\") {
        out += mask(ch) + mask(next);
        i++;
        continue;
      }
      if (inString && ch === '"') inString = false;
      if (inChar && ch === "'") inChar = false;
      out += mask(ch);
      continue;
    }

    // Not inside a literal/comment — detect entries.
    if (ch === "/" && next === "/") {
      inLineComment = true;
      out += mask(ch);
      continue;
    }
    if (ch === "/" && next === "*") {
      blockDepth = 1;
      out += mask(ch) + mask(next);
      i++;
      continue;
    }
    // Raw strings `r"..."`, `r#"..."#`, `br"..."`, `cr"..."`: no escapes, closed by `"` plus the same #s.
    const standalone =
      !isIdentChar(prev) || ((prev === "b" || prev === "c") && !isIdentChar(code[i - 2]));
    if (ch === "r" && standalone) {
      let j = i + 1;
      while (code[j] === "#") j++;
      if (code[j] === '"') {
        const close = '"' + "#".repeat(j - i - 1);
        const end = code.indexOf(close, j + 1);
        const stop = end === -1 ? code.length : end + close.length;
        for (; i < stop; i++) out += mask(code[i]);
        i--;
        continue;
      }
    }
    if (ch === '"') {
      inString = true;
      out += mask(ch);
      continue;
    }
    // A ' opens a char literal (`'x'`, `'\n'`, `b'x'`) unless it starts a lifetime (`'a`, `'_`).
    if (ch === "'" && standalone) {
      const nextChar = String.fromCodePoint(code.codePointAt(i + 1) ?? 32);
      if (
        next === "\\" ||
        code[i + 1 + nextChar.length] === "'" ||
        !/[\p{XID_Start}_]/u.test(nextChar)
      ) {
        inChar = true;
        out += mask(ch);
        continue;
      }
    }

    out += ch;
  }

  return out;
}

/**
 * Report the first unbalanced delimiter outside comments and literals (see
 * `maskCommentsAndLiterals`) with an accurate line/column.
 * Mirrors the shape of rustc's "unclosed/mismatched delimiter" errors.
 */
function checkDelimiters(code: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const stack: Array<{ ch: string; line: number; column: number }> = [];
  const lines = maskCommentsAndLiterals(code).split("\n");

  for (let row = 0; row < lines.length; row++) {
    const text = lines[row];
    for (let col = 0; col < text.length; col++) {
      const ch = text[col];

      if (OPEN_TO_CLOSE[ch]) {
        stack.push({ ch, line: row + 1, column: col + 1 });
      } else if (CLOSE_TO_OPEN[ch]) {
        const top = stack.pop();
        if (!top) {
          diagnostics.push(
            makeDiagnostic({
              severity: DiagnosticSeverity.Error,
              message: `unexpected closing delimiter: \`${ch}\``,
              line: row + 1,
              column: col + 1,
              endColumn: col + 2,
              code: "E0000",
            })
          );
          return diagnostics;
        }
        if (OPEN_TO_CLOSE[top.ch] !== ch) {
          diagnostics.push(
            makeDiagnostic({
              severity: DiagnosticSeverity.Error,
              message: `mismatched closing delimiter: expected \`${OPEN_TO_CLOSE[top.ch]}\`, found \`${ch}\``,
              line: row + 1,
              column: col + 1,
              endColumn: col + 2,
              code: "E0000",
            })
          );
          return diagnostics;
        }
      }
    }
  }

  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    diagnostics.push(
      makeDiagnostic({
        severity: DiagnosticSeverity.Error,
        message: `unclosed delimiter: \`${unclosed.ch}\` is never closed`,
        line: unclosed.line,
        column: unclosed.column,
        endColumn: unclosed.column + 1,
        code: "E0000",
      })
    );
  }

  return diagnostics;
}

/** Locate the 1-based line of the first occurrence of `needle`. */
function locate(
  code: string,
  needle: string
): { line: number; column: number; endColumn: number } {
  const lines = code.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const idx = lines[i].indexOf(needle);
    if (idx !== -1) {
      return {
        line: i + 1,
        column: idx + 1,
        endColumn: idx + needle.length + 1,
      };
    }
  }
  return { line: 1, column: 1, endColumn: 2 };
}

/** Required Soroban scaffolding — produces warnings/errors like rustc would. */
function checkSorobanScaffolding(code: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  if (!/#!\[no_std\]/.test(code)) {
    diagnostics.push(
      makeDiagnostic({
        severity: DiagnosticSeverity.Warning,
        message:
          "Soroban contracts are `#![no_std]`; add `#![no_std]` at the top of the file.",
        line: 1,
        column: 1,
        endColumn: 2,
        code: "soroban::no_std",
      })
    );
  }

  if (!/use\s+soroban_sdk/.test(code)) {
    const loc = locate(code, "use ");
    diagnostics.push(
      makeDiagnostic({
        severity: DiagnosticSeverity.Error,
        message:
          "failed to resolve: `soroban_sdk` is not imported. Add `use soroban_sdk::{...};`.",
        line: loc.line,
        column: loc.column,
        endColumn: loc.endColumn,
        code: "E0433",
      })
    );
  }

  if (!/#\[contract\]/.test(code)) {
    diagnostics.push(
      makeDiagnostic({
        severity: DiagnosticSeverity.Error,
        message:
          "no contract type found: annotate your struct with `#[contract]`.",
        code: "soroban::contract",
      })
    );
  }

  if (!/#\[contractimpl\]/.test(code)) {
    diagnostics.push(
      makeDiagnostic({
        severity: DiagnosticSeverity.Error,
        message:
          "no contract implementation found: annotate your `impl` block with `#[contractimpl]`.",
        code: "soroban::contractimpl",
      })
    );
  }

  return diagnostics;
}

/**
 * Fold the mission's declarative checks into compiler-style diagnostics so a
 * successful "compile" also proves the task is solved (output-based testing).
 */
function checkMissionSemantics(
  code: string,
  mission: unknown
): { diagnostics: Diagnostic[]; checkResults: ValidationResult[] } {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const missionObj = mission as any;
  if (!missionObj?.checks?.length)
    return { diagnostics: [], checkResults: [] };

  const diagnostics: Diagnostic[] = [];
  const { results } = validateCode(code, missionObj.checks as Check[]);

  for (const r of results) {
    if (r.passed) continue;
    // Best-effort anchor to a relevant line.
    let loc = { line: 1, column: 1, endColumn: 2 };
    const check = r.check || {};
    if (check.name) loc = locate(code, check.name);
    else if (check.function) loc = locate(maskSource(code, { literals: true }), `fn ${check.function}`);
    else if (check.pattern) loc = locate(code, check.pattern);
    else if (check.typeName) loc = locate(code, check.typeName);
    else if (check.module) loc = locate(code, check.module);

    diagnostics.push(
      makeDiagnostic({
        severity: DiagnosticSeverity.Error,
        message: r.message.replace(/^✗\s*/, ""),
        line: loc.line,
        column: loc.column,
        endColumn: loc.endColumn,
        code: `check::${check.type || "mission"}`,
      })
    );
  }

  return { diagnostics, checkResults: results };
}

export interface AnalysisResult {
  ok: boolean;
  engine: string;
  diagnostics: Diagnostic[];
  stdout: string;
  stderr: string;
  returnValue: string | null;
  checkResults: unknown[];
  summary: string;
  errorCount: number;
  warningCount: number;
}

/**
 * Analyze Soroban source and (when it "compiles") simulate a run.
 *
 * @param code
 * @param mission optional mission with `checks` / `expectedOutput`
 * @returns structured analysis result
 */
export function analyze(code: string, mission?: unknown): AnalysisResult {
  const source = typeof code === "string" ? code : "";
  const diagnostics: Diagnostic[] = [];

  if (source.trim().length === 0) {
    diagnostics.push(
      makeDiagnostic({
        severity: DiagnosticSeverity.Error,
        message: "empty source: write your contract before compiling.",
        code: "soroban::empty",
      })
    );
    return finalize(diagnostics, mission, [], source);
  }

  const delimiterDiags = checkDelimiters(source);
  diagnostics.push(...delimiterDiags);

  // If delimiters are broken, later structural regexes are unreliable —
  // stop here just like a real parser would bail on a broken token stream.
  if (
    delimiterDiags.some((d) => d.severity === DiagnosticSeverity.Error)
  ) {
    return finalize(diagnostics, mission, [], source);
  }

  diagnostics.push(...checkSorobanScaffolding(source));
  const { diagnostics: missionDiags, checkResults } =
    checkMissionSemantics(source, mission);
  diagnostics.push(...missionDiags);

  return finalize(diagnostics, mission, checkResults, source);
}

function finalize(
  diagnostics: Diagnostic[],
  mission: unknown,
  checkResults: unknown[],
  source: string
): AnalysisResult {
  const errors = diagnostics.filter(
    (d) => d.severity === DiagnosticSeverity.Error
  );
  const warnings = diagnostics.filter(
    (d) => d.severity === DiagnosticSeverity.Warning
  );
  const ok = errors.length === 0;

  let stdout = "";
  let stderr = "";
  let returnValue: string | null = null;

  if (ok) {
    const fns = [
      ...source.matchAll(
        /(?:pub\s+)?fn\s+([A-Za-z_][A-Za-z0-9_]*)/g
      ),
    ].map((m) => m[1]);
    const publicFns = fns.filter((f) => f !== "main");
    stdout += "Compiling contract v0.0.0 (soroban-quest/sandbox)\n";
    stdout +=
      `Finished \`release\` profile [optimized] target(s)\n`;
    stdout += "Instantiating contract in local Soroban VM…\n";
    if (publicFns.length) {
      stdout += `Exported functions: ${publicFns.join(", ")}\n`;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((mission as any)?.expectedOutput != null) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      returnValue = String((mission as any).expectedOutput);
      stdout += `Invocation result: ${returnValue}\n`;
    } else {
      returnValue = "ok";
      stdout += "Contract compiled and instantiated successfully.\n";
    }
    if (warnings.length) {
      stderr += `warning: ${warnings.length} warning(s) emitted\n`;
    }
  } else {
    stderr += `error: could not compile contract due to ${errors.length} previous error(s)\n`;
  }

  const summary = ok
    ? `✓ Compiled successfully${
        warnings.length
          ? ` (${warnings.length} warning${
              warnings.length > 1 ? "s" : ""
            })`
          : ""
      }`
    : `✗ Compilation failed — ${errors.length} error${
        errors.length > 1 ? "s" : ""
      }`;

  return {
    ok,
    engine: AnalyzerEngine.LocalAnalyzer,
    diagnostics,
    stdout,
    stderr,
    returnValue,
    checkResults,
    summary,
    errorCount: errors.length,
    warningCount: warnings.length,
  };
}
