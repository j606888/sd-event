"use client";

import { Building2, Clock, ExternalLink, MapPin, Pencil, Ticket } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/ui/markdown";
import { bankInfoTitle } from "@/hooks/use-saved-info";
import type { UseEventFormReturn } from "@/hooks/use-event-form";
import type { EventData } from "@/hooks/use-event-detail";
import { getEventPeriodLines } from "@/lib/format-event-date";
import { isRenderableImageSrc } from "@/lib/utils";

type EventInfoViewProps = {
  event: EventData;
  /** 團隊的地點、主辦、收款清單：用來把 id 換成名稱 */
  lists: Pick<UseEventFormReturn, "locations" | "organizers" | "bankInfos" | "linePayees">;
  /** 現在有在賣的票名；還沒載入為 null */
  ticketNames: string[] | null;
  readOnly: boolean;
  onEdit: () => void;
  onViewTickets: () => void;
};

/** 活動資訊分頁的預設畫面：照報名頁的內容呈現，只有主辦看得到的收款資訊另外放一張卡。 */
export function EventInfoView({ event, lists, ticketNames, readOnly, onEdit, onViewTickets }: EventInfoViewProps) {
  const t = useTranslations("eventForm.infoView");
  const tForm = useTranslations("eventForm");
  const tEvents = useTranslations("events");
  const locale = useLocale();
  const [startLine, endLine] = getEventPeriodLines(event.startAt, event.endAt, locale);
  const location = lists.locations.find((l) => l.id === event.locationId);
  const organizer = lists.organizers.find((o) => o.id === event.organizerId);
  const bank = lists.bankInfos.find((b) => b.id === event.bankInfoId);
  const linePayee = lists.linePayees.find((p) => p.id === event.linePayeeId);
  const hasCover = isRenderableImageSrc(event.coverUrl);

  const unset = <span className="text-muted-ink">{t("notSet")}</span>;
  // 有設定但清單還在讀：不能先說「還沒設定」
  const pending = (id: number | null | undefined) => (id != null ? "…" : unset);
  const ticketText = ticketNames && (ticketNames.length > 0 ? ticketNames.join(t("separator")) : unset);

  const bankText = bank ? bankInfoTitle(bank) : event.bankInfoId != null ? "…" : undefined;
  const lineText = linePayee ? linePayee.label : event.linePayeeId != null ? "…" : undefined;

  const openPage = (className: string) => (
    <Button asChild variant="outline" className={className}>
      <a href={`/e/${event.publicKey}`} target="_blank" rel="noopener noreferrer">
        <ExternalLink className="size-4" aria-hidden />
        <span>{t("openPage")}</span>
      </a>
    </Button>
  );

  const facts: { icon: typeof Clock; label: string; body: React.ReactNode }[] = [
    {
      icon: Clock,
      label: t("time"),
      body: (
        <>
          <span className="block">{startLine}</span>
          <span className="block">{endLine}</span>
        </>
      ),
    },
    {
      icon: MapPin,
      label: t("place"),
      body: location ? (
        <>
          <span className="block">{location.name}</span>
          {location.address && <span className="block text-muted-ink">{location.address}</span>}
        </>
      ) : (
        pending(event.locationId)
      ),
    },
    { icon: Building2, label: t("organizer"), body: organizer ? organizer.name : pending(event.organizerId) },
    {
      icon: Ticket,
      label: t("tickets"),
      body: (
        <>
          <span className="block">{ticketText}</span>
          <button
            type="button"
            onClick={onViewTickets}
            className="-my-1 min-h-10 cursor-pointer font-semibold text-brand-strong underline underline-offset-4"
          >
            {t("viewTickets")}
          </button>
        </>
      ),
    },
  ];

  return (
    <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-6">
      <div className="flex flex-col gap-3 lg:order-2">
        <Button
          type="button"
          onClick={onEdit}
          disabled={readOnly}
          title={readOnly ? tEvents("readOnly") : undefined}
          className="h-12 w-full gap-2 rounded-xl text-[15px] font-bold"
        >
          <Pencil className="size-4" aria-hidden />
          <span>{t("edit")}</span>
        </Button>
        {openPage("hidden h-12 w-full gap-2 rounded-xl bg-white text-[15px] font-semibold lg:inline-flex")}
        <PrivateCard className="hidden lg:block" bank={bankText} line={lineText} />
      </div>

      <article className="surface-card min-w-0 overflow-hidden sm:p-7 lg:order-1">
        <div className="flex flex-col gap-0 sm:flex-row sm:gap-7">
          {hasCover && (
            // eslint-disable-next-line @next/next/no-img-element -- 封面有直有橫，要照原圖比例完整顯示、不裁切
            <img
              src={event.coverUrl!}
              alt={tForm("cover.heading")}
              className="h-auto w-full shrink-0 self-start sm:w-[min(300px,42%)] sm:rounded-2xl"
            />
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 sm:p-0 sm:pt-1">
            <h2 className="font-display text-2xl font-bold break-words text-ink sm:text-[26px]">{event.title}</h2>
            <dl className="flex flex-col gap-4 text-[15px] leading-relaxed text-ink">
              {facts.map(({ icon: Icon, label, body }) => (
                <div key={label} className="flex items-start gap-3.5">
                  <dt className="pt-0.5">
                    <Icon className="size-5 text-muted-ink" aria-hidden />
                    <span className="sr-only">{label}</span>
                  </dt>
                  <dd className="min-w-0 flex-1 break-words">{body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className="mx-4 border-t border-hairline py-5 sm:mx-0 sm:mt-7 sm:pt-7 sm:pb-0">
          {event.description?.trim() ? (
            <Markdown className="text-[15px] leading-relaxed text-ink sm:text-base">{event.description}</Markdown>
          ) : (
            <p className="text-[15px] text-muted-ink">{t("noDescription")}</p>
          )}
        </div>
      </article>

      <div className="flex flex-col gap-3 lg:hidden">
        <PrivateCard bank={bankText} line={lineText} />
        {openPage("h-12 w-full gap-2 rounded-xl bg-white text-[15px] font-semibold")}
      </div>
    </div>
  );
}

function PrivateCard({ bank, line, className }: { bank?: string; line?: string; className?: string }) {
  const t = useTranslations("eventForm.infoView");
  const rows = [
    { label: t("bank"), value: bank },
    { label: t("line"), value: line },
  ];
  return (
    <section className={`surface-card px-5 py-4 ${className ?? ""}`}>
      <h3 className="font-display text-base font-bold text-ink">{t("privateTitle")}</h3>
      <p className="text-[13px] text-muted-ink">{t("privateHint")}</p>
      <dl className="mt-2 divide-y divide-hairline border-t border-hairline text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex gap-4 py-3 last:pb-1">
            <dt className="w-20 shrink-0 text-muted-ink">{row.label}</dt>
            <dd className={row.value ? "min-w-0 font-semibold break-words text-ink" : "text-muted-ink"}>
              {row.value ?? t("notSet")}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
