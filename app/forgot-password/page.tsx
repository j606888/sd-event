"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Logo } from "@/components/brand/Logo";
import { RESET_TOKEN_TTL_MINUTES } from "@/lib/password-reset-rules";

// 驗證訊息要跟著語系，schema 在元件裡用翻譯好的字建立
const createForgotSchema = (messages: { emailInvalid: string }) =>
  z.object({
    email: z.string().email(messages.emailInvalid),
  });
type ForgotFormValues = z.infer<ReturnType<typeof createForgotSchema>>;

const ForgotPasswordPage = () => {
  const t = useTranslations("auth");
  // 寄出後記下信箱，畫面換成「請去收信」
  const [sentTo, setSentTo] = useState<string | null>(null);
  const schema = useMemo(
    () => createForgotSchema({ emailInvalid: t("validation.emailInvalid") }),
    [t]
  );
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const onSubmit = async (data: ForgotFormValues) => {
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) {
      setError("root", { message: json.error || t("forgotPassword.failed") });
      return;
    }
    setSentTo(data.email.trim());
  };

  return (
    <div className="min-h-screen flex flex-col items-center">
      <main className="w-full flex-1 max-w-md p-4 flex flex-col items-center justify-between">
        <h1 className="mb-8 self-start">
          <Logo />
        </h1>
        {sentTo ? (
          <div className="flex flex-1 flex-col items-center justify-center w-full gap-4 text-center">
            <h4 className="text-[20px] font-semibold text-gray-900">{t("forgotPassword.sentTitle")}</h4>
            <p className="text-sm text-gray-700">
              {t("forgotPassword.sent", { email: sentTo, minutes: RESET_TOKEN_TTL_MINUTES })}
            </p>
            <p className="text-sm text-gray-500">{t("forgotPassword.sentHint")}</p>
            <Link href="/login" className="mb-8 text-sm text-brand-strong font-medium underline">
              {t("backToLogin")}
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="flex flex-1 flex-col items-center justify-center w-full gap-6"
          >
            <h4 className="text-[20px] font-semibold text-gray-900">{t("forgotPassword.title")}</h4>
            <p className="w-full text-sm text-gray-600">{t("forgotPassword.intro")}</p>
            <div className="flex flex-col gap-2 w-full">
              <label className="text-sm font-medium">{t("emailLabel")}</label>
              <Input
                {...register("email")}
                type="email"
                autoComplete="email"
                placeholder={t("emailPlaceholder")}
              />
              {errors.email && <p className="text-sm text-red-500">{errors.email.message}</p>}
            </div>
            <div className="flex flex-col gap-2 w-full items-center mb-8">
              {errors.root && <p className="text-sm text-red-500">{errors.root.message}</p>}
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {t("forgotPassword.submit")}
              </Button>
              <Link href="/login" className="text-sm text-brand-strong font-medium underline">
                {t("backToLogin")}
              </Link>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};

export default ForgotPasswordPage;
