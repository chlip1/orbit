import { describe, expect, it } from "vitest";
import { PASSWORD_ALPHABET, passwordEntropyBits, temporaryPassword } from "./passwords.js";

describe("temporaryPassword", () => {
  it("has well over 64 bits of entropy", () => {
    expect(passwordEntropyBits()).toBeGreaterThan(95);
  });

  it("meets the pool policy: at least 12 characters, a lowercase letter and a digit", () => {
    for (let index = 0; index < 500; index++) {
      const password = temporaryPassword();
      expect(password).toMatch(/^[a-z0-9]{4}(-[a-z0-9]{4}){4}$/);
      expect(password.length).toBeGreaterThanOrEqual(12);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[0-9]/);
    }
  });

  it("uses only unambiguous characters", () => {
    const allowed = new Set([...PASSWORD_ALPHABET, "-"]);
    for (const char of Array.from({ length: 200 }, temporaryPassword).join("")) expect(allowed.has(char)).toBe(true);
    expect(PASSWORD_ALPHABET).not.toMatch(/[01ilo]/);
  });

  it("does not repeat", () => {
    const seen = new Set(Array.from({ length: 2000 }, temporaryPassword));
    expect(seen.size).toBe(2000);
  });
});
