import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { STATES } from '@/lib/site';

// Static export: every dynamic segment must be enumerated at build time.
export const dynamicParams = false;

export function generateStaticParams() {
  return STATES.filter((s) => s.live).map((s) => ({ state: s.slug }));
}

export default async function StateLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ state: string }>;
}) {
  const { state } = await params;
  return (
    <>
      <SiteHeader state={state} />
      <main>{children}</main>
      <SiteFooter state={state} />
    </>
  );
}
