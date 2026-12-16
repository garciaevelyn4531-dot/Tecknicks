import { supabase } from '@/integrations/supabase/client';
import { readPlatformSetting, savePlatformSetting, subscribePlatformSetting, uploadPlatformMedia } from '@/lib/contentStore';

export interface TermsSection { title: string; items: string[] }
export interface FaqItem { question: string; answer: string | string[] }
export interface AboutTrustItem { title: string; body: string }
export interface AboutContent {
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  heroParagraphs: string[];
  trustTitle: string;
  trustItems: AboutTrustItem[];
  ctaHeading: string;
  ctaLinkText: string;
  teamTitle: string;
  teamImageUrl: string;
  awardsTitle: string;
  givingBackTitle: string;
  givingBackIntro: string;
  givingBackOutro: string;
}

export type PageKey = 'terms' | 'faq' | 'about';
const PAGE_SETTING_KEY = (page: PageKey) => `page_${page}`;

export const DEFAULT_TERMS: TermsSection[] = [
  { title: 'I. Drive Traffic', items: [
    '1.1) Reset requires a minimum deposit of $99',
    '1.2) Once all data traffic has been done, users should apply for a full withdrawal and receive the withdrawal amount before they can request to reset their account',
  ] },
  { title: 'II. Withdrawal', items: [
    '2.1) Please DO NOT use the same cryptocurrency address information to register multiple user accounts on the platform, if gets detected by the system the account will be frozen',
    '2.2) After completing all products, users may apply for a full withdrawal',
    '2.3) Withdrawal or refund is not available in the middle of the drive traffic process',
    '2.4) Users are required to submit withdrawal requests from the platform to receive payment',
  ] },
  { title: 'III. Funds', items: [
    "3.1) All funds of the user will be safely kept in the user's account and can be requested to withdraw the total amount once products have been completed.",
    '3.2) To avoid any loss of funds, all funds will be processed by the system and not manually',
  ] },
  { title: 'IV. Account Security', items: [
    '4.1) Please do not disclose any passwords to others, if it causes any loss, the platform will not be responsible for any loss',
    '4.2) Only one (1) account registration is allowed per mobile number',
  ] },
];

export const DEFAULT_FAQ: FaqItem[] = [
  { question: 'What is FAQ?', answer: 'FAQ means frequently asked questions' },
  { question: '1. To deposit funds', answer: [
    'Contact customer service to confirm the deposit address before each deposit.',
    'Provide the transaction receipt after a successful deposit.',
  ] },
  { question: '2. About Products', answer: [
    'The value of the Product is adjusted according to the market value.',
    'Products are randomly assigned according to the total balance on the account.',
  ] },
  { question: '3. Withdrawal', answer: [
    'Withdrawal time is from 10:00 to 22:59 daily.',
    'A 100% credit score is required before any withdrawal can be processed.',
  ] },
];

export const DEFAULT_ABOUT: AboutContent = {
  heroTitle: 'About Our Growth Agency',
  heroSubtitle: 'Strategic Growth that Drives Sales-Qualified Leads (SQLs)',
  heroImageUrl: '',
  heroParagraphs: [
    "Growth isn't about throwing dozens of experiments at the wall, hoping one sticks. It's not about hiring an army of data scientists, product managers, and engineers to chase the next breakthrough. That's like trying to catch lightning in a bottle. It's possible, but unlikely and inefficient.",
    'For 20+ years, Teknicks has helped businesses scale by focusing on what truly matters: understanding your unique use case, aligning with your ideal customer profile (ICP), and executing proven acquisition strategies that convert prospects into SQLs.',
    'We are one of only six agencies in the U.S. accredited as a Google Certified Marketing Platform Partner across Google Analytics, Tag Manager, and Surveys, in addition to being a Google Ads Premier Partner.',
    'By intentionally remaining boutique, we ensure senior-level expertise on every project, tighter collaboration, and strategies for your exact business needs.',
  ],
  trustTitle: 'Why Marketing Leaders Trust Teknicks',
  trustItems: [
    { title: 'Acquisition-Focused Growth', body: '— At Teknicks, we attract and convert the right prospects. We ensure every initiative aligns with your business goals.' },
    { title: 'A Natural Extension of Your Team', body: '— We embed ourselves into your team. Through tight-knit collaboration, we work toward shared objectives with full transparency.' },
    { title: 'Custom Strategies, No Templates', body: "— No cookie-cutter tactics. Every marketing system we build is designed for your business's unique needs and industry dynamics." },
    { title: 'Forward-Thinking & Data-Driven', body: "— We don't just optimize for today; we adapt to the latest technological advances in our industry." },
    { title: '20+ Years of Industry-Leading Experience', body: "— With two decades of proven success, we've helped global brands and fast-growing companies scale their acquisition efforts." },
  ],
  ctaHeading: "Let's Chat About Accelerating Your Customer Acquisition",
  ctaLinkText: 'Schedule your strategy call.',
  teamTitle: 'Meet Our Team',
  teamImageUrl: '',
  awardsTitle: 'Some of our awards',
  givingBackTitle: 'Giving Back',
  givingBackIntro: "Teknicks is committed to the improvement of our community and we're always looking for new ways to help. Whether it be sponsoring a local charity event or providing pro-bono marketing services, we do what we can to make a difference.",
  givingBackOutro: "We do anything we can to support local businesses and charitable organizations. We believe it's not enough to just be part of your community — we all have to take action to make it a better place for everyone to live and work.",
};

export async function loadPageContent<T>(page: PageKey, fallback: T): Promise<T> {
  const saved = await readPlatformSetting<T>(PAGE_SETTING_KEY(page));
  if (saved.found) return saved.value as T;

  const { data, error } = await supabase.from('page_content').select('data').eq('page', page).maybeSingle();
  if (error) {
    console.error(`Failed to load ${page} content:`, error);
    return fallback;
  }
  if (!data) return fallback;
  return (data.data as T) ?? fallback;
}

export async function savePageContent<T>(page: PageKey, data: T): Promise<void> {
  await savePlatformSetting(PAGE_SETTING_KEY(page), data);
}

export function subscribePageContent<T>(page: PageKey, onChange: (data: T) => void): () => void {
  return subscribePlatformSetting<T>(PAGE_SETTING_KEY(page), (data) => {
    if (data !== undefined) onChange(data);
  });
}

export async function uploadPageImage(file: File): Promise<string> {
  const upload = await uploadPlatformMedia(file, 'about');
  return upload.url;
}