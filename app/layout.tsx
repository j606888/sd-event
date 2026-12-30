import type { Metadata } from "next";
import { NextSSRPlugin } from "@uploadthing/react/next-ssr-plugin";
import { extractRouterConfig } from "uploadthing/server";
import { ourFileRouter } from "@/app/api/uploadthing/core";
import { QueryProvider } from "@/providers/QueryProvider";
import { Analytics } from "@/components/analytics/Analytics";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
// Fonts come from npm, not next/font/google: that one downloads from Google on every
// build, and an unexpected response there fails the whole deployment.
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-tc";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";

/** 只有伺服器用得到的文案（API 錯誤訊息、email），不必送到瀏覽器 */
const SERVER_ONLY_NAMESPACES = new Set(["apiErrors", "eventApiErrors", "emails"]);

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  return {
    title: "SD Event",
    description: t("description"),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const clientMessages = Object.fromEntries(
    Object.entries(await getMessages()).filter(([namespace]) => !SERVER_ONLY_NAMESPACES.has(namespace))
  );

  return (
    <html lang={locale}>
      <body className="antialiased">
        <NextSSRPlugin routerConfig={extractRouterConfig(ourFileRouter)} />
        <NextIntlClientProvider messages={clientMessages}>
          <QueryProvider>{children}</QueryProvider>
        </NextIntlClientProvider>
        <Analytics />
      </body>
    </html>
  );
}
