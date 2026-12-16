import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/context/AuthContext';
import worldBanner from '@/assets/world-banner.jpg';
import teamPhoto from '@/assets/team-slide-3.png';
import whyUs1 from '@/assets/why-us-1.png';
import whyUs2 from '@/assets/why-us-2.png';
import whyUs3 from '@/assets/why-us-3.png';
import footerLogo from '@/assets/logo-dark.png';
import blog1 from '@/assets/blog-1.jpg';
import blog2 from '@/assets/blog-2.jpg';
import blog3 from '@/assets/blog-3.jpg';
import blog4 from '@/assets/blog-4.jpg';
import blog5 from '@/assets/blog-5.jpg';
import blog6 from '@/assets/blog-6.jpg';
import { Headset, Activity, ShieldCheck, Info, HelpCircle, Filter, Wifi, Puzzle, MapPin, FileCheck, ArrowUpCircle, Megaphone, Bell, Star, RefreshCw, Cable, UserPlus, FlaskConical, BarChart3, TrendingUp, LayoutTemplate, Magnet, UserRoundCheck, LineChart, MonitorCog } from 'lucide-react';
import SupportModal from '@/components/SupportModal';
import { Button } from '@/components/ui/button';
import { fetchProfile } from '@/lib/profileStore';
import { useBalance } from '@/context/BalanceContext';
import { MEMBERSHIP_DEPOSITS, getNextLevels } from '@/lib/upgradeStore';
import { MEMBERSHIP_LABELS, type MembershipLevel } from '@/types/membership';
import { Progress } from '@/components/ui/progress';
import { loadItemsFromDB, isVisibleToUser, type ContentItem } from '@/pages/admin/Announcements';

const CONTENT_CACHE_KEY = 'dm_admin_content';

