"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ScanLine, Search, UserPlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { UndoToast } from "@/components/ui/undo-toast";
import { useEventStats } from "@/hooks/use-event-stats";
import {
  useCheckIn,
  useRegistrations,
  useUndoCheckIn,
  useUpdateRegistration,
} from "@/hooks/use-registrations";
import { useGuestCheckIn, useGuests } from "@/hooks/use-guests";
import { useReadOnly } from "@/hooks/use-session";
import { checkInSummary } from "@/lib/event-stats-summary";
import { guestMatchesSearch, type EntryRef } from "@/lib/registration-number";
import type { SourceFilter } from "@/lib/registration-list-filters";
import { cn } from "@/lib/utils";
import { SourceFilterBar } from "@/components/events/registration/SourceFilterBar";
import type { EventGuest } from "@/types/guest";
import type { Registration } from "@/types/registration";
import { CheckInSheet } from "./CheckInSheet";
import { DoorGuestRow } from "./DoorGuestRow";
import { DoorRow } from "./DoorRow";

const PAGE_STEP = 50;
/** 名單 API 一次最多給 200 筆；再多就請對方報名字用搜尋 */
const MAX_ROWS = 200;

type DoorCheckInProps = {
  eventId: string;
  /** 管理員為 true；驗票人員為 false：不顯示金額，也不能確認收款 */
  canManage: boolean;
  /** 帶入搜尋框裡的名字，找不到人時不用重打 */
  onWalkIn: (name?: string) => void;
  onViewDetail: (ref: EntryRef) => void;
};

type UndoState = {
  key: number;
  name: string;
  attendeeIds: number[];
  /** 邀請名單的人：沒有 attendee，復原走另一支 API */
  guestId?: number;
  /** 入場時順手確認了收款：復原要一起改回原本的狀態 */
  payment: { registrationId: number; status: string } | null;
};

/**
 * 驗票入場：活動當天在門口用的一頁。
 * 由上到下就是門口的順序——搜尋名字、掃 QR 或現場報名、還沒入場的名單。
 */
