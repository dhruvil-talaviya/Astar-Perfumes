import type { Metadata } from 'next';
import Script from 'next/script';
import { Cinzel, Cormorant_Garamond, DM_Sans, Montserrat } from 'next/font/google';
import './globals.css';
import { StoreProvider } from '@/context/StoreContext';
import { StorefrontChrome } from '@/components/StorefrontChrome';
import type { WebsiteSettings } from '@/lib/websiteSettings';

const cinzel = Cinzel({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-cinzel',
  display: 'swap'
});

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-cormorant',
  display: 'swap'
});

const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-montserrat',
  display: 'swap'
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap'
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';
const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';
const apiOrigin = (() => {
  try {
    return new URL(apiBaseUrl).origin;
  } catch {
    return '';
  }
})();
const gtmId = process.env.NEXT_PUBLIC_GTM_ID || 'GTM-ND2CD5JM';
const gaMeasurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || 'G-2ZY9RZCBWL';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Astar Perfume — 44% Oil Long Lasting Extrait de Parfum India',
    template: '%s | Astar Perfume'
  },
  description:
    'Shop 44% perfume oil Extrait de Parfum by DADA Perfumes at Astar Perfume. Long lasting daily use perfumes (Ad Special, Cool Mind) and occasional oud & evening editions (Dubai Night, Al Oud, Royal Purple Oud, Arabic) in sealed 60ml & 100ml bottles across India.',
  keywords: [
    'Astar Perfume',
    'Astar Perfumes',
    'Extrait de Parfum 44% oil',
    '44% perfume oil India',
    'long lasting perfume',
    'long lasting daily use perfume',
    'occasional use perfume',
    'Dubai Night perfume',
    'Al Oud perfume',
    'Royal Purple Oud perfume',
    'Ad Special perfume',
    'Cool Mind perfume',
    'Arabic perfume',
    'oud perfume India',
    'DADA Perfumes',
    '60ml perfume',
    '100ml perfume'
  ],
  alternates: { canonical: siteUrl },
  icons: {
    icon: [
      { url: '/brand/favicon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/brand/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
      { url: '/brand/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
      { url: '/brand/favicon-512x512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' }
    ],
    shortcut: '/brand/favicon-96x96.png',
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }]
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: siteUrl,
    siteName: 'Astar Perfume',
    title: 'Astar Perfume — 44% Oil Extrait de Parfum | Long Lasting Daily & Occasional Perfumes',
    description:
      'Authentic 44% perfume oil Extrait de Parfum by DADA Perfumes: long lasting daily wear (Ad Special, Cool Mind) & occasional oud editions (Dubai Night, Al Oud, Royal Purple Oud) in sealed 60ml & 100ml bottles.',
    images: [{ url: `${siteUrl}/brand/hero-mobile-1-astar.jpg`, alt: 'Astar Perfume — 44% Oil Long Lasting Extrait de Parfum' }]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Astar Perfume — 44% Oil Long Lasting Extrait de Parfum',
    description:
      'Shop 44% perfume oil Extrait de Parfum for daily & occasional use: Dubai Night, Al Oud, Royal Purple Oud, Ad Special, Cool Mind & Arabic in 60ml & 100ml.',
    images: [`${siteUrl}/brand/hero-mobile-1-astar.jpg`]
  },
  robots: { index: true, follow: true }
};

async function getInitialWebsiteSettings(): Promise<Partial<WebsiteSettings> | undefined> {
  try {
    const res = await fetch(`${apiBaseUrl}/ops/settings/public/website`, {
      next: { revalidate: 15 },
      signal: AbortSignal.timeout(1800)
    });
    if (!res.ok) return undefined;
    const json = await res.json().catch(() => null);
    return json?.data && typeof json.data === 'object' ? json.data : undefined;
  } catch {
    return undefined;
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initialWebsiteSettings = await getInitialWebsiteSettings();
  const orgSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Astar Perfume',
    alternateName: ['Astar Perfumes', 'astarperfume.in'],
    url: siteUrl,
    logo: {
      '@type': 'ImageObject',
      url: `${siteUrl}/brand/favicon-512x512.png`,
      width: 512,
      height: 512
    },
    image: `${siteUrl}/brand/favicon-512x512.png`,
    slogan: 'Discover Your Signature Scent.',
    description:
      'Fragrance house offering 44% pure perfume oil Extrait de Parfum editions for long lasting daily use (Ad Special, Cool Mind, Arabic) and occasional oud & evening wear (Dubai Night, Al Oud, Royal Purple Oud) in factory-sealed 60ml & 100ml bottles.'
  };
  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Astar Perfume',
    alternateName: ['Astar Perfumes', 'astarperfume.in'],
    url: siteUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteUrl}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string'
    }
  };

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${cinzel.variable} ${cormorant.variable} ${montserrat.variable} ${dmSans.variable}`}
    >
      <head>
        <link rel="preconnect" href="https://res.cloudinary.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        {apiOrigin && apiOrigin.startsWith('https://') && (
          <>
            <link rel="preconnect" href={apiOrigin} crossOrigin="anonymous" />
            <link rel="dns-prefetch" href={apiOrigin} />
          </>
        )}
      </head>
      <body className="min-h-screen flex flex-col bg-[#F8F6F1] text-[#111111]">
        <Script
          id="ga4-script"
          src={`https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}`}
          strategy="afterInteractive"
        />
        <Script
          id="gtm-script"
          src={`https://www.googletagmanager.com/gtm.js?id=${gtmId}`}
          strategy="afterInteractive"
        />
        <Script id="gtm-datalayer" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${gaMeasurementId}');`}
        </Script>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
        <StoreProvider initialWebsiteSettings={initialWebsiteSettings}>
          <StorefrontChrome>{children}</StorefrontChrome>
        </StoreProvider>
      </body>
    </html>
  );
}
