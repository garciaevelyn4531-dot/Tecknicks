import { useNavigate } from 'react-router-dom';
import { useRef, useState, useLayoutEffect, useEffect } from 'react';
import { motion, useAnimation, useInView } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useIsMobile } from '@/hooks/use-mobile';
import { Menu } from 'lucide-react';
import FloatingSupport from '@/components/FloatingSupport';
import LanguageSelector from '@/components/LanguageSelector';
import { HelpCircle, Search, AlertTriangle, Route, RotateCw, FastForward, ChevronLeft, ChevronRight } from 'lucide-react';
import logo from '@/assets/logo-dark.png';
import footerLogo from '@/assets/logo-dark.png';
import brandAdp from '@/assets/brand-adp.png';
import brandLadders from '@/assets/brand-ladders.png';
import brandTinypulse from '@/assets/brand-tinypulse.png';
import brandIcims from '@/assets/brand-icims.png';
import brandWebmd from '@/assets/brand-webmd.png';
import brandAmazon from '@/assets/brand-amazon.png';
import brandWalmart from '@/assets/brand-walmart.png';
import brandShein from '@/assets/brand-shein.png';
import brandEbay from '@/assets/brand-ebay.png';
import brandCostco from '@/assets/brand-costco.png';
import awardNjbizBptw from '@/assets/award-njbiz-bptw.png';
import award50Fastest from '@/assets/award-50-fastest.png';
import awardNationalExcellence from '@/assets/award-national-excellence.png';
import awardDigiTech from '@/assets/award-digi-tech.png';
import awardPatriot from '@/assets/award-patriot.png';
import awardBusinessYear from '@/assets/award-business-year.png';
import awardCfo from '@/assets/award-cfo.png';
import awardAma from '@/assets/award-ama.png';
import testimonialWebmd from '@/assets/testimonial-webmd.png';
import testimonialOracle from '@/assets/testimonial-oracle.png';
import testimonialNortheast from '@/assets/testimonial-northeast.png';
import insightsRow1 from '@/assets/insights-row-1.png';
import insightsRow2 from '@/assets/insights-row-2.png';

const rawBrandLogos = [
  { src: brandAdp, alt: 'ADP' },
  { src: brandLadders, alt: 'Ladders' },
  { src: brandTinypulse, alt: 'TINYpulse by WebMD Health Services' },
  { src: brandIcims, alt: 'iCIMS' },
  { src: brandWebmd, alt: 'WebMD Health Services' },
  { src: brandAmazon, alt: 'Amazon' },
  { src: brandWalmart, alt: 'Walmart' },
  { src: brandShein, alt: 'SHEIN' },
  { src: brandEbay, alt: 'eBay' },
  { src: brandCostco, alt: 'Costco' },
];

// Shuffle once at module load so logos appear in random order
const brandLogos = [...rawBrandLogos].sort(() => Math.random() - 0.5);

const pressurePoints = [
  {
    icon: HelpCircle,
    title: 'Pipeline Uncertainty',
    desc: 'Traffic is inconsistent. Attribution is murky. Marketing leaders are expected to prove pipeline impact even when buyer journeys span months and multiple channels.',
  },
  {
    icon: Search,
    title: 'AI Search Is Changing Discovery',
    desc: 'Buyers increasingly discover solutions through AI-generated answers, ChatGPT, and trusted review sites - not just traditional search clicks. Visibility doesn\u2019t automatically translate into demos anymore.',
  },
  {
    icon: AlertTriangle,
    title: 'Marketing Is Disconnected',
    desc: 'SEO, content, AEO, GEO, CRO, and paid often operate as separate activities instead of one system designed to influence pipeline. The result: activity without clear revenue impact.',
  },
];

const solutionPoints = [
  {
    icon: Route,
    title: 'Clarity',
    anim: 'clarity' as const,
    desc: 'Understand exactly what is influencing pipeline. We connect visibility, engagement, and conversion data so marketing leaders can clearly explain what\u2019s working and where growth opportunities exist.',
  },
  {
    icon: RotateCw,
    title: 'Control',
    anim: 'control' as const,
    desc: 'Replace scattered tactics with a repeatable growth system. SEO, AEO/GEO, CRO, and demand generation work together to capture buyer intent and convert it into qualified conversations.',
  },
  {
    icon: FastForward,
    title: 'Acceleration',
    anim: 'accelerate' as const,
    desc: 'Build a marketing engine that compounds over time. Each quarter strengthens your visibility, conversion performance, and pipeline outcomes - instead of resetting every campaign cycle.',
  },
];

