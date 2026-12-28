import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Mail,
  Phone,
  Play,
  X,
  Menu,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { DEFAULT_IMAGES } from '../lib/constants';
import { Announcement, GalleryMedia, Programme } from '../types';
import { WhatsAppWidget } from './WhatsAppWidget';
import { formatDateGH, getYouTubeEmbedUrl } from '../lib/utils';
import { SafeImage, PrimaryButton } from './UI';

export function HomePage() {
  const { settings, firebaseUser, setAuthModalOpen, setRoute } = useApp();
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [galleryItems, setGalleryItems] = useState<GalleryMedia[]>([]);
  const [stats, setStats] = useState({ members: 48, active: 42, programmes: 12, heritageYears: 28 });
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    const loadPublic = async () => {
      try {
        // Public programmes
        const pSnap = await getDocs(
          query(collection(db, 'programmes'), where('isPublic', '==', true), limit(12))
        );
        const pList = pSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Programme, 'id'>) }))
          .sort((a, b) => a.date.localeCompare(b.date));
        setProgrammes(pList);

        // Public announcements
        const aSnap = await getDocs(
          query(collection(db, 'announcements'), where('audience', 'in', ['Public', 'All Choir']), limit(6))
        );
        const aList = aSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
          .sort((a, b) => b.date.localeCompare(a.date));
        setAnnouncements(aList);

        // Public photos
        const phSnap = await getDocs(
          query(collection(db, 'galleryPhotos'), where('type', '==', 'photo'), limit(8))
        );
        const phList = phSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GalleryMedia, 'id'>),
        }));

        const vSnap = await getDocs(
          query(collection(db, 'galleryVideos'), where('type', '==', 'video'), limit(4))
        );
        const vList = vSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GalleryMedia, 'id'>),
        }));

        setGalleryItems([...phList, ...vList]);

        // Public non-PII directory count
        const dirSnap = await getDocs(
          query(collection(db, 'memberDirectory'), where('consentGallery', '==', true), limit(200))
        );
        if (!dirSnap.empty) {
          const allDir = dirSnap.docs.map((d) => d.data());
          const activeCount = allDir.filter((m) => m.status === 'Active').length;
          setStats({
            members: allDir.length,
            active: activeCount,
            programmes: pList.filter((p) => p.status === 'Upcoming').length,
            heritageYears: new Date().getFullYear() - 1998,
          });
        } else if (pList.length > 0) {
          setStats((prev) => ({
            ...prev,
            programmes: pList.filter((p) => p.status === 'Upcoming').length,
          }));
        }
      } catch {
        // Fallback to curated imagery when database is empty or offline
      }
    };
    loadPublic();
  }, []);

  const displayGallery: GalleryMedia[] =
    galleryItems.length > 0
      ? galleryItems
      : [
          {
            id: 'f1',
            type: 'photo',
            title: 'Official Sanctuary Portrait',
            caption: 'AESDAC Choir united in royal navy robes and gold stoles during Divine Worship.',
            url: settings.groupPhotoUrl || DEFAULT_IMAGES.groupPhoto,
            date: '2026-12-19',
            venue: 'Main Sanctuary',
          },
          {
            id: 'f2',
            type: 'photo',
            title: 'Evening Sectional Rehearsal',
            caption: 'Focused vocal preparation and sight-reading practice in the fellowship hall.',
            url: DEFAULT_IMAGES.rehearsal,
            date: '2026-12-15',
            venue: 'Choir Fellowship Hall',
          },
          {
            id: 'f3',
            type: 'photo',
            title: 'Annual Praise & Worship Concert',
            caption: 'Proclaiming hope through sacred choral harmony before a full congregation.',
            url: DEFAULT_IMAGES.concert,
            date: '2026-11-28',
            venue: 'Ashongman Estate Auditorium',
          },
          {
            id: 'f4',
            type: 'photo',
            title: 'Our Heritage Since 1998',
            caption: 'Honouring the founding voices who laid the musical foundation of the church.',
            url: DEFAULT_IMAGES.archive,
            date: '1998-05-10',
            venue: 'Founding Chapel',
          },
        ];

  const heroSlides = useMemo(() => {
    const slides: Array<{ url: string; title: string; objectPosition?: string; zoom?: number }> = [];
    const seen = new Set<string>();
    const mainBanner = settings.bannerUrl || DEFAULT_IMAGES.banner;
    if (mainBanner) {
      slides.push({
        url: mainBanner,
        title: settings.churchName || 'Main Sanctuary',
        objectPosition: settings.bannerPos || '50% 45%',
        zoom: settings.bannerZoom || 1,
      });
      seen.add(mainBanner);
    }
    for (const item of displayGallery) {
      if (item.type === 'photo' && item.url && !seen.has(item.url)) {
        seen.add(item.url);
        slides.push({
          url: item.url,
          title: item.title,
          objectPosition: '50% 35%',
          zoom: 1,
        });
      }
    }
    return slides;
  }, [settings.bannerUrl, settings.bannerPos, settings.bannerZoom, settings.churchName, displayGallery]);

  useEffect(() => {
    setHeroSlideIdx((curr) => (heroSlides.length > 0 ? curr % heroSlides.length : 0));
  }, [heroSlides.length]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((curr) => (curr + 1) % heroSlides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [heroSlides.length]);

  const upcomingProgrammes = programmes.filter((p) => p.status === 'Upcoming').slice(0, 4);
  const recentActivities = programmes.filter((p) => p.status === 'Completed').slice(0, 3);

  const openPortal = () => {
    if (firebaseUser) {
      setRoute('dashboard');
    } else {
      setAuthModalOpen(true);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <a
            href="#top"
            className="flex items-center gap-3 text-xl sm:text-2xl lg:text-[28px] font-serif font-bold tracking-tight text-[#122B56] whitespace-nowrap shrink-0"
          >
            <img
              src={settings.logoUrl || DEFAULT_IMAGES.logo}
              alt={settings.choirName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-contain border border-slate-200 bg-white shrink-0"
            />
            {settings.choirName}
          </a>

          {/* Zone 2: 5 Concise Single-Line Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#welcome" className="hover:text-[#122B56] transition-colors whitespace-nowrap shrink-0">
              About
            </a>
            <a href="#programmes" className="hover:text-[#122B56] transition-colors whitespace-nowrap shrink-0">
              Programmes
            </a>
            <a href="#moments" className="hover:text-[#122B56] transition-colors whitespace-nowrap shrink-0">
              Gallery
            </a>
            <a href="#announcements" className="hover:text-[#122B56] transition-colors whitespace-nowrap shrink-0">
              Updates
            </a>
            <a href="#contact" className="hover:text-[#122B56] transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <PrimaryButton onClick={openPortal}>
              {firebaseUser ? 'Open Portal' : 'Member Login'}
            </PrimaryButton>
            <button
              className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
              onClick={() => setMobileMenu((m) => !m)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenu ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
        {mobileMenu && (
          <div className="md:hidden border-t border-slate-200 bg-white px-6 py-4 flex flex-col gap-3 text-sm font-medium text-slate-700">
            <a href="#welcome" onClick={() => setMobileMenu(false)}>About</a>
            <a href="#programmes" onClick={() => setMobileMenu(false)}>Programmes</a>
            <a href="#moments" onClick={() => setMobileMenu(false)}>Gallery</a>
            <a href="#announcements" onClick={() => setMobileMenu(false)}>Updates</a>
            <a href="#contact" onClick={() => setMobileMenu(false)}>Contact</a>
          </div>
        )}
      </header>

      {/* Hero Section — Animated sanctuary & Moments with AESDAC Choir backdrop */}
      <section id="top" className="relative h-[540px] lg:h-[600px] flex items-end overflow-hidden bg-[#0A1833]">
        {heroSlides.map((slide, idx) => {
          const isActive = idx === heroSlideIdx;
          return (
            <div
              key={`${slide.url.slice(0, 48)}_${idx}`}
              className={`absolute inset-0 transition-opacity duration-[1200ms] ease-in-out ${
                isActive ? 'opacity-100 z-0 hero-slide-active' : 'opacity-0 pointer-events-none z-0'
              }`}
              aria-hidden={!isActive}
            >
              <SafeImage
                src={slide.url}
                alt={slide.title}
                objectPosition={slide.objectPosition || '50% 35%'}
                zoom={slide.zoom || 1}
                className="w-full h-full object-cover brightness-110 contrast-[1.03]"
              />
            </div>
          );
        })}
        <div className="absolute inset-0 z-[1] bg-gradient-to-t from-[#0A1833]/78 via-[#0A1833]/28 to-[#0A1833]/10" />
        <div className="relative z-10 max-w-7xl mx-auto px-6 w-full pb-12 lg:pb-16 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl [text-shadow:0_2px_14px_rgba(10,24,51,0.75)]">
            <div className="text-lg sm:text-2xl lg:text-3xl font-serif font-bold tracking-[0.05em] text-[#FDE68A] uppercase leading-snug mb-3">
              {settings.churchName}
              <span className="block sm:inline sm:ml-2 text-xs sm:text-sm lg:text-base font-sans font-semibold tracking-[0.18em] text-[#EBDCB8]">
                · Accra, Ghana
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-medium text-white leading-[1.12] tracking-tight mb-4">
              {settings.tagline}
            </h1>
            <p className="text-base sm:text-lg text-white/95 max-w-2xl leading-relaxed mb-7">
              Unified in Christian worship, spiritual discipline, and choral excellence — serving the sanctuary and community every Sabbath.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                onClick={openPortal}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#B4842E] hover:bg-[#C89B46] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {firebaseUser ? 'Go to Dashboard' : 'Member & Leader Login'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#moments"
                className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 hover:bg-white/20 text-white border border-white/30 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 backdrop-blur-sm"
              >
                Explore Moments
              </a>
            </div>
          </div>

          {heroSlides.length > 1 && (
            <div className="flex flex-col lg:items-end gap-2 shrink-0 [text-shadow:0_1px_8px_rgba(10,24,51,0.7)]">
              <div className="text-xs font-serif italic text-[#EBDCB8] max-w-xs lg:text-right truncate">
                {heroSlides[heroSlideIdx]?.title}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHeroSlideIdx((curr) => (curr - 1 + heroSlides.length) % heroSlides.length)}
                  className="p-1.5 rounded-full bg-white/15 hover:bg-white/30 text-white border border-white/25 backdrop-blur-sm cursor-pointer transition-colors"
                  aria-label="Previous moment"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  {heroSlides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setHeroSlideIdx(idx)}
                      aria-label={`View slide ${idx + 1}`}
                      className={`h-2 rounded-full cursor-pointer transition-all ${
                        idx === heroSlideIdx ? 'w-6 bg-[#FDE68A]' : 'w-2 bg-white/50 hover:bg-white/80'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setHeroSlideIdx((curr) => (curr + 1) % heroSlides.length)}
                  className="p-1.5 rounded-full bg-white/15 hover:bg-white/30 text-white border border-white/25 backdrop-blur-sm cursor-pointer transition-colors"
                  aria-label="Next moment"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Choir Greeting & Response Banner (below the hero photo so the picture stays clear) */}
      {(() => {
        const greetingLines = [
          {
            call: settings.greetingCall1 ?? 'Sing:',
            response: settings.greetingResponse1 ?? 'I Will Go!',
            callColor: 'text-[#93C5FD]',
            respColor: 'text-[#FDE68A]',
          },
          {
            call: settings.greetingCall2 ?? 'Sing:',
            response: settings.greetingResponse2 ?? 'Chosen For Mission!',
            callColor: 'text-[#6EE7B7]',
            respColor: 'text-white',
          },
          {
            call: settings.greetingCall3 ?? 'Sing:',
            response: settings.greetingResponse3 ?? 'To Win Souls For Christ!',
            callColor: 'text-[#FDBA74]',
            respColor: 'text-[#FDE047]',
          },
        ].filter((line) => line.call.trim() || line.response.trim());

        if (greetingLines.length === 0) return null;

        return (
          <section className="bg-gradient-to-r from-[#0E244B] via-[#12326B] to-[#1D4ED8] border-y-2 border-[#D4A13B]/60">
            <div className="max-w-7xl mx-auto px-6 py-7 lg:py-8">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-0 md:divide-x md:divide-white/20 items-center text-center">
                {greetingLines.map((line, idx) => (
                  <div key={idx} className="md:px-6 flex flex-col items-center justify-center gap-1">
                    {line.call.trim() && (
                      <span className={`font-sans text-xs sm:text-sm font-bold tracking-[0.18em] uppercase ${line.callColor}`}>
                        {line.call}
                      </span>
                    )}
                    {line.response.trim() && (
                      <span className={`font-serif italic font-bold text-2xl sm:text-3xl lg:text-[2.15rem] leading-tight ${line.respColor}`}>
                        {line.response}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        );
      })()}

      {/* Operational Utility & Choir Statistics Strip */}
      <section className="bg-[#FBF9F5] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <div className="text-3xl font-mono font-semibold text-[#122B56] tabular-nums">
              {stats.members}
            </div>
            <div className="text-xs text-slate-600 mt-1">Registered Choir Members</div>
          </div>
          <div>
            <div className="text-3xl font-mono font-semibold text-[#122B56] tabular-nums">
              {stats.active}
            </div>
            <div className="text-xs text-slate-600 mt-1">Active Singing Voices (SATB)</div>
          </div>
          <div>
            <div className="text-3xl font-mono font-semibold text-[#122B56] tabular-nums">
              {stats.programmes}
            </div>
            <div className="text-xs text-slate-600 mt-1">Upcoming Ministrations</div>
          </div>
          <div>
            <div className="text-3xl font-mono font-semibold text-[#B4842E] tabular-nums">
              {stats.heritageYears}+
            </div>
            <div className="text-xs text-slate-600 mt-1">Years of Sacred Song (Est. 1998)</div>
          </div>
        </div>
      </section>

      {/* Welcome Message & Official Choir Group Photograph */}
      <section id="welcome" className="max-w-7xl mx-auto px-6 py-20">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <div className="text-xs font-medium tracking-[0.14em] text-[#B4842E] uppercase mb-3">
              About Our Ministry
            </div>
            <h2 className="text-3xl lg:text-4xl font-serif font-semibold text-slate-900 leading-tight mb-5">
              {settings.welcomeTitle}
            </h2>
            <p className="text-base text-slate-600 leading-[1.75] mb-6">
              {settings.welcomeMessage}
            </p>
            <div className="border-t border-slate-200 pt-5 space-y-2.5 text-sm text-slate-700">
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#122B56] shrink-0 mt-0.5" />
                <span>{settings.rehearsalSchedule}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#122B56] shrink-0 mt-0.5" />
                <span>{settings.location}</span>
              </div>
            </div>
          </div>
          <div className="lg:col-span-7">
            <div className="relative h-full min-h-[320px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <SafeImage
                src={settings.groupPhotoUrl || DEFAULT_IMAGES.groupPhoto}
                alt="AESDAC Choir Group Photograph"
                objectPosition={settings.groupPhotoPos || '50% 35%'}
                zoom={settings.groupPhotoZoom || 1}
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-xs font-serif italic text-slate-500 mt-2.5">
              Ashongman Estate Seventh-day Adventist Church Choir — Main Sanctuary Portrait, Accra.
            </p>
          </div>
        </div>
      </section>

      {/* Upcoming Programmes & Latest Announcements */}
      <section id="programmes" className="bg-[#F8FAFC] border-y border-slate-200 py-20">
        <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7">
            <div className="flex items-end justify-between border-b border-slate-200 pb-4 mb-6">
              <div>
                <div className="text-xs font-medium tracking-[0.14em] text-[#B4842E] uppercase mb-1">
                  Worship Calendar
                </div>
                <h2 className="text-3xl font-serif font-semibold text-slate-900">
                  Upcoming Programmes
                </h2>
              </div>
              <button
                onClick={openPortal}
                className="text-xs font-medium text-[#122B56] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Full Calendar →
              </button>
            </div>

            {upcomingProgrammes.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-600">
                Regular Sabbath Divine Worship ministrations hold every Saturday at 9:30 AM inside the Main Sanctuary. Sign in to view the full seasonal rehearsal and event calendar.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border-b border-slate-200 bg-white rounded-xl border px-6">
                {upcomingProgrammes.map((p) => (
                  <div key={p.id} className="py-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs text-slate-500">
                        {p.category} · {formatDateGH(p.date)}
                        {p.startTime ? ` · ${p.startTime}` : ''}
                      </div>
                      <h3 className="text-lg font-semibold text-slate-900">{p.title}</h3>
                      <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
                        {p.description || p.venue}
                      </p>
                      <div className="text-xs text-slate-500 pt-1">
                        Venue: {p.venue}
                        {p.dressCode ? ` · Attire: ${p.dressCode}` : ''}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {recentActivities.length > 0 && (
              <div className="mt-10">
                <h3 className="text-xl font-serif font-semibold text-slate-900 mb-3">
                  Recent Choir Activities
                </h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {recentActivities.map((r) => (
                    <div key={r.id} className="bg-white border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">
                        {formatDateGH(r.date)} · {r.category}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-1">{r.title}</div>
                      <div className="text-xs text-slate-600 mt-1">{r.venue}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div id="announcements" className="lg:col-span-5">
            <div className="border-b border-slate-200 pb-4 mb-6">
              <div className="text-xs font-medium tracking-[0.14em] text-[#B4842E] uppercase mb-1">
                Notice Board
              </div>
              <h2 className="text-3xl font-serif font-semibold text-slate-900">
                Latest Announcements
              </h2>
            </div>

            {announcements.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600 space-y-3">
                <div className="text-xs text-slate-500">Weekly Rehearsals · Choir Notice</div>
                <p>
                  Rehearsals meet every Thursday from 7:00 PM to 9:00 PM at the Ashongman Estate SDA Choir Fellowship Hall.
                </p>
                <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                  Authorized administrators can publish live announcements inside the Member Portal.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {announcements.map((a) => (
                  <article key={a.id} className="bg-white border border-slate-200 rounded-xl p-5">
                    <div className="text-xs text-slate-500 mb-1.5">
                      {a.category} · {formatDateGH(a.date)}
                      {a.isPinned ? ' · Pinned' : ''}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 mb-1.5">{a.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{a.body}</p>
                    {a.authorName && (
                      <div className="text-xs text-slate-400 mt-3">Posted by {a.authorName}</div>
                    )}
                  </article>
                ))}
              </div>
            )}

            {/* Official Giving / MoMo Transparency Card */}
            <div className="mt-6 bg-[#122B56] text-white rounded-xl p-6">
              <div className="text-xl font-serif font-semibold text-white mb-1">
                Support the Choir
              </div>
              <div className="text-xs tracking-[0.12em] text-[#EBDCB8] uppercase mb-2">
                Official Choir Mobile Money
              </div>
              <div className="text-2xl font-mono font-semibold tabular-nums tracking-wide">
                {settings.momoNumber}
              </div>
              <div className="text-sm text-slate-200 mt-1">
                {settings.momoNetwork} · {settings.momoAccountName}
              </div>
              <p className="text-xs text-slate-300 mt-3 leading-relaxed">
                Always confirm the registered account name reads <span className="text-white font-medium">{settings.momoAccountName}</span> before completing any transfer.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Gallery Showcase: MOMENTS WITH AESDAC CHOIR */}
      <section id="moments" className="max-w-7xl mx-auto px-6 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5 mb-10">
          <div>
            <div className="text-xs font-medium tracking-[0.14em] text-[#B4842E] uppercase mb-1.5">
              Choir Life & Ministry
            </div>
            <h2 className="text-3xl lg:text-4xl font-serif font-semibold text-slate-900">
              MOMENTS WITH AESDAC CHOIR
            </h2>
          </div>
          <p className="text-sm text-slate-600 max-w-md">
            Photographs and recordings from Sabbath worship services, concerts, rehearsals, and historic milestones.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {displayGallery.slice(0, 8).map((item, idx) => (
            <button
              key={item.id}
              onClick={() => setLightboxIdx(idx)}
              className="group text-left focus:outline-none cursor-pointer"
            >
              <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                {item.type === 'video' ? (
                  <div className="w-full h-full bg-[#0A1833] flex flex-col items-center justify-center text-white">
                    <Play className="w-9 h-9 text-[#EBDCB8] mb-2" />
                    <span className="text-xs tracking-wide">Watch Recording</span>
                  </div>
                ) : (
                  <SafeImage
                    src={item.url}
                    alt={item.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                )}
              </div>
              <div className="mt-2.5 text-xs text-slate-500">
                {formatDateGH(item.date)}
                {item.venue ? ` · ${item.venue}` : ''}
              </div>
              <div className="text-sm font-semibold text-slate-900 group-hover:text-[#122B56] transition-colors mt-0.5 truncate">
                {item.title}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Contact & Institutional Footer */}
      <footer id="contact" className="bg-[#0A1833] text-slate-300">
        <div className="max-w-7xl mx-auto px-6 py-16 grid md:grid-cols-12 gap-10 border-b border-white/10">
          <div className="md:col-span-5">
            <div className="flex items-center gap-3 mb-4">
              <img
                src={settings.logoUrl || DEFAULT_IMAGES.logo}
                alt={settings.choirName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-contain bg-white p-0.5"
              />
              <div>
                <div className="text-xl font-serif font-semibold text-white">{settings.choirName}</div>
                <div className="text-xs text-[#EBDCB8]">{settings.churchName}</div>
              </div>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed max-w-md">
              A dedicated Seventh-day Adventist church choir proclaiming the Gospel through sacred choral worship, fellowship, and musical excellence in Ghana.
            </p>
          </div>
          <div className="md:col-span-4 space-y-2.5 text-sm">
            <div className="text-xs font-medium tracking-[0.14em] text-[#EBDCB8] uppercase mb-3">
              Contact Information
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#EBDCB8] shrink-0 mt-0.5" />
              <span>{settings.location}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-[#EBDCB8] shrink-0" />
              <span className="font-mono">{settings.contactPhone}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-[#EBDCB8] shrink-0" />
              <span>{settings.contactEmail}</span>
            </div>
          </div>
          <div className="md:col-span-3 space-y-2.5 text-sm">
            <div className="text-xs font-medium tracking-[0.14em] text-[#EBDCB8] uppercase mb-3">
              Quick Access
            </div>
            <div className="flex flex-col gap-2">
              <a href="#welcome" className="hover:text-white transition-colors">About the Choir</a>
              <a href="#programmes" className="hover:text-white transition-colors">Upcoming Programmes</a>
              <a href="#moments" className="hover:text-white transition-colors">Moments Gallery</a>
              <button onClick={openPortal} className="text-left hover:text-white transition-colors cursor-pointer">
                Member & Leadership Login
              </button>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <div>© {new Date().getFullYear()} {settings.choirName} · {settings.churchName}</div>
          <div>Time zone: Africa/Accra · Currency: GHS</div>
        </div>
      </footer>

      {/* Lightbox Slideshow Viewer */}
      {lightboxIdx !== null && displayGallery[lightboxIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            onClick={() => setLightboxIdx(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Close viewer"
          >
            <X className="w-5 h-5" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIdx((lightboxIdx - 1 + displayGallery.length) % displayGallery.length);
            }}
            className="absolute left-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Previous item"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <div className="max-w-4xl w-full text-center" onClick={(e) => e.stopPropagation()}>
            {displayGallery[lightboxIdx].type === 'video' ? (
              <div className="aspect-video bg-black rounded-lg overflow-hidden">
                {getYouTubeEmbedUrl(displayGallery[lightboxIdx].url) ? (
                  <iframe
                    src={getYouTubeEmbedUrl(displayGallery[lightboxIdx].url) || ''}
                    title={displayGallery[lightboxIdx].title}
                    className="w-full h-full"
                    allowFullScreen
                  />
                ) : (
                  <video src={displayGallery[lightboxIdx].url} controls className="w-full h-full" />
                )}
              </div>
            ) : (
              <SafeImage
                src={displayGallery[lightboxIdx].url}
                alt={displayGallery[lightboxIdx].title}
                className="max-h-[75vh] mx-auto rounded-lg object-contain"
              />
            )}
            <div className="mt-4 text-white">
              <div className="font-serif text-2xl">{displayGallery[lightboxIdx].title}</div>
              <div className="text-sm text-slate-300 mt-1">
                {displayGallery[lightboxIdx].caption}
              </div>
              <div className="text-xs text-slate-400 mt-1 flex items-center justify-center gap-2">
                <Calendar className="w-3.5 h-3.5" />
                {formatDateGH(displayGallery[lightboxIdx].date)}
              </div>
            </div>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIdx((lightboxIdx + 1) % displayGallery.length);
            }}
            className="absolute right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Next item"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>
      )}

      <WhatsAppWidget />
    </div>
  );
}
