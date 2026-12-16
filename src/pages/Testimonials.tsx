import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import clients1 from '@/assets/testimonials/clients-1.png';
import clients2 from '@/assets/testimonials/clients-2.png';
import clients3 from '@/assets/testimonials/clients-3.png';
import clients4 from '@/assets/testimonials/clients-4.png';
import clients5 from '@/assets/testimonials/clients-5.png';
import clients6 from '@/assets/testimonials/clients-6.png';
import clients7 from '@/assets/testimonials/clients-7.png';
import { fetchAllTestimonialMedia, subscribeTestimonialMedia, type TestimonialMediaMap } from '@/lib/testimonialMediaStore';

type CardKind = 'quote' | 'results';

interface TestimonialCard {
  id: string;
  brand: string;
  kind: CardKind;
  quote?: string;
  authorName?: string;
  authorTitle?: string;
  results?: string[];
}

const cards: TestimonialCard[] = [
  {
    id: 'fundera',
    brand: 'Fundera',
    kind: 'quote',
    quote:
      '"If you just want a firm to tell you what keywords to rank for, and go build out links on message boards, this is not the firm for you. If you want someone to think of SEO on a much higher level, if you\u2019re a content-first company, and you want your entire company, from A-Z, to be SEO-friendly, Teknicks is the partner for you."',
    authorName: 'Meredith Wood',
    authorTitle: 'CEO, Fundera',
  },
  {
    id: 'amc',
    brand: 'AMC',
    kind: 'results',
    results: [
      'Increased organic visitors by 122% in 6 months',
      'Increased video consumption (minutes) by 365%',
      'Increased video plays by 1,057%',
    ],
  },
  {
    id: 'mtv',
    brand: 'MTV',
    kind: 'quote',
    quote:
      '"Thanks for the great work. The marketing and news team appreciate your experience and efforts. We were very impressed with your growth strategies."',
    authorName: 'Michael Klein',
    authorTitle: 'EVP Content',
  },
  {
    id: 'webmd',
    brand: 'WebMD Health Services',
    kind: 'quote',
    quote:
      '"Teknicks delivered a comprehensive analysis and set of recommendations to support our marketing strategy and fuel the next phase of our lead acquisition strategy. They provided valuable recommendations, demonstrating their understanding of our business and marketing goals. Finally, their insights and guidance were instrumental in refining and enhancing our overall messaging."',
    authorName: 'Jennie Overton',
    authorTitle: 'Senior Acquisition Marketing Manager',
  },
  {
    id: 'thomson-reuters',
    brand: 'Thomson Reuters',
    kind: 'quote',
    quote:
      '"Teknicks has helped to significantly improve Google rankings for a wide array of topic areas. I\u2019ve worked with them for over 10 years. The only growth agency I trust."',
    authorName: 'Ulli Muenker',
    authorTitle: 'Head of SEO',
  },
  {
    id: 'diabetessisters',
    brand: 'DiabetesSisters',
    kind: 'results',
    results: [
      'Increased Member Engagement by 55% in 6 Months',
      'Increased Overall Traffic by 52% in 6 Months',
    ],
  },
];

