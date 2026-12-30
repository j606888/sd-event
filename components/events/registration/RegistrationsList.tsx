"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Search, SlidersHorizontal, X, Download, Plus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PAYMENT_OPTIONS,
  CHECK_IN_OPTIONS,
  HIDDEN_OPTIONS,
  COUPON_OPTIONS,
  type PaymentFilter,
  type CheckInFilter,
  type HiddenFilter,
  type CouponFilter,
  type PurchaseItemFilter,
  type SourceFilter,
} from "@/lib/registration-list-filters";
import type { PaymentCounts } from "@/lib/event-stats-summary";
import { useReadOnly } from "@/hooks/use-session";
import {
  useUpdateRegistration,
  type PurchaseItemOption,
} from "@/hooks/use-registrations";
import { cn } from "@/lib/utils";
import { RegistrationRow } from "./RegistrationRow";
import type { EventGuest } from "@/types/guest";
import type { Registration } from "@/types/registration";
import { GuestRow } from "./GuestRow";
import { SourceFilterBar } from "./SourceFilterBar";

type RegistrationsListProps = {
  eventId: string;
  registrations: Registration[];
  /** 管理員為 true；驗票人員為 false：不顯示金額與折扣碼，也不能確認收款 */
  canManage?: boolean;
  /** 目前開著明細的報名編號（#12） */
  selectedNumber: number | null;
  onSelect: (number: number) => void;
  source: SourceFilter;
  onSourceChange: (source: SourceFilter) => void;
  sourceCounts: Record<SourceFilter, number> | null;
  /** 這一頁要列出的邀請名單（已依搜尋與篩選過濾），排在報名後面 */
  guests: EventGuest[];
  selectedGuestNumber: number | null;
  onSelectGuest: (number: number) => void;
  /** 管理員才有 */
  onAddOffline?: () => void;
  onAddGuest?: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  paymentFilter: PaymentFilter;
  onPaymentFilterChange: (v: PaymentFilter) => void;
  checkInFilter: CheckInFilter;
  onCheckInFilterChange: (v: CheckInFilter) => void;
  hiddenFilter: HiddenFilter;
  onHiddenFilterChange: (v: HiddenFilter) => void;
  couponFilter: CouponFilter;
  onCouponFilterChange: (v: CouponFilter) => void;
  purchaseItemFilter: PurchaseItemFilter;
  onPurchaseItemFilterChange: (v: PurchaseItemFilter) => void;
  /** 「報名項目」篩選的選項（活動的所有票種，含已隱藏的） */
  purchaseItemOptions: PurchaseItemOption[];
  /** 符合目前搜尋與篩選的總筆數（跨頁） */
  matchedTotal: number;
  /** 各付款狀態的筆數；驗票人員拿不到，不給就只顯示名稱 */
  paymentCounts?: PaymentCounts;
  isLoading?: boolean;
  onWalkIn: () => void;
  /** 管理員才有；不給就不顯示匯出 */
  onExportCsv?: () => void;
};

