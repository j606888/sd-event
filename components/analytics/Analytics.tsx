"use client";

import { Analytics as VercelAnalytics, type BeforeSendEvent } from "@vercel/analytics/react";

/**
 * 送去流量分析的網址一律拿掉 # 後面那一段。
 * 重設密碼的連結把 token 放在 # 後面（/reset-password#<token>），
 * 不拿掉的話這個一次性密鑰會跟著 pageview 一起被送出去。
 */
const stripHash = (event: BeforeSendEvent): BeforeSendEvent => ({
  ...event,
  url: event.url.split("#")[0],
});

export const Analytics = () => <VercelAnalytics beforeSend={stripHash} />;
