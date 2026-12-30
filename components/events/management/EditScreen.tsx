"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

type EditScreenProps = {
  title: string;
  /** 正在改哪一場活動 */
  eventTitle: string;
  dirty: boolean;
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: () => void;
  children: React.ReactNode;
};

/**
 * 編輯畫面的外框：蓋住整個活動頁，只剩「取消」和「儲存」兩個出口，
 * 不會改到一半跑去別的分頁。活動資訊與票券共用。放到 body 底下才蓋得住側邊欄。
 */
export function EditScreen({
  title,
  eventTitle,
  dirty,
  saving,
  error,
  onCancel,
  onSave,
  children,
}: EditScreenProps) {
  const t = useTranslations("eventForm.editScreen");
  const tCommon = useTranslations("common");

  // 底下的活動頁不要跟著捲
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // 還有修改沒儲存就關掉或重新整理時，瀏覽器先問一次
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const cancel = () => {
    if (dirty && !window.confirm(t("discardConfirm"))) return;
    onCancel();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-screen-title"
      className="fixed inset-0 z-80 flex flex-col bg-paper"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-card-border bg-white px-3 py-2 sm:px-10 sm:py-4">
        <button
          type="button"
          onClick={cancel}
          disabled={saving}
          className="h-11 shrink-0 cursor-pointer rounded-xl px-2 text-[15px] font-semibold text-brand-strong sm:hidden"
        >
          {tCommon("cancel")}
        </button>
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <h1 id="edit-screen-title" className="font-display text-base font-bold text-ink sm:text-xl">
            {title}
          </h1>
          {/* 手機只有一行的位置：有修改就提醒還沒儲存 */}
          {dirty && <p className="text-xs font-semibold text-butter-ink sm:hidden">{t("unsaved")}</p>}
          <p className="hidden truncate text-[13px] text-muted-ink sm:block">{eventTitle}</p>
        </div>
        {dirty && <p className="hidden shrink-0 text-sm font-semibold text-butter-ink sm:block">{t("unsaved")}</p>}
        <Button
          type="button"
          variant="outline"
          onClick={cancel}
          disabled={saving}
          className="hidden h-11 rounded-xl bg-white px-6 text-[15px] font-semibold sm:inline-flex"
        >
          {tCommon("cancel")}
        </Button>
        <Button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="h-11 shrink-0 rounded-xl px-5 text-[15px] font-bold sm:px-8"
        >
          {saving ? tCommon("saving") : tCommon("save")}
        </Button>
      </header>
      {error && (
        <p role="alert" className="shrink-0 border-b border-red-200 bg-red-50 px-4 py-3 text-[15px] font-medium text-red-700 sm:px-10">
          {error}
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-16 sm:px-8 sm:pt-7">{children}</div>
    </div>,
    document.body
  );
}
