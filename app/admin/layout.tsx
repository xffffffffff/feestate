import type { Metadata } from 'next';
import { AdminTheme } from '@/components/admin/AdminTheme';
// The admin console's own styles: the Astryx reset, components and the neutral theme. The public
// site's stylesheet is not loaded here (it lives in app/(site)/layout.tsx). The theme's web-font
// file is not imported: it loads from Google Fonts, which the site's CSP does not allow, so the
// console uses the system font.
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import './admin.css';

export const metadata: Metadata = {
  title: { absolute: 'FeeState admin' },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminTheme>{children}</AdminTheme>;
}
