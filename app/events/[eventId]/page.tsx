"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { EventEditTabs } from "@/components/events/management/EventEditTabs";
import { EventTabBar } from "@/components/events/management/EventTabBar";
import { EventStats } from "@/components/events/management/EventStats";
import { DraftChecklist, useDraftReadiness } from "@/components/events/management/DraftChecklist";
import { DoorCheckIn } from "@/components/events/door/DoorCheckIn";
import { WalkInDrawer } from "@/components/events/management/WalkInDrawer";
import { RegistrationEditDrawer } from "@/components/events/management/RegistrationEditDrawer";
import { RegistrationsList } from "@/components/events/registration/RegistrationsList";
import { EventNumbersStrip } from "@/components/events/registration/EventNumbersStrip";
import { GuestDetail } from "@/components/events/registration/GuestDetail";
import { GuestDrawer } from "@/components/events/management/GuestDrawer";
import { OfflineDrawer } from "@/components/events/management/OfflineDrawer";
import { RegistrationDetail, RegistrationDetailSkeleton } from "@/components/events/registration/RegistrationDetail";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Check, Link2, UserPlus } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEvent } from "@/hooks/use-event-detail";
import { useEntryRef } from "@/hooks/use-entry-ref";
import { useEventStats } from "@/hooks/use-event-stats";
import { useGuests } from "@/hooks/use-guests";
import { useReadOnly } from "@/hooks/use-session";
import { useTeamRole } from "@/hooks/use-team-role";
import { useMediaQuery } from "@/hooks/use-media-query";
import { isEventDay } from "@/lib/event-day";
import { getEventDateLabel } from "@/lib/format-event-date";
import { entryLabel, entryPath, guestMatchesSearch, type EntryRef } from "@/lib/registration-number";
import { cn } from "@/lib/utils";
import { EVENT_TABS, FORM_TAB_IDS, STAFF_TAB_IDS, useTabParam } from "@/hooks/use-tab-param";
import {
  useRegistrations,
  useRegistrationDetail,
  useUndoReject,
  useUpdateRegistration,
  useCheckIn,
  useUndoCheckIn,
  useResendConfirmationEmail,
  useRefundRegistration,
} from "@/hooks/use-registrations";
import type { PaymentFilter, CheckInFilter, HiddenFilter, CouponFilter, PurchaseItemFilter, SourceFilter } from "@/lib/registration-list-filters";

function EventDetailSkeleton() {
  return (
    <div className="flex w-full max-w-7xl flex-1 flex-col">
      <div className="px-4 pt-4 pb-3 md:px-8 md:pt-5">
        <Skeleton className="mb-2 h-3.5 w-16" />
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-9 w-24 rounded-full" />
        </div>
      </div>
      <div className="flex border-b border-hairline px-4 md:px-8">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-10 w-16 mx-2 my-1.5 rounded" />
        ))}
      </div>
      <div className="flex-1 px-4 py-5 md:px-8 space-y-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-10 w-full rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}

const ALL_TAB_IDS = EVENT_TABS.map((t) => t.id);

