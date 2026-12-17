import type { Metadata } from 'next';
import { Space_Grotesk, Space_Mono } from 'next/font/google';
import './globals.css';
import { ErrorBoundary } from '@/components/providers/ErrorBoundary';
import { FirebaseProvider } from '@/components/providers/FirebaseProvider';
import { LanguageProvider } from '@/components/providers/LanguageProvider';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-space-grotesk',
});

const spaceMono = Space_Mono({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-space-mono',
});

export const metadata: Metadata = {
  title: 'owiin.raw — Imágenes que se quedan',
  description:
    'Portafolio fotográfico y plataforma privada de gestión de galerías, selecciones y entregas finales para owiin.raw. Bodas, retratos y eventos.',
  openGraph: {
    title: 'owiin.raw — Imágenes que se quedan',
    description:
      'Portafolio fotográfico y plataforma privada de gestión de galerías, selecciones y entregas finales.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'owiin.raw — Imágenes que se quedan',
    description:
      'Portafolio fotográfico y plataforma privada de gestión de galerías, selecciones y entregas finales.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${spaceGrotesk.variable} ${spaceMono.variable}`}>
      <body suppressHydrationWarning className="min-h-screen bg-[#2B010B] text-[#FFE7EA] antialiased">
        <ErrorBoundary>
          <FirebaseProvider>
            <LanguageProvider>{children}</LanguageProvider>
          </FirebaseProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
