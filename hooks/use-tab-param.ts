"use client";

import { useCallback } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * 順序即顯示順序：開賣後每天在用的（報名狀況、驗票入場、統計）在前，設定類在後。
 * 「報名狀況」是平常看誰報名、付款了沒；「驗票入場」是當天在門口用的，
 * 找人、掃 QR、現場報名都在那一頁。
 * 分頁名稱在元件裡依 id 翻譯（events.tabs.<id>）。
 */
export const EVENT_TABS = [
  { id: "registrations" },
  { id: "door" },
  { id: "stats" },
  { id: "tickets" },
  { id: "basic" },
] as const;

export type EventTabId = (typeof EVENT_TABS)[number]["id"];

const TAB_IDS: readonly string[] = EVENT_TABS.map((t) => t.id);

/** 編輯活動時屬於表單（useEventForm）範圍的分頁 */
export const FORM_TAB_IDS: readonly EventTabId[] = ["basic", "tickets"];

/** 設定類分頁：在分頁列上與日常分頁分開一組 */
export const SETTINGS_TAB_IDS: readonly EventTabId[] = ["tickets", "basic"];

/** 驗票人員只需要驗票入場與報名名單，其餘分頁不開放。 */
export const STAFF_TAB_IDS: readonly EventTabId[] = ["door", "registrations"];

/**
 * 活動詳情頁分頁狀態，同步至網址 `?tab=`：可深連結、重新整理不跳走。
 * 不在 `allowedTabs` 內（或缺少）的 tab 值一律回到 `defaultTab`（沒給或不可用時是
 * 第一個可用分頁）—— 驗票人員直接手打 `?tab=stats` 也會被導回，看不到統計；
 * 舊書籤的 `?tab=verify` 同樣落回預設。
 */
export function useTabParam(
  allowedTabs: readonly EventTabId[] = EVENT_TABS.map((t) => t.id),
  defaultTab?: EventTabId
): [EventTabId, (tab: EventTabId) => void] {
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const raw = searchParams.get("tab");
  const allowed: readonly string[] = allowedTabs.length > 0 ? allowedTabs : TAB_IDS;
  const tab: EventTabId = allowed.includes(raw ?? "")
    ? (raw as EventTabId)
    : defaultTab && allowed.includes(defaultTab)
      ? defaultTab
      : (allowed[0] as EventTabId);

  const setTab = useCallback(
    (next: EventTabId) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", next);
      // 開著某一位的明細（/events/19/12）時切分頁，網址回到 /events/19
      const base = pathname.replace(/^(\/events\/\d+)\/.+$/, "$1");
      // replace：切分頁不堆瀏覽紀錄，「上一頁」直接回活動列表。
      // 用 history 而不是 router：編號網址是另一個路由，換過去會整頁重新載入
      window.history.replaceState(null, "", `${base}?${params.toString()}`);
    },
    [pathname, searchParams]
  );

  return [tab, setTab];
}