/** 篩選 pill 群：選中＝品牌色實心，未選＝灰底 */
function FilterPills<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={`px-4 py-2 rounded-full text-sm font-medium transition-colors cursor-pointer ${
            value === opt.value
              ? "bg-brand text-ink"
              : "bg-gray-100 text-gray-600 hover:bg-gray-200"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/** 付款狀況四格：對帳最常切的幾種，固定並排，手機也不用左右滑。 */
const PAYMENT_CELLS = ["all", "reported", "pending", "confirmed"] as const satisfies readonly PaymentFilter[];

export function RegistrationsList({
  eventId,
  registrations,
  canManage = true,
  selectedNumber,
  onSelect,
  source,
  onSourceChange,
  sourceCounts,
  guests,
  selectedGuestNumber,
  onSelectGuest,
  onAddOffline,
  onAddGuest,
  searchQuery,
  onSearchChange,
  paymentFilter,
  onPaymentFilterChange,
  checkInFilter,
  onCheckInFilterChange,
  hiddenFilter,
  onHiddenFilterChange,
  couponFilter,
  onCouponFilterChange,
  purchaseItemFilter,
  onPurchaseItemFilterChange,
  purchaseItemOptions,
  matchedTotal,
  paymentCounts,
  isLoading = false,
  onWalkIn,
  onExportCsv,
}: RegistrationsListProps) {
  const t = useTranslations("events.registrations");
  const tEvents = useTranslations("events");
  const tCommon = useTranslations("common");
  const readOnly = useReadOnly();
  const [filterOpen, setFilterOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const updateRegistration = useUpdateRegistration(eventId);

  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // 桌機一進來就能直接打字找人；手機不自動聚焦，免得鍵盤彈出來蓋住名單
  useEffect(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      searchRef.current?.focus();
    }
  }, []);

  const confirmPayment = async (reg: Registration) => {
    setActionError(null);
    setBusyId(reg.id);
    try {
      await updateRegistration.mutateAsync({
        registrationId: reg.id,
        patch: { paymentStatus: "confirmed" },
      });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : t("confirmPaymentFailed"));
    } finally {
      setBusyId(null);
    }
  };

  // 四格已經涵蓋的付款狀態不算，徽章只數抽屜裡才看得到的條件
  const inCells = (PAYMENT_CELLS as readonly PaymentFilter[]).includes(paymentFilter);
  const drawerFilterCount =
    (inCells ? 0 : 1) +
    (checkInFilter !== "all" ? 1 : 0) +
    (hiddenFilter !== "non_hidden" ? 1 : 0) +
    (couponFilter !== "all" ? 1 : 0) +
    (purchaseItemFilter !== "all" ? 1 : 0);

  const itemFilterOptions: { value: PurchaseItemFilter; label: string }[] = [
    { value: "all", label: tCommon("all") },
    ...purchaseItemOptions.map((item) => ({ value: item.id, label: item.name })),
  ];
  const paymentOptions = PAYMENT_OPTIONS.map((o) => ({
    value: o.value,
    label: t(`filters.payment.${o.labelKey}`),
  }));
  const checkInOptions = CHECK_IN_OPTIONS.map((o) => ({
    value: o.value,
    label: t(`filters.checkIn.${o.labelKey}`),
  }));
  const couponOptions = COUPON_OPTIONS.map((o) => ({
    value: o.value,
    label: t(`filters.coupon.${o.labelKey}`),
  }));
  const hiddenOptions = HIDDEN_OPTIONS.map((o) => ({
    value: o.value,
    label: t(`filters.hidden.${o.labelKey}`),
  }));
  const activeItemName =
    purchaseItemFilter === "all"
      ? null
      : purchaseItemOptions.find((item) => item.id === purchaseItemFilter)?.name ?? null;

  // stats 的 pending 含「已拒絕」，但篩選「未付款」只列 pending；被退回的人仍欠款，數字以統計為準
  const cellCount = (key: (typeof PAYMENT_CELLS)[number]) =>
    !paymentCounts
      ? null
      : key === "all"
        ? paymentCounts.confirmed + paymentCounts.reported + paymentCounts.pending
        : paymentCounts[key];
  const activeCheckInLabel =
    checkInFilter === "all"
      ? null
      : checkInFilter === "not_all"
        ? t("filters.checkIn.notAll")
        : checkInOptions.find((o) => o.value === checkInFilter)?.label ?? null;

  const onlyGuests = source === "guest";
  const rows = onlyGuests ? [] : registrations;

  const hasQuery =
    searchQuery.trim().length > 0 ||
    source !== "all" ||
    paymentFilter !== "all" ||
    checkInFilter !== "all" ||
    hiddenFilter !== "non_hidden" ||
    couponFilter !== "all" ||
    purchaseItemFilter !== "all";

  return (
    <div className="space-y-3">
      {onAddOffline && onAddGuest && (
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: t("addOffline"), onClick: onAddOffline },
            { label: t("addGuest"), onClick: onAddGuest },
          ].map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              disabled={readOnly}
              title={readOnly ? tEvents("readOnly") : undefined}
              className="flex h-12 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-card-border bg-white text-[15px] font-bold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Plus className="size-[18px]" />
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      )}
      <SourceFilterBar value={source} onChange={onSourceChange} counts={sourceCounts} />
      {/* 邀請名單不用付款 */}
      {!onlyGuests && (
      <div className="grid grid-cols-4 gap-2" role="group" aria-label={t("paymentCellsAria")}>
        {PAYMENT_CELLS.map((key) => {
          const active = paymentFilter === key;
          const n = cellCount(key);
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => onPaymentFilterChange(key)}
              className={cn(
                "flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-xl border px-1 py-1.5 transition-colors sm:min-h-12 sm:flex-row sm:gap-2",
                active ? "border-ink bg-ink text-white" : "border-card-border bg-white text-ink hover:border-ink"
              )}
            >
              {n != null && (
                <span className="font-display text-lg leading-tight font-bold tabular-nums">{n}</span>
              )}
              <span className={cn("text-center text-[13px] leading-tight", !active && "text-muted-ink")}>
                {t(`paymentCells.${key}`)}
              </span>
            </button>
          );
        })}
      </div>
      )}

      <div className="flex items-center gap-2">
        <label className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-xl border border-card-border bg-white pl-3.5 pr-1 focus-within:border-ink focus-within:ring-4 focus-within:ring-brand/25">
          <Search className="size-5 shrink-0 text-ink" strokeWidth={2.2} />
          <input
            ref={searchRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            aria-label={t("searchAria")}
            placeholder={t("searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-gray-500 [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                searchRef.current?.focus();
              }}
              aria-label={t("clearSearch")}
              className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-ink hover:bg-field hover:text-ink"
            >
              <X className="size-4" />
            </button>
          ) : (
            !isLoading && (
              <span className="hidden shrink-0 pr-2.5 text-xs text-muted-ink tabular-nums sm:inline">
                {t("matchedTotal", { count: onlyGuests ? guests.length : matchedTotal + guests.length })}
              </span>
            )
          )}
        </label>
        {onExportCsv && !onlyGuests && (
          <Button
            type="button"
            variant="outline"
            onClick={onExportCsv}
            disabled={registrations.length === 0}
            aria-label={t("exportAria")}
            className="hidden h-12 shrink-0 gap-1.5 rounded-xl px-3.5 sm:inline-flex"
          >
            <Download className="size-4" />
            <span>{tCommon("export")}</span>
          </Button>
        )}
        {!onlyGuests && (
        <div className="relative shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => setFilterOpen(true)}
            aria-label={t("moreFilters")}
            className="size-12 rounded-xl p-0"
          >
            <SlidersHorizontal className="size-4" />
          </Button>
          {drawerFilterCount > 0 && (
            <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-white">
              {drawerFilterCount}
            </span>
          )}
        </div>
        )}
      </div>

      {/* 從統計頁跳過來時看得出目前只列了哪些人 */}
      {activeCheckInLabel && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <span>{t("filterDrawer.checkIn")}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft py-1 pr-1.5 pl-3 text-xs font-medium text-brand-strong">
            <span>{activeCheckInLabel}</span>
            <button
              type="button"
              onClick={() => onCheckInFilterChange("all")}
              className="cursor-pointer rounded-full p-0.5 hover:bg-brand/30"
              aria-label={t("clearCheckInFilter")}
            >
              <X className="size-3.5" />
            </button>
          </span>
        </div>
      )}

      {/* 項目篩選生效時明確標示，從統計頁跳過來才看得出目前在看哪個項目 */}
      {activeItemName && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <span>{t("itemFilterLabel")}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft py-1 pr-1.5 pl-3 text-xs font-medium text-brand-strong">
            <span>{activeItemName}</span>
            <button
              type="button"
              onClick={() => onPurchaseItemFilterChange("all")}
              className="rounded-full p-0.5 hover:bg-brand/30 cursor-pointer"
              aria-label={t("clearItemFilter")}
            >
              <X className="size-3.5" />
            </button>
          </span>
        </div>
      )}

      {actionError && (
        <p role="alert" className="flex items-center gap-1.5 text-sm text-red-600">
          <span className="size-1.5 shrink-0 rounded-full bg-red-500" aria-hidden />
          <span>{actionError}</span>
        </p>
      )}

      {/* Filter Drawer */}
      <Drawer open={filterOpen} onClose={() => setFilterOpen(false)} title={t("filterDrawer.title")}>
        <div className="flex justify-end -mt-1 mb-2">
          <button
            type="button"
            onClick={() => setFilterOpen(false)}
            className="p-2 text-gray-400 hover:text-gray-600 rounded-full"
            aria-label={tCommon("close")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-medium text-gray-700 mb-2">{t("filterDrawer.payment")}</h3>
            <FilterPills
              options={paymentOptions}
              value={paymentFilter}
              onChange={onPaymentFilterChange}
            />
          </div>
          {purchaseItemOptions.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-gray-700 mb-2">{t("filterDrawer.item")}</h3>
              <FilterPills
                options={itemFilterOptions}
                value={purchaseItemFilter}
                onChange={onPurchaseItemFilterChange}
              />
            </div>
          )}
          <div>
            <h3 className="text-sm font-medium text-gray-700 mb-2">{t("filterDrawer.checkIn")}</h3>
            <FilterPills
              options={checkInOptions}
              value={checkInFilter}
              onChange={onCheckInFilterChange}
            />
          </div>
          {canManage && (
            <div>
              <h3 className="text-sm font-medium text-gray-700 mb-2">{t("filterDrawer.coupon")}</h3>
              <FilterPills
                options={couponOptions}
                value={couponFilter}
                onChange={onCouponFilterChange}
              />
            </div>
          )}
          <div>
            <h3 className="text-sm font-medium text-gray-700 mb-2">{t("filterDrawer.hidden")}</h3>
            <FilterPills
              options={hiddenOptions}
              value={hiddenFilter}
              onChange={onHiddenFilterChange}
            />
          </div>
        </div>
      </Drawer>

      {/* Registrations List */}
      {isLoading ? (
        <div className="space-y-1.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[68px] rounded-2xl" />
          ))}
        </div>
      ) : rows.length === 0 && guests.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-gray-300 px-6 py-10 text-center">
          <p className="text-base font-bold text-ink">
            {onlyGuests && !searchQuery.trim() ? t("noGuestsTitle") : hasQuery ? t("noMatchTitle") : t("emptyTitle")}
          </p>
          <p className="text-sm text-muted-ink">
            {onlyGuests ? t("noGuestsHint") : hasQuery ? t("noMatchHint") : t("emptyHint")}
          </p>
          {!onlyGuests && (
          <Button
            type="button"
            onClick={onWalkIn}
            disabled={readOnly}
            title={readOnly ? tEvents("readOnly") : undefined}
            className="h-11 gap-1.5 rounded-xl px-5 font-bold"
          >
            <UserPlus className="size-4" />
            <span>{t("walkIn")}</span>
          </Button>
          )}
        </div>
      ) : (
        // @container：桌機開著右側明細時名單會變窄，列的排版要跟著名單寬度而不是視窗寬度
        <div className="@container space-y-1.5">
          {rows.map((reg) => (
            <RegistrationRow
              key={reg.id}
              registration={reg}
              canManage={canManage}
              selected={reg.number === selectedNumber}
              busy={busyId === reg.id}
              disabled={readOnly}
              onSelect={() => onSelect(reg.number)}
              onConfirmPayment={() => void confirmPayment(reg)}
            />
          ))}
          {guests.map((guest) => (
            <GuestRow
              key={`g${guest.id}`}
              guest={guest}
              selected={guest.number === selectedGuestNumber}
              onSelect={() => onSelectGuest(guest.number)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
