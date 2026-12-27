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
    default: 'Astar Perfume',
    template: '%s | Astar Perfume'
  },
  description:
    'Shop authentic long lasting perfumes, oud fragrances, Eau de Parfum, and Extraits online at Astar Perfume. Authorized partner for DADA Perfumes, Maison Lumière, Al Haramain Oud, and Vento Milano with sealed Pan-India delivery.',
  keywords: [
    'Astar Perfume',
    'Astar Perfumes',
    'long lasting perfume',
    'long lasting perfumes India',
    'oud perfume',
    'authentic oud fragrance',
    'DADA Perfumes',
    'Maison Lumière',
    'Al Haramain Oud',
    'Vento Milano',
    'Eau de Parfum India',
    'Extrait de Parfum',
    'unisex oud perfume',
    'men long lasting perfume',
    'women floral perfume'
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
    title: 'Astar Perfume — Long Lasting Perfumes, Oud & Artisanal Eau de Parfum',
    description:
      'Authentic long lasting perfumes and oud editions from DADA Perfumes, Maison Lumière, Al Haramain Oud, and Vento Milano delivered sealed across India.',
    images: [{ url: `${siteUrl}/brand/hero-mobile-1.jpg`, alt: 'Astar Perfume — Long Lasting & Oud Perfumes' }]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Astar Perfume — Long Lasting & Oud Perfumes India',
    description:
      'Discover long lasting perfumes and oud editions from DADA Perfumes, Maison Lumière, Al Haramain Oud, and Vento Milano at Astar Perfume.',
    images: [`${siteUrl}/brand/hero-mobile-1.jpg`]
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
      'Multi-brand fragrance boutique offering authentic long lasting Eau de Parfums, Extraits, and Oud perfumes from partner houses DADA Perfumes, Maison Lumière, Al Haramain Oud, and Vento Milano.'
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
