/**
 * Centralized Business Identity & Public Contact Configuration.
 *
 * Update `contactEmail` (and set `contactEmailActive: true`) or add verified
 * social/store URLs to `sameAs` in this single file to automatically update
 * the Contact page, root footer, Organization JSON-LD, llms.txt, and Markdown mirrors.
 */
export const BUSINESS_INFO = {
  name: 'Talky Bean',
  alternateName: 'Talky Bean AI Voice Coach',
  tagline: 'AI Voice Coach & Global Language Fluency Platform',
  defaultDomain: 'https://talkybean.com',
  logoPath: '/brand-logo.svg',
  category: 'Educational Technology (EdTech)',
  subCategory: 'AI Language Learning & Global Proficiency Exam Preparation',
  country: 'India',
  areaServed: 'Worldwide',
  minimumAge: 18,
  legalEntityNote:
    'Operated in India as an independent Educational Technology (EdTech) software venture (corporate & MSME registration pending).',

  // Business email slot: set your verified business email below and switch contactEmailActive to true once active
  contactEmail: '',
  contactEmailActive: false,
  contactEmailPlaceholderLabel: 'Official business email will be published here once domain mailbox setup is complete.',

  // Primary active support channel
  supportPortalName: 'In-App Help & Support Portal',
  supportPortalLocation: 'Settings → Help & Support',
  grievanceAcknowledgementSla: 'Within 24 hours',
  grievanceResolutionSla: 'Within 15 days',

  // Verified external social or app-store directory profiles (populate when live)
  sameAs: [] as string[],
} as const;

export function getPublicContactEmail(): string | null {
  if (BUSINESS_INFO.contactEmailActive && BUSINESS_INFO.contactEmail.trim().length > 0) {
    return BUSINESS_INFO.contactEmail.trim();
  }
  return null;
}