const testimonials = [
  { src: testimonialWebmd, alt: 'WebMD Health Services testimonial from Jennie Overton' },
  { src: testimonialOracle, alt: 'Oracle testimonial from Adam Stein' },
  { src: testimonialNortheast, alt: 'NorthEast Spine and Sports Medicine testimonial from Dimitrios Lambrou' },
];

const awards = [
  { src: awardNjbizBptw, title: 'NJBIZ Best Places to Work NJ' },
  { src: award50Fastest, title: "NJ's 50 Fastest Growing Companies" },
  { src: awardNationalExcellence, title: '2024 National Excellence Winner' },
  { src: awardDigiTech, title: 'NJ Digi-Tech Innovators Awards' },
  { src: awardPatriot, title: 'ESGR Patriot Award Recipient' },
  { src: awardBusinessYear, title: 'NJBIZ Business of the Year' },
  { src: awardCfo, title: 'NJBIZ CFO of the Year' },
  { src: awardAma, title: 'AMA Platinum Award: Integrated Marketing' },
];

const insights = [
  {
    category: 'AEO / GEO',
    title: '8 Best AEO Agencies',
    excerpt: 'The way B2B buyers discover and evaluate vendors has fundamentally changed. Today, a growing percentage of buyers prefer a rep-free research experience, turning to AI tools...',
  },
  {
    category: 'Thought Leadership',
    title: 'Generate Pipeline With LinkedIn Thought Leadership',
    excerpt: 'Most B2B leaders treat LinkedIn like a digital resume: a place to announce promotions, share company news, and occasionally congratulate a colleague. Meanwhile, a sma...',
  },
  {
    category: 'AI Search',
    title: 'How to Measure the Impact of Google AI Overviews',
    excerpt: 'Google\u2019s AI Overviews have fundamentally changed what it means to "rank" on the first page. For years, SEO success was measured by position one, page one traffic, and...',
  },
  {
    category: 'AEO / GEO',
    title: 'How to Improve Visibility in ChatGPT',
    excerpt: 'The rules of search are changing fast. For years, getting found online meant ranking on Google\u2019s first page. Now, a growing share of users are bypassing traditional search...',
  },
  {
    category: 'Paid Advertising',
    title: 'The Ultimate Guide to Automate Facebook Ads',
    excerpt: 'Facebook automated ads are a powerful tool for businesses aiming to reach a broad audience, including consumers, professionals, and decision-makers. With over 3 billion...',
  },
  {
    category: 'Growth Marketing',
    title: "Amazon\u2019s North Star Metric: Explained",
    excerpt: 'In the fast-paced world of e-commerce and technology, Amazon stands as a beacon of innovation and customer-centric growth. At the heart of its success lies a strategic focus...',
  },
];

