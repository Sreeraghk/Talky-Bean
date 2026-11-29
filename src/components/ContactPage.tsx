import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Mail, MessageSquare, ShieldCheck, Trash2 } from 'lucide-react';
import { BUSINESS_INFO, getPublicContactEmail } from '../config/businessInfo';
import { PublicTrustFooter, PublicNavTarget } from './PublicTrustFooter';

interface ContactPageProps {
  onNavigate: (target: PublicNavTarget) => void;
  onOpenSupport?: () => void;
  isAuthenticated?: boolean;
  onSignIn?: () => void;
}

export function ContactPage({
  onNavigate,
  onOpenSupport,
  isAuthenticated = false,
  onSignIn,
}: ContactPageProps) {
  const [copied, setCopied] = useState(false);
  const activeEmail = getPublicContactEmail();

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, target: PublicNavTarget) => {
    e.preventDefault();
    onNavigate(target);
  };

  const handleCopyEmail = () => {
    if (!activeEmail || typeof navigator === 'undefined') return;
    navigator.clipboard?.writeText(activeEmail).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  const handleSupportAction = () => {
    if (isAuthenticated && onOpenSupport) {
      onOpenSupport();
      return;
    }
    if (onSignIn) {
      onSignIn();
      return;
    }
    onNavigate('app');
  };

  return (
    <div className="min-h-screen bg-app-bg text-text-main font-sans selection:bg-accent selection:text-white flex flex-col">
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-app-bg/90 backdrop-blur-md border-b border-app-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => handleNav(e, 'app')}
            className="text-lg font-extrabold tracking-tight text-text-main whitespace-nowrap shrink-0"
          >
            {BUSINESS_INFO.name}
          </a>

          <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-text-muted">
            <a href="/landing" onClick={(e) => handleNav(e, 'landing')} className="hover:text-text-main hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              Overview
            </a>
            <a href="/about" onClick={(e) => handleNav(e, 'about')} className="hover:text-text-main hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              About
            </a>
            <a href="/contact" onClick={(e) => handleNav(e, 'contact')} aria-current="page" className="text-text-main underline underline-offset-4 whitespace-nowrap shrink-0">
              Contact
            </a>
            <a href="/privacy" onClick={(e) => handleNav(e, 'privacy')} className="hover:text-text-main hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              Privacy
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onNavigate('app')}
            className="px-4 py-2 bg-accent hover:bg-accent-hover text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Launch App</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-12 sm:py-16 space-y-12">
        {/* Header */}
        <section className="space-y-4 max-w-3xl">
          <p className="text-xs font-medium text-text-muted">
            Contact &amp; Grievance Redressal · {BUSINESS_INFO.name} · {BUSINESS_INFO.country}
          </p>
          <h1
            className="text-3xl sm:text-5xl font-extrabold tracking-tight text-text-main leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Reach the {BUSINESS_INFO.name} support and privacy team.
          </h1>
          <p className="text-base text-text-muted leading-relaxed">
            For account assistance, Pro subscription or GST billing inquiries, privacy requests under India&apos;s DPDP Act, 2023, or formal grievance redressal, use our verified support channels below.
          </p>
        </section>

        {/* Two Primary Contact Channels */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Primary Active Channel: In-App Help & Support Portal */}
          <article className="bg-card-bg border border-app-border rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-accent text-sm font-semibold">
                <MessageSquare size={17} />
                <span>Primary Support Channel</span>
              </div>
              <h2 className="text-xl font-bold text-text-main">{BUSINESS_INFO.supportPortalName}</h2>
              <p className="text-sm text-text-muted leading-relaxed">
                Available directly inside {BUSINESS_INFO.name} at <strong className="text-text-main font-semibold">{BUSINESS_INFO.supportPortalLocation}</strong>. Every submitted complaint receives a tracked server ticket ID for billing, technical, or privacy follow-up.
              </p>
              <div className="pt-2 text-xs text-text-muted space-y-1 tabular-nums">
                <p>Grievance acknowledgement: <span className="text-text-main font-medium">{BUSINESS_INFO.grievanceAcknowledgementSla}</span></p>
                <p>Statutory resolution target: <span className="text-text-main font-medium">{BUSINESS_INFO.grievanceResolutionSla}</span></p>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={handleSupportAction}
                className="px-5 py-2.5 bg-accent hover:bg-accent-hover text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <span>{isAuthenticated ? 'Open Help & Support Portal' : 'Sign In to Open Support Portal'}</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </article>

          {/* Business Email Placeholder / Future Direct Email */}
          <article className="bg-card-bg border border-app-border rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-text-muted text-sm font-semibold">
                <Mail size={17} />
                <span>Business Email Channel</span>
              </div>
              <h2 className="text-xl font-bold text-text-main">Direct Email Inquiries</h2>
              {activeEmail ? (
                <div className="space-y-3">
                  <p className="text-sm text-text-muted leading-relaxed">
                    Reach our team directly via email for press, institutional partnerships, or legal notices:
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={`mailto:${activeEmail}`}
                      className="text-base font-bold text-accent hover:underline underline-offset-4 break-all"
                    >
                      {activeEmail}
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      className="px-3 py-1.5 bg-card-soft border border-app-border rounded-lg text-xs font-medium text-text-main hover:border-accent/50 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                      <span>{copied ? 'Copied' : 'Copy Email'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-sm text-text-muted leading-relaxed">
                    {BUSINESS_INFO.contactEmailPlaceholderLabel}
                  </p>
                  <p className="text-xs text-text-subtle leading-relaxed">
                    In the meantime, all customer support, billing inquiries, and formal DPDP Act / IT Rules grievance notices are actively handled through the authenticated {BUSINESS_INFO.supportPortalName}.
                  </p>
                </div>
              )}
            </div>

            <div className="text-xs text-text-subtle border-t border-app-border pt-4">
              {BUSINESS_INFO.legalEntityNote}
            </div>
          </article>
        </section>

        {/* Self-Service Privacy & Account Actions */}
        <section className="bg-card-bg border border-app-border rounded-2xl p-6 sm:p-8 space-y-5">
          <h2 className="text-xl font-bold text-text-main">Self-Service Privacy &amp; Legal Resources</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <a
              href="/delete-account"
              onClick={(e) => handleNav(e, 'delete-account')}
              className="p-4 rounded-xl border border-app-border hover:border-accent/50 transition-colors space-y-1.5 block"
            >
              <div className="flex items-center gap-2 font-semibold text-text-main">
                <Trash2 size={15} className="text-accent" />
                <span>Delete Account &amp; Data</span>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                Permanently erase your account, profile, vocabulary, and cloud files online.
              </p>
            </a>

            <a
              href="/privacy"
              onClick={(e) => handleNav(e, 'privacy')}
              className="p-4 rounded-xl border border-app-border hover:border-accent/50 transition-colors space-y-1.5 block"
            >
              <div className="flex items-center gap-2 font-semibold text-text-main">
                <ShieldCheck size={15} className="text-accent" />
                <span>Privacy Policy</span>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                Review what data we collect, how it is used, and our strict single-user isolation guarantees.
              </p>
            </a>

            <a
              href="/terms"
              onClick={(e) => handleNav(e, 'terms')}
              className="p-4 rounded-xl border border-app-border hover:border-accent/50 transition-colors space-y-1.5 block"
            >
              <div className="flex items-center gap-2 font-semibold text-text-main">
                <ArrowRight size={15} className="text-accent" />
                <span>Terms &amp; Compliance</span>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                View subscription rules, 18% GST billing transparency, and Indian compliance notices.
              </p>
            </a>
          </div>
        </section>
      </main>

      <PublicTrustFooter onNavigate={onNavigate} />
    </div>
  );
}
