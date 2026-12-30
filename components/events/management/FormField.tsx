"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";

/** 線下報名與邀請名單表單的一題；`as="div"` 給裡面是按鈕的題目用 */
export function FormField({
  label,
  optional = false,
  note,
  as: Tag = "label",
  children,
}: {
  label: string;
  optional?: boolean;
  note?: string;
  as?: "label" | "div";
  children: ReactNode;
}) {
  const t = useTranslations("registration.offline");
  return (
    <Tag className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
      <span>
        <span>{label}</span>
        {optional && <span className="ml-1 font-normal text-muted-ink">{t("optional")}</span>}
        {note && <span className="ml-1 font-normal text-muted-ink">{note}</span>}
      </span>
      {children}
    </Tag>
  );
}

/** 表單底部：儲存／儲存後再加一位，加完一位會在上面說剛剛加了誰 */
export function SaveFooter({
  error,
  added,
  pending,
  onSave,
  onSaveAndNext,
}: {
  error: string | null;
  added: string | null;
  pending: boolean;
  onSave: () => void;
  /** 編輯時沒有「再加一位」 */
  onSaveAndNext?: () => void;
}) {
  const t = useTranslations("registration.offline");
  const tCommon = useTranslations("common");
  return (
    <div className="flex flex-col gap-1.5">
      {error ? (
        <p role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      ) : (
        added && (
          <p role="status" className="flex items-center gap-1.5 text-sm font-semibold text-brand-strong">
            <Check className="size-4 shrink-0" strokeWidth={3} />
            <span className="min-w-0 break-words">{added}</span>
          </p>
        )
      )}
      <button
        type="button"
        disabled={pending}
        onClick={onSave}
        className="h-14 w-full cursor-pointer rounded-2xl bg-brand text-lg font-bold text-ink transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? tCommon("saving") : tCommon("save")}
      </button>
      {onSaveAndNext && (
        <button
          type="button"
          disabled={pending}
          onClick={onSaveAndNext}
          className="h-12 w-full cursor-pointer rounded-xl text-[15px] font-semibold text-brand-strong hover:bg-field disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("saveAndNext")}
        </button>
      )}
    </div>
  );
}