function readCachedItems(): ContentItem[] {
  try {
    const raw = localStorage.getItem(CONTENT_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const quickActionKeys = [
  { label: 'Services', icon: Headset, action: 'open-support' as const },
  { label: 'Activities', icon: Activity, action: 'navigate-activities' as const },
  { label: 'Certificate', icon: ShieldCheck, action: 'navigate-certificate' as const },
  { label: 'About', icon: Info, action: 'navigate-about' as const },
  { label: 'T&C', icon: FileCheck, action: 'navigate-terms' as const },
  { label: 'FAQ', icon: HelpCircle, action: 'navigate-faq' as const },
];

const typeIcons: Record<string, typeof Megaphone> = {
  announcement: Megaphone,
  notification: Bell,
  review: Star,
  update: RefreshCw,
};

export default function DashboardHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [supportOpen, setSupportOpen] = useState(false);
  const { balance: userBalance } = useBalance();
  const [popupItems, setPopupItems] = useState<ContentItem[]>([]);
  const [currentPopupIndex, setCurrentPopupIndex] = useState(0);
  // Hydrate synchronously from localStorage cache so content shows instantly
  const [allItems, setAllItems] = useState<ContentItem[]>(() => readCachedItems());

  const userId = user?.id || '';

  const visibleItems = useMemo(
    () => allItems.filter(item => item.active && isVisibleToUser(item, userId)),
    [allItems, userId],
  );

  const activeAnnouncements = useMemo(
    () => visibleItems.filter(item => item.type === 'announcement'),
    [visibleItems],
  );

  const announcements = activeAnnouncements.map(a => a.message);

  const popupCandidates = useMemo(
    () => visibleItems.filter(item => item.popup),
    [visibleItems],
  );

  // Load content items from database
  useEffect(() => {
    let mounted = true;

    const syncItems = async () => {
      const items = await loadItemsFromDB();
      if (mounted) {
        setAllItems(items);
      }
    };

    void syncItems();
    window.addEventListener('focus', syncItems);

    return () => {
      mounted = false;
      window.removeEventListener('focus', syncItems);
    };
  }, []);


  // Check for popup announcements from DB
  useEffect(() => {
    if (!user) return;
    if (popupCandidates.length === 0) {
      setPopupItems([]);
      setCurrentPopupIndex(0);
      return;
    }

    // Track which popups the user has already seen this session
    const seenKey = `dm_popup_seen_${user.id}`;
    const seenRaw = sessionStorage.getItem(seenKey);
    const seen: string[] = seenRaw ? JSON.parse(seenRaw) : [];
    const unseen = popupCandidates.filter(p => !seen.includes(p.id));
    if (unseen.length > 0) {
      setPopupItems(unseen);
      setCurrentPopupIndex(0);
    } else {
      setPopupItems([]);
      setCurrentPopupIndex(0);
    }
  }, [user, popupCandidates]);

  const dismissPopup = () => {
    if (!user || popupItems.length === 0) return;
    const seenKey = `dm_popup_seen_${user.id}`;
    const seenRaw = sessionStorage.getItem(seenKey);
    const seen: string[] = seenRaw ? JSON.parse(seenRaw) : [];
    seen.push(popupItems[currentPopupIndex].id);
    sessionStorage.setItem(seenKey, JSON.stringify(seen));

    if (currentPopupIndex < popupItems.length - 1) {
      setCurrentPopupIndex(prev => prev + 1);
    } else {
      setPopupItems([]);
    }
  };

  const currentLevel = (user?.membership || 'normal') as MembershipLevel;
  const nextLevels = getNextLevels(currentLevel);
  const nextLevel = nextLevels.length > 0 ? nextLevels[0] : null;
  const nextCost = nextLevel ? MEMBERSHIP_DEPOSITS[nextLevel] : 0;
  const upgradeProgress = nextCost > 0 ? Math.min((userBalance / nextCost) * 100, 100) : 100;

  if (!user) return null;

  const currentPopup = popupItems.length > 0 ? popupItems[currentPopupIndex] : null;
  const PopupIcon = currentPopup ? (typeIcons[currentPopup.type] || Megaphone) : Megaphone;

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in w-full max-w-full overflow-hidden">
      {/* Welcome */}
      <div>
<h1 className="font-display text-2xl font-bold">Welcome back, {user.name.split(' ')[0]}!</h1>
  <p className="text-muted-foreground text-sm mt-1">Here&apos;s what&apos;s happening today</p>
      </div>

      {/* Marquee Announcement */}
      <div className="rounded-lg border bg-card overflow-hidden">
        <div className="flex items-center">
          <span className="bg-primary text-primary-foreground text-xs font-bold px-3 py-2 shrink-0 uppercase tracking-wider">
            Announcements
          </span>
          <div className="flex-1 overflow-hidden py-2 px-4">
            <div className="marquee-wrapper">
              <div className="marquee-content">
                {announcements.map((a, i) => (
                  <span key={i} className="text-sm text-foreground/80 mx-8 whitespace-nowrap">{a}</span>
                ))}
                {announcements.map((a, i) => (
                  <span key={`dup-${i}`} className="text-sm text-foreground/80 mx-8 whitespace-nowrap">{a}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Upgrade Progress Tracker */}
      {nextLevel && user.role !== 'admin' && (
        <div 
          className="rounded-xl border bg-card p-4 cursor-pointer hover:border-primary/50 transition-colors"
          onClick={() => navigate('/dashboard/activities')}
        >
          <div className="flex items-center gap-3 mb-3">
            <ArrowUpCircle className="h-5 w-5 text-primary" />
            <span className="font-display font-bold text-sm">Upgrade to {MEMBERSHIP_LABELS[nextLevel]}</span>
            <span className="ml-auto text-xs text-muted-foreground font-medium">
              ${userBalance.toFixed(0)} / ${nextCost}
            </span>
          </div>
          <Progress value={upgradeProgress} className="h-2.5 mb-2" />
          <p className="text-xs text-muted-foreground">
            {upgradeProgress >= 100
              ? `✅ ${t('dashboard.enoughFunds')}`
              : upgradeProgress >= 75
                ? `🔥 Almost there! Just $${(nextCost - userBalance).toFixed(0)} more to unlock ${MEMBERSHIP_LABELS[nextLevel]}.`
                : upgradeProgress >= 50
                  ? `💪 ${t('dashboard.halfwayThere', { amount: (nextCost - userBalance).toFixed(0) })}`
                  : t('dashboard.moreNeeded', { amount: (nextCost - userBalance).toFixed(0), level: MEMBERSHIP_LABELS[nextLevel] })}
          </p>
        </div>
      )}
      <div className="relative rounded-xl overflow-hidden" style={{ height: 'clamp(140px, 25vw, 220px)' }}>
        <img
          src={worldBanner}
          alt=""
          className="w-full h-full object-cover"
          width={1920}
          height={512}
          loading="eager"
          decoding="sync"
          fetchPriority="high"
        />
        {/* Glowing green blinking dots */}
        <div className="absolute inset-0 pointer-events-none">
          {[
            // North America
            { top: '38%', left: '20%' },   // USA - central
            { top: '32%', left: '17%' },   // USA - west
            { top: '36%', left: '24%' },   // USA - east
            { top: '24%', left: '20%' },   // Canada
            { top: '46%', left: '19%' },   // Mexico
            // South America
            { top: '70%', left: '29%' },   // Brazil
            { top: '78%', left: '26%' },   // Argentina
            { top: '62%', left: '25%' },   // Colombia
            // Europe
            { top: '30%', left: '49%' },   // UK
            { top: '32%', left: '51%' },   // France/Germany
            { top: '34%', left: '53%' },   // Italy
            { top: '30%', left: '54%' },   // Poland
            // Africa
            { top: '46%', left: '52%' },   // Algeria
            { top: '60%', left: '55%' },   // Nigeria
            { top: '72%', left: '58%' },   // South Africa
            { top: '52%', left: '58%' },   // Egypt
            // Middle East / Asia
            { top: '44%', left: '60%' },   // Turkey
            { top: '50%', left: '63%' },   // Saudi Arabia
            { top: '46%', left: '67%' },   // Iran
            { top: '52%', left: '70%' },   // India
            { top: '40%', left: '78%' },   // China
            { top: '36%', left: '83%' },   // Japan
            { top: '52%', left: '80%' },   // SE Asia
            { top: '36%', left: '70%' },   // Kazakhstan
            { top: '32%', left: '74%' },   // Russia (east)
            // Oceania
            { top: '76%', left: '85%' },   // Australia
          ].map((pos, i) => (
            <span
              key={i}
              className="absolute rounded-full"
              style={{
                top: pos.top,
                left: pos.left,
                width: '6px',
                height: '6px',
                backgroundColor: 'hsl(var(--primary))',
                boxShadow: '0 0 8px 3px hsl(var(--primary) / 0.6)',
                animation: `glitter ${1.5 + Math.random() * 2}s ease-in-out ${Math.random() * 3}s infinite`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Quick Action Buttons */}
      <div className="rounded-xl border bg-card p-3">
        <div className="grid grid-cols-6 gap-1 sm:gap-3">
          {quickActionKeys.map((item) => (
            <button
              key={item.label}
              onClick={() => {
                if (item.action === 'open-support') setSupportOpen(true);
                if (item.action === 'navigate-activities') navigate('/dashboard/activities');
                if (item.action === 'navigate-terms') navigate('/dashboard/terms');
                if (item.action === 'navigate-faq') navigate('/dashboard/faq');
                if (item.action === 'navigate-about') navigate('/dashboard/about');
                if (item.action === 'navigate-certificate') navigate('/dashboard/certificate');
              }}
              className="flex flex-col items-center justify-center gap-1.5 rounded-lg border bg-muted/30 py-3 px-1 hover:bg-accent/50 transition-colors cursor-pointer"
            >
              <item.icon className="h-5 w-5 text-primary" />
              <span className="text-[10px] sm:text-xs font-medium text-foreground truncate w-full text-center">{item.label}</span>
            </button>
          ))}
        </div>
      </div>
      {/* Why Us Section */}
      <section className="-mx-4 sm:-mx-6 bg-muted/40 border-y px-4 sm:px-6 py-8">
        <div className="max-w-6xl mx-auto">
          <p className="text-primary font-semibold text-xs uppercase tracking-wider mb-1 text-center">WHY US?</p>
          <h2 className="font-display text-xl font-bold text-center mb-6">Three Reasons to Choose Us</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { src: whyUs1, icon: Filter, title: 'Full-Funnel Solution', alt: 'Team analyzing SEO dashboard' },
            { src: whyUs2, icon: Wifi, title: 'Advanced Tech', alt: 'SEO advanced technology' },
            { src: whyUs3, icon: Puzzle, title: 'Extended Team', alt: 'Teknics headquarters' },
          ].map((reason) => (
            <div key={reason.title} className="rounded-xl overflow-hidden border bg-background flex flex-col">
              <div className="aspect-[16/10] overflow-hidden">
                <img src={reason.src} alt={reason.alt} className="w-full h-full object-cover" />
              </div>
              <div className="p-3 flex items-center gap-2">
                <div className="h-8 w-8 rounded-full border-2 border-primary/30 flex items-center justify-center bg-card shrink-0">
                  <reason.icon className="h-4 w-4 text-primary" />
                </div>
                <h3 className="font-display font-bold text-xs sm:text-sm">{reason.title}</h3>
              </div>
            </div>
          ))}
          </div>
        </div>
      </section>

      {/* Recent Agency Insights */}
      <section className="-mx-4 sm:-mx-6 bg-background border-y px-4 sm:px-6 py-8">
        <div className="max-w-6xl mx-auto">
          <p className="text-primary font-semibold text-xs uppercase tracking-wider mb-1 text-center">Insights</p>
          <h2 className="font-display text-xl font-bold text-center mb-6">Recent Agency Insights</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { src: blog1, category: 'SEO', title: '8 Best AEO Agencies for B2B SaaS Companies in 2025' },
              { src: blog2, category: 'Growth', title: 'How to Identify Your North Star Metric' },
              { src: blog3, category: 'Strategy', title: 'Building a Full-Funnel Demand Generation Engine' },
              { src: blog4, category: 'Analytics', title: 'GA4 Implementation: A Complete Setup Guide' },
              { src: blog5, category: 'CRO', title: 'Conversion Rate Optimization Best Practices' },
              { src: blog6, category: 'Leads', title: 'Lead Scoring Frameworks That Actually Work' },
            ].map((post) => (
              <article key={post.title} className="rounded-xl overflow-hidden border bg-card flex flex-col hover:shadow-md transition-shadow">
                <div className="aspect-[16/10] overflow-hidden">
                  <img src={post.src} alt={post.title} className="w-full h-full object-cover" />
                </div>
                <div className="p-4 flex flex-col gap-2">
                  <p className="text-[10px] font-bold tracking-wider text-primary uppercase">{post.category}</p>
                  <h3 className="font-display font-bold text-sm leading-snug text-foreground">{post.title}</h3>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Services Grid */}
      <section className="-mx-4 sm:-mx-6 bg-muted/40 border-y px-4 sm:px-6 py-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              icon: Magnet,
              title: "Lead Generation (SQL's)",
              items: [
                { text: 'Lead Generation (SQLs)', link: true },
                { text: 'LinkedIn Thought Leadership', link: false },
                { text: 'SEO Strategy & Execution', link: true },
                { text: 'Content Marketing', link: true },
                { parts: [{ text: 'Paid Marketing', link: true }, { text: ' + ', link: false }, { text: 'Reddit Ads', link: true }] },
                { parts: [{ text: 'Geofencing', link: true }, { text: ' & ', link: false }, { text: "Mobile Ad ID's", link: true }] },
              ],
            },
            {
              icon: UserRoundCheck,
              title: 'Lead Pipeline Acceleration',
              items: [
                { text: 'Intent-Based Outreach', link: false },
                { text: 'Data Enrichment', link: false },
                { text: 'Lead Scoring & Prioritization', link: false },
                { text: 'Meeting Booking Systems', link: false },
                { text: 'Lead Nurturing Workflows', link: false },
              ],
            },
            {
              icon: FlaskConical,
              title: 'Conversion Optimization',
              items: [
                { text: 'CRO & Experimentation', link: true },
                { text: 'A/B & Multivariate Testing', link: true },
                { text: 'User Behavior Analysis', link: true },
                { text: 'Eye Tracking Studies', link: true },
                { text: 'Funnel Drop-Off Analysis', link: false },
              ],
            },
            {
              icon: LineChart,
              title: 'Analytics & Attribution',
              items: [
                { text: 'Data Analytics & Attribution', link: true },
                { text: 'GA4 Setup + Implementation', link: true },
                { text: 'GTM & Tagging Deployment', link: true },
                { text: 'Privacy & Consent Setup', link: false },
                { text: 'Cross-Channel Attribution', link: false },
                { text: 'Data Visualization & Insights', link: true },
              ],
            },
            {
              icon: BarChart3,
              title: 'Market Research & Insights',
              items: [
                { text: 'Market Research and Analysis', link: true },
                { text: 'ICP & Persona Development', link: false },
                { text: 'Competitor & Audience Research', link: false },
                { text: 'Voice of Customer Analysis', link: false },
                { text: 'Keyword & Intent Signals', link: false },
                { text: 'Journey & Funnel Analysis', link: false },
              ],
            },
            {
              icon: MonitorCog,
              title: 'Design & Development',
              items: [
                { text: 'UX/UI Design', link: false },
                { text: 'Headless CMS & Web development', link: false },
                { text: 'Technical SEO', link: false },
                { text: 'Landing Pages', link: false },
                { text: 'Web Infrastructure', link: false },
              ],
            },
          ].map((card) => (
            <div key={card.title} className="rounded-xl border bg-card p-6 flex flex-col gap-5">
              <div className="h-12 w-12 rounded-full border-2 border-primary/30 flex items-center justify-center">
                <card.icon className="h-6 w-6 text-primary" strokeWidth={1.75} />
              </div>
              <h3 className="font-display font-bold text-lg text-foreground">{card.title}</h3>
              <ul className="flex flex-col gap-2 pl-1">
                {card.items.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-sm text-foreground">
                    <span className="text-primary mt-1.5 h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                    <span className="leading-snug">
                      {'parts' in item && item.parts
                        ? item.parts.map((p, i) => (
                            <span key={i} className={p.link ? 'text-primary font-semibold underline underline-offset-2' : ''}>
                              {p.text}
                            </span>
                          ))
                        : (
                          <span className={item.link ? 'text-primary font-semibold underline underline-offset-2' : ''}>
                            {item.text}
                          </span>
                        )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="-mx-4 sm:-mx-6 -mb-20 sm:mb-0 bg-muted/40 border-t px-4 sm:px-6 pt-6 sm:pt-8 pb-24 sm:pb-8">
        <div className="max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-start gap-4 md:gap-8 pb-6 border-b">
          <img src={footerLogo} alt="Teknicks" className="h-10 object-contain shrink-0" />
          <p className="text-sm text-foreground/80 max-w-2xl">
            Teknicks is a growth agency that helps companies acquire and retain customers. Trusted for 20 years.
          </p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8 py-6">
          {[
            {
              heading: 'Hire us',
              links: [
                "Let's Talk Growth",
                'Check out our client results and testimonials',
                'Learn more about us and meet the team',
                'Review our services',
                'Read about our methodology',
              ],
            },
            {
              heading: 'Learn from us',
              links: [
                'Gather insights from our resource hub',
                'Read our thought leadership',
              ],
            },
            {
              heading: 'Join our team',
              links: [
                'Check out our open positions',
                'Hear from current employees',
              ],
            },
            {
              heading: 'Contact us',
              links: [
                'Visit our contact page',
                'Email us at support@teknicks.work',
              ],
            },
          ].map((col) => (
            <div key={col.heading} className="flex flex-col gap-3">
              <h4 className="font-display font-bold text-foreground text-sm">{col.heading}</h4>
              <ul className="flex flex-col gap-3">
                {col.links.map((l) => (
                  <li key={l}>
                    <a href="#" className="text-primary text-sm hover:underline leading-snug">
                      {l}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="pt-4 border-t">
          <p className="text-xs text-muted-foreground">© 2026 Teknicks. All rights reserved.</p>
        </div>
        </div>
      </footer>

      <SupportModal open={supportOpen} onOpenChange={setSupportOpen} />

      {/* Popup Announcement Dialog */}
      <Dialog open={currentPopup !== null} onOpenChange={(open) => { if (!open) dismissPopup(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="items-center text-center">
            <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-2">
              <PopupIcon className="h-7 w-7 text-primary" />
            </div>
            <DialogTitle className="text-lg font-bold">{currentPopup?.title}</DialogTitle>
            <DialogDescription className="text-sm mt-2 whitespace-pre-wrap">
              {currentPopup?.message}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-center">
            <Button onClick={dismissPopup} className="px-8 font-bold">
              {popupItems.length > 1 && currentPopupIndex < popupItems.length - 1 ? t('dashboard.next') : t('dashboard.gotIt')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
