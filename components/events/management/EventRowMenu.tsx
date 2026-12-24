"use client";

import { useState } from "react";
import { Ellipsis, Lock, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * 活動列表每一列的「⋯」：刪除建錯的活動。
 * 有任何報名紀錄就不能刪，直接在選單裡說原因；伺服器刪除前會再檢查一次。
 */
export function EventRowMenu({
  eventId,
  title,
  registrationCount,
  canDelete,
  onDeleted,
}: {
  eventId: number;
  title: string;
  /** 所有報名紀錄（含已隱藏、已退款） */
  registrationCount: number;
  /** 是不是活動建立者或團隊擁有者 */
  canDelete: boolean;
  onDeleted: () => void;
}) {
  const t = useTranslations("events");
  const tCommon = useTranslations("common");
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const blockedReason =
    registrationCount > 0
      ? t("listRow.menu.hasRegistrations", { count: registrationCount })
      : canDelete
        ? null
        : t("listRow.menu.notAllowed");

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/events/${eventId}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || t("delete.failed"));
        return;
      }
      setConfirming(false);
      onDeleted();
    } catch {
      setError(t("delete.failed"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t("listRow.menu.moreAria", { name: title })}
          className="flex size-11 items-center justify-center rounded-lg text-muted-ink hover:bg-field hover:text-ink data-[state=open]:bg-field data-[state=open]:text-ink cursor-pointer"
        >
          <Ellipsis className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-w-72">
          {blockedReason ? (
            <DropdownMenuItem disabled className="items-start gap-2.5 px-3 py-2.5 data-[disabled]:opacity-100">
              <Lock className="mt-0.5" />
              <span className="flex flex-col">
                <span className="font-medium text-gray-700">{t("listRow.menu.cannotDelete")}</span>
                <span className="text-[13px] text-muted-ink">{blockedReason}</span>
              </span>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                setError(null);
                setConfirming(true);
              }}
              className="min-h-11 gap-2.5 px-3"
            >
              <Trash2 />
              <span>{t("listRow.menu.delete")}</span>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {confirming && (
        <Drawer open onClose={() => !deleting && setConfirming(false)} title={t("delete.title", { name: title })}>
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-gray-700">{t("delete.description")}</p>
            {error && (
              <p role="alert" className="text-sm font-medium text-red-600">
                {error}
              </p>
            )}
            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                className="h-11 flex-1"
                disabled={deleting}
                onClick={() => setConfirming(false)}
              >
                {tCommon("cancel")}
              </Button>
              <Button
                type="button"
                className="h-11 flex-1 bg-red-600 text-white hover:bg-red-700"
                disabled={deleting}
                onClick={handleDelete}
              >
                {deleting ? t("delete.deleting") : t("delete.confirm")}
              </Button>
            </div>
          </div>
        </Drawer>
      )}
    </>
  );
}
