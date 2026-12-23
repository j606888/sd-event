import { NextResponse, after } from "next/server";
import { db } from "@/db";
import { users, passwordResetTokens } from "@/db/schema";
import { apiError } from "@/lib/api-error";
import { sendPasswordResetEmail } from "@/lib/email";
import { asLocale } from "@/lib/locale";
import {
  generateResetToken,
  hashResetToken,
  resetCooldownStart,
  resetTokenExpiry,
} from "@/lib/password-reset";
import { getLocale } from "next-intl/server";
import { and, eq, gt } from "drizzle-orm";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 申請重設密碼。不管信箱有沒有註冊都回一樣的 `{ ok: true }`，
 * 這支 API 才不會變成「查某個信箱有沒有帳號」的工具。
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!EMAIL_PATTERN.test(email)) {
      return apiError("apiErrors.auth.invalidEmail", 400);
    }

    const [user] = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (user) {
      const now = new Date();
      const [recent] = await db
        .select({ id: passwordResetTokens.id })
        .from(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.userId, user.id),
            gt(passwordResetTokens.createdAt, resetCooldownStart(now))
          )
        )
        .limit(1);

      // 冷卻時間內重複申請就不再寄，上一封信還有效
      if (!recent) {
        const token = generateResetToken();
        await db.transaction(async (tx) => {
          // 一個帳號只留一個有效連結：重新申請後舊信裡的連結就失效
          await tx.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, user.id));
          await tx.insert(passwordResetTokens).values({
            userId: user.id,
            tokenHash: hashResetToken(token),
            expiresAt: resetTokenExpiry(now),
          });
        });

        // 按「忘記密碼」的人就是收信的人，信用他現在看到的介面語言
        const locale = asLocale(await getLocale());
        // 回應送出後才寄信：有沒有這個帳號的回應時間才不會差一截；after() 確保 Vercel 不會在寄完前中止
        after(async () => {
          const result = await sendPasswordResetEmail(user.email, token, locale);
          if (!result.ok) console.error("Password reset email failed:", result.error);
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Forgot password error:", e);
    return apiError("apiErrors.common.serverError", 500);
  }
}
