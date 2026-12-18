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
  // starter template must not count as calling require_auth().
  const source = stripComments(code);
  const label = check.description || check.pattern;

  // With `function`, the pattern must appear inside that function's body.
  if (check.function) {
    const body = getFunctionBody(source, check.function);
    if (body === null) {
      return {
        passed: false,
        message: `✗ ${check.message || `Function '${check.function}' not found`}`,
        check,
      };
    }
    const foundInFunction = body.includes(check.pattern ?? "");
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

  const found = source.includes(check.pattern ?? "");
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

/**
 * Replaces Rust line (`//`) and block (`/* *\/`, nestable) comments with
 * spaces, keeping newlines so line numbers stay the same. String and char
 * literals are left untouched, so `"https://..."` is not treated as a comment.
 */
export function stripComments(code: string): string {
  let out = "";
  let i = 0;
  const n = code.length;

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
          out += code[i] === "\n" ? "\n" : " ";
          i++;
        }
      }
      continue;
    }

    // String literal
    if (ch === '"') {
      out += ch;
      i++;
      while (i < n && code[i] !== '"') {
        if (code[i] === "\\" && i + 1 < n) {
          out += code[i] + code[i + 1];
          i += 2;
          continue;
        }
        out += code[i];
        i++;
      }
      if (i < n) {
        out += code[i];
        i++;
      }
      continue;
    }

    // Char literal such as '"' or '\'' (lifetimes like 'a are left alone)
    if (ch === "'") {
      const charLiteral = /^'(?:\\.|[^\\'\n])'/.exec(code.slice(i, i + 4));
      if (charLiteral) {
        out += charLiteral[0];
        i += charLiteral[0].length;
        continue;
      }
    }

    out += ch;
    i++;
  }

  return out;
}

/**
 * Returns the body (between the outer braces) of `fn name(...)`, or null if
 * the function or its body cannot be found. Expects comment-free code.
 */
function getFunctionBody(code: string, name: string): string | null {
  const fnPattern = new RegExp(`\\bfn\\s+${escapeRegex(name)}\\s*(<[^>]*>)?\\s*\\(`, "g");
  let match: RegExpExecArray | null;

  while ((match = fnPattern.exec(code)) !== null) {
    // Skip declarations without a body, e.g. `fn set_fee(env: Env);` in a trait.
    const rest = code.slice(match.index + match[0].length);
    const braceAt = rest.indexOf("{");
    const semicolonAt = rest.indexOf(";");
    if (braceAt === -1) return null;
    if (semicolonAt !== -1 && semicolonAt < braceAt) continue;

    const open = match.index + match[0].length + braceAt;
    let depth = 0;
    for (let i = open; i < code.length; i++) {
      if (code[i] === "{") depth++;
      else if (code[i] === "}") {
        depth--;
        if (depth === 0) return code.slice(open + 1, i);
      }
    }
    return null;
  }
  return null;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