function AwardsCarousel() {
  const perPage = 3;
  const totalPages = Math.ceil(awards.length / perPage);
  const [page, setPage] = useState(0);

  // Clamp page when perPage changes
  useEffect(() => {
    setPage((p) => Math.min(p, totalPages - 1));
  }, [totalPages]);

  const goPrev = () => setPage((p) => (p - 1 + totalPages) % totalPages);
  const goNext = () => setPage((p) => (p + 1) % totalPages);

  const start = page * perPage;
  const visible = awards.slice(start, start + perPage);

  return (
    <div className="relative max-w-6xl mx-auto px-10">
      <button
        type="button"
        aria-label="Previous awards"
        onClick={goPrev}
        className="absolute left-0 top-1/2 -translate-y-1/2 z-10 h-10 w-10 rounded-full bg-card border border-border shadow-md flex items-center justify-center hover:bg-secondary transition-colors"
      >
        <ChevronLeft className="h-5 w-5 text-foreground" />
      </button>
      <button
        type="button"
        aria-label="Next awards"
        onClick={goNext}
        className="absolute right-0 top-1/2 -translate-y-1/2 z-10 h-10 w-10 rounded-full bg-card border border-border shadow-md flex items-center justify-center hover:bg-secondary transition-colors"
      >
        <ChevronRight className="h-5 w-5 text-foreground" />
      </button>

      <div className="grid grid-cols-3 gap-3 sm:gap-6">
        {visible.map((a, i) => (
          <motion.div
            key={`${page}-${a.title}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="flex flex-col items-center text-center gap-2 p-2 sm:p-4"
          >
            <div className="h-20 w-20 sm:h-32 sm:w-32 flex items-center justify-center">
              <img
                src={a.src}
                alt={a.title}
                className="max-h-full max-w-full object-contain"
                loading="lazy"
              />
            </div>
            <p className="text-[10px] sm:text-xs font-bold text-foreground/80 leading-tight max-w-[180px]">{a.title}</p>
          </motion.div>
        ))}
      </div>

      <div className="flex justify-center items-center gap-2 mt-6">
        {Array.from({ length: totalPages }).map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Go to page ${i + 1}`}
            onClick={() => setPage(i)}
            className={`h-2.5 rounded-full transition-all ${
              i === page ? 'w-6 bg-[hsl(140,65%,40%)]' : 'w-2.5 bg-foreground/30 hover:bg-foreground/50'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

type SolutionItem = typeof solutionPoints[number];

function SolutionIcon({ item, controls }: { item: SolutionItem; controls: ReturnType<typeof useAnimation> }) {
  const Icon = item.icon;
  return (
    <motion.div animate={controls} className="group-hover:drop-shadow-[0_8px_16px_hsl(140,65%,40%,0.35)] transition-all">
      <Icon className="h-12 w-12 mx-auto text-[hsl(140,65%,40%)]" strokeWidth={2.5} />
    </motion.div>
  );
}

function getAnimSequence(anim: SolutionItem['anim']) {
  if (anim === 'control') {
    return { keyframes: { rotate: [0, 360] }, transition: { duration: 1.4, ease: 'linear' as const } };
  }
  if (anim === 'accelerate') {
    return { keyframes: { x: [0, 10, -3, 0], scale: [1, 1.15, 0.98, 1] }, transition: { duration: 1.2, ease: 'easeInOut' as const } };
  }
  return { keyframes: { y: [0, -10, 0, -6, 0] }, transition: { duration: 1.4, ease: 'easeInOut' as const } };
}

function SolutionCard({ item, index }: { item: SolutionItem; index: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const controls = useAnimation();
  const hasPlayedRef = useRef(false);

  const play = () => {
    const { keyframes, transition } = getAnimSequence(item.anim);
    controls.start({ ...keyframes, transition: { ...transition, delay: index * 0.15 } });
  };

  useEffect(() => {
    if (inView && !hasPlayedRef.current) {
      hasPlayedRef.current = true;
      play();
    } else if (!inView) {
      hasPlayedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView]);

  return (
    <div
      ref={ref}
      onClick={() => {
        if (hasPlayedRef.current) play();
      }}
      className="text-center group cursor-pointer select-none"
    >
      <div className="inline-block mb-6">
        <SolutionIcon item={item} controls={controls} />
      </div>
      <h3 className="font-display font-bold text-lg mb-6 text-foreground">{item.title}</h3>
      <p className="text-sm text-foreground/70 leading-relaxed max-w-xs mx-auto">{item.desc}</p>
    </div>
  );
}

function SolutionPointsGrid({ items }: { items: typeof solutionPoints }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10 max-w-6xl mx-auto">
      {items.map((item, i) => (
        <SolutionCard key={item.title} item={item} index={i} />
      ))}
    </div>
  );
}

export default function Landing() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const text = (key: string, fallback: string) => t(key, { defaultValue: fallback });
  const [activeArticle, setActiveArticle] = useState<null | { title: string; category: string; body: string }>(null);
  const isMobile = useIsMobile();

  // Scale the entire desktop layout down to fit smaller devices, so the
  // mobile view shows the exact same multi-column layout — just smaller.
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let rafId = 0;
    const apply = () => {
      const outer = outerRef.current;
      const inner = innerRef.current;
      if (!outer || !inner) return;
      const w = Math.ceil(window.visualViewport?.width || window.innerWidth || outer.clientWidth);
      // On phones and tablets, render the layout natively (no scaling) so
      // text and elements stay at their real, readable size and the
      // responsive Tailwind breakpoints take over. Only scale UP on very
      // wide desktop monitors so the design fills the viewport edge-to-edge.
      const designWidth = 1280;
      if (w < 1024) {
        // Native rendering for mobile + tablet
        outer.style.width = '';
        inner.style.width = '';
        inner.style.transform = '';
        outer.style.height = '';
        return;
      }
      const scale = w / designWidth;
      outer.style.width = `${w}px`;
      inner.style.width = `${designWidth}px`;
      inner.style.transform = scale !== 1 ? `scale(${scale})` : '';
      const naturalHeight = inner.getBoundingClientRect().height / (scale || 1);
      outer.style.height = scale !== 1 ? `${naturalHeight * scale}px` : '';
    };
    const schedule = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(apply);
    };
    apply();
    const ro = new ResizeObserver(schedule);
    if (outerRef.current) ro.observe(outerRef.current);
    if (innerRef.current) ro.observe(innerRef.current);
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, []);

  const insightArticles = [
    {
      title: 'How AI Is Reshaping B2B Buyer Research',
      category: 'AEO / GEO',
      body: 'The way B2B buyers discover and evaluate vendors has fundamentally changed. Today, a growing percentage of buyers prefer a rep-free research experience, turning to AI tools like ChatGPT, Perplexity, and Google’s AI Overviews before ever speaking with sales. Marketers who optimize for answer engines — not just search engines — are capturing demand earlier in the buying journey and shortening sales cycles.'
    },
    {
      title: 'LinkedIn Thought Leadership That Actually Works',
      category: 'CONTENT MARKETING',
      body: 'Most B2B leaders treat LinkedIn like a digital resume: a place to announce promotions, share company news, and occasionally congratulate a colleague. Meanwhile, a small group of executives is using the platform to build pipeline, attract talent, and shape category narratives. The difference comes down to a deliberate point of view, consistent cadence, and content built around the audience — not the author.'
    },
    {
      title: 'SEO in the Age of Google’s AI Overviews',
      category: 'SEO',
      body: 'Google’s AI Overviews have fundamentally changed what it means to "rank" on the first page. For years, SEO success was measured by position one, page one traffic, and click-through rates. Now, AI-generated answers sit above the traditional results, often satisfying the query without a click. Winning today means structuring content for citation, building topical authority, and earning brand mentions across the open web.'
    },
    {
      title: 'How to Improve Visibility in ChatGPT',
      category: 'AEO / GEO',
      body: 'The rules of search are changing fast. For years, getting found online meant ranking on Google’s first page. Now, a growing share of users are bypassing traditional search and asking ChatGPT directly. Improving visibility in LLMs requires a new playbook: clear, well-structured content, strong third-party signals, schema and entity clarity, and a presence on the data sources these models train on and retrieve from.'
    },
    {
      title: 'The Ultimate Guide to Automate Facebook Ads',
      category: 'PAID ADVERTISING',
      body: 'Facebook automated ads are a powerful tool for businesses aiming to reach a broad audience, including consumers, professionals, and decision-makers. With over 3 billion monthly active users, Meta’s automation tools — Advantage+ campaigns, automated placements, and AI-driven creative — let teams scale spend efficiently while maintaining performance. The key is feeding the algorithm strong creative, clean conversion data, and clearly defined business goals.'
    },
    {
      title: 'Amazon’s North Star Metric: Explained',
      category: 'GROWTH MARKETING',
      body: 'In the fast-paced world of e-commerce and technology, Amazon stands as a beacon of innovation and customer-centric growth. At the heart of its success lies a strategic focus on a single guiding metric — the North Star — that aligns product, marketing, and operations around long-term customer value. Understanding how Amazon defines and measures this metric offers a blueprint for any growth team building a durable, compounding business.'
    },
  ];

  return (
    <div ref={outerRef} className="landing-desktop-outer">
      <div ref={innerRef} className="landing-desktop-inner min-h-screen">
      {/* Nav */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white shadow-sm">
        <div className="container flex h-16 items-center justify-between">
          <img src={logo} alt="Teknicks" className="h-12 md:h-14 object-contain" />
          <div className="flex items-center gap-3">
            <LanguageSelector />
            {isMobile ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    aria-label="Open menu"
                    className="h-10 px-4 gap-2 rounded-lg border-2 border-[hsl(140,65%,40%)] text-[hsl(140,65%,40%)] hover:bg-[hsl(140,65%,40%)]/10 hover:text-[hsl(140,65%,35%)] font-bold tracking-wider"
                  >
                    MENU
                    <Menu className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onClick={() => navigate('/signin')} className="cursor-pointer text-base py-3">
                    {text('nav.signIn', 'Sign In')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/signup')} className="cursor-pointer font-semibold text-primary text-base py-3">
                    {text('nav.getStarted', 'Get Started')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                <Button variant="ghost" onClick={() => navigate('/signin')}>{text('nav.signIn', 'Sign In')}</Button>
                <Button onClick={() => navigate('/signup')}>{text('nav.getStarted', 'Get Started')}</Button>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="bg-muted pt-28 pb-14 md:pt-32 md:pb-20 relative overflow-hidden">
        <div className="container relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="max-w-4xl mx-auto text-center"
          >
            <h1 className="font-display text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-primary leading-tight mb-6">
              {text('hero.title', "Let's fix your unreliable sales pipeline.")}
            </h1>
            <p className="text-sm sm:text-base md:text-lg text-foreground/70 mb-8 md:mb-10 max-w-3xl mx-auto leading-relaxed">
              {text('hero.desc', 'We help B2B SaaS marketing teams turn traffic, visibility, and buyer intent into consistent qualified pipeline through structured growth systems built for long buying cycles.')}
            </p>
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-3 sm:gap-4 mb-12 md:mb-16">
              <Button
                size="lg"
                onClick={() => navigate('/signup')}
                className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 font-semibold"
              >
                {text('hero.cta', "Let's Chat")} &gt;&gt;
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => navigate('/testimonials')}
                className="border-2 border-primary text-primary hover:bg-primary/5 bg-transparent px-8 font-semibold"
              >
                {text('hero.ctaSecondary', 'Clients and Results')} &gt;&gt;
              </Button>
            </div>

            <h3 className="font-display font-bold text-foreground text-base md:text-lg mb-8">
              We've Grown Sales Pipelines For
            </h3>
          </motion.div>
        </div>
        {/* Continuous right-to-left logo marquee */}
        <div className="marquee-wrapper mt-4">
          <div className="marquee-content">
            {[...brandLogos, ...brandLogos].map((logo, i) => (
              <div
                key={`${logo.alt}-${i}`}
                className="flex items-center justify-center px-10 md:px-16 shrink-0"
              >
                <img
                  src={logo.src}
                  alt={logo.alt}
                  className="h-16 md:h-20 w-auto object-contain"
                  loading="lazy"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Video Section */}
      <section className="py-12 md:py-20 bg-background">
        <div className="container">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-8 md:mb-10">
              <p className="text-primary font-semibold tracking-widest uppercase text-sm mb-3">{text('hero.tag', 'Integrated Services')}</p>
              <h2 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold">
                See digital marketing & analytics in action
              </h2>
            </div>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="rounded-xl overflow-hidden shadow-2xl"
            >
              <div className="relative w-full aspect-video">
                <iframe
                  src="https://www.youtube.com/embed/bixR-KIJKYM"
                  title="What Is Digital Marketing? Analytics, SEO & Growth Explained"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="absolute inset-0 w-full h-full"
                />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Marketing Pressure */}
      <section className="py-12 md:py-20 bg-background">
        <div className="container">
          <h2 className="font-display text-xl sm:text-2xl md:text-3xl font-bold text-center mb-8 md:mb-12 text-foreground">
            The pressure on marketing leaders has never been higher.
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6 max-w-6xl mx-auto">
            {pressurePoints.map((item, i) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                viewport={{ once: true }}
                className="bg-muted rounded-2xl p-6 md:p-8 flex flex-col items-center text-center"
              >
                <div className="h-14 w-14 rounded-full bg-[hsl(140,65%,40%)] flex items-center justify-center mb-6">
                  <item.icon className="h-7 w-7 text-white" strokeWidth={2.5} />
                </div>
                <h3 className="font-display font-bold text-lg mb-4 text-foreground">{item.title}</h3>
                <p className="text-sm text-foreground/70 leading-relaxed">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Our Solution */}
      <section className="py-12 md:py-20 bg-muted">
        <div className="container">
          <div className="text-center mb-10 md:mb-14">
            <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-black inline-flex items-baseline gap-3">
              <span className="text-foreground">Our</span>
              <span className="relative text-foreground/30">
                Solution
                <svg
                  className="absolute -bottom-3 left-0 w-full pointer-events-none"
                  height="14"
                  viewBox="0 0 200 14"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <motion.path
                    d="M2,8 Q14,2 26,8 T50,8 T74,8 T98,8 T122,8 T146,8 T170,8 T198,8"
                    fill="none"
                    stroke="hsl(0,85%,55%)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    whileInView={{ pathLength: 1 }}
                    viewport={{ once: false, amount: 0.6 }}
                    transition={{ duration: 1.2, ease: "easeInOut" }}
                  />
                </svg>
              </span>
            </h2>
            <p className="font-display font-bold text-base sm:text-lg md:text-xl mt-8 md:mt-10 text-foreground px-2">
              A growth system built for consistent pipeline generation.
            </p>
          </div>

          <SolutionPointsGrid items={solutionPoints} />
        </div>
      </section>

      {/* Happy Clients */}
      <section className="py-12 md:py-20 bg-background overflow-hidden">
        <div className="container">
          <h2 className="font-display text-xl sm:text-2xl md:text-3xl font-bold text-center mb-10 md:mb-14 text-foreground">
            Hear From Some Happy Clients
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10 max-w-6xl mx-auto">
            {testimonials.map((t, i) => (
              <motion.div
                key={t.alt}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                viewport={{ once: true }}
                className="flex flex-col overflow-hidden"
              >
                <img
                  src={t.src}
                  alt={t.alt}
                  className="block w-full h-auto object-contain"
                  loading="lazy"
                />
              </motion.div>
            ))}
          </div>
          <div className="text-center mt-12">
            <Button onClick={() => navigate('/testimonials')} className="bg-[hsl(140,65%,40%)] hover:bg-[hsl(140,65%,35%)] text-white font-semibold">
              View more testimonials &gt;&gt;
            </Button>
          </div>
        </div>
      </section>

      {/* Agency Awards */}
      <section className="py-12 md:py-20 bg-background border-t border-border/50">
        <div className="container">
          <h2 className="font-display text-xl sm:text-2xl md:text-3xl font-bold text-center mb-10 md:mb-14 text-foreground">
            Some Of Our Agency Awards
          </h2>
          <AwardsCarousel />
        </div>
      </section>

      {/* Recent Agency Insights */}
      <section className="py-12 md:py-20 bg-background">
        <div className="container">
          <div className="max-w-6xl mx-auto hidden md:block space-y-6">
            {[insightsRow1, insightsRow2].map((src, rowIdx) => (
              <div key={rowIdx} className="relative">
                <img
                  src={src}
                  alt="Recent Agency Insights"
                  className="w-full h-auto block rounded-xl"
                  loading="lazy"
                />
                <div className="absolute inset-0 grid grid-cols-3">
                  {insightArticles.slice(rowIdx * 3, rowIdx * 3 + 3).map((article, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActiveArticle(article)}
                      aria-label={`Read more: ${article.title}`}
                      className="h-full w-full bg-transparent hover:bg-black/5 transition-colors rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-[hsl(140,65%,40%)]"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Mobile-friendly insights cards */}
          <div className="md:hidden max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
            <h3 className="sm:col-span-2 font-display text-xl font-bold text-center mb-2 text-foreground">
              Recent Agency Insights
            </h3>
            {insightArticles.map((article, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setActiveArticle(article)}
                className="text-left bg-card border border-border rounded-xl p-5 hover:shadow-md transition-shadow"
              >
                <p className="text-[10px] font-bold tracking-wider text-[hsl(140,65%,40%)] uppercase mb-2">
                  {article.category}
                </p>
                <h4 className="font-display font-bold text-base text-foreground mb-2 leading-snug">
                  {article.title}
                </h4>
                <p className="text-xs text-foreground/70 leading-relaxed line-clamp-3">
                  {article.body}
                </p>
              </button>
            ))}
          </div>

          <div className="text-center mt-10 md:mt-14 px-4">
            <p className="font-display font-bold text-base sm:text-lg md:text-xl text-foreground mb-5 md:mb-6">
              Let's chat about growing your sales pipeline with quality leads.
            </p>
            <Button onClick={() => navigate('/signup')} className="bg-[hsl(140,65%,40%)] hover:bg-[hsl(140,65%,35%)] text-white font-semibold px-8">
              Let's chat &gt;&gt;
            </Button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-muted text-foreground pt-12 md:pt-16 pb-8">
        <div className="container">
          {/* Brand + tagline */}
          <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-6 pb-8 md:pb-10">
            <img src={footerLogo} alt="Teknicks" className="h-10 md:h-12 object-contain shrink-0" />
            <p className="text-foreground/80 text-sm sm:text-base md:text-lg leading-relaxed max-w-3xl">
              {text('footer.tagline', 'Teknicks is a growth agency that helps companies acquire and retain customers. Trusted for 20 years.')}
            </p>
          </div>

          <div className="border-t border-border" />

          {/* 4 columns */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 md:gap-10 py-10 md:py-12">
            <div>
              <h4 className="font-display font-bold text-base mb-5">{text('footer.hireUs', 'Hire us')}</h4>
              <ul className="space-y-4 text-sm">
                <li><a href="#" className="text-primary hover:underline">{text('footer.talkGrowth', "Let's Talk Growth")}</a></li>
                <li><a href="#" className="text-primary hover:underline">{text('footer.clientResults', 'Check out our client results and testimonials')}</a></li>
                <li><a href="#" className="text-primary hover:underline">{text('footer.meetTeam', 'Learn more about us and meet the team')}</a></li>
                <li><a href="#" className="text-primary hover:underline">{text('footer.reviewServices', 'Review our services')}</a></li>
                <li><a href="#" className="text-primary hover:underline">{text('footer.methodology', 'Read about our methodology')}</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-display font-bold text-base mb-5">{text('footer.learnFromUs', 'Learn from us')}</h4>
              <ul className="space-y-4 text-sm">
                <li><a href="#" className="text-primary hover:underline">{text('footer.resourceHub', 'Resource hub')}</a></li>
                <li><a href="#" className="text-primary hover:underline">{text('footer.thoughtLeadership', 'Thought leadership')}</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-display font-bold text-base mb-5">{text('footer.joinTeam', 'Join our team')}</h4>
              <ul className="space-y-4 text-sm">
                <li><a href="#" className="text-primary hover:underline">{text('footer.openPositions', 'Open positions')}</a></li>
                <li><a href="#" className="text-primary hover:underline">{text('footer.currentEmployees', 'Current employees')}</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-display font-bold text-base mb-5">{text('footer.contactUs', 'Contact us')}</h4>
              <ul className="space-y-4 text-sm">
                <li><a href="#" className="text-primary hover:underline">{text('footer.contactPage', 'Contact page')}</a></li>
                <li><a href="mailto:support@teknicks.work" className="text-primary hover:underline">{text('footer.callUs', 'Call us')}</a></li>
              </ul>
            </div>
          </div>

          <div className="border-t border-border pt-6">
            <p className="text-xs text-foreground/60">{text('footer.rights', '© 2026 Teknicks. All rights reserved.')}</p>
          </div>
        </div>
      </footer>

      <FloatingSupport />

      <Dialog open={!!activeArticle} onOpenChange={(open) => !open && setActiveArticle(null)}>
        <DialogContent className="max-w-2xl">
          {activeArticle && (
            <>
              <DialogHeader>
                <p className="text-xs font-bold tracking-wider text-[hsl(140,65%,40%)] uppercase mb-2">
                  {activeArticle.category}
                </p>
                <DialogTitle className="text-2xl font-display">{activeArticle.title}</DialogTitle>
                <DialogDescription className="text-base text-foreground/80 leading-relaxed pt-3">
                  {activeArticle.body}
                </DialogDescription>
              </DialogHeader>
              <div className="pt-4">
                <Button
                  onClick={() => { setActiveArticle(null); navigate('/signup'); }}
                  className="bg-[hsl(140,65%,40%)] hover:bg-[hsl(140,65%,35%)] text-white font-semibold"
                >
                  Get the full insights &gt;&gt;
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      </div>
    </div>
  );
}
