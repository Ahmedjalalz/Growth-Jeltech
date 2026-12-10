import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import { BRAND } from '../config/brand'
import '../index.css'

const inter = Inter({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800', '900'],
})

export const metadata: Metadata = {
  title: `${BRAND.name} — ${BRAND.tagline}`,
  description:
    'Enterprise platform managing SEO, Meta advertising, and unified customer conversations for growing businesses.',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className={`${inter.className} bg-slate-50 text-slate-900 antialiased selection:bg-slate-900 selection:text-white`}
      >
        {children}
      </body>
    </html>
  )
}