function EventDetailPageInner() {
  const params = useParams();
  const eventId = params?.eventId as string;
  const t = useTranslations("events.detail");
  const tEvents = useTranslations("events");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const readOnly = useReadOnly();
  // 驗票人員只看得到驗票與報名名單，且名單上不顯示任何金額
  const { isAdmin, isLoading: roleLoading } = useTeamRole();
  const allowedTabs = isAdmin ? ALL_TAB_IDS : STAFF_TAB_IDS;

  const [shareCopied, setShareCopied] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  // 開著哪一位的明細以網址為準：/events/19/12、/events/19/g1
  const { entryRef, open: openEntry, close: closeEntry } = useEntryRef(eventId);
  const selectedNumber = entryRef?.kind === "registration" ? entryRef.number : null;
  const selectedGuestNumber = entryRef?.kind === "guest" ? entryRef.number : null;
  /** 跨頁前後筆導覽：換頁後要自動選取該頁的頭或尾 */
  const [pendingEdgeSelect, setPendingEdgeSelect] = useState<
    "first" | "last" | null
  >(null);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInName, setWalkInName] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [offlineOpen, setOfflineOpen] = useState(false);
  /** 邀請名單的表單：新增，或編輯目前開著的這一位 */
  const [guestForm, setGuestForm] = useState<"add" | "edit" | null>(null);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  // Filter / search state
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [checkInFilter, setCheckInFilter] = useState<CheckInFilter>("all");
  const [hiddenFilter, setHiddenFilter] = useState<HiddenFilter>("non_hidden");
  const [couponFilter, setCouponFilter] = useState<CouponFilter>("all");
  const [purchaseItemFilter, setPurchaseItemFilter] = useState<PurchaseItemFilter>("all");
  const [source, setSource] = useState<SourceFilter>(selectedGuestNumber !== null ? "guest" : "all");
  const [page, setPage] = useState(1);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Reset page when search or filters change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, paymentFilter, checkInFilter, hiddenFilter, couponFilter, purchaseItemFilter, source]);

  // Server state
  const eventQuery = useEvent(eventId);
  const event = eventQuery.data;
  const { data: stats } = useEventStats(eventId);

  // 分頁狀態同步至網址 ?tab=，可深連結、重新整理不跳走。
  // 草稿活動的發布待辦清單在「報名狀況」。
  const [tabParam, setTab] = useTabParam(
    allowedTabs,
    // 活動當天、以及只負責驗票的人，一進來就是驗票入場；其他時候先看報名狀況
    !isAdmin || (event && isEventDay(event.startAt, event.endAt)) ? "door" : "registrations"
  );
  // 網址帶編號時一律顯示明細所在的「報名狀況」
  const activeTab = entryRef ? "registrations" : tabParam;
  const readiness = useDraftReadiness(event, isAdmin);
  const publishBlocked = (readiness.missing?.length ?? 0) > 0;
  // lg 以上明細開在名單右側；以下整頁切換
  const isWide = useMediaQuery("(min-width: 1024px)");

  const registrationsParams = {
    search: debouncedSearch,
    page,
    pageSize: 50,
    paymentStatus: paymentFilter,
    hiddenFilter,
    checkInFilter,
    couponFilter,
    purchaseItemFilter,
    source,
  };

  const registrationsQuery = useRegistrations(eventId, registrationsParams);
  const registrationsData = registrationsQuery.data;

  const registrationDetailQuery = useRegistrationDetail(eventId, selectedNumber);
  const selectedRegistration = registrationDetailQuery.data ?? null;
  const selectedRegistrationId = selectedRegistration?.id ?? null;

  const guestsQuery = useGuests(eventId);
  const allGuests = guestsQuery.data ?? [];
  const selectedGuest = allGuests.find((g) => g.number === selectedGuestNumber) ?? null;

  const updateRegistration = useUpdateRegistration(eventId);
  const undoReject = useUndoReject(eventId);
  const refundRegistration = useRefundRegistration(eventId);
  const checkInMutation = useCheckIn(eventId);
  const undoCheckInMutation = useUndoCheckIn(eventId);
  const resendConfirmation = useResendConfirmationEmail(eventId);

  // 跨頁前後筆導覽：新的一頁載入後，把選取落在該頁的頭或尾
  useEffect(() => {
    if (!pendingEdgeSelect || registrationsQuery.isFetching) return;
    const rows = registrationsData?.registrations ?? [];
    if (rows.length === 0) {
      setPendingEdgeSelect(null);
      return;
    }
    const target =
      pendingEdgeSelect === "first" ? rows[0] : rows[rows.length - 1];
    openEntry({ kind: "registration", number: target.number });
    setPendingEdgeSelect(null);
  }, [openEntry, pendingEdgeSelect, registrationsQuery.isFetching, registrationsData]);

  // Derived values
  const registrations = registrationsData?.registrations ?? [];
  const pageSizeValue = registrationsData?.pagination?.pageSize ?? 50;
  const matchedTotal = registrationsData?.pagination?.total ?? registrations.length;
  const selectedIndexInPage = registrations.findIndex(
    (r) => r.number === selectedNumber
  );
  /**
   * 前後筆導覽是跨頁的：畫面上顯示的是「第 N / 全部符合筆數」，
   * 走到當前頁邊界時換頁並選新頁的第一／最後一筆。
   */
  const selectedGlobalIndex =
    selectedIndexInPage < 0
      ? -1
      : (page - 1) * pageSizeValue + selectedIndexInPage;
  const visibleRegistrationCount =
    hiddenFilter === "non_hidden"
      ? registrationsData?.pagination?.total ?? 0
      : registrationsData?.registrations?.length ?? 0;

  // 邀請名單排在報名後面（最後一頁）；挑了付款、票券這類只有報名才有的條件就不列
  const isLastPage = page * pageSizeValue >= matchedTotal;
  const onlyRegistrationFilters =
    paymentFilter !== "all" || couponFilter !== "all" || purchaseItemFilter !== "all" || hiddenFilter === "hidden";
  const listedGuests =
    source === "guest"
      ? allGuests.filter((g) => guestMatchesSearch(g, debouncedSearch))
      : source === "all" && isLastPage && !onlyRegistrationFilters && !registrationsQuery.isLoading
        ? allGuests.filter(
            (g) =>
              guestMatchesSearch(g, debouncedSearch) &&
              (checkInFilter === "all" ||
                (checkInFilter === "all_entered" ? g.checkedIn : checkInFilter !== "partial" && !g.checkedIn))
          )
        : [];
  const sourceCounts =
    stats && guestsQuery.data
      ? {
          all: stats.bySource.online.registrations + stats.bySource.offline.registrations + allGuests.length,
          online: stats.bySource.online.registrations,
          offline: stats.bySource.offline.registrations,
          guest: allGuests.length,
        }
      : null;
  const sourcePayments =
    source === "online" || source === "offline" ? stats?.bySource[source].payments : stats?.paymentCounts;

  const sourceAttendees =
    source === "online" || source === "offline" ? stats?.bySource[source].attendees : stats?.totalAttendees;

  const openDetail = (ref: EntryRef) => {
    setAddedNotice(null);
    openEntry(ref);
    // 手機的明細是整頁切換，要從頭看起
    if (!isWide) window.scrollTo(0, 0);
  };

  /** 新增完把名單切到剛剛加的那一類，並清掉會擋住他的條件 */
  const showAdded = (nextSource: SourceFilter, label: string) => {
    setSource(nextSource);
    setSearchQuery("");
    setPaymentFilter("all");
    setCheckInFilter("all");
    setHiddenFilter("non_hidden");
    setCouponFilter("all");
    setPurchaseItemFilter("all");
    setAddedNotice(label);
  };

  const openWalkIn = (name = "") => {
    setWalkInName(name);
    setWalkInOpen(true);
  };

  const handleShare = () => {
    if (!event) return;
    navigator.clipboard.writeText(`${window.location.origin}/e/${event.publicKey}`).then(() => {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    });
  };

  const handlePublish = async () => {
    setPublishing(true);
    setPublishError(null);
    try {
      const res = await fetch(`/api/events/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: "published" }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || t("publishFailed"));
      }
      queryClient.invalidateQueries({ queryKey: ["event", eventId] });
      queryClient.invalidateQueries({ queryKey: ["events"] });
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : t("publishFailed"));
    } finally {
      setPublishing(false);
    }
  };

  // 統計分頁的款項／入場／報名項目點下去，跳到「報名者」並套用對應篩選。
  // 未指定的篩選重設為「全部」，避免上次留下的條件把結果篩空。
  const handleStatsDrillDown = ({
    payment,
    checkIn,
    purchaseItemId,
  }: {
    payment?: PaymentFilter;
    checkIn?: CheckInFilter;
    purchaseItemId?: number;
  }) => {
    setPaymentFilter(payment ?? "all");
    setCheckInFilter(checkIn ?? "all");
    setPurchaseItemFilter(purchaseItemId ?? "all");
    setSource("all");
    setPage(1);
    setTab("registrations");
  };

  // 依目前篩選條件匯出 CSV（GET + cookie 認證，瀏覽器直接下載）
  const handleExportCsv = () => {
    const qs = new URLSearchParams({
      ...(debouncedSearch && { search: debouncedSearch }),
      paymentStatus: paymentFilter,
      hiddenFilter,
      checkInFilter,
      couponFilter,
      source,
      ...(purchaseItemFilter !== "all" && { purchaseItemId: String(purchaseItemFilter) }),
    });
    window.location.href = `/api/events/${eventId}/registrations/export?${qs}`;
  };

  // 角色未知前先顯示骨架，避免驗票人員閃過一瞬間的管理分頁與金額
  if (eventQuery.isLoading || roleLoading) {
    return <EventDetailSkeleton />;
  }

  if (eventQuery.error || !event) {
    return (
      <div className="min-h-screen p-6">
        <p className="text-red-500">
          {eventQuery.error instanceof Error
            ? eventQuery.error.message
            : t("notFound")}
        </p>
        <Link href="/events" className="mt-2 inline-block text-brand-strong underline">
          {t("backToList")}
        </Link>
      </div>
    );
  }

  const isFormTab = isAdmin && (FORM_TAB_IDS as readonly string[]).includes(activeTab);

  return (
    <div className="flex w-full max-w-7xl flex-1 flex-col">
      <div className="px-4 pt-1.5 pb-3 sm:pt-4 md:px-8 md:pt-5">
        {/* 麵包屑返回：桌機慣例放在標題上方左側 */}
        <div className="flex min-h-10 items-center justify-between gap-3 sm:mb-1.5 sm:min-h-0">
          <Link
            href="/events"
            className="group inline-flex min-h-10 items-center gap-1 text-[13px] font-medium text-muted-ink transition-colors hover:text-ink sm:min-h-0 sm:text-xs"
          >
            <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>{t("allEvents")}</span>
          </Link>
          {/* 手機：分享收進返回列，不另外佔一排，也只在看報名狀況時出現 */}
          {activeTab === "registrations" && (
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-sm font-semibold text-brand-strong sm:hidden"
            >
              {shareCopied ? <Check className="size-4" /> : <Link2 className="size-4" />}
              <span>{shareCopied ? t("linkCopied") : t("shareForm")}</span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-2.5">
              {/* 名稱要看得到完整的：團隊常同時有好幾場名字很像的活動 */}
              <h1 className="min-w-0 font-display text-lg leading-snug font-bold break-words text-ink sm:text-xl md:text-[28px] md:leading-tight">
                {event.title}
              </h1>
              {/* 手機：狀態和日期同一排，名單才能往上靠 */}
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {event.status === "draft" ? (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-butter-soft px-2.5 py-0.5 text-xs font-bold text-butter-ink">
                    <span className="size-1.5 rounded-full bg-butter" aria-hidden />
                    <span>{tEvents("status.draft")}</span>
                  </span>
                ) : new Date(event.endAt) < new Date() ? (
                  <span className="inline-flex shrink-0 items-center rounded-full bg-field px-2.5 py-0.5 text-xs font-bold text-muted-ink">
                    {tEvents("status.ended")}
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand-strong">
                    <span className="size-1.5 rounded-full bg-brand" aria-hidden />
                    <span>{tEvents("status.active")}</span>
                  </span>
                )}
                <span className="text-sm text-muted-ink sm:hidden">
                  {getEventDateLabel(event.startAt, event.endAt, locale)}
                </span>
              </div>
            </div>
            <p className="mt-0.5 hidden text-sm text-muted-ink sm:block">
              {getEventDateLabel(event.startAt, event.endAt, locale)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleShare}
              className={cn(
                "hidden h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-sm font-medium transition-colors sm:inline-flex",
                shareCopied
                  ? "border-brand bg-brand-soft text-brand-strong"
                  : "border-gray-300 bg-white text-ink hover:border-ink"
              )}
            >
              {shareCopied ? <Check className="size-4" /> : <Link2 className="size-4" />}
              <span>{shareCopied ? t("linkCopied") : t("shareForm")}</span>
            </button>
            {event.status === "draft" && isAdmin ? (
              <button
                type="button"
                onClick={handlePublish}
                disabled={publishing || readOnly || publishBlocked}
                title={
                  readOnly
                    ? tEvents("readOnly")
                    : publishBlocked
                      ? tEvents("draftChecklist.publishBlocked", { count: readiness.missing?.length ?? 0 })
                      : undefined
                }
                className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-butter px-4 text-sm font-bold text-ink transition-colors hover:bg-butter-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {publishing ? t("publishing") : t("publish")}
              </button>
            ) : isAdmin && activeTab === "registrations" ? null : (
              /* 管理員在「報名狀況」用名單上的「新增」；其他分頁 sm 以上才有這顆 */
              <button
                type="button"
                onClick={() => openWalkIn()}
                disabled={readOnly}
                title={readOnly ? tEvents("readOnly") : undefined}
                className="hidden h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-bold text-ink transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 sm:inline-flex"
              >
                <UserPlus className="size-4" />
                <span>{t("walkIn")}</span>
              </button>
            )}
          </div>
        </div>
      </div>
      {publishError && (
        <p className="flex items-center gap-1.5 px-4 pb-2 text-sm text-red-600 md:px-8">
          <span className="size-1.5 shrink-0 rounded-full bg-red-500" aria-hidden />
          <span>{publishError}</span>
        </p>
      )}
      {event.status === "draft" && (
        <p className="flex items-center gap-1.5 px-4 pb-2 text-xs text-butter-ink md:px-8">
          <span className="size-1.5 shrink-0 rounded-full bg-butter" aria-hidden />
          <span>{t("draftNotice")}</span>
        </p>
      )}
      {/* 分頁導覽：sm 以上為上方分頁，手機為固定底部導覽列 */}
      <div className="px-4 md:px-8">
        <EventTabBar
          activeTab={activeTab}
          tabIds={allowedTabs}
          registrationCount={visibleRegistrationCount}
          onSelect={setTab}
        />
      </div>

      {/* Tab content（手機底部預留導覽列高度） */}
      <div className="flex-1 px-4 pt-3 pb-28 sm:pt-5 sm:pb-8 md:px-8 md:pt-6">
        {/* 表單三分頁常駐 mounted：未儲存的編輯在切到其他分頁時不會消失 */}
        {isAdmin && (
        <div className={isFormTab ? "" : "hidden"}>
          <EventEditTabs
            teamId={event.teamId}
            eventId={event.id}
            initialData={event}
            activeTab={activeTab}
            setTab={setTab}
            onSaveSuccess={() =>
              queryClient.invalidateQueries({ queryKey: ["event", eventId] })
            }
          />
        </div>
        )}
        {activeTab === "registrations" && (
          <div className="space-y-4">
            {isAdmin && event.status === "draft" && entryRef === null && (
              <DraftChecklist
                event={event}
                readiness={readiness}
                onGoTab={(tab) => setTab(tab)}
              />
            )}
            {/* 明細開著時手機只看明細；桌機名單與數字列一直都在 */}
            <div className={cn(entryRef !== null && "hidden lg:block")}>
              <EventNumbersStrip eventId={eventId} />
            </div>
            <div
              className={cn(
                "grid items-start gap-5",
                entryRef !== null && "lg:grid-cols-[minmax(0,1fr)_380px]"
              )}
            >
              <div
                className={cn(
                  "min-w-0 space-y-3",
                  entryRef !== null && "hidden lg:block"
                )}
              >
                {addedNotice && (
                  <p
                    role="status"
                    className="flex items-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-[15px] font-semibold text-brand-strong"
                  >
                    <Check className="size-4 shrink-0" strokeWidth={3} />
                    <span className="min-w-0 break-words">{addedNotice}</span>
                  </p>
                )}
                {source === "guest" && guestsQuery.error && !guestsQuery.data && (
                  <p role="alert" className="text-sm text-red-600">
                    {guestsQuery.error.message}
                  </p>
                )}
                <RegistrationsList
                  eventId={eventId}
                  registrations={registrations}
                  canManage={isAdmin}
                  selectedNumber={selectedNumber}
                  onSelect={(number) => openDetail({ kind: "registration", number })}
                  source={source}
                  onSourceChange={setSource}
                  sourceCounts={sourceCounts}
                  attendeeCount={sourceAttendees}
                  refundedCount={stats?.refundedCount}
                  guests={listedGuests}
                  selectedGuestNumber={selectedGuestNumber}
                  onSelectGuest={(number) => openDetail({ kind: "guest", number })}
                  onAddOffline={isAdmin ? () => setOfflineOpen(true) : undefined}
                  onAddGuest={isAdmin ? () => setGuestForm("add") : undefined}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  paymentFilter={paymentFilter}
                  onPaymentFilterChange={setPaymentFilter}
                  checkInFilter={checkInFilter}
                  onCheckInFilterChange={setCheckInFilter}
                  hiddenFilter={hiddenFilter}
                  onHiddenFilterChange={setHiddenFilter}
                  couponFilter={couponFilter}
                  onCouponFilterChange={setCouponFilter}
                  purchaseItemFilter={purchaseItemFilter}
                  onPurchaseItemFilterChange={setPurchaseItemFilter}
                  purchaseItemOptions={registrationsData?.purchaseItemOptions ?? []}
                  matchedTotal={matchedTotal}
                  paymentCounts={sourcePayments}
                  isLoading={source === "guest" ? guestsQuery.isLoading : registrationsQuery.isLoading}
                  onWalkIn={() => openWalkIn()}
                  onExportCsv={isAdmin ? handleExportCsv : undefined}
                />
                {source !== "guest" &&
                  registrationsData?.pagination &&
                  registrationsData.pagination.total > registrationsData.pagination.pageSize && (
                    <div className="flex items-center justify-between px-1 py-2 text-sm text-gray-600">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={page === 1}
                        onClick={() => setPage((p) => p - 1)}
                      >
                        {t("prevPage")}
                      </Button>
                      <span>
                        {t("pageOf", {
                          page,
                          total: Math.ceil(
                            registrationsData.pagination.total /
                              registrationsData.pagination.pageSize
                          ),
                        })}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={
                          page >=
                          Math.ceil(
                            registrationsData.pagination.total /
                              registrationsData.pagination.pageSize
                          )
                        }
                        onClick={() => setPage((p) => p + 1)}
                      >
                        {t("nextPage")}
                      </Button>
                    </div>
                  )}
              </div>

              {entryRef !== null && (
                <div className="min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto surface-card p-4 lg:p-5">
                  {(selectedNumber !== null ? registrationDetailQuery : guestsQuery).isLoading ? (
                    <RegistrationDetailSkeleton onBack={closeEntry} />
                  ) : selectedGuest ? (
                    <GuestDetail
                      key={selectedGuest.id}
                      eventId={eventId}
                      guest={selectedGuest}
                      canManage={isAdmin}
                      layout={isWide ? "panel" : "page"}
                      onBack={closeEntry}
                      onEdit={() => setGuestForm("edit")}
                      onRemoved={closeEntry}
                    />
                  ) : !selectedRegistration ? (
                    <div className="flex flex-col items-center gap-4 py-10 text-center">
                      <p className="text-base font-bold text-ink">
                        {registrationDetailQuery.error
                          ? registrationDetailQuery.error.message
                          : t("entryNotFound", { number: entryLabel(entryRef) })}
                      </p>
                      <Button type="button" variant="outline" className="h-11" onClick={closeEntry}>
                        {t("backToEntries")}
                      </Button>
                    </div>
                  ) : (
                    <RegistrationDetail
                      key={selectedRegistration.id}
                      path={entryPath(eventId, entryRef)}
                      layout={isWide ? "panel" : "page"}
                      registration={selectedRegistration}
                      canManage={isAdmin}
                      currentIndex={selectedGlobalIndex}
                      totalCount={matchedTotal}
                      onBack={closeEntry}
                      onPrevious={() => {
                        if (selectedIndexInPage > 0) {
                          openEntry({ kind: "registration", number: registrations[selectedIndexInPage - 1].number });
                        } else if (page > 1) {
                          // 走到本頁第一筆：往前翻一頁並選該頁最後一筆
                          setPendingEdgeSelect("last");
                          setPage((p) => p - 1);
                        }
                      }}
                      onNext={() => {
                        if (
                          selectedIndexInPage >= 0 &&
                          selectedIndexInPage < registrations.length - 1
                        ) {
                          openEntry({ kind: "registration", number: registrations[selectedIndexInPage + 1].number });
                        } else if (selectedGlobalIndex < matchedTotal - 1) {
                          // 走到本頁最後一筆：往後翻一頁並選該頁第一筆
                          setPendingEdgeSelect("first");
                          setPage((p) => p + 1);
                        }
                      }}
                      onStatusUpdate={async (status) => {
                        if (selectedRegistrationId) {
                          await updateRegistration.mutateAsync({
                            registrationId: selectedRegistrationId,
                            patch: { paymentStatus: status },
                          });
                        }
                      }}
                      onUndoReject={async () => {
                        if (selectedRegistrationId) {
                          await undoReject.mutateAsync(selectedRegistrationId);
                        }
                      }}
                      onHiddenToggle={async (hidden) => {
                        if (selectedRegistrationId) {
                          await updateRegistration.mutateAsync({
                            registrationId: selectedRegistrationId,
                            patch: { hidden },
                          });
                        }
                      }}
                      onCheckIn={async (attendeeId) => {
                        await checkInMutation.mutateAsync(attendeeId);
                      }}
                      onEdit={() => setEditOpen(true)}
                      onResendEmail={async () => {
                        if (selectedRegistrationId) {
                          await resendConfirmation.mutateAsync(selectedRegistrationId);
                        }
                      }}
                      onUndoCheckIn={async (attendeeId) => {
                        await undoCheckInMutation.mutateAsync(attendeeId);
                      }}
                      onRefund={async (refund) => {
                        if (selectedRegistrationId) {
                          await refundRegistration.mutateAsync({
                            registrationId: selectedRegistrationId,
                            refund,
                          });
                        }
                      }}
                      onUndoRefund={async () => {
                        if (selectedRegistrationId) {
                          await refundRegistration.mutateAsync({
                            registrationId: selectedRegistrationId,
                            refund: null,
                          });
                        }
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        )}
        {activeTab === "door" && (
          <DoorCheckIn
            eventId={eventId}
            canManage={isAdmin}
            onWalkIn={openWalkIn}
            onViewDetail={openDetail}
          />
        )}
        {activeTab === "stats" && eventId && isAdmin && (
          <EventStats
            eventId={eventId}
            onFilterRegistrations={handleStatsDrillDown}
          />
        )}
      </div>

      <WalkInDrawer
        open={walkInOpen}
        canOverrideAmount={isAdmin}
        initialName={walkInName}
        eventId={event.id}
        onClose={() => setWalkInOpen(false)}
      />

      {offlineOpen && (
        <OfflineDrawer
          eventId={eventId}
          onClose={() => setOfflineOpen(false)}
          onSaved={(label) => showAdded("offline", label)}
        />
      )}
      {guestForm && (guestForm === "add" || selectedGuest) && (
        <GuestDrawer
          eventId={eventId}
          guest={guestForm === "edit" ? (selectedGuest ?? undefined) : undefined}
          onClose={() => setGuestForm(null)}
          onSaved={(label) => {
            if (guestForm === "add") showAdded("guest", label);
          }}
        />
      )}

      {selectedRegistration && isAdmin && (
        <RegistrationEditDrawer
          eventId={eventId}
          open={editOpen}
          registration={selectedRegistration}
          onClose={() => setEditOpen(false)}
          onSave={async (patch) => {
            if (selectedRegistrationId) {
              await updateRegistration.mutateAsync({
                registrationId: selectedRegistrationId,
                patch,
              });
            }
          }}
        />
      )}
    </div>
  );
}

export default function EventDetailPage() {
  // useSearchParams（useTabParam）需要 Suspense boundary，否則 build 會失敗
  return (
    <Suspense fallback={<EventDetailSkeleton />}>
      <EventDetailPageInner />
    </Suspense>
  );
}
