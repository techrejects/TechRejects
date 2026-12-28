import type { Metadata } from "next";
import Script from "next/script";
import { header, footer } from "../lib/template";

export const metadata: Metadata = {
  title: "Tech Rejects | Podcast",
  description: "Tech Rejects — conversations from the edges of technology.",
  icons: { icon: "/favicon.png" },
  alternates: { types: { "application/rss+xml": "https://www.techrejects.dev/feed.xml" } },
  openGraph: {
    title: "Tech Rejects | Podcast on software, technology, and the space between",
    description: "Tech Rejects — conversations from the edges of technology.",
    url: "https://www.techrejects.dev/",
    images: ["https://www.techrejects.dev/assets/glitch-wordmark.png"],
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  return (
    <html lang="en">
      <head>
        <meta name="theme-color" content="#0d1025" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Space+Grotesk:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link rel="stylesheet" href="/styles.css" />
      </head>
      <body>
        <div dangerouslySetInnerHTML={{ __html: header }} />
        {children}
        <div dangerouslySetInnerHTML={{ __html: footer }} />
        <Script
          src="https://plausible.io/js/pa-73vJmZFISmE0WSgX4nJDJ.js"
          strategy="afterInteractive"
        />
        <Script
          id="plausible-init"
          strategy="afterInteractive"
        >{`window.plausible=window.plausible||function(){(window.plausible.q=window.plausible.q||[]).push(arguments)};window.plausible.init=window.plausible.init||function(i){window.plausible.o=i||{}};window.plausible.init();`}</Script>
        <Script src="/script.js" strategy="afterInteractive" />
        <Script src="/player.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