const clientSlides = [
  { src: clients1, alt: 'Clients including Amazon, Salesforce, Ignite UI, Fundera, Intuit, Bloomberg, SugarCRM, Tricentis, Beachbody On Demand' },
  { src: clients2, alt: 'Clients including Audible, CoreLogic, Care.com, Limeade, Molekule, Campaign Monitor, DocuWare, Lawyers.com, Vitals' },
  { src: clients3, alt: 'Clients including ProFlowers, LexisNexis, iSpot.tv, Zaner-Bloser, tinyprints, Shutterfly, McGraw Hill, Elsevier, Thermo Fisher Scientific' },
  { src: clients4, alt: 'Clients including Overstock, IFC Films, Clover, AMC, BBC, Proactiv, Vistaprint, Thomson Reuters, McKesson' },
  { src: clients5, alt: 'Clients including Bauer, Jersey Shore, Good Sam, Facebook, Fujifilm, General Dynamics, Standard & Poor’s, PGi, Konica Minolta' },
  { src: clients6, alt: 'Clients including MagnetStreet, National Center for Learning Disabilities, Dell, Car and Driver, Rider University, Chapman University, Sundance Film Festival, Ad Council, First Data' },
  { src: clients7, alt: 'Clients including Mercedes-Benz, Viacom, Dow Jones, Chase, Elle, MTV, Brookstone, Dummies, The Princeton Review' },
];
export default function Testimonials() {
  const navigate = useNavigate();
  const [slideIndex, setSlideIndex] = useState(0);
  const totalSlides = clientSlides.length;
  const [media, setMedia] = useState<TestimonialMediaMap>({});

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeTestimonialMedia(setMedia);
    fetchAllTestimonialMedia()
      .then(items => { if (active) setMedia(items); })
      .catch(error => console.error('Failed to load testimonial media:', error));
    return () => { active = false; unsubscribe(); };
  }, []);

  const slotUrl = (slotKey: string, kind: 'logo' | 'avatar') =>
    media[slotKey]?.[kind]?.url;

  const goPrev = () => setSlideIndex((i) => (i - 1 + totalSlides) % totalSlides);
  const goNext = () => setSlideIndex((i) => (i + 1) % totalSlides);

  const carouselSlide = (i: number) => {
    const override = slotUrl(`clients-${i + 1}`, 'logo');
    if (override) return { src: override, alt: clientSlides[i].alt };
    return clientSlides[i];
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/60 bg-card/30 backdrop-blur-sm sticky top-0 z-10">
        <div className="container max-w-6xl mx-auto py-4 flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(-1)}
            className="text-foreground hover:text-primary"
          >
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Button>
          <p className="text-xs text-muted-foreground tracking-wider uppercase font-semibold">
            Client Testimonials
          </p>
          <span className="w-16" aria-hidden />
        </div>
      </header>

      {/* Breadcrumb */}
      <div className="container max-w-6xl mx-auto px-4 pt-8 md:pt-10">
        <p className="text-right text-sm text-foreground/70">
          <button
            onClick={() => navigate('/')}
            className="text-primary font-semibold underline underline-offset-2 hover:opacity-80"
          >
            Home
          </button>
          <span className="mx-1.5 text-muted-foreground">/</span>
          <span>Our Clients</span>
        </p>
      </div>

      {/* Intro */}
      <section className="container max-w-6xl mx-auto px-4 pt-6 md:pt-8 pb-10 md:pb-14">
        <h1 className="font-display text-3xl md:text-5xl font-bold text-primary mb-8 md:mb-10">
          Our Clients
        </h1>

        <h2 className="font-display text-xl md:text-2xl font-bold text-foreground mb-4">
          Need Proof? This Page is Over 12 Feet Long
        </h2>

        <div className="space-y-4 text-foreground/80 leading-relaxed text-base md:text-[17px]">
          <p>
            You don&apos;t have time to waste on trial-and-error strategies. You need a proven system for
            generating sales-qualified leads (SQLs) and accelerating pipeline growth without adding
            more to your already full plate.
          </p>
          <p>
            For 20+ years, Teknicks has helped marketing teams eliminate inefficiencies, optimize
            acquisition strategies, and acquire revenue-ready leads. We were one of the first agencies
            in the country to be a Google Analytics and Google Tag Manager Certified Partner, and our
            data-driven approach has acquired millions of customers across some of the most
            competitive industries.
          </p>
          <p>
            We don&apos;t just execute. We plan, strategize, and adapt to ensure your pipeline is
            predictable, scalable, and consistently driving SQLs that convert into revenue.
          </p>
          <p>
            This is why so many growth-focused marketing and sales teams trust us. Experience matters,
            but results matter more.
          </p>
        </div>
      </section>

      {/* Client logos grid */}
      <section className="container max-w-6xl mx-auto px-4 pb-12 md:pb-16">
        <div className="relative">
          <div className="flex items-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous clients"
              className="shrink-0 h-10 w-10 sm:h-12 sm:w-12 rounded-full border border-border/60 bg-card text-foreground/70 hover:text-primary hover:border-primary transition-colors flex items-center justify-center shadow-sm"
            >
              <ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>

            <div className="flex-1 min-w-0">
              <img
                key={slideIndex}
                src={carouselSlide(slideIndex).src}
                alt={carouselSlide(slideIndex).alt}
                className="w-full h-auto block mx-auto animate-fade-in"
                loading="lazy"
              />
            </div>

            <button
              type="button"
              onClick={goNext}
              aria-label="Next clients"
              className="shrink-0 h-10 w-10 sm:h-12 sm:w-12 rounded-full border border-border/60 bg-card text-foreground/70 hover:text-primary hover:border-primary transition-colors flex items-center justify-center shadow-sm"
            >
              <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>
          </div>

          <div className="mt-5 flex items-center justify-center gap-2">
            {clientSlides.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSlideIndex(i)}
                aria-label={`Go to slide ${i + 1}`}
                className={`h-2 rounded-full transition-all ${
                  i === slideIndex ? 'w-6 bg-primary' : 'w-2 bg-border hover:bg-foreground/30'
                }`}
              />
            ))}
          </div>

          <p className="mt-3 text-center text-xs text-muted-foreground">
            {slideIndex + 1} / {totalSlides}
          </p>
        </div>
      </section>

      {/* Results & Testimonials */}
      <section className="container max-w-6xl mx-auto px-4 pb-16 md:pb-24">
        <div className="mb-8 md:mb-10">
          <h2 className="font-display text-xl md:text-2xl font-bold text-foreground mb-4">
            Results &amp; Testimonials
          </h2>
          <p className="text-foreground/80 leading-relaxed text-base md:text-[17px]">
            If your business needs help acquiring, retaining, or monetizing more customers,{' '}
            <button
              onClick={() => navigate('/customer-service')}
              className="text-primary font-semibold underline underline-offset-2 hover:opacity-80"
            >
              schedule a FREE strategy meeting
            </button>{' '}
            to talk with our experts. You can choose a time that is convenient for you and book it
            online instantly. Below is a sample list of clients, results, and testimonials.
          </p>
        </div>

        <div className="space-y-6 md:space-y-8">
          {cards.map((c) => {
            const logoUrl = slotUrl(c.id, 'logo');
            const avatarUrl = slotUrl(c.id, 'avatar');
            return (
              <article
                key={c.id}
                className="rounded-xl border border-border/60 bg-card shadow-sm p-6 md:p-8"
              >
                {/* Logo */}
                <header className="mb-5 md:mb-6">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={`${c.brand} logo`}
                      className="h-14 w-auto max-w-[200px] object-contain"
                      loading="lazy"
                    />
                  ) : (
                    <p className="text-sm font-semibold text-foreground/80 select-text">
                      {c.brand}
                    </p>
                  )}
                </header>

                <div className="h-px bg-border/60 mb-5 md:mb-6" />

                {c.kind === 'quote' ? (
                  <div>
                    <blockquote className="text-foreground/85 leading-relaxed text-base md:text-[17px] select-text">
                      {c.quote}
                    </blockquote>
                    <div className="mt-5 flex items-center gap-3">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={c.authorName || ''}
                          className="h-14 w-14 rounded-full object-cover border border-border/60"
                          loading="lazy"
                        />
                      ) : (
                        <div
                          aria-hidden
                          className="h-14 w-14 rounded-full bg-muted border border-border/60 flex items-center justify-center text-foreground/60 font-semibold"
                        >
                          {(c.authorName || c.brand).charAt(0)}
                        </div>
                      )}
                      <div className="select-text">
                        <p className="font-semibold text-foreground leading-tight">
                          {c.authorName}
                        </p>
                        <p className="text-sm text-foreground/70 leading-tight mt-0.5">
                          {c.authorTitle}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="select-text">
                    <h3 className="font-semibold text-foreground mb-3">Results</h3>
                    <ul className="space-y-2">
                      {c.results?.map((r) => (
                        <li
                          key={r}
                          className="text-[hsl(140,65%,35%)] underline underline-offset-4 decoration-[hsl(140,65%,35%)]/60 text-base md:text-[17px] leading-relaxed"
                        >
                          {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {/* CTA */}
        <div className="mt-12 md:mt-16 text-center">
          <Button
            size="lg"
            onClick={() => navigate('/customer-service')}
            className="bg-[hsl(140,65%,40%)] hover:bg-[hsl(140,65%,35%)] text-white font-semibold px-8"
          >
            Schedule a FREE Strategy Meeting &gt;&gt;
          </Button>
        </div>
      </section>
    </div>
  );
}
