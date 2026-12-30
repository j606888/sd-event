"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import type { TicketDraftsForm } from "@/hooks/use-ticket-drafts";
import { ADD_LINK, EditorSection, FIELD_LABEL, ICON_BUTTON, SELECT } from "./editor-parts";

/** 折扣碼：折固定金額（整筆折一次）或打折（%），可設使用次數上限 */
export function CouponsSection({ tickets }: { tickets: TicketDraftsForm }) {
  const t = useTranslations("tickets.coupons");
  const { coupons, groups, autoCalcAmount } = tickets.drafts;
  // 折扣碼只在金額由系統計算的活動生效（與報名 API 的規則一致）
  const supported = groups.length > 0 || autoCalcAmount;

  return (
    <EditorSection title={t("title")} hint={t(supported ? "description" : "unsupported")}>
      {supported && coupons.length > 0 && (
        <ul className="flex flex-col divide-y divide-hairline border-t border-hairline">
          {coupons.map((coupon, i) => {
            const percent = coupon.discountType === "percent";
            const used = coupon.usedCount ?? 0;
            const id = `coupon-${i}`;
            return (
              <li
                key={coupon.id ?? `draft-${i}`}
                className="grid grid-cols-2 gap-x-3 gap-y-2.5 py-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
              >
                <div className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
                  <label htmlFor={`${id}-code`} className={FIELD_LABEL}>
                    {t("codePlaceholder")}
                  </label>
                  <Input
                    id={`${id}-code`}
                    value={coupon.code}
                    onChange={(e) => tickets.patchCoupon(i, { code: e.target.value.toUpperCase() })}
                    className="h-11 uppercase"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${id}-type`} className={FIELD_LABEL}>
                    {t("typeAria")}
                  </label>
                  <select
                    id={`${id}-type`}
                    className={SELECT}
                    value={coupon.discountType}
                    onChange={(e) =>
                      tickets.patchCoupon(i, { discountType: e.target.value === "percent" ? "percent" : "fixed" })
                    }
                  >
                    <option value="fixed">{t("typeFixed")}</option>
                    <option value="percent">{t("typePercent")}</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${id}-value`} className={FIELD_LABEL}>
                    {t(percent ? "percentPlaceholder" : "amountPlaceholder")}
                  </label>
                  <Input
                    id={`${id}-value`}
                    inputMode="numeric"
                    value={coupon.value}
                    onChange={(e) => tickets.patchCoupon(i, { value: e.target.value.replace(/\D/g, "") })}
                    className="h-11"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${id}-limit`} className={FIELD_LABEL}>
                    {t("usageLimit")}
                  </label>
                  <Input
                    id={`${id}-limit`}
                    inputMode="numeric"
                    placeholder={t("unlimited")}
                    value={coupon.usageLimit}
                    onChange={(e) => tickets.patchCoupon(i, { usageLimit: e.target.value.replace(/\D/g, "") })}
                    className="h-11"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => tickets.removeCoupon(i)}
                  className={`${ICON_BUTTON} self-end justify-self-end`}
                  aria-label={t("removeAria")}
                >
                  <Trash2 className="size-4" />
                </button>
                {(used > 0 || (percent && Number(coupon.value) > 0 && Number(coupon.value) < 100)) && (
                  <p className="col-span-full text-[13px] text-muted-ink">
                    {[
                      percent && Number(coupon.value) > 0 && Number(coupon.value) < 100
                        ? t("equivalent", { rate: (100 - Number(coupon.value)) / 10 })
                        : null,
                      used > 0 ? t("usedCount", { count: used }) : null,
                    ]
                      .filter(Boolean)
                      .join(" ・ ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" onClick={tickets.addCoupon} disabled={!supported} className={ADD_LINK}>
        <Plus className="size-4" aria-hidden />
        <span>{t("add")}</span>
      </button>
    </EditorSection>
  );
}
