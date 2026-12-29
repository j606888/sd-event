"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useEvent } from "@/hooks/use-event-detail";
import { usePublicEvent } from "@/hooks/use-public-event";
import { useCreateWalkIn } from "@/hooks/use-registrations";
import { WALK_IN_MISSING_REGISTRATION_KEY } from "@/lib/api/create-walk-in";
import type { EventPurchaseItem, PublicEventData } from "@/types/event";
import {
  computeItemsTotal,
  isBundleItem,
  requiredAttendeeCount,
  seatCountOf,
  findSeatCountMismatch,
} from "@/lib/seat-count";
import { findFlaggedShortfall, normalizeFlagLabel } from "@/lib/attendee-flag";
import { isItemOnSale } from "@/lib/pricing";
import { isComboGroup, priceGroupSelection } from "@/lib/combo-pricing";
import { cn } from "@/lib/utils";
import { ComboLadder, ComboSinglePrice } from "@/components/events/registration/ComboLadder";

const ROLES = ["Leader", "Follower", "Not sure"] as const;

const isRole = (role: string) => (ROLES as readonly string[]).includes(role);

type Participant = { id: string; name: string; role: string; flagged?: boolean };

type WalkInDrawerProps = {
  open: boolean;
  eventId: number;
  /**
   * 管理員為 true，可修改收取金額。
   * 驗票人員為 false：金額改為唯讀（伺服器端同樣會忽略覆寫）。
   */
  canOverrideAmount?: boolean;
  onClose: () => void;
  /** 開啟時先帶入第一位的姓名（在驗票頁搜尋不到這個人時） */
  initialName?: string;
  /** 建立成功後回呼（用於提示或刷新） */
  onSuccess?: () => void;
};

