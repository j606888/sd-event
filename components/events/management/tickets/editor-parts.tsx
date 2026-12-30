import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const ADD_LINK =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-lg px-2 text-[15px] font-semibold text-brand-strong hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-50";
export const FIELD_LABEL = "text-[13px] font-semibold text-ink";
export const SELECT =
  "h-11 w-full min-w-0 cursor-pointer rounded-md border-0 bg-field px-3 text-[15px] text-ink outline-none focus-visible:ring-[3px] focus-visible:ring-brand/40";
export const ICON_BUTTON =
  "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-red-700 hover:bg-red-50";

/** 編輯票券的一段：標題、一句說明、內容 */
export function EditorSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="surface-card flex flex-col gap-4 px-4 py-5 sm:px-6" aria-label={title}>
      <div>
        <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
        {hint && <p className="text-[13px] leading-relaxed text-muted-ink">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** 金額欄位：只收數字；清空 = 還沒填（null） */
export function AmountInput({
  value,
  onChange,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: number | null | undefined;
  onChange: (value: number | null) => void;
}) {
  return (
    <Input
      inputMode="numeric"
      placeholder="$"
      value={value ?? ""}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "").slice(0, 8);
        onChange(digits === "" ? null : Number(digits));
      }}
      className={cn("h-11 tabular-nums", className)}
      {...props}
    />
  );
}
