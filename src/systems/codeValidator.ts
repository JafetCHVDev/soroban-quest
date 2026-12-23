/* ==========================================
   Code Validator — AST-like pattern matching
   for Soroban/Rust code validation
   ========================================== */

export interface Check {
  type: string;
  pattern?: string;
  description?: string;
  message?: string;
  name?: string;
  params?: string[];
  returnType?: string;
  function?: string;
  attribute?: string;
  typeName?: string;
  module?: string;
  operation?: string;
}

export interface ValidationResult {
  passed: boolean;
  message: string;
  check: Check;
}

export interface ValidationOutput {
  passed: boolean;
  results: ValidationResult[];
  passedCount: number;
  totalCount: number;
}

export function validateCode(code: string, checks: Check[]): ValidationOutput {
  const results: ValidationResult[] = [];

  for (const check of checks) {
    const result = runCheck(code, check);
    results.push(result);
  }

  return {
    passed: results.every((r) => r.passed),
    results,
    passedCount: results.filter((r) => r.passed).length,
    totalCount: results.length,
  };
}

function runCheck(code: string, check: Check): ValidationResult {
  switch (check.type) {
    case "contains_pattern":
      return checkContainsPattern(code, check);
    case "has_function":
      return checkHasFunction(code, check);
    case "returns_type":
      return checkReturnsType(code, check);
    case "has_attribute":
      return checkHasAttribute(code, check);
    case "uses_type":
      return checkUsesType(code, check);
    case "storage_operation":
      return checkStorageOperation(code, check);
    case "no_pattern":
      return checkNoPattern(code, check);
    case "has_struct":
      return checkHasStruct(code, check);
    case "balanced_braces":
      return checkBalancedBraces(code, check);
    case "has_import":
      return checkHasImport(code, check);
    default:
      return {
        passed: false,
        message: `Unknown check type: ${check.type}`,
        check,
      };
  }
}

