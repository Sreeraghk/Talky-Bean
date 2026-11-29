import React from 'react';
import { ArrowRight } from 'lucide-react';
import { BUSINESS_INFO } from '../config/businessInfo';
import { SUPPORTED_LANGUAGES } from '../config/languages';
import { PublicTrustFooter, PublicNavTarget } from './PublicTrustFooter';

interface AboutPageProps {
  onNavigate: (target: PublicNavTarget) => void;
}

const CORE_CAPABILITIES = [
  {
    index: '01',
    title: 'Real-Time AI Talking Partners',
    body: 'Voice-first conversational practice across 50+ everyday, travel, and workplace scenarios with adjustable speaking speed, auto-mic timing, and Formal or Casual register.',
  },
  {
    index: '02',
    title: 'Personal Learning Goal Engine (40% Custom Modules)',
    body: 'Learners can share their personal study goals in Settings. Newly generated Reading and Listening modules automatically dedicate 40% of passages, audio scripts, vocabulary, and comprehension questions to those stated goals.',
  },
  {
    index: '03',
    title: 'Structured Reading, Listening & Exam Practice',
    body: 'Calibrated reading passages with interactive tap-to-translate dictionaries, multi-part listening exams (Teil 1, Teil 2, Teil 3), grammar labs, and a personal vocabulary vault.',
  },
  {
    index: '04',
    title: 'Single-User Privacy Isolation & On-Device Voice',
    body: 'Speech recognition converts audio to text on-device without storing permanent raw voice recordings. Database, file storage, and API rules isolate every record strictly to its signed-in owner.',
  },
];

export function AboutPage({ onNavigate }: AboutPageProps) {
  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, target: PublicNavTarget) => {
    e.preventDefault();
    onNavigate(target);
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
            <a href="/about" onClick={(e) => handleNav(e, 'about')} aria-current="page" className="text-text-main underline underline-offset-4 whitespace-nowrap shrink-0">
              About
            </a>
            <a href="/contact" onClick={(e) => handleNav(e, 'contact')} className="hover:text-text-main hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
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

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-12 sm:py-16 space-y-16">
        {/* Hero Proposition */}
        <section className="space-y-5 max-w-3xl">
          <p className="text-xs font-medium text-text-muted">
            About {BUSINESS_INFO.name} · {BUSINESS_INFO.category} · Operated in {BUSINESS_INFO.country}
          </p>
          <h1
            className="text-3xl sm:text-5xl font-extrabold tracking-tight text-text-main leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Practical spoken fluency for adult learners across 11 global languages.
          </h1>
          <p className="text-base sm:text-lg text-text-muted leading-relaxed">
            {BUSINESS_INFO.name} is an independent educational technology platform built exclusively for adults aged 18 and older. Instead of repetitive tap-only word games, learners build spoken confidence through real-time AI voice conversations, goal-tailored reading and listening modules, and structured exam preparation.
          </p>
        </section>

        {/* Key Facts Row */}
        <section aria-label="Platform Overview Facts" className="grid grid-cols-2 md:grid-cols-4 gap-4 border-y border-app-border py-8">
          <div className="space-y-1">
            <p className="text-2xl sm:text-3xl font-bold text-text-main tabular-nums">{SUPPORTED_LANGUAGES.length}</p>
            <p className="text-xs text-text-muted">Supported languages &amp; exam frameworks</p>
          </div>
          <div className="space-y-1">
            <p className="text-2xl sm:text-3xl font-bold text-text-main tabular-nums">40%</p>
            <p className="text-xs text-text-muted">Module content tailored to your personal goals</p>
          </div>
          <div className="space-y-1">
            <p className="text-2xl sm:text-3xl font-bold text-text-main tabular-nums">14 days</p>
            <p className="text-xs text-text-muted">Free trial with no card required</p>
          </div>
          <div className="space-y-1">
            <p className="text-2xl sm:text-3xl font-bold text-text-main tabular-nums">18+</p>
            <p className="text-xs text-text-muted">Strictly adult-only learning platform</p>
          </div>
        </section>

        {/* How Talky Bean Works */}
        <section className="space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-main">
              How {BUSINESS_INFO.name} helps learners become fluent
            </h2>
            <p className="text-sm sm:text-base text-text-muted leading-relaxed">
              Every module is designed around active recall, spoken output, and measurable proficiency milestones.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {CORE_CAPABILITIES.map((item) => (
              <article
                key={item.index}
                className="bg-card-bg border border-app-border rounded-2xl p-6 space-y-2.5"
              >
                <p className="text-xs font-mono text-accent font-semibold tabular-nums">{item.index}.</p>
                <h3 className="text-lg font-bold text-text-main">{item.title}</h3>
                <p className="text-sm text-text-muted leading-relaxed">{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Supported Languages & Frameworks */}
        <section className="space-y-6">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-main">
              Supported languages and exam frameworks
            </h2>
            <p className="text-sm sm:text-base text-text-muted leading-relaxed">
              Curricula align to recognized international proficiency scales for independent self-study. {BUSINESS_INFO.name} is not affiliated with or accredited by official examination boards.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SUPPORTED_LANGUAGES.map((lang) => (
              <div
                key={lang.code}
                className="bg-card-bg border border-app-border rounded-2xl px-5 py-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-text-main truncate">
                    {lang.name} <span className="font-normal text-text-muted">({lang.nativeName})</span>
                  </p>
                  <p className="text-xs text-text-muted mt-0.5 truncate">
                    {lang.framework}
                    {lang.levels.length > 0
                      ? ` · ${lang.levels[0].label}–${lang.levels[lang.levels.length - 1].label}`
                      : ''}
                  </p>
                </div>
                <span className="text-xl shrink-0" aria-hidden="true">
                  {lang.flag}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Governance, Privacy & Indian EdTech Disclosures */}
        <section className="bg-card-bg border border-app-border rounded-2xl p-6 sm:p-8 space-y-5">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-text-main">
            Trust, Privacy &amp; Regulatory Transparency
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-text-muted leading-relaxed">
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-text-main">Operator &amp; Indian Startup Compliance</h3>
              <p>
                {BUSINESS_INFO.legalEntityNote} We align with India&apos;s Digital Personal Data Protection (DPDP) Act, 2023, IT Rules, 2021 grievance redressal timelines (24-hour acknowledgement and 15-day resolution), Consumer Protection (E-Commerce) Rules, 2020, and transparent 18% GST billing disclosures.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-text-main">Educational Scope &amp; Non-Applicability</h3>
              <p>
                {BUSINESS_INFO.name} is strictly an educational language-learning platform. It does not offer investment or securities advice (not regulated by SEBI) and is not an online gaming, betting, or wagering platform under the Promotion and Regulation of Online Gaming Act (PROGA), 2025.
              </p>
            </div>
          </div>
          <div className="pt-4 border-t border-app-border flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium">
            <a
              href="/contact"
              onClick={(e) => handleNav(e, 'contact')}
              className="text-accent hover:underline underline-offset-4"
            >
              Contact &amp; Support Details
            </a>
            <a
              href="/privacy"
              onClick={(e) => handleNav(e, 'privacy')}
              className="text-text-main hover:text-accent hover:underline underline-offset-4"
            >
              Read Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleNav(e, 'terms')}
              className="text-text-main hover:text-accent hover:underline underline-offset-4"
            >
              Read Terms of Service
            </a>
          </div>
        </section>
      </main>

      <PublicTrustFooter onNavigate={onNavigate} />
    </div>
  );
}
