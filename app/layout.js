import "./globals.css";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import PerformancePolyfill from "@/components/performance-polyfill";
import ExtensionGuard from "@/components/extension-guard";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
});

export const metadata = {
  metadataBase: new URL('https://test-exam.uz'),
  title: {
    default: "Test Exam Uz - Online Tests Platform Uzbekistan",
    template: "%s | Test Exam Uz"
  },
  description: "Test-exam.uz - O'zbekistondagi eng yaxshi onlayn test platformasi. Data Mining, Project Management va boshqa fanlardan bilimingizni sinab ko'ring. Test exam uz.",
  keywords: ["test exam uz", "test-exam.uz", "online test uz", "testlar", "quiz", "education", "student", "practice test", "exam platform", "test yechish"],
  authors: [{ name: "Exam Platform Team" }],
  creator: "Exam Platform Team",
  publisher: "Test Exam Platform",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
  openGraph: {
    title: "Test Exam Uz - Online Tests Platform",
    description: "Test-exam.uz orqali bilimingizni sinang. Real vaqt rejimida natijalar va reytinglar.",
    url: 'https://test-exam.uz',
    siteName: 'Test Exam Uz',
    locale: 'uz_UZ',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg', // You should create this image or use logo
        width: 1200,
        height: 630,
        alt: 'Test Exam Uz Platform Preview',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: "Test Exam Uz",
    description: "O'zbekistondagi onlayn test platformasi.",
    images: ['/og-image.jpg'], // Same as OG
  },
  verification: {
    google: "hpurLIYBvtzbS5FFKoaBdlaMRdFgTbeaHzt-ag4Ss1w",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  manifest: "/manifest.json",
};

export const viewport = {
  themeColor: "#000000",
};

import { ThemeProvider } from "@/components/theme-provider";
import { InstallPrompt } from "@/components/install-prompt";
import { GlassSync } from "@/components/glass-sync";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { ScrollActivity } from "@/components/scroll-activity";
import '@/lib/device-tier'; // Auto-detect device performance tier

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}>
      <body className={`${plusJakartaSans.className} bg-emerald-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 antialiased`}>
        <PerformancePolyfill />
        {/* Yandex SmartCaptcha — component orqali yuklanadi (layout.js dan script olib tashlandi) */}
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <ScrollActivity />
          <GlassSync />
          <ExtensionGuard>{children}</ExtensionGuard>
          <InstallPrompt />
          <SpeedInsights />
          <footer className="py-8 mt-8 text-center text-sm text-gray-500 dark:text-gray-400 border-t border-gray-200/70 dark:border-gray-800/80">
            <div className="container mx-auto px-4">
               <p className="font-medium">© {new Date().getFullYear()} Test Exam Uz - Online Tests Platform Uzbekistan.</p>
               <div className="mt-2 flex items-center justify-center gap-3 flex-wrap">
                 <p className="text-xs">
                   Test-exam.uz saytida Data Mining, Project Management, Digitalization va boshqa fanlardan bepul onlayn testlar yeching. 
                   <br className="hidden md:inline" /> test exam uz orqali bilimingizni mustahkamlang.
                 </p>
               </div>
            </div>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
