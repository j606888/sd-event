"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type AddEntryMenuProps = {
  disabled: boolean;
  onWalkIn: () => void;
  onAddOffline: () => void;
  onAddGuest: () => void;
};

/** 報名狀況唯一的主要按鈕：三種手動加人的方式收在一起，各用一句話說明差別 */
export function AddEntryMenu({ disabled, onWalkIn, onAddOffline, onAddGuest }: AddEntryMenuProps) {
  const t = useTranslations("events.registrations");
  const tEvents = useTranslations("events");
  const actions = [
    { label: t("walkIn"), hint: t("addMenu.walkInHint"), onSelect: onWalkIn },
    { label: t("addOffline"), hint: t("addMenu.offlineHint"), onSelect: onAddOffline },
    { label: t("addGuest"), hint: t("addMenu.guestHint"), onSelect: onAddGuest },
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        title={disabled ? tEvents("readOnly") : undefined}
        className="flex h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-brand px-3.5 text-[15px] font-bold text-ink transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 sm:px-4"
      >
        <Plus className="size-[18px]" strokeWidth={2.4} />
        <span>{t("addMenu.button")}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-64 rounded-2xl border-card-border p-1.5">
        {actions.map((action) => (
          <DropdownMenuItem
            key={action.label}
            onSelect={action.onSelect}
            className="min-h-14 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-xl px-3 py-2 focus:bg-field"
          >
            <span className="text-base font-bold text-ink">{action.label}</span>
            <span className="text-[13px] text-muted-ink">{action.hint}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
