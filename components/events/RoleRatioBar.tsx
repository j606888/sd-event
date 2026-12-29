"use client";

import { useTranslations } from "next-intl";
import { roleRatio, type RoleCounts } from "@/lib/event-stats-summary";

/**
 * Leader / Follower 比例條：兩段顏色 + 兩邊人數 + 比數。
 * 尚未確定的人不進比例條，有的話另外寫一行，免得人數對不起來。
 */
export function RoleRatioBar({ counts }: { counts: RoleCounts }) {
  const t = useTranslations("events.stats");
  const { Leader: leader, Follower: follower, "Not sure": notSure } = counts;
  const ratio = roleRatio(leader, follower);

  return (
    <span className="flex flex-col gap-2">
      <span className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-field" aria-hidden>
        {leader > 0 && <span className="bg-leader" style={{ flex: leader }} />}
        {follower > 0 && <span className="bg-follower/55" style={{ flex: follower }} />}
      </span>
      <span className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-leader">
          <span>{t("role.Leader")}</span>{" "}
          <span className="font-display text-base font-bold tabular-nums">{leader}</span>
        </span>
        {ratio && <span className="font-display text-muted-ink tabular-nums">{ratio}</span>}
        <span className="text-follower">
          <span>{t("role.Follower")}</span>{" "}
          <span className="font-display text-base font-bold tabular-nums">{follower}</span>
        </span>
      </span>
      {notSure > 0 && (
        <span className="text-[13px] text-muted-ink">{t("notSureCount", { count: notSure })}</span>
      )}
    </span>
  );
}
