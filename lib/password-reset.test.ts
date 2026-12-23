import { describe, expect, it } from "vitest";
import {
  RESET_REQUEST_COOLDOWN_SECONDS,
  RESET_TOKEN_TTL_MINUTES,
  generateResetToken,
  hashResetToken,
  resetCooldownStart,
  resetTokenExpiry,
} from "./password-reset";

describe("password reset tokens", () => {
  it("generates a different URL-safe token every time", () => {
    const a = generateResetToken();
    const b = generateResetToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("hashes the same token to the same value and never stores it as-is", () => {
    const token = generateResetToken();
    expect(hashResetToken(token)).toBe(hashResetToken(token));
    expect(hashResetToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashResetToken(token)).not.toContain(token);
    expect(hashResetToken(token)).not.toBe(hashResetToken(token + "x"));
  });

  it("expires after the TTL and applies the request cooldown", () => {
    const now = new Date("2026-12-23T00:00:00Z");
    expect(resetTokenExpiry(now).getTime() - now.getTime()).toBe(RESET_TOKEN_TTL_MINUTES * 60_000);
    expect(now.getTime() - resetCooldownStart(now).getTime()).toBe(RESET_REQUEST_COOLDOWN_SECONDS * 1000);
  });
});
