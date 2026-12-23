"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Logo } from "@/components/brand/Logo";
import { RESET_PASSWORD_MIN_LENGTH } from "@/lib/password-reset-rules";

// 驗證訊息要跟著語系，schema 在元件裡用翻譯好的字建立
const createResetSchema = (messages: { passwordMin: string; passwordMismatch: string }) =>
  z
    .object({
      password: z.string().min(RESET_PASSWORD_MIN_LENGTH, messages.passwordMin),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, {
      path: ["confirm"],
      message: messages.passwordMismatch,
    });
type ResetFormValues = z.infer<ReturnType<typeof createResetSchema>>;

/**
 * token 在網址的 # 後面（見 lib/email.ts 的 sendPasswordResetEmail）：伺服器看不到，
 * 只能在瀏覽器讀。伺服器算繪時回 null，畫面先留白，避免閃一下「連結失效」。
 */
const subscribeToHash = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};
const readHashToken = () => window.location.hash.slice(1);
const noTokenOnServer = () => null;

const ResetPasswordPage = () => {
  const router = useRouter();
  const t = useTranslations("auth");
  const token = useSyncExternalStore(subscribeToHash, readHashToken, noTokenOnServer);
  const schema = useMemo(
    () =>
      createResetSchema({
        passwordMin: t("validation.passwordMin", { min: RESET_PASSWORD_MIN_LENGTH }),
        passwordMismatch: t("validation.passwordMismatch"),
      }),
    [t]
  );
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: "", confirm: "" },
  });

  const onSubmit = async (data: ResetFormValues) => {
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password: data.password }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) {
      setError("root", { message: json.error || t("resetPassword.failed") });
      return;
    }
    router.push("/login?reset=1");
  };

  return (
    <div className="min-h-screen flex flex-col items-center">
      <main className="w-full flex-1 max-w-md p-4 flex flex-col items-center justify-between">
        <h1 className="mb-8 self-start">
          <Logo />
        </h1>
        {token === null ? null : token === "" ? (
          <div className="flex flex-1 flex-col items-center justify-center w-full gap-4 text-center">
            <h4 className="text-[20px] font-semibold text-gray-900">{t("resetPassword.title")}</h4>
            <p className="text-sm text-gray-700">{t("resetPassword.invalidLink")}</p>
            <Link
              href="/forgot-password"
              className="mb-8 text-sm text-brand-strong font-medium underline"
            >
              {t("resetPassword.requestAgain")}
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="flex flex-1 flex-col items-center justify-center w-full gap-6"
          >
            <h4 className="text-[20px] font-semibold text-gray-900">{t("resetPassword.title")}</h4>
            <div className="flex flex-col gap-3 w-full">
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">{t("resetPassword.newPasswordLabel")}</label>
                <Input
                  {...register("password")}
                  type="password"
                  autoComplete="new-password"
                  placeholder={t("resetPassword.newPasswordPlaceholder")}
                />
                {errors.password && (
                  <p className="text-sm text-red-500">{errors.password.message}</p>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">{t("resetPassword.confirmLabel")}</label>
                <Input
                  {...register("confirm")}
                  type="password"
                  autoComplete="new-password"
                  placeholder={t("resetPassword.confirmPlaceholder")}
                />
                {errors.confirm && <p className="text-sm text-red-500">{errors.confirm.message}</p>}
              </div>
            </div>
            <div className="flex flex-col gap-2 w-full items-center mb-8">
              {errors.root && <p className="text-sm text-red-500">{errors.root.message}</p>}
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {t("resetPassword.submit")}
              </Button>
              {/* 連結過期或用過時，讓人直接去重新申請 */}
              {errors.root && (
                <Link
                  href="/forgot-password"
                  className="text-sm text-brand-strong font-medium underline"
                >
                  {t("resetPassword.requestAgain")}
                </Link>
              )}
            </div>
          </form>
        )}
      </main>
    </div>
  );
};

export default ResetPasswordPage;
