import React, { useEffect } from 'react';
import { SEO_ROUTES, applyDocumentSeo } from '../lib/seo';
import { SavedProduct } from '../types';
import { ShoppingBudgetCalculator } from './discounts/ShoppingBudgetCalculator';

interface DiscountPillarProps {
  userId?: string;
  userEmail?: string | null;
  emailVerified?: boolean;
  isFirebaseUser?: boolean;
  countryCode: string;
  currencyCode: string;
  savedProducts: SavedProduct[];
  onSavedProductsChange: (items: SavedProduct[]) => void;
  onOpenProfile: () => void;
}

export const DiscountPillar: React.FC<DiscountPillarProps> = ({
  userId,
  countryCode,
  currencyCode,
}) => {
  useEffect(() => {
    const meta =
      typeof window !== 'undefined' && window.location.pathname === '/deals'
        ? SEO_ROUTES.deals
        : SEO_ROUTES.discounts;
    applyDocumentSeo(meta);
  }, []);

  return (
    <section
      aria-label="Nexora Shopping Calculator"
      className="relative isolate w-full"
    >
      <div
        aria-hidden="true"
        className="nx-page-glow-drift pointer-events-none fixed inset-x-0 top-12 -z-10 h-[380px] bg-[radial-gradient(ellipse_62%_72%_at_38%_20%,rgba(56,189,248,0.16),rgba(37,99,235,0.1)_52%,transparent_80%)]"
      />
      <div className="pt-2">
        <ShoppingBudgetCalculator
          userId={userId}
          countryCode={countryCode}
          currencyCode={currencyCode}
        />
      </div>
    </section>
  );
};