function checkContainsPattern(code: string, check: Check): ValidationResult {
  // Comments never satisfy a check: "// Missing: admin.require_auth()" in a
  // starter template must not count as calling require_auth(). Unless the
  // pattern itself contains quotes, string and char literals don't count
  // either, so a decoy like `let _ = "require_auth()";` fails too.
  const pattern = check.pattern ?? "";
  const searchable = maskSource(code, { literals: !/["']/.test(pattern) });
  const label = check.description || check.pattern;

  // With `function`, the pattern must appear inside the body of every
  // function with that name.
  if (check.function) {
    const bodies = getFunctionBodies(code, check.function);
    if (bodies.length === 0) {
      return {
        passed: false,
        message: `✗ ${check.message || `Function '${check.function}' not found`}`,
        check,
      };
    }
    const foundInFunction = bodies.every(([from, to]) =>
      searchable.slice(from, to).includes(pattern),
    );
    return {
      passed: foundInFunction,
      message: foundInFunction
        ? `✓ Found in '${check.function}': ${label}`
        : `✗ ${
            check.message ||
            `Missing pattern in '${check.function}': ${check.pattern}`
          }`,
      check,
    };
  }

  const found = searchable.includes(pattern);
  return {
    passed: found,
    message: found
      ? `✓ Found: ${label}`
      : `✗ ${
          check.message || `Missing pattern: ${check.pattern}`
        }`,
    check,
  };
}

function checkHasFunction(code: string, check: Check): ValidationResult {
  // Match fn name with optional pub, parameters
  const escapedName = escapeRegex(check.name ?? "");
  const fnPattern = new RegExp(
    `(pub\\s+)?fn\\s+${escapedName}\\s*\\(([^)]*)\\)`,
    "gm"
  );
  const match = fnPattern.exec(code);

  if (!match) {
    return {
      passed: false,
      message: `✗ ${check.message || `Function '${check.name}' not found`}`,
      check,
    };
  }

  // If params are specified, validate them
  if (check.params && check.params.length > 0) {
    const paramStr = match[2].replace(/\s+/g, " ").trim();
    const allPresent = check.params.every((p) => {
      const cleanP = p.replace(/\s+/g, "\\s*");
      return new RegExp(cleanP).test(paramStr);
    });

    if (!allPresent) {
      return {
        passed: false,
        message: `✗ Function '${check.name}' has incorrect parameters. Expected: ${check.params.join(", ")}`,
        check,
      };
    }
  }

  return {
    passed: true,
    message: `✓ Function '${check.name}' found with correct signature`,
    check,
  };
}

function checkReturnsType(code: string, check: Check): ValidationResult {
  const escapedName = escapeRegex(check.function ?? "");
  const escapedType = escapeRegex(check.returnType ?? "").replace(
    /\s+/g,
    "\\s*"
  );
  const pattern = new RegExp(
    `fn\\s+${escapedName}\\s*\\([^)]*\\)\\s*->\\s*${escapedType}`,
    "gm"
  );
  const found = pattern.test(code);

  return {
    passed: found,
    message: found
      ? `✓ Function '${check.function}' returns correct type: ${check.returnType}`
      : `✗ ${
          check.message ||
          `Function '${check.function}' should return ${check.returnType}`
        }`,
    check,
  };
}

function checkHasAttribute(code: string, check: Check): ValidationResult {
  const escaped = escapeRegex(check.attribute ?? "");
  const pattern = new RegExp(`#\\[${escaped}[^\\]]*\\]`, "gm");
  const found = pattern.test(code);

  return {
    passed: found,
    message: found
      ? `✓ Attribute #[${check.attribute}] found`
      : `✗ ${
          check.message || `Missing attribute: #[${check.attribute}]`
        }`,
    check,
  };
}

function checkUsesType(code: string, check: Check): ValidationResult {
  const escaped = escapeRegex(check.typeName ?? "");
  const pattern = new RegExp(`\\b${escaped}\\b`, "gm");
  const found = pattern.test(code);

  return {
    passed: found,
    message: found
      ? `✓ Type '${check.typeName}' is used`
      : `✗ ${check.message || `Must use type: ${check.typeName}`}`,
    check,
  };
}

function checkStorageOperation(code: string, check: Check): ValidationResult {
  const op = check.operation; // 'get', 'set', 'has', 'remove'
  const patterns: Record<string, RegExp> = {
    get: /env\s*\.\s*storage\(\)\s*\.\s*(persistent|temporary|instance)\(\)\s*\.\s*get/,
    set: /env\s*\.\s*storage\(\)\s*\.\s*(persistent|temporary|instance)\(\)\s*\.\s*set/,
    has: /env\s*\.\s*storage\(\)\s*\.\s*(persistent|temporary|instance)\(\)\s*\.\s*has/,
    remove: /env\s*\.\s*storage\(\)\s*\.\s*(persistent|temporary|instance)\(\)\s*\.\s*remove/,
  };

  const found = patterns[op ?? ""]?.test(code) ?? false;

  return {
    passed: found,
    message: found
      ? `✓ Storage ${op} operation found`
      : `✗ ${
          check.message || `Missing storage ${op} operation`
        }`,
    check,
  };
}

function checkNoPattern(code: string, check: Check): ValidationResult {
  const found = code.includes(check.pattern ?? "");
  return {
    passed: !found,
    message: !found
      ? `✓ Correctly avoided: ${check.description || check.pattern}`
      : `✗ ${
          check.message || `Should not contain: ${check.pattern}`
        }`,
    check,
  };
}

function checkHasStruct(code: string, check: Check): ValidationResult {
  const escaped = escapeRegex(check.name ?? "");
  const pattern = new RegExp(
    `(pub\\s+)?struct\\s+${escaped}`,
    "gm"
  );
  const found = pattern.test(code);

  return {
    passed: found,
    message: found
      ? `✓ Struct '${check.name}' defined`
      : `✗ ${check.message || `Missing struct: ${check.name}`}`,
    check,
  };
}

function checkBalancedBraces(code: string, check: Check): ValidationResult {
  let count = 0;
  for (const ch of code) {
    if (ch === "{") count++;
    if (ch === "}") count--;
    if (count < 0) break;
  }
  const balanced = count === 0;

  return {
    passed: balanced,
    message: balanced
      ? "✓ All braces are balanced"
      : `✗ ${
          check.message ||
          "Unbalanced braces detected — check for missing { or }"
        }`,
    check,
  };
}

function checkHasImport(code: string, check: Check): ValidationResult {
  const escaped = escapeRegex(check.module ?? "");
  const pattern = new RegExp(`use\\s+${escaped}`, "gm");
  const found = pattern.test(code);

  return {
    passed: found,
    message: found
      ? `✓ Import '${check.module}' found`
      : `✗ ${check.message || `Missing import: use ${check.module}`}`,
    check,
  };
}

export interface MaskOptions {
  /** Also blank the contents of string and char literals (quotes are kept). */
  literals?: boolean;
}

/**
 * Blanks out Rust comments (`//`, nestable block comments) and, with
 * `literals`, the contents of string, raw string and char literals.
 * Every blanked character becomes a space (newlines are kept), so the result
 * has the same length and line/column positions as `code`.
 */
export function maskSource(code: string, { literals = false }: MaskOptions = {}): string {
  let out = "";
  let i = 0;
  const n = code.length;
  const blank = (ch: string): string => (ch === "\n" ? "\n" : " ");
  const literal = (ch: string): string => (literals ? blank(ch) : ch);

  while (i < n) {
    const ch = code[i];
    const next = code[i + 1];

    // Line comment
    if (ch === "/" && next === "/") {
      while (i < n && code[i] !== "\n") {
        out += " ";
        i++;
      }
      continue;
    }

    // Block comment (Rust allows nesting)
    if (ch === "/" && next === "*") {
      let depth = 0;
      while (i < n) {
        if (code[i] === "/" && code[i + 1] === "*") {
          depth++;
          out += "  ";
          i += 2;
        } else if (code[i] === "*" && code[i + 1] === "/") {
          depth--;
          out += "  ";
          i += 2;
          if (depth === 0) break;
        } else {
          out += blank(code[i]);
          i++;
        }
      }
      continue;
    }

    // Raw string: r"..." or r#"..."# (no escapes inside)
    if (ch === "r" && !/[A-Za-z0-9_]/.test(code[i - 1] ?? "")) {
      const raw = /^r(#*)"/.exec(code.slice(i, i + 260));
      if (raw) {
        const close = `"${raw[1]}`;
        const end = code.indexOf(close, i + raw[0].length);
        const stop = end === -1 ? n : end + close.length;
        out += raw[0];
        for (let k = i + raw[0].length; k < stop - (end === -1 ? 0 : close.length); k++) {
          out += literal(code[k]);
        }
        if (end !== -1) out += close;
        i = stop;
        continue;
      }
    }

    // String literal (also b"...")
    if (ch === '"') {
      out += ch;
      i++;
      while (i < n && code[i] !== '"') {
        if (code[i] === "\\" && i + 1 < n) {
          out += literal(code[i]) + literal(code[i + 1]);
          i += 2;
          continue;
        }
        out += literal(code[i]);
        i++;
      }
      if (i < n) {
        out += code[i];
        i++;
      }
      continue;
    }

    // Char literal such as '"', '\'' or '\u{1F600}' (lifetimes like 'a are left alone)
    if (ch === "'") {
      const charLiteral = /^'(?:\\u\{[0-9a-fA-F]{1,6}\}|\\.|[^\\'\n])'/u.exec(code.slice(i, i + 12));
      if (charLiteral) {
        const text = charLiteral[0];
        out += literals ? `'${" ".repeat(text.length - 2)}'` : text;
        i += text.length;
        continue;
      }
    }

    out += ch;
    i++;
  }

  return out;
}

/** Blanks out Rust comments, keeping positions. See `maskSource`. */
export function stripComments(code: string): string {
  return maskSource(code);
}

/** Index just past the bracket that closes the one at `open`, or -1. */
function skipBalanced(code: string, open: number, openCh: string, closeCh: string): number {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (code[i] === openCh) depth++;
    else if (code[i] === closeCh && !(closeCh === ">" && code[i - 1] === "-")) {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

/**
 * Body ranges `[start, end)` (inside the outer braces) of every `fn name`
 * with a body. Declarations without a body (`fn name(...);` in a trait) are
 * skipped. Comments and literals are ignored, so braces in strings and
 * nested generics such as `<T: Into<Vec<u8>>>` don't confuse it.
 */
function getFunctionBodies(code: string, name: string): Array<[number, number]> {
  const masked = maskSource(code, { literals: true });
  const fnPattern = new RegExp(`\\bfn\\s+${escapeRegex(name)}\\b`, "g");
  const bodies: Array<[number, number]> = [];
  let match: RegExpExecArray | null;

  while ((match = fnPattern.exec(masked)) !== null) {
    let i = match.index + match[0].length;
    while (/\s/.test(masked[i] ?? "")) i++;
    if (masked[i] === "<") {
      i = skipBalanced(masked, i, "<", ">");
      if (i === -1) continue;
      while (/\s/.test(masked[i] ?? "")) i++;
    }
    if (masked[i] !== "(") continue;
    const afterParams = skipBalanced(masked, i, "(", ")");
    if (afterParams === -1) continue;

    const braceAt = masked.indexOf("{", afterParams);
    const semicolonAt = masked.indexOf(";", afterParams);
    if (braceAt === -1 || (semicolonAt !== -1 && semicolonAt < braceAt)) continue;

    const end = skipBalanced(masked, braceAt, "{", "}");
    if (end === -1) continue;
    bodies.push([braceAt + 1, end - 1]);
  }
  return bodies;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