export function DoorCheckIn({ eventId, canManage, onWalkIn, onViewDetail }: DoorCheckInProps) {
  const t = useTranslations("events.door");
  const tEvents = useTranslations("events");
  const readOnly = useReadOnly();
  const searchRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [showEntered, setShowEntered] = useState(false);
  const [source, setSource] = useState<SourceFilter>("all");
  const [pageSize, setPageSize] = useState(PAGE_STEP);
  const [target, setTarget] = useState<Registration | null>(null);
  const [undo, setUndo] = useState<UndoState | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const dismissUndo = useCallback(() => setUndo(null), []);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);

  // 桌機一進來就能直接打字找人；手機不自動聚焦，免得鍵盤彈出來蓋住名單
  useEffect(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) searchRef.current?.focus();
  }, []);

  const searching = query.trim().length > 0;
  const { data: stats } = useEventStats(eventId);
  const guestsQuery = useGuests(eventId);
  const allGuests = guestsQuery.data ?? [];
  const guestCheckIn = useGuestCheckIn(eventId);
  const list = useRegistrations(eventId, {
    search,
    page: 1,
    pageSize,
    paymentStatus: "all",
    hiddenFilter: "non_hidden",
    // 搜尋時不分入場了沒：已經入場的人也要找得到，才知道他進去過了
    checkInFilter: search ? "all" : showEntered ? "all_entered" : "not_all",
    couponFilter: "all",
    purchaseItemFilter: "all",
    source,
  });
  // 打字後新結果還沒回來前，畫面上是上一批人，先不讓人按
  const stale = list.isPlaceholderData || search !== query.trim();
  // 已退款的不用入場，平常不佔名單；用名字找得到，門口才知道為什麼不能進
  const onlyGuests = source === "guest";
  const rows = onlyGuests
    ? []
    : (list.data?.registrations ?? []).filter((reg) => search || reg.paymentStatus !== "refunded");
  const total = onlyGuests ? 0 : (list.data?.pagination.total ?? 0);
  const loaded = onlyGuests ? 0 : (list.data?.registrations.length ?? 0);
  const guests =
    source === "all" || onlyGuests
      ? allGuests.filter((g) => (search ? guestMatchesSearch(g, search) : g.checkedIn === showEntered))
      : [];

  const checkIn = useCheckIn(eventId);
  const undoCheckIn = useUndoCheckIn(eventId);
  const updateRegistration = useUpdateRegistration(eventId);

  // 進度與切換鈕上的數字都是「人」，邀請名單也算
  const people = (() => {
    if (!stats || !guestsQuery.data) return null;
    const { online, offline } = stats.bySource;
    const guest = { attendees: allGuests.length, checkedIn: allGuests.filter((g) => g.checkedIn).length };
    return {
      online,
      offline,
      guest,
      all: {
        attendees: online.attendees + offline.attendees + guest.attendees,
        checkedIn: online.checkedIn + offline.checkedIn + guest.checkedIn,
      },
    };
  })();
  const summary = people ? checkInSummary(people.all.attendees, people.all.checkedIn) : null;
  const scoped = people ? checkInSummary(people[source].attendees, people[source].checkedIn) : null;

  /** 受邀的人不用付款，按一下就入場，按錯用底部的「復原」 */
  const enterGuest = async (guest: EventGuest) => {
    setUndo(null);
    setUndoError(null);
    try {
      await guestCheckIn.mutateAsync({ guestId: guest.id, checkedIn: true });
      setUndo((prev) => ({
        key: (prev?.key ?? 0) + 1,
        name: guest.name,
        attendeeIds: [],
        guestId: guest.id,
        payment: null,
      }));
      setQuery("");
    } catch (e) {
      setUndoError(e instanceof Error && e.message ? e.message : t("checkInFailed"));
    }
  };

  const confirmEntry = async (attendeeIds: number[], markPaid: boolean) => {
    if (!target) return;
    const reg = target;
    setUndoError(null);
    if (markPaid) {
      await updateRegistration.mutateAsync({
        registrationId: reg.id,
        patch: { paymentStatus: "confirmed" },
      });
    }
    const done: number[] = [];
    try {
      // 一筆報名通常 1–4 人，依序送即可（與明細頁相同作法）
      for (const id of attendeeIds) {
        await checkIn.mutateAsync(id);
        done.push(id);
      }
    } catch (e) {
      // 前半段已經寫入：確認視窗換成最新狀態，重按時不會再收一次錢、也不會重複入場
      setTarget({
        ...reg,
        paymentStatus: markPaid ? "confirmed" : reg.paymentStatus,
        attendees: reg.attendees.map((a) => (done.includes(a.id) ? { ...a, checkedIn: true } : a)),
      });
      throw e;
    }
    setUndo({
      key: Date.now(),
      name: reg.attendees
        .filter((a) => attendeeIds.includes(a.id))
        .map((a) => a.name)
        .join(t("nameSeparator")),
      attendeeIds,
      payment: markPaid ? { registrationId: reg.id, status: reg.paymentStatus } : null,
    });
    setTarget(null);
    // 清空搜尋，下一位可以直接找
    setQuery("");
  };

  const handleUndo = async () => {
    if (!undo) return;
    const { attendeeIds, guestId, payment } = undo;
    setUndo(null);
    setUndoError(null);
    try {
      if (guestId) await guestCheckIn.mutateAsync({ guestId, checkedIn: false });
      for (const id of attendeeIds) await undoCheckIn.mutateAsync(id);
      if (payment) {
        await updateRegistration.mutateAsync({
          registrationId: payment.registrationId,
          patch: { paymentStatus: payment.status },
        });
      }
    } catch (e) {
      setUndoError(e instanceof Error && e.message ? e.message : t("undoFailed"));
    }
  };

  const segment = (entered: boolean, label: string) => (
    <button
      type="button"
      aria-pressed={showEntered === entered}
      onClick={() => {
        setShowEntered(entered);
        setPageSize(PAGE_STEP);
      }}
      className={cn(
        "h-10 flex-1 cursor-pointer rounded-lg text-sm tabular-nums transition-colors",
        showEntered === entered ? "bg-white font-bold text-ink shadow-xs" : "font-medium text-muted-ink"
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="flex w-full max-w-2xl flex-col gap-3">
      {!searching && summary && (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3 text-sm text-muted-ink">
            <span>
              <span>{t("entered")}</span>{" "}
              <span className="font-display text-lg font-bold text-ink tabular-nums">{summary.entered}</span>{" "}
              <span className="tabular-nums">{t("ofTotal", { total: people?.all.attendees ?? 0 })}</span>
            </span>
            <span className="tabular-nums">{t("notArrived", { count: summary.notEntered })}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-card-border" aria-hidden>
            <div className="h-full rounded-full bg-leader" style={{ width: `${summary.pct}%` }} />
          </div>
        </div>
      )}

      <label className="flex h-14 items-center gap-3 rounded-2xl border-2 border-ink bg-white pl-4 pr-1.5 focus-within:ring-4 focus-within:ring-brand/30">
        <Search className="size-5 shrink-0 text-ink" strokeWidth={2.2} />
        <input
          ref={searchRef}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          aria-label={t("searchAria")}
          placeholder={t("searchPlaceholder")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPageSize(PAGE_STEP);
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-ink outline-none placeholder:text-gray-500 [&::-webkit-search-cancel-button]:hidden"
        />
        {query.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              searchRef.current?.focus();
            }}
            aria-label={t("clearSearch")}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-ink hover:bg-field hover:text-ink"
          >
            <X className="size-5" />
          </button>
        )}
      </label>

      {!searching && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href={`/events/${eventId}/scan`}
              className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-card-border bg-white px-2 text-center text-base font-bold text-ink transition-colors hover:border-ink"
            >
              <ScanLine className="size-5 shrink-0" />
              <span>{t("scan")}</span>
            </Link>
            <WalkInButton
              onClick={() => onWalkIn()}
              disabled={readOnly}
              title={readOnly ? tEvents("readOnly") : undefined}
              label={t("walkIn")}
              className="min-h-14 rounded-2xl px-2 text-base"
            />
          </div>
        </>
      )}
      <SourceFilterBar
        value={source}
        onChange={(next) => {
          setSource(next);
          setPageSize(PAGE_STEP);
        }}
        counts={
          people && {
            all: people.all.attendees,
            online: people.online.attendees,
            offline: people.offline.attendees,
            guest: people.guest.attendees,
          }
        }
      />
      {!searching && (
        <div className="flex gap-0.5 rounded-xl bg-hairline p-0.5">
          {segment(false, t("segmentWaiting", { count: scoped?.notEntered ?? 0 }))}
          {segment(true, t("segmentEntered", { count: scoped?.entered ?? 0 }))}
        </div>
      )}

      {undoError && (
        <p role="alert" className="text-sm text-red-600">
          {undoError}
        </p>
      )}

      {guestsQuery.error && !guestsQuery.data && (
        <p role="alert" className="text-sm text-red-600">
          {guestsQuery.error.message}
        </p>
      )}

      {list.isLoading || (onlyGuests && guestsQuery.isLoading) ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[88px] rounded-2xl" />
          ))}
        </div>
      ) : list.error && !list.data ? (
        <p role="alert" className="py-6 text-sm text-red-600">
          {list.error instanceof Error ? list.error.message : t("loadFailed")}
        </p>
      ) : (
        <div
          className={cn("flex flex-col gap-3 transition-opacity", stale && "pointer-events-none opacity-50")}
          aria-busy={stale}
        >
          {searching && !stale && rows.length + guests.length > 0 && (
            <p className="text-sm text-muted-ink tabular-nums">{t("found", { count: total + guests.length })}</p>
          )}
          {rows.length + guests.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {rows.map((reg) => (
                <DoorRow
                  key={reg.id}
                  registration={reg}
                  showContact={searching}
                  disabled={readOnly || stale}
                  onCheckIn={() => {
                    setUndo(null);
                    setTarget(reg);
                  }}
                  onViewDetail={() => onViewDetail({ kind: "registration", number: reg.number })}
                />
              ))}
              {guests.map((guest) => (
                <DoorGuestRow
                  key={`g${guest.id}`}
                  guest={guest}
                  disabled={readOnly || stale || guestCheckIn.isPending}
                  onCheckIn={() => void enterGuest(guest)}
                  onViewDetail={() => onViewDetail({ kind: "guest", number: guest.number })}
                />
              ))}
            </ul>
          ) : (
            !stale && (
              <p className="py-6 text-center text-[15px] text-muted-ink">
                {searching
                  ? t("noMatch")
                  : scoped && people && people[source].attendees === 0
                  ? t("nobodyHere")
                  : showEntered ? t("nobodyEntered") : t("nobodyWaiting")}
              </p>
            )
          )}
          {loaded < total && pageSize < MAX_ROWS && (
            <button
              type="button"
              onClick={() => setPageSize((n) => Math.min(n + PAGE_STEP, MAX_ROWS))}
              className="h-12 cursor-pointer rounded-xl border border-card-border bg-white text-[15px] font-semibold text-ink hover:border-ink"
            >
              {t("showMore")}
            </button>
          )}
          {loaded < total && pageSize >= MAX_ROWS && (
            <p className="py-2 text-center text-sm text-muted-ink">{t("useSearch")}</p>
          )}
          {searching && !stale && (
            <div className="flex items-center justify-between gap-3 border-t border-card-border pt-3">
              <span className="text-sm text-muted-ink">{t("notFoundHint")}</span>
              <WalkInButton
                // 用電話或 Email 找的就不要帶進姓名欄
                onClick={() => onWalkIn(/[\d@#]/.test(query) ? undefined : query.trim())}
                disabled={readOnly}
                title={readOnly ? tEvents("readOnly") : undefined}
                label={t("walkIn")}
                className="h-12 shrink-0 rounded-xl px-4 text-[15px]"
              />
            </div>
          )}
        </div>
      )}

      {target && (
        <CheckInSheet
          key={target.id}
          registration={target}
          canManage={canManage}
          onClose={() => setTarget(null)}
          onConfirm={confirmEntry}
          onViewDetail={canManage ? () => onViewDetail({ kind: "registration", number: target.number }) : undefined}
        />
      )}

      {undo && (
        <UndoToast
          key={undo.key}
          message={t("enteredToast", { name: undo.name })}
          onUndo={() => void handleUndo()}
          onDismiss={dismissUndo}
        />
      )}
    </div>
  );
}

function WalkInButton({
  label,
  className,
  ...props
}: { label: string } & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "flex cursor-pointer items-center justify-center gap-2 bg-ink font-bold text-white transition-colors hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      {...props}
    >
      <UserPlus className="size-5 shrink-0" />
      <span>{label}</span>
    </button>
  );
}
