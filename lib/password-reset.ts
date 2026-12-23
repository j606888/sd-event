import { createHash, randomBytes } from "node:crypto";
import {
  RESET_REQUEST_COOLDOWN_SECONDS,
  RESET_TOKEN_TTL_MINUTES,
} from "./password-reset-rules";

export * from "./password-reset-rules";

/** 放進信裡的原始 token：256 bit 亂數，URL-safe */
export function generateResetToken(): string {
  return randomBytes(32).toString("base64url");
}

/** DB 只存這個雜湊。token 本身已經是高熵亂數，不需要 bcrypt 那種慢雜湊 */
export function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function resetTokenExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);
}

export function resetCooldownStart(now: Date = new Date()): Date {
  return new Date(now.getTime() - RESET_REQUEST_COOLDOWN_SECONDS * 1000);
}
