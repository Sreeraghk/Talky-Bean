export interface LegalDocument {
  title: string;
  lastUpdated: string;
  effectiveDate: string;
  sections: {
    id: string;
    heading: string;
    content: string;
  }[];
}

/**
 * Centralized Legal & Identity Configuration
 * All operator and contact details are defined here.
 * Note: Formal company incorporation is pending founder registration.
 */
export const LEGAL_CONFIG = {
  APP_NAME: "Talky Bean",
  OPERATOR_LABEL: "The Operator of Talky Bean (independent software venture; corporate entity registration pending)",
  IS_REGISTERED_COMPANY: false,
  CONTACT_PORTAL_NOTE: "Users may submit inquiries, support tickets, and legal/data requests directly through the authenticated in-app Help & Support Portal (Settings > Help & Support). Direct public email support will be announced upon official domain mailbox activation.",
  EFFECTIVE_DATE: "October 10, 2026",
  LAST_UPDATED: "November 28, 2026"
};

export const TERMS_AND_CONDITIONS: LegalDocument = {
  title: "Terms and Conditions of Service",
  lastUpdated: LEGAL_CONFIG.LAST_UPDATED,
  effectiveDate: LEGAL_CONFIG.EFFECTIVE_DATE,
  sections: [
    {
      id: "intro",
      heading: "1. Acceptance of Terms & Adult-Only Eligibility (18+)",
      content: `Welcome to Talky Bean ("Talky Bean", "the Service", "the App", "we", "us", or "our"), an independent educational technology application operated by its founder ("the Operator"). Formal private limited company incorporation is currently pending.

By creating an account, accessing, downloading, or using the Talky Bean web application, native mobile applications (iOS and Android), or any associated services, you ("User", "you") confirm that you have read, understood, and agreed to be bound by these Terms and Conditions ("Terms") and our Privacy Policy. If you do not agree to these Terms, you must not access or use Talky Bean.

STRICT ADULT-ONLY ELIGIBILITY (18+):
Talky Bean utilizes advanced generative artificial intelligence models to deliver interactive language learning. Due to the generative nature of AI dialogue, Talky Bean is exclusively intended for adult learners. You must be at least 18 years of age to register an account or use Talky Bean. Access by individuals under the age of 18 is strictly prohibited. By registering or confirming your age, you represent and warrant that you are at least 18 years old.`
    },
    {
      id: "service-description",
      heading: "2. Description of the Service & Educational Scope",
      content: `Talky Bean is an interactive, artificial intelligence-assisted language learning and fluency companion. The Service provides adult language learners with interactive speaking exercises, simulated conversational roleplays, listening comprehension modules, vocabulary library tracking, grammatical analysis, and pronunciation practice across supported languages.

IMPORTANT DISCLAIMER:
Talky Bean is strictly an educational self-study and fluency practice tool. Talky Bean DOES NOT provide medical, legal, psychological, accredited academic, certified professional, or emergency advice. While Talky Bean incorporates structured exam-preparation reference levels (such as Goethe-Institut, DELE, DELF, IELTS, or JLPT level approximations), Talky Bean is NOT affiliated with, endorsed by, or accredited by any official examination board, government body, or testing authority.`
    },
    {
      id: "user-accounts",
      heading: "3. User Accounts, Authentication & Security",
      content: `To access cloud synchronization, premium learning features, and personalized learning histories, you may create an account using email/password authentication or supported third-party identity providers (such as Google Sign-In or Sign in with Apple where configured).

You agree to:
a. Provide accurate, current, and complete registration information.
b. Confirm that you meet the minimum age requirement of 18 years.
c. Maintain the confidentiality and security of your account credentials.
d. Promptly report any unauthorized access or security breach involving your account via our in-app Help & Support Portal.
e. Accept responsibility for all activities occurring under your account credentials.

We reserve the right to suspend or terminate accounts that violate these Terms or are accessed by users under 18 years of age.`
    },
    {
      id: "ai-disclaimer",
      heading: "4. Generative AI Processing & Google Gemini Transparency",
      content: `Talky Bean incorporates generative artificial intelligence models (powered by Google Gemini via secure server-side API integration) and automated speech recognition engines to deliver real-time interactive dialogues, grammatical corrections, and conversation feedback.

By using Talky Bean, you acknowledge and agree that:
a. Third-Party AI Processing: To generate spoken replies, grammar tips, and fluency evaluations, conversation transcripts, learning level, and lesson prompts are transmitted to Google Gemini via our secure backend. Google processes this information under its applicable API terms of service.
b. Inherent AI Limitations: Artificial intelligence models may occasionally generate inaccurate, incomplete, colloquial, or unintended outputs (commonly referred to as "hallucinations" or errors).
c. Not Professional Translation or Accreditation: The responses, corrections, and fluency ratings provided by the AI companion are automated assessments designed for informal practice and should not be relied upon as certified human translations or academic grading.
d. Responsible Conduct: You must not deliberately prompt, manipulate, or attempt to 'jailbreak' the AI companion into generating unlawful, defamatory, sexually explicit, abusive, or harmful material.`
    },
    {
      id: "voice-microphone",
      heading: "5. Voice Conversations, Speech Recognition & Microphone Permissions",
      content: `To enable voice conversations and pronunciation scoring, Talky Bean requests access to your device's microphone:
a. On-Device Speech Recognition: On native mobile devices and modern web browsers, speech recognition is conducted using on-device operating system APIs (such as iOS Speech Framework, Android SpeechRecognizer, or browser Web Speech API) to convert spoken words into text transcripts.
b. Text Processing: Spoken voice inputs are converted to text and transmitted as conversational prompts to our secure backend and AI processors. Talky Bean DOES NOT retain permanent raw audio recordings of your speech on its servers.
c. Revoking Permissions: You may disable microphone access at any time through your device or browser operating system settings; however, disabling microphone access will prevent voice-based speaking and fluency features from functioning.`
    },
    {
      id: "acceptable-use",
      heading: "6. Acceptable Use Policy & User Conduct",
      content: `You agree not to use Talky Bean for any unlawful, abusive, or disruptive purpose. Specifically, you agree that you will NOT:
a. Access or attempt to access the Service if you are under 18 years of age.
b. Reverse-engineer, decompile, disassemble, or extract source code, algorithms, or prompts from Talky Bean.
c. Use automated scrapers, bots, crawlers, or unauthorized scripts to extract data, vocabulary, audio assets, or system content.
d. Bypass, circumvent, or tamper with any rate limits, developer token limits, security rules, subscription verification logic, or digital rights management mechanisms.
e. Transmit any viruses, malicious code, malware, or Trojan horses.
f. Impersonate any person or entity, or falsely claim affiliation with Talky Bean or any third party.
g. Use the Service to generate hate speech, harassment, sexually explicit content, violent threats, or illegal solicitation.
h. Share, resell, or distribute paid subscription passes or developer whitelist privileges to third parties without authorization.`
    },
    {
      id: "subscriptions-billing",
      heading: "7. Subscriptions, Free Trials, Billing & Payment Providers",
      content: `Talky Bean offers free features, promotional trial access, and auto-renewing paid subscription tiers ("Pro Membership"):

a. 14-Day Free Trial:
New users may activate a 14-day risk-free promotional Pro trial without credit card requirement on supported platforms. One free trial is permitted per individual and hardware device. Upon conclusion of the 14-day trial period, access to Pro features will discontinue unless you activate a paid subscription.

b. Payment Gateways & Store Platforms:
Payments are processed securely through authoritative third-party payment gateways depending on the platform through which you subscribe:
- Web: Processed securely via Dodo Payments (complying with applicable payment regulations and e-mandate guidelines).
- Android: Processed securely via Google Play In-App Billing (managed via RevenueCat).
- iOS: Processed securely via Apple App Store In-App Purchases / StoreKit (managed via RevenueCat).
Talky Bean never collects or stores your complete debit card, credit card, or bank account numbers directly on its servers.

c. In-App Pricing & Automatic Renewal:
Applicable subscription prices and billing intervals (monthly or annual) are displayed clearly in the in-app subscription paywall prior to purchase, with regional currency options where supported. Subscriptions automatically renew at the end of each billing cycle unless canceled at least 24 hours before the end of the current billing period.

d. Cancellation & Refund Policy:
- Web Subscriptions (Dodo Payments): You may cancel auto-renewal at any time from your Talky Bean Settings or via the payment receipt customer portal. Specific refund policies for web purchases are subject to statutory consumer protection laws and operator review upon ticket submission.
- Apple App Store Subscriptions: Apple manages all billing, renewals, and refunds for subscriptions purchased through iOS. You must manage or cancel your subscription directly in your Apple ID Settings. Refund requests must be submitted directly to Apple at reportaproblem.apple.com.
- Google Play Subscriptions: Google manages all billing and renewals for Android subscriptions. You must manage or cancel your subscription in the Google Play Store. Refund requests must comply with Google Play refund guidelines.

e. Purchase Restoration:
If you replace your device or reinstall the App, you may restore existing valid purchases using the "Restore Purchases" button in the Paywall or Settings modal.`
    },
    {
      id: "referral-discounts-tax",
      heading: "7A. Referral Program, Dynamic Discounts, Revocation & Tax Calculation",
      content: `Talky Bean operates a transparent, subscription-linked Referral Program governed by the following binding rules:

a. Welcome & Escalating Referral Discounts (Hard 100% Ceiling):
- Referred Learner Welcome Discount: A new learner who registers via a valid Talky Bean referral link (or an existing unreferred learner who enters a valid referral code before payment confirmation) receives a 10% base discount off the standard subscription price.
- Referrer Escalating Discount: For every referred user whose paid Pro subscription becomes ACTIVE and settled via Dodo Payments, Apple App Store, or Google Play (verified via RevenueCat), the referrer earns an additional +30% discount off their own base subscription price.
- Strict 100% Cap & Non-Monetary Nature: Total effective discount is strictly capped at 100% using the formula: Effective Discount % = min(100, Base Discount % + 30% × Active Paid Referrals). Discounts can never exceed 100% of the base subscription price and never accrue withdrawable cash, transferable credit, or wallet balances.

b. Payment-Gated Activation & Future Billing Cycle Timing:
- Installing the App or creating an account without paid settlement never triggers referrer discount credit.
- Discount increases or decreases earned during an active billing cycle take effect automatically on the referrer's next scheduled renewal invoice/charge (synced with Dodo Payments or RevenueCat promotional offer entitlements).

c. Automatic Revocation & Re-Activation:
- If an active referred user cancels their subscription, allows it to expire, or experiences a recurring payment failure/decline (e.g., insufficient balance, expired card, or store billing failure), that referral's +30% slice is immediately revoked from the referrer's next billing cycle calculation and logged in the referrer's in-app Notifications inbox.
- If the referred user later re-subscribes, or another referred user activates a paid subscription, the +30% slice is restored automatically up to the 100% cap for the next billing cycle.

d. Statutory Tax (GST) & Line-Item Billing Calculation:
- Applicable taxes (including 18% GST where mandated by law) are calculated on the full gross subscription base plan price per statutory tax rules, while the active referral discount percentage deducts from the base subscription price.
- For example, on a ₹500.00 monthly base plan with a 50% active referral discount: Base Price ₹500.00, Referral Discount -₹250.00 (50%), Discounted Base ₹250.00, Applicable GST (18% on ₹500.00 gross base) +₹90.00, Net Payable Next Cycle ₹340.00.
- Full line-item breakdowns (base amount, discount amount, tax amount, platform/gateway fee, and net payable) are displayed live in Settings → Payment Info.

e. Anti-Abuse Enforcement:
- Self-referrals, email alias duplicates, shared device/payment-method referrals, and circular referral chains are strictly prohibited and automatically blocked.`
    },
    {
      id: "intellectual-property",
      heading: "8. Intellectual Property & User Content",
      content: `a. Talky Bean Ownership: All software, trademarks, logos, interface designs, graphic elements, curricula, audio exercises, algorithms, and documentation are the intellectual property of the Operator of Talky Bean and its licensors, protected by applicable copyright, trademark, and trade secret laws.
b. Limited License: We grant you a personal, non-exclusive, non-transferable, revocable license to access and use Talky Bean strictly for your personal, non-commercial educational purposes in accordance with these Terms.
c. User-Submitted Content: You retain ownership of any text notes, customized vocabulary lists, or profile avatar images you submit to the App ("User Content"). By submitting User Content, you grant Talky Bean a worldwide, royalty-free license to store, process, and display that content solely for the purpose of delivering the Service to you.`
    },
    {
      id: "account-deletion",
      heading: "9. Account Deletion & Termination",
      content: `a. Self-Service In-App Deletion: In compliance with Apple App Store Guideline 5.1.1(v) and Google Play policy, you may permanently delete your account and associated cloud data at any time directly inside the App by navigating to Settings > Data & Privacy Management > Delete Account.
b. External Web Deletion: If you have uninstalled the app or cannot access your device, you may delete your account directly at the web route /delete-account by verifying your account credentials.
c. Effects of Deletion: Upon confirmation, your Firebase Authentication identity, Firestore user profile, learning history, vocabulary records, and stored files in Firebase Storage are permanently deleted from our primary production databases.
d. App Store / Google Play Subscription Notice: Deleting your Talky Bean account DOES NOT automatically cancel an active auto-renewing subscription managed by Apple App Store or Google Play. You MUST cancel your subscription in your Apple or Google account settings to prevent future recurring charges from the store.
e. Termination by Us: We reserve the right to suspend or terminate your access to Talky Bean immediately and without prior notice if you breach these Terms or engage in fraudulent or abusive conduct.`
    },
    {
      id: "support-complaints",
      heading: "10. Customer Support, AI Support Assistant & Complaints Portal",
      content: `Talky Bean provides an integrated, authenticated Help & Support menu inside Settings featuring our in-app AI Customer Support Assistant alongside our human Complaint & Ticketing Portal (Settings > Help & Support).

a. AI Customer Support Assistant Scope & Safety:
The in-app AI Customer Support Assistant is strictly scoped to assist authenticated users with their own account across six areas: payment status, referrals and discounts, subscription validity, technical glitches, product features, and complaint ticket updates. The assistant only accesses your own authenticated account data and never reveals internal platform architecture or any other user's personal information.

b. Encrypted 6-Month Chat Storage & Audit Retention:
All conversations exchanged between you and the Talky Bean AI Customer Support Assistant are encrypted and compressed on our servers and retained securely in our database for a period of six (6) months (180 days) from the conversation date for quality assurance, dispute resolution, security auditing, and misuse prevention, after which archived transcripts are automatically scheduled for expiry and purging.

c. Acceptable Support Chat Conduct, Warning & Escalation Policy:
To maintain a safe and reliable support environment, abusive or offensive language, attempts to access restricted platform or third-party user information, attempts to bypass security rules, or persistent off-topic/irrelevant discussions are strictly prohibited:
- First violation in a session: The assistant issues a clear warning asking you to return to relevant Talky Bean support topics.
- Repeated violation in the same session: The chat session is closed immediately and recorded as an improper usage strike on your account.
- Three (3) or more improper usage strikes: The system automatically notifies the Talky Bean Administrator with an AI-generated summary of the triggering conversation, the specific incident, and past improper usage history. The Administrator retains the right to decrypt and manually inspect archived support chat transcripts to verify misuse and take appropriate account enforcement action.

d. Human Complaints & Tickets:
When an issue requires manual human review, you may tap "Register new complaint" or "View your tickets" directly inside Settings > Help & Support. A unique ticket tracking ID is generated on the server. Please do not submit passwords, complete credit card numbers, or unnecessary sensitive documents inside support chats or complaint descriptions.`
    },
    {
      id: "disclaimers-liability",
      heading: "11. Disclaimers of Warranties & Limitation of Liability",
      content: `a. "As-Is" Warranty: Talky Bean is provided on an "AS IS" and "AS AVAILABLE" basis without warranties of any kind, whether express, statutory, or implied, including but not limited to implied warranties of merchantability, fitness for a particular purpose, non-infringement, or accuracy of AI outputs.
b. Limitation of Liability: To the maximum extent permitted by applicable law, in no event shall the Operator of Talky Bean, affiliates, or licensors be liable for any indirect, incidental, special, consequential, or punitive damages, including loss of profits, data, goodwill, or examination failure, arising out of or related to your use of or inability to use Talky Bean.
c. Aggregate Cap: To the extent permitted by law, our total aggregate liability for any and all claims arising from these Terms or the Service shall not exceed the amount actually paid by you to Talky Bean during the twelve (12) months preceding the event giving rise to liability.`
    },
    {
      id: "modifications",
      heading: "12. Modifications to Terms & Contact",
      content: `We reserve the right to modify these Terms at any time. When we make material changes, we will update the "Last Updated" date at the top of this document and notify users through an in-app notice or website banner. Continued use of Talky Bean following notice of modifications constitutes your binding acceptance of the updated Terms.

Contact & Support:
Users can submit support inquiries, data requests, or complaints directly through the in-app Help & Support Portal (Settings > Help & Support).`
    },
    {
      id: "india-compliance-disclaimers",
      heading: "13. Indian Regulatory Compliance, Grievance Redressal & Sectoral Disclaimers",
      content: `Talky Bean operates from India as an independent Educational Technology (EdTech) software venture (formal MSME/Udyam and private limited corporate registration pending) and adheres to applicable Indian digital, tax, and consumer protection frameworks:

a. Governing Law & Jurisdiction (India):
These Terms shall be governed by and construed in accordance with the laws of India, including the Information Technology Act, 2000, the Digital Personal Data Protection (DPDP) Act, 2023, and the Consumer Protection (E-Commerce) Rules, 2020, subject to mandatory local consumer protections where you reside.

b. Grievance Redressal Officer (IT Rules, 2021 & Consumer Protection E-Commerce Rules, 2020):
In compliance with Rule 3(2) of the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 and the Consumer Protection (E-Commerce) Rules, 2020:
- Grievance Channel: Submit formal grievances, billing disputes, or content takedown notices through the authenticated Help & Support Portal (Settings > Help & Support > Register new complaint), which assigns an immutable server-generated ticket ID.
- Statutory Timelines: All grievances are acknowledged within twenty-four (24) hours of receipt and resolved within fifteen (15) days from the date of receipt (or within statutory timeframes prescribed under applicable law).

c. Goods and Services Tax (GST) & Billing Transparency:
Applicable Goods and Services Tax (18% GST for Indian residents where mandated) is calculated transparently and displayed line-by-line prior to checkout and inside Settings > Payment Info.

d. SEBI Non-Applicability Disclaimer (Not Financial or Investment Advice):
Talky Bean is strictly an Educational Technology (EdTech) language-learning platform. Talky Bean does NOT provide securities advice, stock market tips, financial planning, portfolio management, or investment research, and is NOT registered with or regulated by the Securities and Exchange Board of India (SEBI).

e. Promotion and Regulation of Online Gaming Act (PROGA), 2025 Non-Applicability Disclaimer:
Although Talky Bean incorporates educational motivation aids—such as daily study streaks, fluency scores, comprehension exercises, and a subscription-linked referral discount capped at 100% off the base subscription fee—Talky Bean is strictly an educational learning application and is NOT an online game, online money game, betting, wagering, or gambling platform under the Promotion and Regulation of Online Gaming Act (PROGA), 2025. Talky Bean involves zero cash stakes, deposits for play, wagers, winnings, withdrawable wallets, or monetary prizes of any kind.`
    }
  ]
};

