import { BUSINESS_INFO } from '../config/businessInfo';

export type SeoRouteMode =
  | 'landing'
  | 'app'
  | 'about'
  | 'contact'
  | 'terms'
  | 'privacy'
  | 'delete-account';

export interface RouteSeoConfig {
  title: string;
  description: string;
  path: string;
  robots: string;
  markdownAlternate: string;
  schemaPageType: 'WebApplication' | 'WebPage' | 'AboutPage' | 'ContactPage';
}

export const ROUTE_SEO_MAP: Record<SeoRouteMode, RouteSeoConfig> = {
  app: {
    title: 'Talky Bean – AI Voice Coach & Global Language Fluency',
    description:
      'Practice real spoken fluency across 11 languages with Talky Bean’s AI voice partner, 40% goal-personalized reading & listening modules, and exam prep (18+).',
    path: '/',
    robots: 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1',
    markdownAlternate: '/llms.txt',
    schemaPageType: 'WebApplication',
  },
  landing: {
    title: 'Talky Bean – AI Language Coach for 11 Languages & Exams',
    description:
      'Master spoken fluency in German, French, Spanish, Japanese, Korean, Mandarin, and 5 more languages with AI roleplays, 40% goal-personalized modules, and a 14-day free trial.',
    path: '/landing',
    robots: 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1',
    markdownAlternate: '/landing.md',
    schemaPageType: 'WebPage',
  },
  about: {
    title: 'About Talky Bean – AI Voice Coach & EdTech Mission',
    description:
      'Learn about Talky Bean, an India-operated adult (18+) EdTech platform offering AI voice coaching, 11 language frameworks, strict user privacy, and transparent pricing.',
    path: '/about',
    robots: 'index, follow, max-snippet:-1, max-image-preview:large',
    markdownAlternate: '/about.md',
    schemaPageType: 'AboutPage',
  },
  contact: {
    title: 'Contact & Support – Talky Bean Help & Grievance Desk',
    description:
      'Contact Talky Bean for account, billing, privacy, or DPDP Act 2023 grievance support via the in-app Help & Support Portal (24-hour acknowledgement, 15-day resolution).',
    path: '/contact',
    robots: 'index, follow',
    markdownAlternate: '/contact.md',
    schemaPageType: 'ContactPage',
  },
  terms: {
    title: 'Terms of Service & India Compliance – Talky Bean',
    description:
      'Read Talky Bean’s Terms of Service, 18+ eligibility, subscription & 18% GST billing rules, referral discount policy, and Indian startup compliance disclosures.',
    path: '/terms',
    robots: 'index, follow',
    markdownAlternate: '/terms.md',
    schemaPageType: 'WebPage',
  },
  privacy: {
    title: 'Privacy Policy & DPDP Act 2023 Notice – Talky Bean',
    description:
      'Learn what data Talky Bean collects, how it is used, how strict single-user isolation protects your account, and how to delete your data under India’s DPDP Act 2023.',
    path: '/privacy',
    robots: 'index, follow',
    markdownAlternate: '/privacy.md',
    schemaPageType: 'WebPage',
  },
  'delete-account': {
    title: 'Delete Account & Cloud Data – Talky Bean',
    description:
      'Permanently delete your Talky Bean account, authentication identity, learning history, and cloud storage records directly online.',
    path: '/delete-account',
    robots: 'noindex, follow',
    markdownAlternate: '/privacy.md',
    schemaPageType: 'WebPage',
  },
};

export function resolveSeoRouteFromPath(pathname: string): SeoRouteMode {
  const cleanPath = (pathname || '/').split('?')[0].toLowerCase();
  if (cleanPath === '/about' || cleanPath.startsWith('/about/')) return 'about';
  if (cleanPath === '/contact' || cleanPath.startsWith('/contact/')) return 'contact';
  if (cleanPath === '/terms' || cleanPath.startsWith('/terms/')) return 'terms';
  if (cleanPath === '/privacy' || cleanPath.startsWith('/privacy/')) return 'privacy';
  if (cleanPath === '/delete-account' || cleanPath.startsWith('/delete-account/')) return 'delete-account';
  if (cleanPath === '/landing' || cleanPath.startsWith('/landing/')) return 'landing';
  return 'app';
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLinkTag(rel: string, href: string, extraAttrs?: Record<string, string>): void {
  if (typeof document === 'undefined') return;
  const selector = extraAttrs?.type
    ? `link[rel="${rel}"][type="${extraAttrs.type}"]`
    : `link[rel="${rel}"]`;
  let link = document.querySelector<HTMLLinkElement>(selector);
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', rel);
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
  if (extraAttrs) {
    Object.entries(extraAttrs).forEach(([k, v]) => link!.setAttribute(k, v));
  }
}

/**
 * Dynamically synchronizes page title, meta description, OpenGraph, Twitter Card,
 * Markdown alternate discovery link, robots directives, and canonical URL for the active route.
 */
export function applyRouteSeoMetadata(mode: SeoRouteMode): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const cfg = ROUTE_SEO_MAP[mode] || ROUTE_SEO_MAP.app;
  const origin = window.location.origin;
  const canonicalUrl = `${origin}${cfg.path}`;
  const logoUrl = `${origin}${BUSINESS_INFO.logoPath}`;

  document.title = cfg.title;
  upsertMetaTag('name', 'description', cfg.description);
  upsertMetaTag('name', 'robots', cfg.robots);

  upsertMetaTag('property', 'og:title', cfg.title);
  upsertMetaTag('property', 'og:description', cfg.description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:image', logoUrl);

  upsertMetaTag('name', 'twitter:title', cfg.title);
  upsertMetaTag('name', 'twitter:description', cfg.description);
  upsertMetaTag('name', 'twitter:image', logoUrl);

  upsertLinkTag('canonical', canonicalUrl);
  upsertLinkTag('alternate', cfg.markdownAlternate, {
    type: 'text/markdown',
    title: `${BUSINESS_INFO.name} Markdown Summary`,
  });
}
