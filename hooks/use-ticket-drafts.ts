"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { taipeiDateInput } from "@/lib/format-event-date";
import type { TicketPlan } from "@/lib/ticket-plan";
import {
  EMPTY_TICKET_DRAFTS,
  buildTicketSaveBody,
  groupKeyOf,
  groupRefOf,
  insertTier,
  removeGroupAt,
  removeTier,
  sameTickets,
  type CouponDraft,
  type GroupComboDraft,
  type PriceTierDraft,
  type PurchaseItemDraft,
  type PurchaseItemGroupDraft,
  type TicketDrafts,
} from "@/lib/ticket-draft";

type Loaded = { drafts: TicketDrafts; revision: string; plan: TicketPlan | null };

/** 任何一份讀不到都算失敗：少讀到的部分在儲存時會被當成刪掉 */
async function loadTickets(eventId: number): Promise<Loaded> {
  const get = async (path: string) => {
    const res = await fetch(`/api/events/${eventId}/${path}`, { credentials: "include" });
    if (!res.ok) throw new Error(path);
    return res.json();
  };
  // 版本要最先拿：之後才讀到別人的新修改時，儲存會被擋下，而不是默默蓋掉
  const settings = await get("tickets");
  const [pData, tData, gData, eData, cData, planData] = await Promise.all([
    get("purchase-items"),
    get("price-tiers"),
    get("purchase-item-groups"),
    get("group-exclusions"),
    get("coupons"),
    get("ticket-plan"),
  ]);
  const items = (pData?.purchaseItems ?? []).map(
    (i: {
      id: number;
      name: string;
      amount: number;
      hidden?: boolean;
      groupId?: number | null;
      soldCount?: number;
      soldTickets?: number;
      seatCount?: number;
      description?: string | null;
      minFlagged?: number;
      startAt?: string | null;
      endAt?: string | null;
      locationId?: number | null;
      prices?: { tierId: number; amount: number; available?: boolean }[];
    }) => ({
      id: i.id,
      name: i.name,
      amount: i.amount,
      hidden: Boolean(i.hidden),
      groupId: i.groupId ?? null,
      seatCount: i.seatCount ?? 1,
      description: i.description ?? null,
      minFlagged: i.minFlagged ?? 0,
      startAt: i.startAt ?? null,
      endAt: i.endAt ?? null,
      locationId: i.locationId ?? null,
      soldCount: i.soldCount ?? 0,
      soldTickets: i.soldTickets ?? 0,
      prices: (i.prices ?? []).map((p) => ({
        tierId: p.tierId,
        amount: p.amount,
        available: p.available !== false,
      })),
    })
  );
  const tiers = (tData?.priceTiers ?? []).map(
    (t: { id: number; name: string; endsAt: string | null; }) => ({
      id: t.id,
      name: t.name,
      endsAt: taipeiDateInput(t.endsAt),
    })
  );
  const groupList = (gData?.groups ?? []).map(
    (g: {
      id: number;
      title: string;
      selectionMode: string;
      required: boolean;
      sortOrder: number;
      comboPricing?: boolean;
      combos?: GroupComboDraft[];
    }) => ({
      id: g.id,
      title: g.title,
      selectionMode: g.selectionMode === "multiple" ? "multiple" : "single",
      required: Boolean(g.required),
      comboPricing: Boolean(g.comboPricing),
      combos: (g.combos ?? []).map((c) => ({
        count: c.count,
        title: c.title ?? null,
        amount: c.amount,
        giftItemId: c.giftItemId ?? null,
        prices: (c.prices ?? []).map((p) => ({ tierId: p.tierId, amount: p.amount })),
      })),
    })
  );
  const exclusions = (eData?.exclusions ?? []).map(
    (e: { groupAId: number; groupBId: number }): [string, string] => [
      `id-${e.groupAId}`,
      `id-${e.groupBId}`,
    ]
  );
  const couponList = (cData?.coupons ?? []).map(
    (c: {
      id: number;
      code: string;
      discountType: string;
      value: number;
      usageLimit: number | null;
      usedCount: number;
    }): CouponDraft => ({
      id: c.id,
      code: c.code,
      discountType: c.discountType === "percent" ? "percent" : "fixed",
      value: String(c.value),
      usageLimit: c.usageLimit == null ? "" : String(c.usageLimit),
      usedCount: c.usedCount ?? 0,
    })
  );

  return {
    revision: settings.revision,
    plan: (planData?.plan as TicketPlan | null) ?? null,
    drafts: {
      purchaseItems: items,
      priceTiers: tiers,
      groups: groupList,
      groupExclusions: exclusions,
      coupons: couponList,
      autoCalcAmount: settings.autoCalcAmount === true,
      attendeeFlagLabel: settings.attendeeFlagLabel ?? "",
    },
  };
}