export const PRIVACY_POLICY: LegalDocument = {
  title: "Privacy Policy",
  lastUpdated: LEGAL_CONFIG.LAST_UPDATED,
  effectiveDate: LEGAL_CONFIG.EFFECTIVE_DATE,
  sections: [
    {
      id: "privacy-intro",
      heading: "1. Overview & Data Controller",
      content: `Talky Bean ("we", "us", "our") is dedicated to safeguarding your personal privacy and protecting the information you share while practicing language skills. This Privacy Policy explains how personal data is collected, processed, stored, and deleted when you interact with the Talky Bean web and mobile applications.

Data Controller / Operator:
Talky Bean is operated by an independent founder ("the Operator"). Corporate registration is currently pending.
Contact & Inquiries: Users may submit privacy inquiries and data requests through the authenticated in-app Help & Support Portal (Settings > Help & Support).`
    },
    {
      id: "adult-eligibility",
      heading: "2. Adult-Only Platform (18+) & Children's Privacy",
      content: `Talky Bean is exclusively designed and operated for adult users aged 18 and older. We do not provide services to, or knowingly collect personal information from, children or minors under 18 years of age.

Age Confirmation:
Before registering an account or accessing generative AI learning modules, users must confirm they are at least 18 years old. If a user indicates they are under 18, registration and AI access are blocked, and no unnecessary information is collected from them. If we learn that personal data from an individual under 18 has been submitted, we will promptly delete that data.`
    },
    {
      id: "data-collection",
      heading: "3. Information We Collect",
      content: `We collect only the minimum personal information necessary to deliver AI language coaching, personalize your study modules, and manage your account:

a. Account & Authentication Data:
- Registration Details: Email address, chosen display name, optional profile avatar image, unique Firebase Authentication identifier (UID), and account creation/login timestamps.
- 18+ Adult Confirmation: Confirmation flag and timestamp verifying adult eligibility.
- Third-Party Sign-In: Email address, display name, and profile identifier authorized by you when using Google Sign-In or Sign in with Apple.

b. Learning Activity, Personal Goals & Preferences:
- Language & Level Settings: Selected target language (across our 11 supported languages: German, French, Spanish, Italian, Portuguese, Mandarin Chinese, Korean, Japanese, Russian, Irish, and Finnish) and proficiency framework level.
- Personal Learning Goals: Any optional personal study goals or topics you choose to share in Settings (stored securely in your top-level goal record so 40% of newly generated Reading and Listening modules match your goals).
- Study Progress & Vault: Saved vocabulary flashcards, word lists, daily practice streaks, completed reading/listening/grammar modules, quiz scores, and roleplay conversation history.
- App & Voice Preferences: Bean AI speaking speed, auto-mic delay timing, speaking tone (Formal/Casual), and light/dark theme settings.

c. Audio, Microphone & Spoken Inputs:
- Microphone Permission: Used strictly while you actively speak during voice practice sessions.
- Speech-to-Text Transcripts: Spoken audio is converted into text via on-device or browser speech recognition APIs. Talky Bean DOES NOT store permanent raw audio recordings of your voice on our servers—only text transcripts and fluency feedback scores are saved to your private learning history.

d. Technical, Notification & Anti-Fraud Diagnostics:
- Device type, operating system version, browser user-agent, optional push notification device tokens (if you opt in to alerts), and hashed hardware trial identifiers used solely to enforce the one-trial-per-device policy.

e. Subscription, Billing & Referral Records:
- Subscription status (Free Trial or Pro), billing cycle, renewal dates, GST tax calculation breakdown, and payment gateway reference IDs (Dodo Payments, Apple StoreKit, or Google Play via RevenueCat). Talky Bean never collects or stores your full debit/credit card numbers or banking credentials.
- Referral Program Records: Your unique referral code and anonymized subscription-discount counts. Other users can NEVER view your email address, full name, UID, or personal profile through referrals.

f. Customer Support, AI Support Chat Transcripts & Complaints Data:
- AI Customer Support Conversations: Chats with the in-app AI Customer Support Assistant are compressed and encrypted (AES-256-GCM) and stored strictly for security auditing, dispute resolution, and misuse prevention for six (6) months (180 days), after which they expire automatically.
- Moderation & Safety Logs: Repeated abusive conduct or attempts to probe unauthorized data generate automated safety strikes and, at 3 strikes, an administrative review summary.
- Human Support Tickets: Subject, category, description, optional order reference, and ticket messages you submit through Settings > Help & Support.`
    },
    {
      id: "processing-purposes",
      heading: "4. How We Use Your Data & Legal Bases",
      content: `We use the data we collect strictly to operate, personalize, and protect your Talky Bean learning experience:

a. How We Use Your Information:
1. Account Access & Cross-Device Sync: To authenticate your sign-in, verify 18+ eligibility, and synchronize your vocabulary vault, streaks, and progress across your devices.
2. Real-Time AI Language Coaching: To send your active lesson prompts, target language/level, and speech-to-text transcripts to Google Gemini so you receive conversational replies, grammar tips, and pronunciation/fluency feedback.
3. Personalized Learning Modules (40% Goal Weighting): When you provide Personal Learning Goals in Settings, we prioritize them to tailor 40% of newly generated Reading and Listening modules directly to your goals and career/travel/exam topics.
4. Subscriptions, Billing, GST & Referral Discounts: To verify Pro entitlements, calculate statutory GST and eligible referral discounts on your own account, and process cancellations or purchase restoration.
5. Security, Customer Support & Abuse Prevention: To answer your support inquiries, resolve complaint tickets, enforce fair usage and 1-trial-per-device protections, and safeguard platform integrity.

b. What We NEVER Do With Your Data:
- We NEVER sell, rent, or trade your personal information to advertisers or third-party data brokers.
- We NEVER allow any other user to view, search, list, or collect your profile, email, learning goals, vocabulary, files, billing details, or chats.

c. Legal Bases for Processing:
- Performance of a Contract: Delivering core language training, cloud sync, and paid Pro entitlements.
- Consent: Optional microphone access, optional Personal Learning Goals, push notifications, and 18+ age confirmation.
- Legitimate Interests: Platform security, reliability monitoring, customer support resolution, and trial/referral fraud prevention.
- Legal Compliance: Statutory Indian GST invoicing, accounting records, and regulatory obligations.`
    },
    {
      id: "third-party-subprocessors",
      heading: "5. Third-Party Service Providers & Subprocessors",
      content: `We partner with trusted third-party cloud and technology providers to deliver Talky Bean. Each provider is bound by strict confidentiality and data protection standards:

1. Google Cloud Platform & Firebase (Google LLC):
- Services: Firebase Authentication, Cloud Firestore (database), Cloud Storage (user uploads), and Cloud Run (server hosting).
- Location: Global / Cloud infrastructure with enterprise-grade encryption at rest and in transit.

2. Google Gemini Generative AI (Google LLC):
- Purpose: Generates conversational responses, grammar tips, and fluency evaluations.
- Data Transmitted: User prompt text, speech-to-text transcripts, target language, and level context.
- Service Terms: Google processes this information under applicable Google Gemini API terms. Talky Bean does not control Google's independent processing outside its own systems. We do not intentionally send passwords, authentication tokens, or credit card numbers to Gemini.

3. RevenueCat (RevenueCat, Inc.):
- Purpose: Native in-app purchase validation, store receipt verification, and entitlement synchronization across iOS and Android.

4. Dodo Payments:
- Purpose: Web subscription checkout, recurring billing, and invoicing.

5. Apple (Apple Inc.) & Google (Google LLC):
- Purpose: In-app billing processing on iOS (StoreKit) and Android (Google Play Billing), as well as optional single sign-on.

6. On-Device / Browser Speech Engines:
- Web Speech API and Apple/Android Native Speech Recognizers for converting spoken voice to text.`
    },
    {
      id: "data-retention-deletion",
      heading: "6. Data Retention, Account Deletion & Retained Records",
      content: `a. General Retention: We retain your account data and learning progress for as long as your account remains active.

b. Self-Service Account & Data Deletion:
You have the right to permanently delete your account and personal data at any time:
- In-App: Settings > Data & Privacy Management > Delete Account.
- Web: Accessible at /delete-account by authenticating your account credentials.
- Result: Our server immediately purges your Firebase Authentication credentials, deletes your root Firestore user profile, subcollections (settings, progress, vocabulary, fluency stats), user-owned file metadata records, and deletes files stored in Firebase Storage (under uploads/{uid}/ and avatars/{uid}/).

c. Disclosed Retained Records (Lawful Exceptions & 6-Month Support Chat Retention):
Upon account activity or deletion, the following minimal records are retained under legitimate anti-fraud, security, and statutory legal obligations:
1. Encrypted AI Support Chat Archives (6-Month Retention): Encrypted and compressed transcripts of conversations between users and the AI Customer Support Assistant (together with any escalated misuse audit records) are securely retained in our database for six (6) months (180 days) for security verification, abuse prevention, and administrative audit, after which they expire automatically.
2. Anti-Trial-Fraud Hardware Records: Hardware trial identifiers in /used_device_trials/{deviceId} are retained to prevent multi-account free trial cycling abuse.
3. Financial & Tax Records: Completed transaction logs in payment_audit_logs are retained solely for statutory tax (GST/VAT) compliance and auditing obligations.
4. Customer Complaints: Closed complaint tickets may be retained with personal identifiers removed or minimized for dispute defense and audit purposes.

d. Your Legal Rights:
Subject to applicable law, you have the right to access, rectify, or request erasure of your personal data. You can exercise these rights directly through the in-app deletion tools or by submitting a ticket via our Help & Support Portal.`
    },
    {
      id: "security-measures",
      heading: "7. Data Security, Strict Single-User Isolation & International Transfers",
      content: `We enforce strict multi-layer technical and organizational safeguards so that one user can NEVER access, browse, query, or collect another user's personal data at any cost:
- Strict Database Isolation (Firestore Security Rules): Every user collection and subcollection (profile, personal learning goals, progress, fluency, preferences, files, tickets, notifications, and billing state) is locked to the authenticated owner's cryptographic Firebase UID with default-deny catch-all rules and zero cross-user collection listing.
- Strict File Storage Isolation (Firebase Storage Rules): User-uploaded files and avatars are confined to UID-scoped directories (uploads/{uid}/ and avatars/{uid}/) so no other account can read or modify your files.
- Authenticated Server-Side Ownership Enforcement: Every protected backend API endpoint cryptographically verifies your Firebase ID token on the server and derives all database queries exclusively from your verified UID—never from client-supplied user IDs. Referral summaries strip all third-party personal identifiers (names, emails, and UIDs).
- Encryption in Transit & At Rest: All network traffic uses TLS (HTTPS) encryption, cloud storage is encrypted at rest, and AI support chat archives use AES-256-GCM encryption.
- International Transfers: Where cloud infrastructure processes data across borders, industry-standard contractual clauses and cloud security safeguards apply.`
    },
    {
      id: "policy-updates",
      heading: "8. Changes to This Privacy Policy & Contact",
      content: `We may update this Privacy Policy from time to time to reflect operational, legal, or regulatory changes. When updates occur, we will revise the "Last Updated" date at the top of this document.

For privacy-related inquiries, data requests, or concerns:
Submit a ticket directly through the in-app Help & Support Portal (Settings > Help & Support).`
    },
    {
      id: "india-dpdp-compliance",
      heading: "9. India Data Protection Compliance (DPDP Act, 2023) & Grievance Redressal",
      content: `For users in India, Talky Bean processes personal data as a Data Fiduciary in alignment with the Digital Personal Data Protection (DPDP) Act, 2023 and the Information Technology Act, 2000:

a. Purpose Limitation & Informed Consent:
We collect only the minimal personal data necessary to provide language learning, authenticate accounts, personalize reading/listening modules (40% personal learning goal weighting when voluntarily provided by you), and fulfill paid Pro subscriptions. You may withdraw consent for optional microphone access in device settings or clear your Personal Learning Goals in Settings at any time.

b. Adult-Only Safeguard (Section 9 Alignment):
Because Talky Bean is strictly restricted to adults aged 18 and older, individuals under 18 are prohibited from registering or accessing generative AI features. We do not engage in behavioral tracking or targeted advertising directed at children.

c. Your Rights as a Data Principal (DPDP Act, 2023):
Subject to verification and lawful retention exceptions (such as statutory GST tax logs and 6-month encrypted support chat safety records), you have the right to:
1. Access Information: Request a summary of personal data processed about you and the identities of subprocessors with whom it is shared.
2. Correction & Erasure: Correct inaccurate profile details or permanently erase your account and cloud learning records immediately via Settings > Data & Privacy Management > Delete Account or at /delete-account.
3. Grievance Redressal: Lodge a data protection complaint via Settings > Help & Support > Register new complaint (acknowledged within 24 hours; resolved within 15 days).
4. Right to Nominate: Nominate an individual to exercise your Data Principal rights in the event of death or incapacity by submitting a verified request through our Help & Support Portal.`
    }
  ]
};
