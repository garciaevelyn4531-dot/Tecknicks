import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { loadPageContent, subscribePageContent, DEFAULT_ABOUT, AboutContent } from '@/lib/pageContentStore';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Search, Monitor, Megaphone, Palette, ShoppingCart, Star, CheckSquare, Square, ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import FloatingSupport from '@/components/FloatingSupport';
import SupportModal from '@/components/SupportModal';
import logo from '@/assets/logo-dark.png';
import footerLogo from '@/assets/logo-dark.png';
import aboutTeam from '@/assets/about-team.jpg';
import aboutDifference from '@/assets/about-difference.png';
import aboutLeader from '@/assets/about-leader.jpg';
import aboutTeamSection from '@/assets/about-team-section.png';
import seoLeaderSection from '@/assets/seo-leader-section.png';
import teamPhoto from '@/assets/team-photo-clean.png';
import locationsMap from '@/assets/locations-map.png';
import aboutTeamGrid from '@/assets/about-team-grid.jpg';
import teamGridPhoto from '@/assets/team-grid-photo.png';
import staffFace1 from '@/assets/staff-face-1.png';
import staffFace2 from '@/assets/staff-face-2.png';
import staffFace3 from '@/assets/staff-face-3.png';
import staffFace4 from '@/assets/staff-face-4.png';
import staffFace5 from '@/assets/staff-face-5.png';
import staffFace6 from '@/assets/staff-face-6.png';
import staffFace7 from '@/assets/staff-face-7.png';
import staffFace8 from '@/assets/staff-face-8.png';
import staffFace9 from '@/assets/staff-face-9.png';
import staffFace10 from '@/assets/staff-face-10.png';
import staffFace11 from '@/assets/staff-face-11.png';
import staffFace12 from '@/assets/staff-face-12.png';
import staffFace13 from '@/assets/staff-face-13.png';
import staffFace14 from '@/assets/staff-face-14.png';
import staffFace15 from '@/assets/staff-face-15.png';
import staffFace16 from '@/assets/staff-face-16.png';
import staffFace17 from '@/assets/staff-face-17.png';
import staffFace18 from '@/assets/staff-face-18.png';
import staffFace19 from '@/assets/staff-face-19.png';
import staffFace20 from '@/assets/staff-face-20.png';
import staffFace21 from '@/assets/staff-face-21.png';
import staffFace22 from '@/assets/staff-face-22.png';
import staffFace23 from '@/assets/staff-face-23.png';
import staffFace24 from '@/assets/staff-face-24.png';
import staffFace25 from '@/assets/staff-face-25.png';
import staffFace26 from '@/assets/staff-face-26.png';
import staffFace27 from '@/assets/staff-face-27.png';
import staffFace28 from '@/assets/staff-face-28.png';
import staffFace29 from '@/assets/staff-face-29.png';
import staffFace30 from '@/assets/staff-face-30.png';
import staffFace31 from '@/assets/staff-face-31.png';
import staffFace32 from '@/assets/staff-face-32.png';
import businessMeeting from '@/assets/business-meeting.jpg';
import awardNjbiz from '@/assets/award-njbiz-bptw.png';
import award50Fastest from '@/assets/award-50-fastest.png';
import awardAma from '@/assets/award-ama.png';
import awardCfo from '@/assets/award-cfo.png';
import awardCambridge from '@/assets/award-cambridge.png';
import awardPatriot from '@/assets/award-patriot.png';
import awardNjbizBoy from '@/assets/award-njbiz-boy.png';

const ratings = [
  { platform: 'Google', rating: 4.8, reviews: 233 },
  { platform: 'Expertise', rating: 5.0, reviews: 34 },
  { platform: 'Clutch', rating: 4.9, reviews: 138 },
  { platform: 'Design Rush', rating: 4.9, reviews: 25 },
  { platform: 'UpCity', rating: 4.9, reviews: 227 },
  { platform: 'Facebook', rating: 4.7, reviews: 32 },
  { platform: 'G2', rating: 4.9, reviews: 4 },
];

