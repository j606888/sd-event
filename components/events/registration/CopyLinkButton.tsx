"use client";

import { useEffect, useState } from "react";
import { Check, Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** 複製這個人的網址（/events/19/12），貼給同團隊的人就能直接打開 */
export function CopyLinkButton({ path, className }: { path: string; className?: string }) {
  const t = useTranslations("registration.detail");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard
          .writeText(`${window.location.origin}${path}`)
          .then(() => setCopied(true));
      }}
      className={cn(
        "inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-sm font-semibold text-brand-strong hover:text-ink",
        className
      )}
    >
      {copied ? <Check className="size-4" /> : <Link2 className="size-4" />}
      <span>{copied ? t("linkCopied") : t("copyLink")}</span>
    </button>
  );
}