export function WalkInDrawer({
  open,
  eventId,
  canOverrideAmount = true,
  initialName = "",
  onClose,
  onSuccess,
}: WalkInDrawerProps) {
  const t = useTranslations("registration");
  const tCommon = useTranslations("common");
  const tRole = useTranslations("enums.role");
  const eventQuery = useEvent(String(eventId));
  const publicKey = eventQuery.data?.publicKey;
  const publicEventQuery = usePublicEvent(publicKey);
  const event = publicEventQuery.data ?? null;

  const createWalkIn = useCreateWalkIn(String(eventId));

  // ----- 表單狀態 -----
  const seqRef = useRef(0);
  const newParticipant = (): Participant => ({
    id: `p-${seqRef.current++}`,
    name: "",
    // 不預選：預設 Leader 很容易忘了改，L / F 統計就會偏掉
    role: "",
  });

  const [participants, setParticipants] = useState<Participant[]>([newParticipant()]);
  const [contactName, setContactName] = useState("");
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [selectedPlanIds, setSelectedPlanIds] = useState<number[]>([]);
  const [selectedByGroup, setSelectedByGroup] = useState<Record<number, number[]>>({});
  const [amountInput, setAmountInput] = useState("");
  const [amountEdited, setAmountEdited] = useState(false);
  const [autoCheckIn, setAutoCheckIn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** 聯絡人、先不入場：很少用到，平常收起來 */
  const [moreOpen, setMoreOpen] = useState(false);
  const [amountOpen, setAmountOpen] = useState(false);

  // 開啟時重置表單
  useEffect(() => {
    if (open) {
      seqRef.current = 0;
      setParticipants([{ ...newParticipant(), name: initialName }]);
      setContactName("");
      setMoreOpen(false);
      setAmountOpen(false);
      setSelectedPlanId(null);
      setSelectedPlanIds([]);
      setSelectedByGroup({});
      setAmountInput("");
      setAmountEdited(false);
      setAutoCheckIn(true);
      setError(null);
      createWalkIn.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const useGroups = (event?.groups.length ?? 0) > 0;
  const allowMultiple = !!event?.allowMultiplePurchase;
  const effectiveMultiple = useGroups || allowMultiple;

  // 已選項目 id（依模式）
  const selectedItemIds = (): number[] => {
    if (!event) return [];
    if (useGroups) return Object.values(selectedByGroup).flat();
    if (allowMultiple) return selectedPlanIds;
    return selectedPlanId != null ? [selectedPlanId] : [];
  };

  // 項目（單價已由公開 API 依當下時段解析）
  const itemById = new Map<number, EventPurchaseItem>();
  if (event) {
    for (const it of event.purchaseItems) itemById.set(it.id, it);
    for (const g of event.groups) for (const it of g.items) itemById.set(it.id, it);
  }
  const selectedItems = selectedItemIds()
    .map((id) => itemById.get(id))
    .filter((it): it is EventPurchaseItem => it != null);

  // 一般票 單價 × 人數、套票 整組價（與伺服器一致）
  // 組合價（勾幾項算幾項的價）與附贈票，與伺服器一致
  const computedAmount = computeItemsTotal(
    event
      ? priceGroupSelection(event.groups, selectedItemIds(), event.purchaseItems).lines
      : [],
    participants.length
  );
  const itemNameById = new Map(
    (event?.purchaseItems ?? []).map((it) => [it.id, it.name] as const)
  );
  const giftName = (itemId: number) => itemNameById.get(itemId) ?? null;

  // 必選且只有一張票可以買時直接選好，門口少按一下
  useEffect(() => {
    if (!open || !event) return;
    setSelectedByGroup((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const g of event.groups) {
        const onSale = g.items.filter(isItemOnSale);
        const locked = (g.excludesGroupIds ?? []).length > 0;
        if (g.required && !locked && onSale.length === 1 && prev[g.id] === undefined) {
          next[g.id] = [onSale[0].id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    if (event.groups.length === 0) {
      const onSale = event.purchaseItems.filter(isItemOnSale);
      if (onSale.length === 1) {
        if (event.allowMultiplePurchase) setSelectedPlanIds([onSale[0].id]);
        else setSelectedPlanId(onSale[0].id);
      }
    }
  }, [open, event]);

  // 選了套票 → 參加者人數固定為套票人數
  const requiredParticipants = requiredAttendeeCount(selectedItems);
  const bundleItem = selectedItems.find(isBundleItem) ?? null;
  useEffect(() => {
    if (requiredParticipants == null) return;
    setParticipants((prev) => {
      if (prev.length === requiredParticipants) return prev;
      if (prev.length > requiredParticipants) return prev.slice(0, requiredParticipants);
      return [
        ...prev,
        ...Array.from({ length: requiredParticipants - prev.length }, newParticipant),
      ];
    });
  }, [requiredParticipants]);

  // 未手動編輯時，金額隨選取/人數自動更新
  useEffect(() => {
    if (!amountEdited) {
      setAmountInput(computedAmount > 0 ? String(computedAmount) : "");
    }
  }, [computedAmount, amountEdited]);

  // 群組互斥：回傳鎖住本群組的群組（若有）
  const getLockingGroup = (group: PublicEventData["groups"][number]) => {
    if (!event) return null;
    const byId = new Map(event.groups.map((g) => [g.id, g]));
    for (const exId of group.excludesGroupIds ?? []) {
      const other = byId.get(exId);
      if (other && (selectedByGroup[exId]?.length ?? 0) > 0) return other;
    }
    return null;
  };

  const setGroupSelection = (
    group: PublicEventData["groups"][number],
    ids: number[]
  ) => {
    setSelectedByGroup((prev) => {
      const next = { ...prev, [group.id]: ids };
      if (ids.length > 0) {
        for (const exId of group.excludesGroupIds ?? []) next[exId] = [];
      }
      return next;
    });
  };

  // ----- 參加者操作 -----
  const updateParticipant = (id: string, field: "name" | "role", value: string) => {
    setError(null);
    setParticipants((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  };
  const toggleParticipantFlag = (id: string, flagged: boolean) =>
    setParticipants((prev) => prev.map((p) => (p.id === id ? { ...p, flagged } : p)));
  const flagLabel = normalizeFlagLabel(event?.attendeeFlagLabel);
  const addParticipant = () => setParticipants((prev) => [...prev, newParticipant()]);
  const removeParticipant = (id: string) =>
    setParticipants((prev) => (prev.length > 1 ? prev.filter((p) => p.id !== id) : prev));

  const handleSubmit = async () => {
    setError(null);
    if (!event) return;

    const missing = participants.findIndex((p) => !p.name.trim() || !isRole(p.role));
    if (missing >= 0) {
      setError(
        participants[missing].name.trim()
          ? t("walkIn.missingRole", { name: participants[missing].name.trim() })
          : t("walkIn.missingName", { n: missing + 1 })
      );
      return;
    }
    const validParticipants = participants.map((p) => ({
      name: p.name.trim(),
      role: p.role,
      flagged: flagLabel != null && p.flagged === true,
    }));
    const ids = selectedItemIds();
    if (ids.length === 0) {
      setError(t("walkIn.selectItem"));
      return;
    }
    const seatMismatch = findSeatCountMismatch(selectedItems, validParticipants.length);
    if (seatMismatch) {
      setError(t("form.seatCountMismatch", seatMismatch));
      return;
    }
    const flagShortfall = findFlaggedShortfall(
      selectedItems,
      validParticipants.filter((p) => p.flagged).length,
      flagLabel
    );
    if (flagShortfall) {
      setError(t("form.flaggedShortfall", flagShortfall));
      return;
    }
    const name = contactName.trim() || validParticipants[0].name;
    const amountNum = Math.floor(Number(amountInput));

    try {
      await createWalkIn.mutateAsync({
        purchaseItemId: effectiveMultiple ? null : (ids[0] ?? null),
        purchaseItemIds: effectiveMultiple ? ids : [],
        contactName: name,
        attendees: validParticipants,
        totalAmount: Number.isInteger(amountNum) && amountNum > 0 ? amountNum : undefined,
        autoCheckIn,
      });
      onSuccess?.();
      onClose();
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      setError(
        message === WALK_IN_MISSING_REGISTRATION_KEY
          ? t("walkIn.missingRegistrationKey")
          : message || t("walkIn.failed")
      );
    }
  };

  const isLoading = eventQuery.isLoading || publicEventQuery.isLoading;

  const amountText = `NT$ ${(Number(amountInput) || 0).toLocaleString()}`;

  /** 一張票一列；整列都能按，勾選框只是狀態 */
  const ticketRow = ({
    item,
    selected,
    single,
    locked = false,
    hint,
    price,
    onToggle,
  }: {
    item: EventPurchaseItem;
    selected: boolean;
    single: boolean;
    locked?: boolean;
    hint?: string;
    price: ReactNode;
    onToggle: () => void;
  }) => (
    <button
      key={item.id}
      type="button"
      role={single ? "radio" : "checkbox"}
      aria-checked={selected}
      disabled={locked}
      onClick={onToggle}
      className={cn(
        "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl border-2 px-3.5 py-2 text-left disabled:cursor-not-allowed disabled:opacity-50",
        selected ? "border-brand bg-brand-soft" : "border-card-border bg-white"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-6 shrink-0 items-center justify-center border-2",
          single ? "rounded-full" : "rounded-md",
          selected ? "border-ink bg-ink text-white" : "border-gray-400 bg-white"
        )}
      >
        {selected && <Check className="size-4" strokeWidth={3} />}
      </span>
      <WalkInItemName item={item} hint={hint} />
      <span className="shrink-0 text-right text-base font-bold text-ink tabular-nums">{price}</span>
    </button>
  );

  const plainPrice = (item: EventPurchaseItem) =>
    seatCountOf(item) > 1
      ? t("walkIn.priceForSeats", { amount: String(item.amount), seats: seatCountOf(item) })
      : `NT$ ${item.amount.toLocaleString()}`;

  const heading = (n: number, text: string, note?: string) => (
    <h3 className="flex items-baseline gap-2 text-[17px] font-bold text-ink">
      <span>{`${n}. ${text}`}</span>
      {note && <span className="text-[13px] font-medium text-muted-ink">{note}</span>}
    </h3>
  );

  const footer = event && !isLoading && (
    <div className="flex flex-col gap-2.5">
      {error && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      )}
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="text-[15px] text-muted-ink">{t("walkIn.cashDue")}</span>
        {amountOpen ? (
          <span className="flex items-center gap-2">
            <span className="text-base font-bold text-ink">NT$</span>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              autoFocus
              aria-label={t("walkIn.amountLabelEditable")}
              value={amountInput}
              className="h-11 w-32 text-right text-xl font-bold"
              onChange={(e) => {
                setAmountEdited(true);
                setAmountInput(e.target.value);
              }}
            />
          </span>
        ) : (
          <span className="flex items-center gap-2.5">
            <span className="font-display text-2xl font-bold text-ink tabular-nums">{amountText}</span>
            {canOverrideAmount && (
              <button
                type="button"
                onClick={() => setAmountOpen(true)}
                className="h-11 cursor-pointer text-sm font-semibold text-brand-strong underline underline-offset-4"
              >
                {t("walkIn.editAmount")}
              </button>
            )}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => void handleSubmit()}
        disabled={createWalkIn.isPending}
        className="h-14 w-full cursor-pointer rounded-2xl bg-brand text-lg font-bold text-ink transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {createWalkIn.isPending
          ? tCommon("creating")
          : autoCheckIn
            ? t("walkIn.submitAndEnter")
            : t("walkIn.submitOnly")}
      </button>
    </div>
  );

  return (
    <Drawer open={open} onClose={onClose} title={t("walkIn.title")} footer={footer || undefined} showClose>
      {isLoading || !event ? (
        <p className="py-8 text-center text-sm text-gray-500">{tCommon("loading")}</p>
      ) : (
        <div className="flex flex-col gap-7">
          {/* 先問是誰：門口第一句話就是問名字 */}
          <section className="flex flex-col gap-3">
            {heading(1, t("walkIn.whoHeading"))}
            {bundleItem && requiredParticipants != null && (
              <p className="rounded-xl bg-brand-soft p-3 text-[13px] text-ink">
                <span>
                  {t("walkIn.bundleHint", { name: bundleItem.name, count: requiredParticipants })}
                </span>
                {bundleItem.description && (
                  <span className="mt-1 block whitespace-pre-line text-muted-ink">
                    {bundleItem.description}
                  </span>
                )}
              </p>
            )}
            {participants.map((p, index) => (
              <div key={p.id} className="flex flex-col gap-2.5">
                <div className="flex items-end gap-2">
                  <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-semibold text-ink">
                    <span>
                      {participants.length > 1
                        ? t("form.attendeeN", { n: index + 1 })
                        : t("form.namePlaceholder")}
                    </span>
                    <Input
                      placeholder={t("walkIn.namePlaceholder")}
                      value={p.name}
                      autoComplete="off"
                      className="h-12 text-[17px] font-medium md:text-[17px]"
                      onChange={(e) => updateParticipant(p.id, "name", e.target.value)}
                    />
                  </label>
                  {participants.length > 1 && requiredParticipants == null && (
                    <button
                      type="button"
                      onClick={() => removeParticipant(p.id)}
                      className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-ink hover:bg-field hover:text-red-600"
                      aria-label={t("form.removeAttendee")}
                    >
                      <Trash2 className="size-5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("walkIn.roleLabel")}>
                  {ROLES.map((role) => (
                    <button
                      key={role}
                      type="button"
                      role="radio"
                      aria-checked={p.role === role}
                      onClick={() => updateParticipant(p.id, "role", role)}
                      className={cn(
                        "h-12 cursor-pointer rounded-xl border text-[15px] transition-colors",
                        p.role === role
                          ? "border-ink bg-ink font-bold text-white"
                          : "border-card-border bg-white font-medium text-ink"
                      )}
                    >
                      {tRole(role === "Not sure" ? "notSure" : role)}
                    </button>
                  ))}
                </div>
                {flagLabel && (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[15px]">
                    <input
                      type="checkbox"
                      checked={p.flagged === true}
                      onChange={(e) => toggleParticipantFlag(p.id, e.target.checked)}
                      className="size-5 rounded border-gray-300 accent-ink"
                    />
                    {flagLabel}
                  </label>
                )}
              </div>
            ))}
            {requiredParticipants == null && (
              <button
                type="button"
                onClick={addParticipant}
                className="flex h-12 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-gray-400 text-[15px] font-semibold text-brand-strong hover:bg-brand-soft"
              >
                <Plus className="size-4" />
                <span>{t("walkIn.addAnother")}</span>
              </button>
            )}
          </section>

          <section className="flex flex-col gap-3">
            {heading(2, t("walkIn.ticketsHeading"), event.activeTier?.name)}
            {useGroups
              ? event.groups.map((group) => {
                  const lockingGroup = getLockingGroup(group);
                  const locked = lockingGroup != null;
                  const selected = locked ? [] : selectedByGroup[group.id] ?? [];
                  const isSingle = group.selectionMode === "single";
                  // 時段限定票（如早鳥限定已截止）現場不販售，伺服器也會擋
                  const items = group.items.filter(isItemOnSale);
                  if (items.length === 0) return null;
                  // 區塊只有一張票時，規則寫在票上就好，不用再多一行區塊名稱
                  const lone = items.length === 1;
                  const rule = group.required ? t("walkIn.required") : t("walkIn.optional");
                  return (
                    <div key={group.id} className="flex flex-col gap-2">
                      {(!lone || locked) && (
                        <p className="text-sm font-semibold text-ink">
                          <span>{group.title}</span>
                          <span className="ml-2 font-normal text-muted-ink">
                            {locked ? t("walkIn.lockedBy", { group: lockingGroup!.title }) : rule}
                          </span>
                        </p>
                      )}
                      {isComboGroup(group) && !locked && (
                        <ComboLadder group={group} activeCount={selected.length} giftName={giftName} />
                      )}
                      {items.map((item) => {
                        const isSelected = selected.includes(item.id);
                        return ticketRow({
                          item,
                          selected: isSelected,
                          // 可以不選的單選票，再按一次就取消，所以長得像勾選框
                          single: isSingle && group.required,
                          locked,
                          hint: lone ? rule : undefined,
                          price: isComboGroup(group) ? (
                            <ComboSinglePrice group={group} giftName={giftName} compact />
                          ) : (
                            plainPrice(item)
                          ),
                          onToggle: () => {
                            if (isSelected && !(isSingle && group.required)) {
                              setGroupSelection(group, selected.filter((id) => id !== item.id));
                            } else {
                              setGroupSelection(group, isSingle ? [item.id] : [...selected, item.id]);
                            }
                          },
                        });
                      })}
                    </div>
                  );
                })
              : event.purchaseItems.filter(isItemOnSale).map((item) => {
                  const isSelected = allowMultiple
                    ? selectedPlanIds.includes(item.id)
                    : selectedPlanId === item.id;
                  return ticketRow({
                    item,
                    selected: isSelected,
                    single: !allowMultiple,
                    price: plainPrice(item),
                    onToggle: () => {
                      if (allowMultiple) {
                        setSelectedPlanIds((prev) =>
                          isSelected ? prev.filter((id) => id !== item.id) : [...prev, item.id]
                        );
                      } else {
                        setSelectedPlanId(item.id);
                      }
                    },
                  });
                })}
          </section>

          <section className="-mt-3 flex flex-col gap-3">
            <button
              type="button"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((v) => !v)}
              className="flex min-h-11 cursor-pointer items-center gap-1.5 self-start text-sm font-medium text-muted-ink"
            >
              <ChevronDown className={cn("size-4 transition-transform", moreOpen && "rotate-180")} />
              <span>{t("walkIn.more")}</span>
            </button>
            {moreOpen && (
              <>
                <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
                  <span>{t("walkIn.contactLabel")}</span>
                  <Input
                    placeholder={t("walkIn.contactPlaceholder")}
                    value={contactName}
                    className="h-12"
                    onChange={(e) => setContactName(e.target.value)}
                  />
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] text-ink">
                  <input
                    type="checkbox"
                    checked={autoCheckIn}
                    onChange={(e) => setAutoCheckIn(e.target.checked)}
                    className="size-5 accent-ink"
                  />
                  <span>{t("walkIn.autoCheckIn")}</span>
                </label>
              </>
            )}
          </section>
        </div>
      )}
    </Drawer>
  );
}

/** 項目名稱 + 套票人數 / 說明（現場報名用的精簡版） */
function WalkInItemName({ item, hint }: { item: EventPurchaseItem; hint?: string }) {
  const t = useTranslations("registration.walkIn");
  const seats = seatCountOf(item);
  return (
    <span className="min-w-0 flex-1 text-base font-semibold break-words text-ink">
      {item.name}
      {seats > 1 && (
        <span className="ml-1.5 rounded bg-brand/10 px-1 py-0.5 text-xs font-medium text-brand-strong">
          {t("bundleBadge", { seats })}
        </span>
      )}
      {hint && <span className="block text-[13px] font-medium text-muted-ink">{hint}</span>}
      {item.description && (
        <span className="mt-0.5 block whitespace-pre-line text-xs font-normal text-gray-500">
          {item.description}
        </span>
      )}
    </span>
  );
}