const clientImpact = [
  'Attract your target audience',
  'Engage prospects',
  'Showcase your thought leadership',
  'Convert leads, close deals, and generate revenue',
  'Reengage & upsell to create advocacy & lifetime value',
];

const howWeAchieve = [
  'SEO and GRO',
  'Paid media and social media',
  'Amazon services',
  'Content marketing and digital PR',
  'Web design and development',
  'Video marketing',
  'Influencer marketing',
  'And More!',
];

function AnimatedCounter({ target, duration }: { target: number; duration: number }) {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started.current) {
        started.current = true;
        const start = performance.now();
        const animate = (now: number) => {
          const progress = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          setCount(Math.floor(eased * target));
          if (progress < 1) requestAnimationFrame(animate);
        };
        requestAnimationFrame(animate);
      }
    }, { threshold: 0.3 });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [target, duration]);

  return <span ref={ref} className="font-display text-6xl font-black text-white">{count.toLocaleString()}</span>;
}

function AwardsCarousel({ awards }: { awards: string[] }) {
  const [index, setIndex] = useState(0);
  const [perView, setPerView] = useState(4);
  useEffect(() => {
    const update = () => setPerView(window.innerWidth < 768 ? 2 : 4);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  const maxIndex = Math.max(0, awards.length - perView);
  const safeIndex = Math.min(index, maxIndex);
  const prev = () => setIndex((i) => (i - 1 + (maxIndex + 1)) % (maxIndex + 1));
  const next = () => setIndex((i) => (i + 1) % (maxIndex + 1));
  return (
    <div className="bg-muted/60 rounded-lg p-6 md:p-8">
      <div className="flex items-center gap-3 md:gap-4">
        <button
          type="button"
          onClick={prev}
          aria-label="Previous awards"
          className="shrink-0 h-10 w-10 rounded-full border border-border/60 bg-card text-foreground/70 hover:text-primary hover:border-primary transition-colors flex items-center justify-center"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="flex-1 overflow-hidden">
          <div
            className="flex transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${safeIndex * (100 / perView)}%)` }}
          >
            {awards.map((src, i) => (
              <div
                key={i}
                className="shrink-0 px-3 flex items-center justify-center"
                style={{ width: `${100 / perView}%` }}
              >
                <img src={src} alt="Award" className="h-20 md:h-24 object-contain" loading="lazy" />
              </div>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={next}
          aria-label="Next awards"
          className="shrink-0 h-10 w-10 rounded-full border border-border/60 bg-card text-foreground/70 hover:text-primary hover:border-primary transition-colors flex items-center justify-center"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

function AnimatedPercent({ target, duration }: { target: number; duration: number }) {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started.current) {
        started.current = true;
        const start = performance.now();
        const animate = (now: number) => {
          const progress = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          setCount(Math.floor(eased * target));
          if (progress < 1) requestAnimationFrame(animate);
        };
        requestAnimationFrame(animate);
      }
    }, { threshold: 0.3 });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [target, duration]);

  return <span ref={ref}>{count}%</span>;
}

export default function About() {
  const navigate = useNavigate();
  const location = useLocation();
  const isDashboard = location.pathname.startsWith('/dashboard');
  const [aboutOpen, setAboutOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'about' | 'services' | 'team'>('about');
  const [supportOpen, setSupportOpen] = useState(false);
  const [cms, setCms] = useState<AboutContent>(DEFAULT_ABOUT);
  useEffect(() => {
    let active = true;
    const applyContent = (content: AboutContent) => setCms({ ...DEFAULT_ABOUT, ...content });
    const unsubscribe = subscribePageContent<AboutContent>('about', applyContent);
    loadPageContent<AboutContent>('about', DEFAULT_ABOUT)
      .then(content => { if (active) applyContent(content); })
      .catch(error => console.error('Failed to load About content:', error));
    return () => { active = false; unsubscribe(); };
  }, []);

  return (
    <div className={isDashboard ? 'bg-background' : 'min-h-screen bg-background'}>
      {!isDashboard && (
        <nav className="fixed top-0 left-0 right-0 z-50 bg-white shadow-sm">
          <div className="container flex h-16 items-center justify-between">
            <img src={logo} alt="Teknicks" className="h-12 md:h-14 object-contain cursor-pointer" onClick={() => navigate('/')} />
            <div className="hidden md:flex items-center gap-6">
              <button onClick={() => navigate('/signin')} className="text-sm font-semibold tracking-wider uppercase text-[hsl(230,40%,25%)] hover:text-primary transition-colors">Sign In</button>
              <Button onClick={() => navigate('/signup')} className="rounded-full px-6 bg-[hsl(15,90%,58%)] hover:bg-[hsl(15,90%,50%)] text-white font-bold">Get Started</Button>
            </div>
          </div>
        </nav>
      )}

      {/* Dashboard tabs */}
      {isDashboard && (
        <div className="flex gap-6 border-b border-border px-4 pt-4">
          <button onClick={() => setActiveTab('about')} className={`pb-3 text-sm font-bold uppercase tracking-wider transition-colors ${activeTab === 'about' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'}`}>About</button>
          <button onClick={() => setActiveTab('services')} className={`pb-3 text-sm font-bold uppercase tracking-wider transition-colors ${activeTab === 'services' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'}`}>Services</button>
        </div>
      )}

      {(!isDashboard || activeTab === 'about') && (<>
      {/* Breadcrumb */}
      <div className={`${isDashboard ? 'pt-6' : 'pt-24'} pb-2 bg-background`}>
        <div className="container max-w-5xl">
          <p className="text-right text-sm text-foreground/70">
            <button onClick={() => navigate('/')} className="text-primary font-semibold underline underline-offset-2 hover:opacity-80">Home</button>
            <span className="mx-1.5 text-muted-foreground">/</span>
            <span>About Us</span>
          </p>
        </div>
      </div>

      {/* Hero: About Our Growth Agency */}
      <section className="pt-6 pb-10 bg-background">
        <div className="container max-w-5xl">
          <h1 className="font-display text-4xl md:text-6xl font-black text-primary mb-10 leading-tight">
            {cms.heroTitle}
          </h1>

          <h2 className="font-display text-xl md:text-2xl font-bold text-foreground mb-6">
            {cms.heroSubtitle}
          </h2>

          <div className="rounded-lg overflow-hidden mb-8">
            <img src={cms.heroImageUrl || businessMeeting} alt="Growth strategy meeting" className="w-full h-auto block" loading="lazy" />
          </div>

          <div className="space-y-5 text-foreground/80 leading-relaxed text-base md:text-[17px]">
            {cms.heroParagraphs.map((p, i) => (<p key={i}>{p}</p>))}
          </div>
        </div>
      </section>

      {/* Why Marketing Leaders Trust Teknicks */}
      <section className="py-12 bg-background">
        <div className="container max-w-5xl">
          <h2 className="font-display text-xl md:text-2xl font-bold text-foreground mb-6">
            {cms.trustTitle}
          </h2>

          <ul className="space-y-4 text-foreground/80 leading-relaxed text-base md:text-[17px] list-disc pl-6 marker:text-foreground">
            {cms.trustItems.map((item, i) => (
              <li key={i}>
                <span className="font-bold text-foreground">{item.title}</span>{' '}
                <span>{item.body}</span>
              </li>
            ))}
          </ul>

          <div className="mt-10">
            <h3 className="font-display text-xl md:text-2xl font-bold text-foreground mb-3">
              {cms.ctaHeading}
            </h3>
            <button
              onClick={() => navigate('/customer-service')}
              className="text-primary font-bold underline underline-offset-4 hover:opacity-80 text-base md:text-[17px]"
            >
              {cms.ctaLinkText}
            </button>
          </div>
        </div>
      </section>

      {/* Meet Our Team */}
      <section className="py-12 bg-background">
        <div className="container max-w-5xl">
          <h2 className="font-display text-xl md:text-2xl font-bold text-foreground mb-8">
            {cms.teamTitle}
          </h2>

          <button
            type="button"
            onClick={() => navigate('/customer-service')}
            className="block w-full rounded-lg overflow-hidden focus:outline-none focus:ring-2 focus:ring-primary"
            aria-label="Schedule a call to meet the team"
          >
            <img
              src={cms.teamImageUrl || teamGridPhoto}
              alt="Meet our team"
              className="w-full h-auto block"
              loading="lazy"
            />
          </button>
        </div>
      </section>

      {/* Some of our awards */}
      <section className="py-12 bg-muted/40">
        <div className="container max-w-5xl">
          <h2 className="text-center font-display text-2xl md:text-3xl font-bold text-foreground mb-10">
            {cms.awardsTitle}
          </h2>
          <AwardsCarousel
            awards={[awardCambridge, awardPatriot, awardNjbizBoy, awardNjbiz, award50Fastest, awardAma, awardCfo]}
          />
        </div>
      </section>

      {/* Recent Articles & Thought Leadership */}
      <section className="py-12 bg-background">
        <div className="container max-w-5xl">
          <h2 className="font-display text-xl md:text-2xl font-bold text-foreground mb-6">
            Recent Articles &amp; Thought Leadership
          </h2>

          <div className="space-y-5">
            {[
              { brand: 'CMSWIRE', brandClass: 'text-[hsl(28,90%,55%)] tracking-widest', title: '4 Marketing Lessons Learned Over 4 Decades' },
              { brand: 'MT', brandClass: 'text-[hsl(220,80%,45%)] tracking-tight', title: '6 Steps to Find the Right Acquisition Channels for Scalable Growth' },
            ].map((article) => (
              <article key={article.title} className="rounded-lg border border-border/60 bg-card p-6">
                <p className={`font-display font-black text-xl mb-3 ${article.brandClass}`}>{article.brand}</p>
                <h3 className="text-foreground text-base md:text-[17px] mb-3">{article.title}</h3>
                <button className="text-primary font-bold underline underline-offset-4 hover:opacity-80 text-sm">
                  Read full article
                </button>
              </article>
            ))}
          </div>

          <div className="mt-6">
            <button className="text-primary font-bold underline underline-offset-4 hover:opacity-80">
              See all articles
            </button>
          </div>
        </div>
      </section>

      {/* Giving Back */}
      <section className="py-12 bg-background">
        <div className="container max-w-5xl">
          <h2 className="font-display text-xl md:text-2xl font-bold text-foreground mb-5">
            {cms.givingBackTitle}
          </h2>
          <p className="text-foreground/80 leading-relaxed text-base md:text-[17px] mb-10">
            {cms.givingBackIntro}
          </p>

          <div className="bg-muted/40 rounded-lg overflow-hidden">
            <div className="py-6 px-6 text-center border-b border-border/40">
              <h3 className="font-display text-xl md:text-2xl font-bold text-foreground">We support</h3>
            </div>
            <div className="py-10 px-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center justify-items-center text-foreground/80">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-md bg-foreground/90 flex items-center justify-center text-background font-display font-black text-lg">B</div>
                  <span className="font-semibold">Big Brothers<br/>Big Sisters.</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-md bg-primary flex items-center justify-center text-primary-foreground font-display font-black text-lg">♡</div>
                  <span className="font-semibold">One Warm Coat®</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-display italic text-primary text-lg">Mary's Place</span>
                </div>
              </div>
            </div>
          </div>

          <p className="text-foreground/80 leading-relaxed text-base md:text-[17px] mt-10">
            {cms.givingBackOutro}
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="py-14 bg-background">
        <div className="container max-w-5xl text-center">
          <Button
            size="lg"
            onClick={() => navigate('/customer-service')}
            className="rounded-md bg-primary hover:bg-primary/90 text-primary-foreground font-bold px-8"
          >
            Schedule a FREE Strategy Meeting <ArrowUpRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </section>
      </>)}

      {/* Services Tab Content */}
      {isDashboard && activeTab === 'services' && (
        <div className="p-6 space-y-8">
          <section>
            <h2 className="font-display text-2xl font-bold mb-2">Our Services</h2>
            <p className="text-muted-foreground text-sm mb-6">Comprehensive digital solutions to grow your business.</p>
          </section>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { icon: Search, title: 'SEO & GEO', color: 'hsl(210,70%,45%)', items: ['SEO services', 'AI Search (GEO)', 'National SEO', 'eCommerce SEO Services', 'Local SEO'] },
              { icon: Monitor, title: 'Paid Media', color: 'hsl(210,70%,45%)', items: ['Paid Media (SEM/PPC)', 'Bing Ads', 'Google Ads', 'Programmatic Buying', 'Social Media Advertising'] },
              { icon: Palette, title: 'Web Development', color: 'hsl(210,70%,45%)', items: ['Web Design and Development', 'eCommerce Integration', 'Conversion Rate Optimization', 'UI & UX'] },
              { icon: Megaphone, title: 'Content & PR', color: 'hsl(210,70%,45%)', items: ['Content Auditing', 'Content Marketing', 'Digital PR', 'Guest Posting'] },
              { icon: Star, title: 'Branding & Creative', color: 'hsl(210,70%,45%)', items: ['Brand Strategy and Design', 'Email Marketing', 'Video Marketing', 'Creative Marketing', 'Graphic Design'] },
              { icon: ShoppingCart, title: 'Amazon', color: 'hsl(210,70%,45%)', items: ['Amazon Marketing', 'Amazon Seller Central', 'Amazon Vendor Central', 'Demand Side Platform (DSP)'] },
              { icon: ShoppingCart, title: 'Walmart', color: 'hsl(210,70%,45%)', items: ['Walmart Marketing', 'Walmart Seller Central', 'Walmart Vendor Central', 'Demand Side Platform (DSP)'] },
              { icon: ShoppingCart, title: 'eBay', color: 'hsl(210,70%,45%)', items: ['eBay Marketing', 'eBay Seller Central', 'eBay Vendor Central', 'Demand Side Platform (DSP)'] },
            ].map((service) => (
              <div key={service.title} className="rounded-xl border bg-card p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-9 w-9 rounded-lg flex items-center justify-center" style={{ backgroundColor: service.color }}>
                    <service.icon className="h-4 w-4 text-white" />
                  </div>
                  <h3 className="font-display font-bold text-base text-primary">{service.title}</h3>
                </div>
                <ul className="space-y-1.5 mb-4">
                  {service.items.map((item) => (
                    <li key={item} className="text-muted-foreground text-sm flex items-start gap-1.5">
                      <span className="mt-1.5 shrink-0">·</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <button className="text-primary text-sm font-bold hover:underline flex items-center gap-1">
                  All {service.title} Services <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <section className="rounded-xl bg-primary/5 border border-primary/20 p-8 text-center">
            <h3 className="font-display text-xl font-bold mb-2">Ready to get started?</h3>
            <p className="text-muted-foreground text-sm mb-4">Contact our team to discuss how we can help your business grow.</p>
            <Button onClick={() => setSupportOpen(true)} className="rounded-full px-8 bg-primary hover:bg-primary/90 text-primary-foreground font-bold">
              Talk To Our Team <ArrowUpRight className="ml-2 h-4 w-4" />
            </Button>
          </section>
        </div>
      )}

      {/* Team Tab Content */}
      {isDashboard && activeTab === 'team' && (
        <div className="p-6 space-y-8">
          <section>
            <h2 className="font-display text-2xl font-bold mb-2">Our Team</h2>
            <p className="text-muted-foreground text-sm mb-6">Meet the talented people behind our success.</p>
          </section>

          {/* Meet the Experts */}
          <section className="rounded-2xl bg-[hsl(210,80%,45%)] p-8">
            <div className="grid md:grid-cols-2 gap-12 items-center">
              <div>
                <h3 className="font-display text-3xl font-black text-white mb-6 leading-tight">
                  Meet the Experts Behind Your Success
                </h3>
                <p className="text-white/85 text-base leading-relaxed mb-8">
                  Our digital marketing pros aren't just experts; they're passionate about what they do. From SEO and Amazon to paid ads, content, and creative, we bring decades of experience to help our clients grow. But it's not just about the work. It's about the people behind it. We take pride in what we do, celebrate our wins together, and genuinely love making an impact. And we don't just set it and forget it. We're in it with our clients every step of the way. Sound like the kind of team you'd love to be part of? Click below to see our open roles.
                </p>
                <Button className="rounded-full px-6 py-5 bg-[hsl(15,90%,58%)] hover:bg-[hsl(15,90%,50%)] text-white font-bold">
                  Join Our Team <ArrowUpRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
              <div className="flex justify-center">
                <div className="rounded-xl overflow-hidden shadow-2xl w-full max-w-md">
                  <iframe
                    className="w-full aspect-video"
                    src="https://www.youtube.com/embed/GBQ1NaP3bHw"
                    title="About Us - Teknicks"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    loading="lazy"
                  />
                </div>
              </div>
            </div>
          </section>

          <div className="flex justify-center">
            <img src={teamPhoto} alt="Our Team" className="rounded-xl max-w-full shadow-md" />
          </div>

          <div className="flex justify-center">
            <img src={locationsMap} alt="Our Locations" className="rounded-xl max-w-full" />
          </div>
        </div>
      )}

      {!isDashboard && (
        <>
          <footer className="bg-[hsl(230,50%,10%)] border-t border-white/10 pt-16 pb-8">
            <div className="container">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
                <div>
                  <img src={footerLogo} alt="Teknicks" className="h-10 mb-4 object-contain" />
                  <p className="text-white/50 text-sm leading-relaxed">
                    Teknicks is a globally acclaimed digital marketing agency that helps businesses fulfill their potential by leveraging integrated digital marketing solutions executed by top industry talent.
                  </p>
                </div>
                <div>
                  <h4 className="font-display font-bold text-white mb-4">Where to?</h4>
                  {['About', 'Services', 'Blog', 'Whitepapers', 'Work With Us'].map(link => (
                    <a key={link} href="#" className="block text-white/50 text-sm hover:text-white transition-colors py-1">{link}</a>
                  ))}
                </div>
                <div>
                  <h4 className="font-display font-bold text-white mb-4">Get in Touch</h4>
                  <p className="text-white/50 text-sm mb-3">Ready to talk? We'd love to hear from you. Email us or fill out the contact form.</p>
                  <a href="mailto:support@teknicks.work" className="text-white/70 text-sm underline hover:text-white">support@teknicks.work</a>
                </div>
                <div>
                  <h4 className="font-display font-bold text-white mb-4">Newsletter</h4>
                  <p className="text-white/50 text-sm mb-3">Subscribe to our weekly newsletter today!</p>
                  <input type="email" placeholder="Enter your email address here" className="w-full rounded-lg bg-white/10 border border-white/20 px-4 py-2 text-sm text-white placeholder:text-white/40 mb-3" />
                  <Button className="w-full rounded-full bg-[hsl(15,90%,58%)] hover:bg-[hsl(15,90%,50%)] text-white font-bold">SUBMIT</Button>
                </div>
              </div>
              <div className="border-t border-white/10 pt-6 text-center text-white/30 text-xs">
                © {new Date().getFullYear()} Teknicks. All rights reserved.
              </div>
            </div>
          </footer>
          <FloatingSupport />
        </>
      )}
      <SupportModal open={supportOpen} onOpenChange={setSupportOpen} />
    </div>
  );
}
