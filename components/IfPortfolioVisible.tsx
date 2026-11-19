'use client';

import type { ReactNode } from 'react';
import { useSiteConfig } from '@/lib/siteConfig';

/** Shows its content only while the admin console has Portfolio switched on. Absent from static HTML otherwise. */
export function IfPortfolioVisible({ children }: { children: ReactNode }) {
  const { portfolioVisible } = useSiteConfig();
  return portfolioVisible ? <>{children}</> : null;
}
