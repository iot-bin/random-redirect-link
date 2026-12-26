import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { cookies, headers } from 'next/headers';
import '@/app/globals.css';
import { ThemeSync } from '@/app/components/ThemeProvider';
import { LocaleProvider } from '@/lib/i18n/LocaleProvider';
import { LOCALE_COOKIE, normalizeLocale } from '@/lib/i18n/config';
import { getSiteSettings } from '@/lib/api-targets';
import { messages } from '@/lib/i18n/messages';
import { SpeedInsights } from '@vercel/speed-insights/next';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const themeInitializationScript =
  'var theme;try{theme=localStorage.getItem("theme")}catch{}var dark=theme==="dark"||(theme!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=dark?"dark":"light"';

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE)?.value);

  const site = await getSiteSettings();
  return {
    title: site.title || messages[locale]['metadata.title'],
    description: site.description || messages[locale]['metadata.description'],
    icons: {
      icon: [
        { url: '/favicon.ico?v=2', type: 'image/x-icon' },
        { url: '/favicon-16x16.png?v=2', sizes: '16x16', type: 'image/png' },
        { url: '/favicon-32x32.png?v=2', sizes: '32x32', type: 'image/png' },
      ],
      shortcut: [{ url: '/favicon.ico?v=2', type: 'image/x-icon' }],
      apple: [{ url: '/apple-touch-icon.png?v=2', sizes: '180x180', type: 'image/png' }],
    },
    manifest: '/site.webmanifest',
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE)?.value);
  const nonce = requestHeaders.get('x-nonce') ?? undefined;

  return (
    <html
      lang={locale}
      data-theme="light"
      className={`${geistSans.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          id="theme-initialization"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: themeInitializationScript }}
        />
      </head>
      <body>
        <ThemeSync />
        <LocaleProvider initialLocale={locale}>{children}</LocaleProvider>
        <SpeedInsights />
      </body>
    </html>
  );
}
