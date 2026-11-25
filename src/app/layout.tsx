import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import { I18nProvider } from "@/components/I18nProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import ScrollToTop from "@/components/ScrollToTop";
import LumeGuide from "@/components/LumeGuide";
import SiteTelemetry from "@/components/SiteTelemetry";
import PrivacyConsent from "@/components/PrivacyConsent";
import { LOCALE_COOKIE_NAME, normalizeLocale } from "@/lib/i18n/config";
import { ProductCurrencyProvider } from "@/lib/product/useProductCurrency";
import { getRequestCountry } from "@/lib/runtime/request-context";
import {
  PRODUCT_CURRENCY_COOKIE_NAME,
  normalizeProductCurrency,
  resolveProductCurrency,
} from "@/lib/product/pricing";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://palavrasdouniverso.com"),
  title: "Palavras do Universo",
  description:
    "Mensagens diárias, tarot e orientação simbólica para atravessar o dia com mais clareza.",
  manifest: "/site.webmanifest?v=pdu-official-20261027",
  icons: {
    icon: [
      { url: "/favicon-16x16.png?v=pdu-official-20261027", type: "image/png", sizes: "16x16" },
      { url: "/favicon-32x32.png?v=pdu-official-20261027", type: "image/png", sizes: "32x32" },
    ],
    apple: [{ url: "/apple-touch-icon.png?v=pdu-official-20261027", type: "image/png", sizes: "180x180" }],
  },
  alternates: {
    canonical: "/",
  },
};

export const viewport: Viewport = {
  themeColor: "#151326",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const requestHeaders = await headers();
  const initialLocale = normalizeLocale(
    cookieStore.get(LOCALE_COOKIE_NAME)?.value ?? "pt-BR"
  );
  const initialProductCurrency = resolveProductCurrency({
    currency: normalizeProductCurrency(
      cookieStore.get(PRODUCT_CURRENCY_COOKIE_NAME)?.value
    ),
    country: getRequestCountry(requestHeaders),
    locale: initialLocale,
  });

  return (
    <html lang={initialLocale}>
      <head>
        <script id="pdu-google-tag-init" dangerouslySetInnerHTML={{ __html: `
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('consent', 'default', {
            analytics_storage: 'denied',
            ad_storage: 'denied',
            ad_user_data: 'denied',
            ad_personalization: 'denied'
          });
          gtag('js', new Date());
        ` }} />
        <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-KMJK64S3" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <I18nProvider initialLocale={initialLocale}>
          <ProductCurrencyProvider initialCurrency={initialProductCurrency}>
            <SiteTelemetry />
            <PrivacyConsent />
            {children}
            <LumeGuide />
            <ScrollToTop />
          </ProductCurrencyProvider>
          <LanguageSwitcher />
        </I18nProvider>
      </body>
    </html>
  );
}
