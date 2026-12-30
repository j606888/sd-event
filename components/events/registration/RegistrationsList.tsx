"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Search, SlidersHorizontal, X, Download, UserPlus } from "lucide-react";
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
import { useMediaQuery } from "@/hooks/use-media-query";
import { useReadOnly } from "@/hooks/use-session";
import {
  useUpdateRegistration,
  type PurchaseItemOption,
} from "@/hooks/use-registrations";
import { RegistrationRow } from "./RegistrationRow";
import { RegistrationTableHeader } from "./RegistrationTableHeader";
import type { EventGuest } from "@/types/guest";
import type { Registration } from "@/types/registration";
import { AddEntryMenu } from "./AddEntryMenu";
import { GuestRow } from "./GuestRow";
import { RegistrationViewTabs, type RegistrationView } from "./RegistrationViewTabs";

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
  /** 目前來源的報名人數（一筆報名可以有好幾人），不含隱藏與已退款 */
  attendeeCount?: number;
  /** 已退款的筆數：不算在人數裡，但名單上看得到 */
  refundedCount?: number;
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

/** 名單上方那排已經有的付款狀況 */
const PAYMENT_TABS = ["all", "reported", "pending", "confirmed"] as const satisfies readonly PaymentFilter[];

export function RegistrationsList({
  eventId,
  registrations,
  canManage = true,
  selectedNumber,
  onSelect,
  source,
  onSourceChange,
  sourceCounts,
  attendeeCount,
  refundedCount = 0,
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
  // 手機的搜尋框旁邊還有篩選和新增，只放得下短的提示
  const roomy = useMediaQuery("(min-width: 640px)");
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

  const onlyGuests = source === "guest";
  const inTabs = (PAYMENT_TABS as readonly PaymentFilter[]).includes(paymentFilter);
  // 上面那排已經有的付款狀況不算，徽章只數「篩選」裡才看得到的條件。邀請名單不套用這些條件
  const drawerFilterCount = onlyGuests
    ? 0
    : (source !== "all" ? 1 : 0) +
      (inTabs ? 0 : 1) +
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

  const sourceOptions = (["all", "online", "offline"] as const).map((value) => ({
    value,
    label:
      value === "all" || !sourceCounts
        ? tEvents(`source.filter.${value}`)
        : `${tEvents(`source.filter.${value}`)} ${sourceCounts[value]}`,
  }));

  // stats 的 pending 含「已拒絕」：被退回的人仍欠款，數字以統計為準
  const viewCounts: Partial<Record<RegistrationView, number>> = {
    ...(sourceCounts && { all: sourceCounts[onlyGuests ? "all" : source], guest: sourceCounts.guest }),
    ...(paymentCounts && {
      reported: paymentCounts.reported,
      pending: paymentCounts.pending,
      confirmed: paymentCounts.confirmed,
    }),
  };
  const view: RegistrationView | null = onlyGuests
    ? "guest"
    : (PAYMENT_TABS.find((key) => key === paymentFilter) ?? null);
  const selectView = (next: RegistrationView) => {
    if (next === "guest") {
      onSourceChange("guest");
      return;
    }
    if (onlyGuests) onSourceChange("all");
    onPaymentFilterChange(next);
  };
  const activeCheckInLabel =
    checkInFilter === "all"
      ? null
      : checkInFilter === "not_all"
        ? t("filters.checkIn.notAll")
        : checkInOptions.find((o) => o.value === checkInFilter)?.label ?? null;

  const rows = onlyGuests ? [] : registrations;

  const hasQuery =
    searchQuery.trim().length > 0 ||
    source !== "all" ||
    paymentFilter !== "all" ||
    checkInFilter !== "all" ||
    hiddenFilter !== "non_hidden" ||
    couponFilter !== "all" ||
    purchaseItemFilter !== "all";

  // 沒有任何條件（來源除外）時寫出筆數與人數，兩個數字不一樣才不會以為算錯
  const unfiltered =
    !searchQuery.trim() &&
    paymentFilter === "all" &&
    checkInFilter === "all" &&
    hiddenFilter === "non_hidden" &&
    couponFilter === "all" &&
    purchaseItemFilter === "all";
  const listedTotal = onlyGuests ? guests.length : matchedTotal + guests.length;
  const summary =
    onlyGuests && !searchQuery.trim()
      ? t("summary.guestsOnly", { count: guests.length })
      : unfiltered && sourceCounts && attendeeCount != null
        ? [
            t("summary.registrations", {
              count: source === "all" ? sourceCounts.all - sourceCounts.guest : sourceCounts[source],
              people: attendeeCount,
            }),
            source === "all" && sourceCounts.guest > 0 ? t("summary.guests", { count: sourceCounts.guest }) : null,
            source === "all" && refundedCount > 0 ? t("summary.refunded", { count: refundedCount }) : null,
          ]
            .filter(Boolean)
            .join(t("summary.separator"))
        : t("matchedTotal", { count: listedTotal });

  return (
    <div>
    <div className="@container space-y-3">
      {/* 順序：先找人、再切付款狀況；名單夠寬時併成一排，切換在左、動作在右 */}
      <div className="flex flex-col gap-3 @4xl:flex-row @4xl:items-center @4xl:gap-2.5">
        <RegistrationViewTabs
          className="order-2 @4xl:order-1"
          value={view}
          onChange={selectView}
          counts={viewCounts}
        />
        <div className="order-1 flex min-w-0 flex-1 items-center gap-2 @4xl:order-2">
        <label className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-xl border border-card-border bg-white pl-3.5 pr-1 focus-within:border-ink focus-within:ring-4 focus-within:ring-brand/25">
          <Search className="size-5 shrink-0 text-ink" strokeWidth={2.2} />
          <input
            ref={searchRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            aria-label={t("searchAria")}
            placeholder={roomy ? t("searchPlaceholder") : t("searchPlaceholderShort")}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-gray-500 [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery.length > 0 && (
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
          )}
        </label>
        <div className="relative shrink-0">
          {/* 邀請名單沒有這些條件可以篩，停用但不拿掉，切換時按鈕才不會跳位置 */}
          <Button
            type="button"
            variant="outline"
            onClick={() => setFilterOpen(true)}
            disabled={onlyGuests}
            aria-label={t("moreFilters")}
            className="h-12 w-12 gap-2 rounded-xl p-0 text-[15px] @2xl:w-auto @2xl:px-4"
          >
            <SlidersHorizontal className="size-4" />
            <span className="hidden @2xl:inline">{t("filterButton")}</span>
          </Button>
          {drawerFilterCount > 0 && (
            <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-white">
              {drawerFilterCount}
            </span>
          )}
        </div>
        {onAddOffline && onAddGuest && (
          <AddEntryMenu
            disabled={readOnly}
            onWalkIn={onWalkIn}
            onAddOffline={onAddOffline}
            onAddGuest={onAddGuest}
          />
        )}
        </div>
      </div>

      {!isLoading && (
        <div className="flex min-h-6 items-center justify-between gap-3 text-[13px] text-muted-ink">
          <span className="tabular-nums">{summary}</span>
          {onExportCsv && !onlyGuests && registrations.length > 0 && (
            <button
              type="button"
              onClick={onExportCsv}
              aria-label={t("exportAria")}
              className="hidden shrink-0 cursor-pointer items-center gap-1.5 text-sm font-semibold text-brand-strong hover:underline sm:inline-flex"
            >
              <Download className="size-4" />
              <span>{t("exportList")}</span>
            </button>
          )}
        </div>
      )}

      {/* 來源收在「篩選」裡，生效時要看得出來，也能直接清掉 */}
      {(source === "online" || source === "offline") && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <span>{t("filterDrawer.source")}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft py-1 pr-1.5 pl-3 text-xs font-medium text-brand-strong">
            <span>{tEvents(`source.filter.${source}`)}</span>
            <button
              type="button"
              onClick={() => onSourceChange("all")}
              className="cursor-pointer rounded-full p-0.5 hover:bg-brand/30"
              aria-label={t("clearSourceFilter")}
            >
              <X className="size-3.5" />
            </button>
          </span>
        </div>
      )}

      {/* 從統計頁跳過來時看得出目前只列了哪些人 */}
      {!onlyGuests && activeCheckInLabel && (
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
      {!onlyGuests && activeItemName && (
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
        <div className="@container">
        <div className="flex flex-col gap-1.5 @2xl:gap-0 @2xl:overflow-hidden @2xl:rounded-2xl @2xl:border @2xl:border-card-border @2xl:bg-white">
          <RegistrationTableHeader canManage={canManage} />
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
              canManage={canManage}
              selected={guest.number === selectedGuestNumber}
              onSelect={() => onSelectGuest(guest.number)}
            />
          ))}
        </div>
        </div>
      )}
    </div>

      {/* 放在 @container 外面：container 會把裡面 fixed 的抽屜框在自己範圍內 */}
      <Drawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title={t("filterDrawer.title")}
        showClose
        footer={
          <Button
            type="button"
            className="h-12 w-full rounded-xl text-base font-bold"
            onClick={() => setFilterOpen(false)}
          >
            {t("filterDrawer.show", { count: matchedTotal })}
          </Button>
        }
      >
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-medium text-gray-700 mb-2">{t("filterDrawer.source")}</h3>
            <FilterPills options={sourceOptions} value={onlyGuests ? "all" : source} onChange={onSourceChange} />
          </div>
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
    </div>
  );
}
