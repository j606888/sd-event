import { NextResponse } from "next/server";
import { db } from "@/db";
import { users, passwordResetTokens } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { apiError } from "@/lib/api-error";
import { RESET_PASSWORD_MIN_LENGTH, hashResetToken } from "@/lib/password-reset";
import { and, eq, gt, isNull } from "drizzle-orm";

/** 用信裡的 token 設定新密碼。token 只能用一次。 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const token = body?.token;
    const password = body?.password;

    if (typeof token !== "string" || token.length === 0) {
      return apiError("apiErrors.auth.resetLinkInvalid", 400);
    }
    if (typeof password !== "string" || password.length < RESET_PASSWORD_MIN_LENGTH) {
      return apiError("apiErrors.auth.invalidNewPassword", 400, { min: RESET_PASSWORD_MIN_LENGTH });
    }

    const encryptedPassword = await hashPassword(password);
    const now = new Date();

    const updated = await db.transaction(async (tx) => {
      // 「標記已使用」本身就是檢查：同一個連結被同時送出兩次，也只有一個會拿到這一列
      const [claimed] = await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(passwordResetTokens.tokenHash, hashResetToken(token)),
            isNull(passwordResetTokens.usedAt),
            gt(passwordResetTokens.expiresAt, now)
          )
        )
        .returning({ userId: passwordResetTokens.userId });
      if (!claimed) return false;

      await tx
        .update(users)
        .set({ encryptedPassword, updatedAt: now })
        .where(eq(users.id, claimed.userId));
      return true;
    });

    if (!updated) {
      return apiError("apiErrors.auth.resetLinkInvalid", 400);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Reset password error:", e);
    return apiError("apiErrors.common.serverError", 500);
  }
}
