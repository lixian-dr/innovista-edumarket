import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Lato, Montserrat } from 'next/font/google';
import { SiteHeader } from '@/components/SiteHeader';
import { BottomNav } from '@/components/BottomNav';
import { getT } from '@/lib/i18n/server';
import './globals.css';

const lato = Lato({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-lato', display: 'swap' });
const montserrat = Montserrat({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-montserrat', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Innovista EduMarket', template: '%s · Innovista EduMarket' },
  description: 'Teaching resources, teaching materials and stationery from verified Tanzanian sellers.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
};

export const viewport: Viewport = { themeColor: '#1D3557', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { t, locale } = await getT();
  const testMode = (process.env.PAYMENTS_PROVIDER ?? 'sandbox') === 'sandbox';
  return (
    <html lang={locale} className={`${lato.variable} ${montserrat.variable}`}>
      <body className="min-h-screen pb-16 md:pb-0">
        {testMode ? <div className="bg-warning-tint px-4 py-1.5 text-center text-xs font-bold text-warning">{t('common.testMode')}</div> : null}
        <SiteHeader />
        <main id="main" className="mx-auto max-w-6xl px-4 py-5 md:px-6 md:py-8">
          {children}
        </main>
        <footer className="border-t border-line bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-sm md:px-6">
            <span className="text-slate">{t('footer.rights', { year: new Date().getFullYear() })}</span>
            <Link href="/legal/terms">{t('legal.terms')}</Link>
            <Link href="/legal/privacy">{t('legal.privacy')}</Link>
            <Link href="/legal/refunds">{t('legal.refunds')}</Link>
            <Link href="/legal/copyright">{t('legal.copyright')}</Link>
            <Link href="/sell">{t('nav.sell')}</Link>
          </div>
        </footer>
        <BottomNav
          ariaLabel={t('nav.primary')}
          labels={{ home: t('nav.home'), browse: t('nav.browse'), cart: t('nav.cart'), library: t('nav.library'), account: t('nav.account') }}
        />
      </body>
    </html>
  );
}
