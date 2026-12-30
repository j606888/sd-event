"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_MIN_FLAGGED } from "@/lib/attendee-flag";
import {
  fromTaipeiDateTimeLocal,
  taipeiDateInput,
  taipeiTimeInput,
} from "@/lib/format-event-date";
import type { Location } from "@/hooks/use-event-form";
import {
  groupKeyOf,
  groupRefOf,
  itemGroupKey,
  priceAt,
  tierRefOf,
  type ItemTierPriceDraft,
  type PurchaseItemDraft,
  type TicketDrafts,
} from "@/lib/ticket-draft";

type TicketItemDrawerProps = {
  drafts: TicketDrafts;
  /** 正在改哪一張票 */
  index: number;
  /** 團隊場地清單（票券可選自己的場地） */
  locations: Location[];
  /** 活動本身的場地（票券沒選場地時沿用） */
  eventLocationId: number | null;
  onDone: (patch: Partial<PurchaseItemDraft>) => void;
  onDelete: () => void;
  onCancel: () => void;
};

/** 一張票的所有設定。按「完成」只是帶回編輯畫面，整頁按「儲存」才生效。 */
export function TicketItemDrawer({
  drafts,
  index: itemIndex,
  locations,
  eventLocationId,
  onDone,
  onDelete,
  onCancel,
}: TicketItemDrawerProps) {
  const { priceTiers, groups, purchaseItems } = drafts;
  const item = purchaseItems[itemIndex];
  const sold = (item.soldCount ?? 0) > 0;
  const t = useTranslations("tickets");
  const tCommon = useTranslations("common");

  const [name, setName] = useState(item.name);
  const [amount, setAmount] = useState(item.amount != null ? String(item.amount) : "");
  // 各時段的價格，以及不販售的時段（如「1+1 早鳥優惠票」只在早鳥段開賣），key = 第幾段
  const [tierAmounts, setTierAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      priceTiers.flatMap((_, i) => {
        const price = priceAt(item.prices, priceTiers, i);
        return price && price.available !== false ? [[i, String(price.amount)]] : [];
      })
    )
  );
  const [offSaleTiers, setOffSaleTiers] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(priceTiers.map((_, i) => [i, priceAt(item.prices, priceTiers, i)?.available === false]))
  );
  // 所屬區塊（groupKeyOf；空 = 未選）
  const [groupKey, setGroupKey] = useState(itemGroupKey(item) ?? "");
  // 每張票人數：1 = 一般票；>1 = 套票（如雙人票，整組價、報名須剛好填這麼多位參加者）
  const [seatCount, setSeatCount] = useState(String(item.seatCount ?? 1));
  const [description, setDescription] = useState(item.description ?? "");
  // 至少幾位參加者要勾選活動的勾選項目（如 1+1 套票其中一人須參加伸展台比賽）；0 = 不要求
  const [minFlagged, setMinFlagged] = useState(String(item.minFlagged ?? 0));
  const [hidden, setHidden] = useState(item.hidden === true);
  // 上課時間與場地（選填）：沒填沿用活動的時間／場地
  const [sessionDate, setSessionDate] = useState(taipeiDateInput(item.startAt));
  const [sessionStart, setSessionStart] = useState(taipeiTimeInput(item.startAt));
  const [sessionEnd, setSessionEnd] = useState(taipeiTimeInput(item.endAt));
  const [sessionLocation, setSessionLocation] = useState(item.locationId != null ? String(item.locationId) : "");
  // 「沿用上一張票」：前面最近一張有設時間或場地的
  const previousScheduled =
    purchaseItems.slice(0, itemIndex).findLast((i) => i.startAt != null || i.locationId != null) ?? null;
  const copyPreviousSchedule = () => {
    if (!previousScheduled) return;
    setSessionDate(taipeiDateInput(previousScheduled.startAt));
    setSessionStart(taipeiTimeInput(previousScheduled.startAt));
    setSessionEnd(taipeiTimeInput(previousScheduled.endAt));
    setSessionLocation(previousScheduled.locationId != null ? String(previousScheduled.locationId) : "");
  };
  const eventLocationName = locations.find((l) => l.id === eventLocationId)?.name ?? null;
  const flagLabel = drafts.attendeeFlagLabel.trim();
  // 活動未設勾選項目時隱藏此欄；但既有設定 > 0 仍顯示，讓主辦可以清掉
  const showMinFlagged = flagLabel !== "" || (item.minFlagged ?? 0) > 0;
  const [error, setError] = useState<string | null>(null);

  const useGroups = groups.length > 0;
  const selectedGroup = groups.find((g, i) => groupKeyOf(g, i) === groupKey);
  // 依組合價計價的區塊，價格在區塊的價目表，票本身不用填
  const byCombo = selectedGroup?.selectionMode === "multiple" && selectedGroup.comboPricing === true;
  const tierKey = (_: unknown, index: number) => String(index);

  /**
   * 有設票價時段時，價格一律由「每段各填一次」決定，不再另外問一次「預設金額」。
   *
   * `eventPurchaseItems.amount` 的角色本來就是「未設時段價時的 fallback」
   *（見 docs/ticketing-architecture.md §3），而最後一段就是那個 fallback 段，
   * 所以直接把最後一段的價格寫回 amount —— 使用者不必把同一個數字打兩次。
   */
  const useTiers = priceTiers.length > 0;
  const isOnSale = (key: string) => offSaleTiers[key] !== true;
  // 基準價取「最後一個有販售的時段」：早鳥限定票的基準價就是早鳥價
  const onSaleTierKeys = priceTiers
    .map((tier, index) => tierKey(tier, index))
    .filter(isOnSale);
  const baseTierKey = onSaleTierKeys.at(-1) ?? null;
  const baseTierName = (() => {
    const index = priceTiers.findIndex((tier, i) => tierKey(tier, i) === baseTierKey);
    return index >= 0 ? priceTiers[index].name || t("tierN", { n: index + 1 }) : null;
  })();
  const lastTierOnSale =
    useTiers && isOnSale(tierKey(priceTiers[priceTiers.length - 1], priceTiers.length - 1));

  const parseTierAmount = (raw: string | undefined): number | null => {
    if (raw == null || raw.trim() === "") return null;
    const n = Math.floor(Number(raw));
    return Number.isInteger(n) && n >= 0 ? n : null;
  };

  /** 有販售的每段都要有價；回傳第一個沒填好的時段名稱 */
  const firstUnpricedTier = (): string | null => {
    for (const [index, tier] of priceTiers.entries()) {
      const key = tierKey(tier, index);
      if (isOnSale(key) && parseTierAmount(tierAmounts[key]) == null) {
        return tier.name || t("tierN", { n: index + 1 });
      }
    }
    return null;
  };

  /** 收集各時段價，轉成 draft 用的 prices 陣列 */
  const buildPrices = (): ItemTierPriceDraft[] => {
    const prices: ItemTierPriceDraft[] = [];
    priceTiers.forEach((tier, index) => {
      const key = tierKey(tier, index);
      const ref = tierRefOf(priceTiers, index);
      if (!isOnSale(key)) {
        prices.push({ ...ref, amount: 0, available: false });
        return;
      }
      const n = parseTierAmount(tierAmounts[key]);
      if (n == null) return;
      prices.push({ ...ref, amount: n });
    });
    return prices;
  };

  /** 把第一個填好的價格帶進其餘空欄位，省得同樣的數字打好幾次 */
  const fillEmptyTiersFromFirst = () => {
    const firstFilled = onSaleTierKeys
      .map((key) => tierAmounts[key])
      .find((raw) => parseTierAmount(raw) != null);
    if (firstFilled == null) return;
    setTierAmounts((prev) => {
      const next = { ...prev };
      priceTiers.forEach((tier, index) => {
        const key = tierKey(tier, index);
        if (isOnSale(key) && parseTierAmount(next[key]) == null) next[key] = firstFilled;
      });
      return next;
    });
  };

  const seatCountNum = Number(seatCount);
  const isBundle = Number.isInteger(seatCountNum) && seatCountNum > 1;

  const hasEmptyTier = useTiers && firstUnpricedTier() != null;
  const hasAnyTierFilled =
    useTiers && onSaleTierKeys.some((key) => parseTierAmount(tierAmounts[key]) != null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(t("drawer.nameRequired"));
      return;
    }
    if (useGroups && !groupKey) {
      setError(t("drawer.groupRequired"));
      return;
    }

    // 有時段：有販售的每段都要有價，amount 取最後一個販售時段的價格
    // 沒有時段：維持單一金額欄位。停售或依組合價的票可以不填
    const priceOptional = hidden || byCombo;
    let amountNum: number | null;
    if (useTiers) {
      if (baseTierKey == null && !priceOptional) {
        setError(t("drawer.noTierOnSale"));
        return;
      }
      const unpriced = firstUnpricedTier();
      if (unpriced && !priceOptional) {
        setError(t("drawer.tierPriceRequired", { tier: unpriced }));
        return;
      }
      amountNum = (baseTierKey != null ? parseTierAmount(tierAmounts[baseTierKey]) : null) ?? item.amount;
    } else {
      amountNum = parseTierAmount(amount);
      if (amountNum == null && !priceOptional) {
        setError(t("drawer.invalidAmount"));
        return;
      }
    }
    if (!Number.isInteger(seatCountNum) || seatCountNum < 1 || seatCountNum > 10) {
      setError(t("drawer.invalidSeatCount"));
      return;
    }
    const trimmedDescription = description.trim() || null;
    const minFlaggedNum = minFlagged.trim() === "" ? 0 : Number(minFlagged);
    if (!Number.isInteger(minFlaggedNum) || minFlaggedNum < 0 || minFlaggedNum > MAX_MIN_FLAGGED) {
      setError(t("drawer.invalidMinFlagged", { max: MAX_MIN_FLAGGED }));
      return;
    }
    const anyTime = [sessionDate, sessionStart, sessionEnd].some((v) => v.trim() !== "");
    let startAt: string | null = null;
    let endAt: string | null = null;
    if (anyTime) {
      if (!sessionDate || !sessionStart || !sessionEnd) {
        setError(t("drawer.scheduleIncomplete"));
        return;
      }
      startAt = fromTaipeiDateTimeLocal(`${sessionDate}T${sessionStart}`);
      endAt = fromTaipeiDateTimeLocal(`${sessionDate}T${sessionEnd}`);
      if (!startAt || !endAt) {
        setError(t("drawer.scheduleIncomplete"));
        return;
      }
      if (new Date(endAt) <= new Date(startAt)) {
        setError(t("drawer.scheduleEndBeforeStart"));
        return;
      }
    }
    onDone({
      name: trimmedName,
      amount: amountNum,
      hidden,
      groupDraftIndex: undefined,
      ...groupRefOf(groupKey),
      seatCount: seatCountNum,
      minFlagged: minFlaggedNum,
      description: trimmedDescription,
      startAt,
      endAt,
      locationId: sessionLocation ? Number(sessionLocation) : null,
      prices: buildPrices(),
    });
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      {error && <p className="text-sm text-red-500">{error}</p>}
      <div className="flex flex-col gap-2">
        <Label htmlFor="item-name">{t("drawer.nameLabel")}</Label>
        <Input
          id="item-name"
          placeholder={t("drawer.namePlaceholder")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      {useGroups && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="item-group">{t("drawer.groupLabel")}</Label>
          <select
            id="item-group"
            className="h-9 rounded-md border border-gray-200 bg-white px-2 text-sm"
            value={groupKey}
            onChange={(e) => setGroupKey(e.target.value)}
          >
            <option value="">{t("drawer.groupPlaceholder")}</option>
            {groups.map((group, index) => (
              <option key={groupKeyOf(group, index)} value={groupKeyOf(group, index)}>
                {group.title || t("untitledGroup")}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="item-seat-count">{t("drawer.seatCountLabel")}</Label>
        <Input
          id="item-seat-count"
          type="number"
          min={1}
          max={10}
          value={seatCount}
          disabled={sold}
          onChange={(e) => setSeatCount(e.target.value)}
          className="w-24"
        />
        <p className="text-xs text-gray-500">
          {sold
            ? t("drawer.seatCountLocked")
            : isBundle
              ? t("drawer.seatCountBundle", { count: seatCountNum })
              : t("drawer.seatCountHint")}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="item-description">{t("drawer.descriptionLabel")}</Label>
        <textarea
          id="item-description"
          rows={2}
          placeholder={
            isBundle
              ? t("drawer.descriptionPlaceholderBundle")
              : t("drawer.descriptionPlaceholder")
          }
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full min-w-0 resize-none rounded-md border-0 bg-field px-3 py-2 text-base shadow-xs outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-brand/30 md:text-sm"
        />
        <p className="text-xs text-gray-500">{t("drawer.descriptionHint")}</p>
      </div>
      <div role="group" aria-labelledby="item-schedule-label" className="flex flex-col gap-3 rounded-lg border border-gray-200 p-3">
        <div className="flex items-center justify-between gap-2">
          <span id="item-schedule-label" className="text-sm font-medium">{t("drawer.scheduleLabel")}</span>
          {previousScheduled && (
            <button
              type="button"
              onClick={copyPreviousSchedule}
              className="rounded text-xs font-medium text-brand-strong underline-offset-2 hover:underline"
            >
              {t("drawer.scheduleCopyPrevious", { name: previousScheduled.name })}
            </button>
          )}
        </div>
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            <Label htmlFor="item-session-date" className="text-xs text-gray-500">
              {t("drawer.scheduleDate")}
            </Label>
            <Input
              id="item-session-date"
              type="date"
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <Label htmlFor="item-session-start" className="text-xs text-gray-500">
              {t("drawer.scheduleStart")}
            </Label>
            <Input
              id="item-session-start"
              type="time"
              value={sessionStart}
              onChange={(e) => setSessionStart(e.target.value)}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <Label htmlFor="item-session-end" className="text-xs text-gray-500">
              {t("drawer.scheduleEnd")}
            </Label>
            <Input
              id="item-session-end"
              type="time"
              value={sessionEnd}
              onChange={(e) => setSessionEnd(e.target.value)}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="item-session-location" className="text-xs text-gray-500">
            {t("drawer.scheduleLocation")}
          </Label>
          <select
            id="item-session-location"
            className="h-9 rounded-md border border-gray-200 bg-white px-2 text-sm"
            value={sessionLocation}
            onChange={(e) => setSessionLocation(e.target.value)}
          >
            <option value="">
              {eventLocationName
                ? t("drawer.scheduleLocationEvent", { name: eventLocationName })
                : t("drawer.scheduleLocationNone")}
            </option>
            {locations.map((loc) => (
              <option key={loc.id} value={String(loc.id)}>
                {loc.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-gray-500">{t("drawer.scheduleHint")}</p>
          {(sessionDate || sessionStart || sessionEnd || sessionLocation) && (
            <button
              type="button"
              onClick={() => {
                setSessionDate("");
                setSessionStart("");
                setSessionEnd("");
                setSessionLocation("");
              }}
              className="shrink-0 rounded text-xs text-gray-500 underline-offset-2 hover:underline"
            >
              {t("drawer.scheduleClear")}
            </button>
          )}
        </div>
      </div>
      {showMinFlagged && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="item-min-flagged">
            {t("drawer.minFlaggedLabel", { label: flagLabel || t("drawer.flagFallback") })}
          </Label>
          <Input
            id="item-min-flagged"
            type="number"
            min={0}
            max={MAX_MIN_FLAGGED}
            value={minFlagged}
            onChange={(e) => setMinFlagged(e.target.value)}
            className="w-24"
          />
          <p className="text-xs text-gray-500">
            {flagLabel
              ? t("drawer.minFlaggedHint")
              : t("drawer.minFlaggedInactive")}
          </p>
        </div>
      )}
      {byCombo ? (
        <p className="rounded-lg bg-paper px-3 py-2.5 text-sm text-muted-ink">{t("groups.combo.itemPriceIgnored")}</p>
      ) : useTiers ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label>
              {isBundle
                ? t("drawer.priceLabelBundle", { count: seatCountNum })
                : t("drawer.priceLabel")}
            </Label>
            {hasAnyTierFilled && hasEmptyTier && (
              <button
                type="button"
                onClick={fillEmptyTiersFromFirst}
                className="rounded text-xs font-medium text-brand-strong underline-offset-2 hover:underline"
              >
                {t("drawer.fillRest")}
              </button>
            )}
          </div>
          <p className="-mt-1 text-xs text-gray-500">
            {t("drawer.tiersHint", { count: priceTiers.length })}
          </p>
          {priceTiers.map((tier, index) => {
            const key = tierKey(tier, index);
            const tierLabel = tier.name || t("tierN", { n: index + 1 });
            const onSale = isOnSale(key);
            return (
              <div key={key} className="flex items-center gap-2">
                <span
                  className={`w-28 shrink-0 truncate text-sm ${
                    onSale ? "text-gray-600" : "text-gray-400"
                  }`}
                >
                  {tier.name || t("untitled")}
                </span>
                <Input
                  type="number"
                  min={0}
                  placeholder={onSale ? t("drawer.pricePlaceholder") : t("drawer.notOnSale")}
                  value={onSale ? tierAmounts[key] ?? "" : ""}
                  disabled={!onSale}
                  onChange={(e) =>
                    setTierAmounts((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  aria-label={t("drawer.priceAria", { tier: tierLabel })}
                />
                <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-sm text-gray-600">
                  <input
                    type="checkbox"
                    checked={onSale}
                    onChange={(e) =>
                      setOffSaleTiers((prev) => ({ ...prev, [key]: !e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-gray-300 accent-brand"
                    aria-label={t("drawer.onSaleAria", { tier: tierLabel })}
                  />
                  <span>{t("drawer.onSale")}</span>
                </label>
              </div>
            );
          })}
          <p className="text-xs text-gray-500">
            {baseTierName == null
              ? t("drawer.noTierOnSaleHint")
              : lastTierOnSale
                ? t("drawer.baseLast", { tier: baseTierName })
                : t("drawer.baseEarly", { tier: baseTierName })}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="item-amount">
            {isBundle
              ? t("drawer.amountLabelBundle", { count: seatCountNum })
              : t("drawer.amountLabel")}
          </Label>
          <Input
            id="item-amount"
            placeholder={t("drawer.amountPlaceholder")}
            type="number"
            min={0}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
      )}
      <label className="flex min-h-11 cursor-pointer items-start gap-3 border-t border-hairline pt-4 text-sm text-ink">
        <input
          type="checkbox"
          checked={hidden}
          onChange={(e) => setHidden(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 rounded border-gray-300 accent-brand"
        />
        <span>
          <span className="block font-medium">{t("drawer.hide")}</span>
          <span className="block text-[13px] text-muted-ink">{t("drawer.hideHint")}</span>
        </span>
      </label>
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onDelete}
          disabled={sold}
          title={sold ? t("item.deleteBlocked") : undefined}
          className="h-11 cursor-pointer rounded-lg px-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-muted-ink disabled:hover:bg-transparent"
        >
          {sold ? t("item.deleteBlocked") : t("drawer.delete")}
        </button>
        <span className="flex-1" />
        <Button type="button" variant="outline" onClick={onCancel} className="h-11 px-5">
          {tCommon("cancel")}
        </Button>
        <Button type="submit" className="h-11 px-6 font-bold">
          {t("drawer.done")}
        </Button>
      </div>
      <p className="-mt-2 text-right text-[13px] text-muted-ink">{t("drawer.doneHint")}</p>
    </form>
  );
}