/** 距今 n 天的台北日期字串（date input 用） */
const dateInputInDays = (days: number) =>
  taipeiDateInput(new Date(Date.now() + days * 86_400_000).toISOString());

/** 新增時段的預設截止日：前一段截止日 + 14 天，沒有前一段就用 30 天後 */
function defaultEndsAt(prev: PriceTierDraft | undefined): string {
  const prevMs = prev?.endsAt ? new Date(`${prev.endsAt}T00:00:00+08:00`).getTime() : NaN;
  return Number.isNaN(prevMs)
    ? dateInputInDays(30)
    : taipeiDateInput(new Date(prevMs + 14 * 86_400_000).toISOString());
}

/**
 * 票券設定。`saved` 是現在真正在賣的樣子，`drafts` 是編輯畫面上的修改；
 * 所有修改都只動 drafts，按「儲存」才整份一起寫入（PUT /api/events/[eventId]/tickets）。
 */
export function useTicketDrafts(eventId: number) {
  const t = useTranslations("eventForm");
  const tTemplates = useTranslations("eventForm.templates");
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [saved, setSaved] = useState<TicketDrafts>(EMPTY_TICKET_DRAFTS);
  const [drafts, setDrafts] = useState<TicketDrafts>(EMPTY_TICKET_DRAFTS);
  const [revision, setRevision] = useState("");
  const [ticketPlan, setTicketPlan] = useState<TicketPlan | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const dirty = useMemo(() => !sameTickets(saved, drafts), [saved, drafts]);
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  /** 重新讀目前的票券。讀回來時已經有還沒儲存的修改就不套用，除非 force（剛儲存完） */
  const reload = useCallback(
    (force = false) =>
      loadTickets(eventId).then(
        (loaded) => {
          if (dirtyRef.current && !force) return;
          setSaved(loaded.drafts);
          setDrafts(loaded.drafts);
          setRevision(loaded.revision);
          setTicketPlan(loaded.plan);
          setStatus("ready");
        },
        () => setStatus("error")
      ),
    [eventId]
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  /** 放棄修改，回到現在真正在賣的樣子 */
  const reset = () => {
    setDrafts(saved);
    setSaveError(null);
  };

  const put = async (path: string, body: unknown): Promise<string | null> => {
    try {
      const res = await fetch(`/api/events/${eventId}/${path}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return data.error || t("errors.updateFailed");
      }
    } catch {
      return t("errors.updateFailed");
    }
    // 草稿活動頁的「發布」要看有沒有票（useDraftReadiness）
    queryClient.invalidateQueries({ queryKey: ["eventPurchaseItems", eventId] });
    await reload(true);
    return null;
  };

  /** 儲存整份修改；成功回 true */
  const save = async (): Promise<boolean> => {
    setSaving(true);
    setSaveError(null);
    const error = await put("tickets", { ...buildTicketSaveBody(drafts), revision });
    setSaveError(error);
    setSaving(false);
    return error === null;
  };

  /** 套用問答的答案（直接生效）。回傳錯誤訊息，成功回 null */
  const applyTicketPlan = (plan: TicketPlan) => put("ticket-plan", { plan });

  const patchItem = (index: number, patch: Partial<PurchaseItemDraft>) =>
    setDrafts((d) => ({
      ...d,
      purchaseItems: d.purchaseItems.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  const removeItem = (index: number) =>
    setDrafts((d) => ({ ...d, purchaseItems: d.purchaseItems.filter((_, i) => i !== index) }));
  const addItem = (groupKey: string | null) =>
    setDrafts((d) => ({
      ...d,
      purchaseItems: [...d.purchaseItems, { name: "", amount: null, prices: [], ...groupRefOf(groupKey ?? "") }],
    }));

  const patchTier = (index: number, patch: Partial<PriceTierDraft>) =>
    setDrafts((d) => ({
      ...d,
      priceTiers: d.priceTiers.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)),
    }));

  /**
   * 時段取第一個還沒截止的，所以最後一段必須是唯一沒有截止日的；
   * 新的一段一律插在最後一段之前。第一次分時段就直接給「早鳥 + 現場」兩段。
   */
  const addTier = () =>
    setDrafts((d) => {
      if (d.priceTiers.length === 0) {
        const withDoor = insertTier(d, 0, { name: tTemplates("door"), endsAt: "" });
        return insertTier(withDoor, 0, { name: tTemplates("earlyBird"), endsAt: dateInputInDays(30) });
      }
      const at = d.priceTiers.length - 1;
      return insertTier(d, at, { name: t("defaults.newTier"), endsAt: defaultEndsAt(d.priceTiers[at - 1]) });
    });

  const patchGroup = (index: number, patch: Partial<PurchaseItemGroupDraft>) =>
    setDrafts((d) => ({ ...d, groups: d.groups.map((g, i) => (i === index ? { ...g, ...patch } : g)) }));

  const patchCombo = (index: number, count: number, patch: Partial<GroupComboDraft>) =>
    setDrafts((d) => ({
      ...d,
      groups: d.groups.map((g, i) => {
        if (i !== index) return g;
        const combos = g.combos ?? [];
        const row = combos.find((c) => c.count === count) ?? {
          count,
          title: null,
          amount: null,
          giftItemId: null,
          prices: [],
        };
        return {
          ...g,
          combos: [...combos.filter((c) => c.count !== count), { ...row, ...patch }].sort((a, b) => a.count - b.count),
        };
      }),
    }));

  /** 新增一區。原本沒有分區時，現有的票先放進第一區，不然會變成「未分組」而從報名頁消失 */
  const addGroup = (allowMultiple: boolean) =>
    setDrafts((d) => {
      const added: PurchaseItemGroupDraft = { title: "", selectionMode: "multiple", required: false };
      if (d.groups.length > 0 || d.purchaseItems.length === 0) return { ...d, groups: [...d.groups, added] };
      return {
        ...d,
        groups: [
          {
            title: t("defaults.firstGroup"),
            selectionMode: allowMultiple ? "multiple" : "single",
            required: true,
          },
          added,
        ],
        purchaseItems: d.purchaseItems.map((item) => ({ ...item, ...groupRefOf(groupKeyOf({}, 0)) })),
      };
    });

  const addExclusion = (a: string, b: string) =>
    setDrafts((d) => ({ ...d, groupExclusions: [...d.groupExclusions, [a, b]] }));
  const removeExclusion = (a: string, b: string) =>
    setDrafts((d) => ({
      ...d,
      groupExclusions: d.groupExclusions.filter((pair) => !(pair.includes(a) && pair.includes(b))),
    }));

  const addCoupon = () =>
    setDrafts((d) => ({
      ...d,
      coupons: [...d.coupons, { code: "", discountType: "fixed", value: "", usageLimit: "" }],
    }));
  const patchCoupon = (index: number, patch: Partial<CouponDraft>) =>
    setDrafts((d) => ({ ...d, coupons: d.coupons.map((c, i) => (i === index ? { ...c, ...patch } : c)) }));
  const removeCoupon = (index: number) =>
    setDrafts((d) => ({ ...d, coupons: d.coupons.filter((_, i) => i !== index) }));

  return {
    status,
    saved,
    drafts,
    dirty,
    saving,
    saveError,
    ticketPlan,
    reload,
    reset,
    save,
    applyTicketPlan,
    patchItem,
    removeItem,
    addItem,
    patchTier,
    addTier,
    removeTier: (index: number) => setDrafts((d) => removeTier(d, index)),
    patchGroup,
    patchCombo,
    addGroup,
    removeGroup: (index: number) => setDrafts((d) => removeGroupAt(d, index)),
    addExclusion,
    removeExclusion,
    addCoupon,
    patchCoupon,
    removeCoupon,
    setAutoCalcAmount: (autoCalcAmount: boolean) => setDrafts((d) => ({ ...d, autoCalcAmount })),
    setAttendeeFlagLabel: (attendeeFlagLabel: string) => setDrafts((d) => ({ ...d, attendeeFlagLabel })),
  };
}

export type TicketDraftsForm = ReturnType<typeof useTicketDrafts>;
