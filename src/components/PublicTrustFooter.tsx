import React from 'react';
import { BUSINESS_INFO, getPublicContactEmail } from '../config/businessInfo';

export type PublicNavTarget = 'app' | 'landing' | 'about' | 'contact' | 'terms' | 'privacy' | 'delete-account';

interface PublicTrustFooterProps {
  onNavigate?: (target: PublicNavTarget) => void;
  compact?: boolean;
  className?: string;
}

export function PublicTrustFooter({ onNavigate, compact = false, className = '' }: PublicTrustFooterProps) {
  const activeEmail = getPublicContactEmail();

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, target: PublicNavTarget) => {
    if (onNavigate) {
      e.preventDefault();
      onNavigate(target);
    }
  };

  return (
    <footer
      aria-label="Site Trust and Legal Footer"
      className={`w-full border-t border-app-border/60 text-text-muted ${
        compact ? 'pt-6 pb-8 text-xs' : 'py-10 text-xs sm:text-sm'
      } ${className}`}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-text-muted">
            <span className="font-semibold text-text-main">{BUSINESS_INFO.name}</span>
            <span aria-hidden="true">·</span>
            <span>AI Language Coach (18+)</span>
            <span aria-hidden="true">·</span>
            <span>Operated in {BUSINESS_INFO.country}</span>
          </div>

          <nav aria-label="Trust and Legal Links" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a
              href="/landing"
              onClick={(e) => handleLinkClick(e, 'landing')}
              className="hover:text-text-main hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="/about"
              onClick={(e) => handleLinkClick(e, 'about')}
              className="hover:text-text-main hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              About
            </a>
            <a
              href="/contact"
              onClick={(e) => handleLinkClick(e, 'contact')}
              className="hover:text-text-main hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLinkClick(e, 'terms')}
              className="hover:text-text-main hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Terms
            </a>
            <a
              href="/privacy"
              onClick={(e) => handleLinkClick(e, 'privacy')}
              className="hover:text-text-main hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Privacy
            </a>
            <a
              href="/delete-account"
              onClick={(e) => handleLinkClick(e, 'delete-account')}
              className="hover:text-text-main hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Delete Account
            </a>
            <a
              href="/llms.txt"
              className="hover:text-text-main hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              LLMs.txt
            </a>
          </nav>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-app-border/40 text-[11px] text-text-subtle">
          <p className="leading-relaxed">
            © {new Date().getFullYear()} {BUSINESS_INFO.name}. {BUSINESS_INFO.legalEntityNote}
          </p>
          <p className="shrink-0">
            {activeEmail ? (
              <a
                href={`mailto:${activeEmail}`}
                className="text-text-main hover:text-accent hover:underline underline-offset-4 font-medium transition-colors"
              >
                {activeEmail}
              </a>
            ) : (
              <span>Support via In-App Portal · Business email coming soon</span>
            )}
          </p>
        </div>
      </div>
    </footer>
  );
}
