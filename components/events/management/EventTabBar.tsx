"use client";

import { Fragment } from "react";
import { ChartColumn, Info, List, Ticket, TicketCheck, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { EVENT_TABS, SETTINGS_TAB_IDS, type EventTabId } from "@/hooks/use-tab-param";
import { cn } from "@/lib/utils";

type EventTabBarProps = {
  activeTab: EventTabId;
  onSelect: (tab: EventTabId) => void;
  registrationCount: number;
  /** 可見分頁；預設全部。驗票人員只拿到 STAFF_TAB_IDS */
  tabIds?: readonly EventTabId[];
};

const ICONS: Record<EventTabId, LucideIcon> = {
  registrations: List,
  door: TicketCheck,
  stats: ChartColumn,
  tickets: Ticket,
  basic: Info,
};

/**
 * 活動管理頁分頁導覽：每一頁都一樣大、一樣顯眼。
 * - sm 以上：上方水平分頁，全部靠左，每天在用的與活動本身的設定之間只有一條細線
 * - 手機：固定底部導覽列，五頁都直接點得到
 */
export function EventTabBar({ activeTab, onSelect, registrationCount, tabIds }: EventTabBarProps) {
  const t = useTranslations("events");
  const tabs = EVENT_TABS.filter((tab) => !tabIds || tabIds.includes(tab.id));

  return (
    <>
      <div className="hidden items-center border-b border-hairline sm:flex">
        {tabs.map((tab, i) => {
          const active = activeTab === tab.id;
          const Icon = ICONS[tab.id];
          return (
            <Fragment key={tab.id}>
              {i > 0 && tab.id === SETTINGS_TAB_IDS[0] && (
                <span className="mx-2 h-5 w-px shrink-0 bg-card-border" aria-hidden />
              )}
              <button
                type="button"
                onClick={() => onSelect(tab.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-12 cursor-pointer items-center gap-2 px-2.5 text-[15px] font-semibold whitespace-nowrap transition-colors lg:px-3.5",
                  active ? "text-ink" : "text-muted-ink hover:text-ink"
                )}
              >
                <Icon className="hidden size-[18px] shrink-0 md:block" aria-hidden />
                <span>{t(`tabs.${tab.id}`)}</span>
                {tab.id === "registrations" && registrationCount > 0 && (
                  <span className="rounded-full bg-field px-2 py-px font-display text-xs font-semibold text-ink tabular-nums">
                    {registrationCount}
                  </span>
                )}
                {active && <span className="absolute inset-x-0 bottom-0 h-[3px] bg-brand" aria-hidden />}
              </button>
            </Fragment>
          );
        })}
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-hairline bg-white/95 px-1 pt-1 backdrop-blur pb-[max(0.375rem,env(safe-area-inset-bottom))] sm:hidden"
        aria-label={t("tabBar.navLabel")}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          const Icon = ICONS[tab.id];
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelect(tab.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-[52px] min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 transition-colors",
                active ? "text-ink" : "text-muted-ink"
              )}
            >
              <span
                className={cn(
                  "flex h-[26px] w-13 items-center justify-center rounded-full",
                  active && "bg-brand-soft text-brand-strong"
                )}
              >
                <Icon className="size-5" strokeWidth={active ? 2.2 : 1.8} aria-hidden />
              </span>
              <span className={cn("text-xs leading-tight", active && "font-bold")}>{t(`tabs.${tab.id}`)}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
