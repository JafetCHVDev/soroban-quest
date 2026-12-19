import { describe, it, expect } from "vitest";
import { maskSource, stripComments, validateCode } from "../codeValidator";

describe("codeValidator", () => {
  describe("has_function", () => {
    it("passes when function is present", () => {
      const code = `
                pub fn my_function(x: i32) -> i32 {
                    x + 1
                }
            `;
      const checks = [{ type: "has_function", name: "my_function" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(true);
    });

    it("fails when function is missing", () => {
      const code = `
                pub fn other_function(x: i32) -> i32 {
                    x + 1
                }
            `;
      const checks = [{ type: "has_function", name: "my_function" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(false);
    });

    it("validates function parameters", () => {
      const code = `
                pub fn my_function(x: i32, y: i32) -> i32 {
                    x + y
                }
            `;
      const checks = [
        {
          type: "has_function",
          name: "my_function",
          params: ["x: i32", "y: i32"],
        },
      ];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(true);
    });
  });

  describe("has_attribute", () => {
    it("passes when attribute is present", () => {
      const code = `
                #[contract]
                pub struct MyContract {
                    value: i32,
                }
            `;
      const checks = [{ type: "has_attribute", attribute: "contract" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(true);
    });

    it("fails when attribute is missing", () => {
      const code = `
                pub struct MyContract {
                    value: i32,
                }
            `;
      const checks = [{ type: "has_attribute", attribute: "contract" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(false);
    });
  });

  describe("returns_type", () => {
    it("passes when function returns correct type", () => {
      const code = `
                pub fn calculate() -> i32 {
                    42
                }
            `;
      const checks = [
        { type: "returns_type", function: "calculate", returnType: "i32" },
      ];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(true);
    });

    it("fails when function returns wrong type", () => {
      const code = `
                pub fn calculate() -> String {
                    "hello".to_string()
                }
            `;
      const checks = [
        { type: "returns_type", function: "calculate", returnType: "i32" },
      ];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(false);
    });
  });

  describe("contains_pattern", () => {
    it("passes when pattern is present", () => {
      const code = `
                let x = 5;
                println!("{}", x);
            `;
      const checks = [{ type: "contains_pattern", pattern: "println!" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(true);
    });

    it("fails when pattern is absent", () => {
      const code = `
                let x = 5;
            `;
      const checks = [{ type: "contains_pattern", pattern: "println!" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(false);
    });
  });

  describe("contains_pattern ignores comments", () => {
    const checks = [{ type: "contains_pattern", pattern: "require_auth()" }];

    it("is not satisfied by a line comment", () => {
      const code = `
                pub fn set_fee(env: Env, new_fee: i128) {
                    // Missing: admin.require_auth()
                    env.storage().instance().set(&FEE, &new_fee);
                }
            `;
      expect(validateCode(code, checks).passed).toBe(false);
    });

    it("is not satisfied by a block comment", () => {
      const code = `
                pub fn set_fee(env: Env, new_fee: i128) {
                    /* admin.require_auth(); */
                    env.storage().instance().set(&FEE, &new_fee);
                }
            `;
      expect(validateCode(code, checks).passed).toBe(false);
    });

    it("still matches real code next to a comment", () => {
      const code = `
                pub fn set_fee(env: Env, new_fee: i128) {
                    admin.require_auth(); // only the admin
                }
            `;
      expect(validateCode(code, checks).passed).toBe(true);
    });

    it("keeps // inside string literals for patterns that include quotes", () => {
      const code = 'let url = "https://example.com"; // note';
      const result = validateCode(code, [
        { type: "contains_pattern", pattern: '"https://example.com"' },
      ]);
      expect(result.passed).toBe(true);
    });

    it("is not satisfied by a string literal decoy", () => {
      const code = `
                pub fn set_fee(env: Env, new_fee: i128) {
                    let _note = "admin.require_auth()";
                    let _raw = r#"require_auth()"#;
                }
            `;
      expect(validateCode(code, checks).passed).toBe(false);
      expect(
        validateCode(code, [{ ...checks[0], function: "set_fee" }]).passed,
      ).toBe(false);
    });

    it("reads raw strings correctly, so a real call after one still counts", () => {
      // The inner quote must not end the raw string early.
      const code = 'let s = r#"say " // hi"#; admin.require_auth();';
      expect(validateCode(code, checks).passed).toBe(true);
    });
  });

  describe("contains_pattern with function", () => {
    const code = `
            pub fn set_fee(env: Env, new_fee: i128) {
                let admin: Address = env.storage().instance().get(&ADMIN).unwrap();
                if new_fee > 0 {
                    admin.require_auth();
                }
                env.storage().instance().set(&FEE, &new_fee);
            }

            pub fn pause(env: Env, paused: bool) {
                env.storage().instance().set(&PAUSED, &paused);
            }
        `;

    it("passes when the pattern is inside that function", () => {
      const checks = [
        { type: "contains_pattern", function: "set_fee", pattern: "require_auth()" },
      ];
      expect(validateCode(code, checks).passed).toBe(true);
    });

    it("fails when the pattern is only in another function", () => {
      const checks = [
        { type: "contains_pattern", function: "pause", pattern: "require_auth()" },
      ];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(false);
      expect(result.results[0].message).toContain("pause");
    });

    it("skips a declaration without a body and checks the real function", () => {
      const withTrait = `
            pub trait Admin {
                fn pause(env: Env, paused: bool);
            }
            pub fn set_fee(env: Env, new_fee: i128) {
                admin.require_auth();
            }
            pub fn pause(env: Env, paused: bool) {
                env.storage().instance().set(&PAUSED, &paused);
            }
        `;
      const checks = [
        { type: "contains_pattern", function: "pause", pattern: "require_auth()" },
      ];
      expect(validateCode(withTrait, checks).passed).toBe(false);
      const fixed = withTrait.replace(
        "env.storage().instance().set(&PAUSED",
        "admin.require_auth();\n                env.storage().instance().set(&PAUSED",
      );
      expect(validateCode(fixed, checks).passed).toBe(true);
    });

    it("ignores braces inside string literals", () => {
      const code = `
            pub fn set_fee(env: Env, new_fee: i128) {
                log!(&env, "closing }} brace {");
                admin.require_auth();
            }
        `;
      const checks = [
        { type: "contains_pattern", function: "set_fee", pattern: "require_auth()" },
      ];
      expect(validateCode(code, checks).passed).toBe(true);
    });

    it("finds functions with nested generics", () => {
      const code = `
            pub fn set_fee<T: Into<Vec<u8>>>(env: Env, value: T) -> Result<(), Error> {
                admin.require_auth();
                Ok(())
            }
        `;
      const checks = [
        { type: "contains_pattern", function: "set_fee", pattern: "require_auth()" },
      ];
      expect(validateCode(code, checks).passed).toBe(true);
    });

    it("requires the pattern in every function with that name", () => {
      const code = `
            impl Helper {
                fn pause(admin: Address) {
                    admin.require_auth();
                }
            }
            impl ConfigContract {
                pub fn pause(env: Env, paused: bool) {
                    env.storage().instance().set(&PAUSED, &paused);
                }
            }
        `;
      const checks = [
        { type: "contains_pattern", function: "pause", pattern: "require_auth()" },
      ];
      expect(validateCode(code, checks).passed).toBe(false);
    });

    it("does not match a longer function name", () => {
      const code = `
            pub fn pause_all(env: Env) {
                admin.require_auth();
            }
        `;
      const checks = [
        { type: "contains_pattern", function: "pause", pattern: "require_auth()" },
      ];
      expect(validateCode(code, checks).results[0].message).toContain("not found");
    });

    it("fails when the function does not exist", () => {
      const checks = [
        { type: "contains_pattern", function: "unpause", pattern: "require_auth()" },
      ];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(false);
      expect(result.results[0].message).toContain("unpause");
    });
  });

  describe("stripComments", () => {
    it("removes line and nested block comments but keeps line numbers", () => {
      const code = "a // x\n/* b /* c */ d */e\nf";
      const stripped = stripComments(code);
      expect(stripped.split("\n")).toHaveLength(3);
      expect(stripped.replace(/\s+/g, "")).toBe("aef");
    });

    it("keeps positions and blanks literal contents with maskSource", () => {
      const code = `let a = "x{y}"; let c = '}'; let e = '😀'; let r = r#"a"b"#; // c`;
      const masked = maskSource(code, { literals: true });
      expect(masked).toHaveLength(code.length);
      expect(masked).toBe(`let a = "    "; let c = ' '; let e = '  '; let r = r#"   "#;     `);
      expect(stripComments(code)).toContain("'😀'");
      expect(stripComments(code)).toContain('r#"a"b"#');
    });

    it("keeps string and char literals", () => {
      const code = `let s = "/* not a comment */"; let c = '"'; let q = '\\''; // gone`;
      const stripped = stripComments(code);
      expect(stripped).toContain('"/* not a comment */"');
      expect(stripped).toContain(`'"'`);
      expect(stripped).toContain(`'\\''`);
      expect(stripped).not.toContain("gone");
    });
  });

  describe("no_pattern", () => {
    it("passes when forbidden pattern is absent", () => {
      const code = `
                let x = 5;
                x + 1
            `;
      const checks = [{ type: "no_pattern", pattern: "println!" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(true);
    });

    it("fails when forbidden pattern is present", () => {
      const code = `
                let x = 5;
                println!("{}", x);
            `;
      const checks = [{ type: "no_pattern", pattern: "println!" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(false);
    });
  });

  describe("storage_operation", () => {
    it("passes when storage set operation is present", () => {
      const code = `
                env.storage().instance().set(&key, &value);
            `;
      const checks = [{ type: "storage_operation", operation: "set" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(true);
    });

    it("fails when storage operation is missing", () => {
      const code = `
                let x = 5;
            `;
      const checks = [{ type: "storage_operation", operation: "set" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(false);
    });
  });

  describe("balanced_braces", () => {
    it("passes when braces are balanced", () => {
      const code = `
                fn test() {
                    if true {
                        let x = 1;
                    }
                }
            `;
      const checks = [{ type: "balanced_braces" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(true);
    });

    it("fails when braces are unbalanced", () => {
      const code = `
                fn test() {
                    if true {
                        let x = 1;
                }
            `;
      const checks = [{ type: "balanced_braces" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(false);
    });
  });

  describe("has_import", () => {
    it("passes when import is present", () => {
      const code = `
                use soroban_sdk::{contract, contractimpl, vec, Vec};
                #[contract]
                pub struct MyContract;
            `;
      const checks = [{ type: "has_import", module: "soroban_sdk" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(true);
    });

    it("fails when import is missing", () => {
      const code = `
                #[contract]
                pub struct MyContract;
            `;
      const checks = [{ type: "has_import", module: "soroban_sdk" }];
      const result = validateCode(code, checks);
      expect(result.passed).toBe(false);
    });
  });
});
