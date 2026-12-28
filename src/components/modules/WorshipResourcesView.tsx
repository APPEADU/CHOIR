import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import {
  BookOpenText,
  ExternalLink,
  Music,
  Search,
  CalendarDays,
  ChevronRight,
  AlertCircle,
  Loader2,
  Library,
  Hash,
  RefreshCw,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { MusicResource } from '../../types';
import { PageHeader, PrimaryButton, SecondaryButton, inputClass, labelClass } from '../UI';

const ADVENTECH_API = 'https://sabbath-school.adventech.io/api/v2/en';
const GC_ABSG_URL = 'https://absg.adventist.org/';
const SSNET_URL = 'https://ssnet.org/';
const SDA_HYMNALS_URL = 'https://sdahymnals.com/Hymnal/';
const HYMNARY_URL = 'https://hymnary.org/hymnal/SDAH1985';

interface QuarterlySummary {
  id: string;
  title: string;
  description?: string;
  human_date?: string;
  start_date?: string;
  end_date?: string;
  cover?: string;
  color_primary?: string;
  color_primary_dark?: string;
  quarterly_group?: {
    name?: string;
    order?: number;
  };
}

interface LessonSummary {
  id: string;
  title: string;
  start_date?: string;
  end_date?: string;
  cover?: string;
  index?: string;
}

interface DaySummary {
  id: string;
  title: string;
  date?: string;
  index?: string;
}

interface DayReadResponse {
  id: string;
  title: string;
  date?: string;
  content?: string;
  bible?: Array<{ name?: string; verses?: Record<string, string> }>;
}

interface SafeBlock {
  type: 'heading' | 'paragraph' | 'quote' | 'list';
  text?: string;
  items?: string[];
}

interface QuickHymn {
  number: number;
  title: string;
  section: string;
}

const HYMNAL_SECTIONS = [
  {
    title: 'Adoration & Praise',
    range: '1 – 69',
    start: 1,
    surface: 'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80',
    bar: 'from-[#1D4ED8] to-[#3B82F6]',
    accent: 'text-blue-700',
  },
  {
    title: 'Worship & Morning/Evening',
    range: '70 – 99',
    start: 70,
    surface: 'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80',
    bar: 'from-[#B4842E] to-[#F59E0B]',
    accent: 'text-amber-700',
  },
  {
    title: 'God the Father & Creation',
    range: '100 – 117',
    start: 100,
    surface: 'from-[#ECFDF5] via-[#F5FDF9] to-white border-emerald-200/80',
    bar: 'from-[#059669] to-[#10B981]',
    accent: 'text-emerald-700',
  },
  {
    title: 'Jesus Christ & Redemption',
    range: '118 – 256',
    start: 118,
    surface: 'from-[#F5F3FF] via-[#FAF9FF] to-white border-violet-200/80',
    bar: 'from-[#6D28D9] to-[#8B5CF6]',
    accent: 'text-violet-700',
  },
  {
    title: 'Holy Spirit & Scriptures',
    range: '257 – 278',
    start: 257,
    surface: 'from-[#F0FDFA] via-[#F7FEFC] to-white border-teal-200/80',
    bar: 'from-[#0F766E] to-[#14B8A6]',
    accent: 'text-teal-700',
  },
  {
    title: 'The Sabbath & Church',
    range: '380 – 415',
    start: 380,
    surface: 'from-[#FFF1F2] via-[#FFF8F9] to-white border-rose-200/80',
    bar: 'from-[#BE123C] to-[#FB7185]',
    accent: 'text-rose-700',
  },
  {
    title: 'Second Coming & Heaven',
    range: '200 – 221 / 422 – 437',
    start: 200,
    surface: 'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80',
    bar: 'from-[#1D4ED8] to-[#3B82F6]',
    accent: 'text-blue-700',
  },
  {
    title: 'Christian Life & Trust',
    range: '495 – 560',
    start: 495,
    surface: 'from-[#ECFDF5] via-[#F5FDF9] to-white border-emerald-200/80',
    bar: 'from-[#059669] to-[#10B981]',
    accent: 'text-emerald-700',
  },
  {
    title: 'Responsive Readings',
    range: '696 – 896 (Index)',
    start: 696,
    surface: 'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80',
    bar: 'from-[#B4842E] to-[#F59E0B]',
    accent: 'text-amber-700',
  },
];

const QUICK_HYMNS: QuickHymn[] = [
  { number: 1, title: 'Praise to the Lord', section: 'Adoration & Praise' },
  { number: 12, title: 'Joyful, Joyful, We Adore Thee', section: 'Adoration & Praise' },
  { number: 21, title: 'Immortal, Invisible, God Only Wise', section: 'Adoration & Praise' },
  { number: 73, title: 'Holy, Holy, Holy', section: 'Worship' },
  { number: 83, title: 'O Worship the King', section: 'Worship' },
  { number: 86, title: 'How Great Thou Art', section: 'God the Father' },
  { number: 92, title: 'This Is My Father’s World', section: 'God the Father' },
  { number: 100, title: 'Great Is Thy Faithfulness', section: 'God the Father' },
  { number: 108, title: 'Amazing Grace', section: 'Grace & Redemption' },
  { number: 155, title: 'When I Survey the Wondrous Cross', section: 'Jesus Christ' },
  { number: 181, title: 'Does Jesus Care?', section: 'Jesus Christ' },
  { number: 200, title: 'The Lord Is Coming', section: 'Second Coming' },
  { number: 214, title: 'We Have This Hope', section: 'Second Coming' },
  { number: 249, title: 'Praise Him! Praise Him!', section: 'Jesus Christ' },
  { number: 272, title: 'Give Me the Bible', section: 'Holy Scriptures' },
  { number: 300, title: 'Rock of Ages', section: 'Salvation' },
  { number: 330, title: 'Take My Life and Let It Be', section: 'Consecration' },
  { number: 334, title: 'Come, Thou Fount of Every Blessing', section: 'Consecration' },
  { number: 348, title: 'The Church Has One Foundation', section: 'The Church' },
  { number: 382, title: 'O Day of Rest and Gladness', section: 'The Sabbath' },
  { number: 387, title: 'Come, O Sabbath Day', section: 'The Sabbath' },
  { number: 392, title: 'Dear Lord, We Come at Set of Sun', section: 'The Sabbath' },
  { number: 422, title: 'Marching to Zion', section: 'Heaven' },
  { number: 462, title: 'Blessed Assurance, Jesus Is Mine', section: 'Faith & Assurance' },
  { number: 500, title: 'Take Time to Be Holy', section: 'Christian Life' },
  { number: 524, title: 'Tis So Sweet to Trust in Jesus', section: 'Faith & Trust' },
  { number: 528, title: 'A Shelter in the Time of Storm', section: 'Faith & Trust' },
  { number: 530, title: 'It Is Well With My Soul', section: 'Peace & Comfort' },
  { number: 590, title: 'Trust and Obey', section: 'Obedience' },
  { number: 608, title: 'Faith Is the Victory', section: 'Christian Warfare' },
  { number: 620, title: 'On Jordan’s Stormy Banks', section: 'Eternal Life' },
  { number: 625, title: 'Higher Ground', section: 'Pilgrimage' },
];

function parseAdventechDate(raw?: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const slash = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (slash) {
    return new Date(Number(slash[3]), Number(slash[2]) - 1, Number(slash[1]));
  }
  const dash = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dash) {
    return new Date(Number(dash[1]), Number(dash[2]) - 1, Number(dash[3]));
  }
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function isDateWithin(target: Date, startRaw?: string, endRaw?: string): boolean {
  const s = parseAdventechDate(startRaw);
  const e = parseAdventechDate(endRaw);
  if (!s || !e) return false;
  const t = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const st = new Date(s.getFullYear(), s.getMonth(), s.getDate()).getTime();
  const en = new Date(e.getFullYear(), e.getMonth(), e.getDate()).getTime();
  return t >= st && t <= en;
}

function isSameDay(target: Date, raw?: string): boolean {
  const d = parseAdventechDate(raw);
  if (!d) return false;
  return (
    d.getFullYear() === target.getFullYear() &&
    d.getMonth() === target.getMonth() &&
    d.getDate() === target.getDate()
  );
}

/**
 * Safely converts Adventech HTML lesson content into plain structured React blocks
 * without using dangerouslySetInnerHTML.
 */
function parseSafeContentBlocks(html?: string): SafeBlock[] {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, iframe, object, embed').forEach((el) => el.remove());

  const blocks: SafeBlock[] = [];
  const visit = (node: Element) => {
    const tag = node.tagName.toLowerCase();
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const text = node.textContent?.trim();
      if (text) blocks.push({ type: 'heading', text });
      return;
    }
    if (tag === 'blockquote') {
      const text = node.textContent?.replace(/\s+/g, ' ').trim();
      if (text) blocks.push({ type: 'quote', text });
      return;
    }
    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.querySelectorAll(':scope > li'))
        .map((li) => li.textContent?.replace(/\s+/g, ' ').trim() || '')
        .filter(Boolean);
      if (items.length) blocks.push({ type: 'list', items });
      return;
    }
    if (tag === 'p') {
      const text = node.textContent?.replace(/\s+/g, ' ').trim();
      if (text) blocks.push({ type: 'paragraph', text });
      return;
    }
    Array.from(node.children).forEach(visit);
  };

  Array.from(doc.body.children).forEach(visit);
  if (blocks.length === 0) {
    const rawText = doc.body.textContent?.replace(/\s+/g, ' ').trim();
    if (rawText) blocks.push({ type: 'paragraph', text: rawText });
  }
  return blocks;
}

function getHymnUrl(num: number): string {
  if (num >= 696) {
    return `https://sdahymnals.com/Hymnal/`;
  }
  return `https://sdahymnals.com/Hymnal/${num}/`;
}

function getHymnaryUrl(num: number): string {
  return `https://hymnary.org/hymn/SDAH1985/${num}`;
}

export function WorshipResourcesView() {
  const { setRoute } = useApp();
  const [tab, setTab] = useState<'sabbath' | 'hymnal'>('sabbath');

  // Sabbath School state
  const [quarterlies, setQuarterlies] = useState<QuarterlySummary[]>([]);
  const [selectedQuarterlyId, setSelectedQuarterlyId] = useState('');
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [selectedLessonId, setSelectedLessonId] = useState('');
  const [days, setDays] = useState<DaySummary[]>([]);
  const [selectedDayId, setSelectedDayId] = useState('');
  const [dayContent, setDayContent] = useState<DayReadResponse | null>(null);
  const [loadingQuarterlies, setLoadingQuarterlies] = useState(true);
  const [loadingLessons, setLoadingLessons] = useState(false);
  const [loadingDay, setLoadingDay] = useState(false);
  const [ssError, setSsError] = useState('');

  // Hymnal state
  const [hymnNumber, setHymnNumber] = useState('214');
  const [hymnSearch, setHymnSearch] = useState('');
  const [librarySongs, setLibrarySongs] = useState<MusicResource[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);

  const loadQuarterlies = async () => {
    setLoadingQuarterlies(true);
    setSsError('');
    try {
      const res = await fetch(`${ADVENTECH_API}/quarterlies/index.json`);
      if (!res.ok) throw new Error('Unable to reach Sabbath School lesson feed.');
      const data = (await res.json()) as QuarterlySummary[];
      const now = new Date();

      // Prioritize Adult Bible Study Guides & Easy Reading editions
      const adultFiltered = data.filter((q) => {
        const grp = (q.quarterly_group?.name || '').toLowerCase();
        const title = (q.title || '').toLowerCase();
        return (
          grp.includes('adult') ||
          title.includes('adult') ||
          q.id.match(/^\d{4}-\d{2}(-er|-cq)?$/) !== null
        );
      });
      const list = (adultFiltered.length > 0 ? adultFiltered : data).slice(0, 16);
      setQuarterlies(list);

      const standardCurrent =
        list.find((q) => q.id.match(/^\d{4}-\d{2}$/) && isDateWithin(now, q.start_date, q.end_date)) ||
        list.find((q) => isDateWithin(now, q.start_date, q.end_date)) ||
        list[0];

      if (standardCurrent) {
        setSelectedQuarterlyId(standardCurrent.id);
      }
    } catch {
      setSsError('Could not load the live Sabbath School Study Guide right now. Use the official links below to read directly.');
    } finally {
      setLoadingQuarterlies(false);
    }
  };

  useEffect(() => {
    loadQuarterlies();
  }, []);

  // Load lessons when quarterly changes
  useEffect(() => {
    if (!selectedQuarterlyId) return;
    let active = true;
    const fetchLessons = async () => {
      setLoadingLessons(true);
      setSsError('');
      setDayContent(null);
      try {
        const res = await fetch(`${ADVENTECH_API}/quarterlies/${selectedQuarterlyId}/index.json`);
        if (!res.ok) throw new Error('Unable to load quarterly lessons.');
        const data = (await res.json()) as { lessons?: LessonSummary[] };
        if (!active) return;
        const list = data.lessons || [];
        setLessons(list);

        const now = new Date();
        const currentLesson =
          list.find((l) => isDateWithin(now, l.start_date, l.end_date)) || list[0];
        setSelectedLessonId(currentLesson?.id || '');
      } catch {
        if (active) setSsError('Could not load lessons for this quarterly.');
      } finally {
        if (active) setLoadingLessons(false);
      }
    };
    fetchLessons();
    return () => {
      active = false;
    };
  }, [selectedQuarterlyId]);

  // Load days when lesson changes
  useEffect(() => {
    if (!selectedQuarterlyId || !selectedLessonId) return;
    let active = true;
    const fetchLessonDays = async () => {
      setLoadingDay(true);
      setSsError('');
      try {
        const res = await fetch(
          `${ADVENTECH_API}/quarterlies/${selectedQuarterlyId}/lessons/${selectedLessonId}/index.json`
        );
        if (!res.ok) throw new Error('Unable to load daily readings.');
        const data = (await res.json()) as { days?: DaySummary[] };
        if (!active) return;
        const list = data.days || [];
        setDays(list);

        const now = new Date();
        const todayDay = list.find((d) => isSameDay(now, d.date)) || list[0];
        setSelectedDayId(todayDay?.id || '');
      } catch {
        if (active) setSsError('Could not load daily readings for this lesson.');
      } finally {
        if (active) setLoadingDay(false);
      }
    };
    fetchLessonDays();
    return () => {
      active = false;
    };
  }, [selectedQuarterlyId, selectedLessonId]);

  // Load specific day's content
  useEffect(() => {
    if (!selectedQuarterlyId || !selectedLessonId || !selectedDayId) return;
    let active = true;
    const fetchDayRead = async () => {
      setLoadingDay(true);
      try {
        const res = await fetch(
          `${ADVENTECH_API}/quarterlies/${selectedQuarterlyId}/lessons/${selectedLessonId}/days/${selectedDayId}/read/index.json`
        );
        if (!res.ok) throw new Error('Unable to load reading.');
        const data = (await res.json()) as DayReadResponse;
        if (!active) return;
        setDayContent(data);
      } catch {
        if (active) setDayContent(null);
      } finally {
        if (active) setLoadingDay(false);
      }
    };
    fetchDayRead();
    return () => {
      active = false;
    };
  }, [selectedQuarterlyId, selectedLessonId, selectedDayId]);

  // Load choir's own uploaded music library when switching to Hymnal tab
  useEffect(() => {
    if (tab !== 'hymnal' || librarySongs.length > 0) return;
    let active = true;
    const fetchLibrary = async () => {
      setLibraryLoading(true);
      try {
        const snap = await getDocs(query(collection(db, 'musicResources'), limit(150)));
        if (!active) return;
        setLibrarySongs(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<MusicResource, 'id'>) }))
            .sort((a, b) => a.title.localeCompare(b.title))
        );
      } catch {
        // Silent fallback when collection is empty or restricted
      } finally {
        if (active) setLibraryLoading(false);
      }
    };
    fetchLibrary();
    return () => {
      active = false;
    };
  }, [tab, librarySongs.length]);

  const activeQuarterly = quarterlies.find((q) => q.id === selectedQuarterlyId);
  const safeBlocks = useMemo(() => parseSafeContentBlocks(dayContent?.content), [dayContent?.content]);

  const parsedHymnNum = Math.min(896, Math.max(1, Number.parseInt(hymnNumber || '1', 10) || 1));

  const filteredQuickHymns = useMemo(() => {
    const q = hymnSearch.trim().toLowerCase();
    if (!q) return QUICK_HYMNS;
    return QUICK_HYMNS.filter(
      (h) =>
        String(h.number).includes(q) ||
        h.title.toLowerCase().includes(q) ||
        h.section.toLowerCase().includes(q)
    );
  }, [hymnSearch]);

  const matchingChoirSongs = useMemo(() => {
    const q = hymnSearch.trim().toLowerCase();
    if (!q) return librarySongs.slice(0, 6);
    return librarySongs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.composer || '').toLowerCase().includes(q) ||
        (s.category || '').toLowerCase().includes(q)
    );
  }, [librarySongs, hymnSearch]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sabbath School & SDA Hymnal"
        subtitle="Read the General Conference Adult Sabbath School Study Guide daily and look up hymns from the 1985 Seventh-day Adventist Hymnal."
        actions={
          <>
            <a
              href={GC_ABSG_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/15 border border-white/30 text-white hover:bg-white/25 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Official GC Study Guide
            </a>
            <a
              href={SDA_HYMNALS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg btn-primary-action"
            >
              <Music className="w-3.5 h-3.5" /> Online SDA Hymnal
            </a>
          </>
        }
      />

      {/* Vibrant Tab Switcher */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-gradient-to-r from-[#E6EEFC] to-[#FBF3E0] border border-blue-200/70 rounded-xl shadow-sm">
        <button
          onClick={() => setTab('sabbath')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
            tab === 'sabbath'
              ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <BookOpenText className="w-3.5 h-3.5" />
          Adult Sabbath School Study Guide
        </button>
        <button
          onClick={() => setTab('hymnal')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
            tab === 'hymnal'
              ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <Music className="w-3.5 h-3.5" />
          SDA Hymnal (1985)
        </button>
      </div>

      {tab === 'sabbath' ? (
        <div className="space-y-6">
          {/* Quarterly Selector Banner */}
          <div className="bg-gradient-to-r from-[#EFF6FF] via-white to-[#FFFBEB] border border-blue-200/80 rounded-2xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center gap-5">
            {activeQuarterly?.cover && (
              <img
                src={activeQuarterly.cover}
                alt={activeQuarterly.title}
                referrerPolicy="no-referrer"
                className="w-24 h-32 rounded-xl object-cover shadow-md border border-blue-200/60 shrink-0"
              />
            )}
            <div className="flex-1 min-w-0 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                General Conference · Adult Bible Study Guide
              </div>
              <h2 className="text-2xl font-serif font-semibold text-[#12326B]">
                {activeQuarterly?.title || 'Adult Sabbath School Study Guide'}
              </h2>
              {activeQuarterly?.human_date && (
                <div className="text-xs font-medium text-blue-700 flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5" />
                  {activeQuarterly.human_date}
                </div>
              )}
              {activeQuarterly?.description && (
                <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
                  {activeQuarterly.description}
                </p>
              )}
            </div>
            <div className="w-full lg:w-72 shrink-0 space-y-2">
              <label className={labelClass}>Choose Quarterly / Edition</label>
              <select
                value={selectedQuarterlyId}
                onChange={(e) => setSelectedQuarterlyId(e.target.value)}
                disabled={loadingQuarterlies || quarterlies.length === 0}
                className={inputClass}
              >
                {quarterlies.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.title} ({q.human_date || q.id})
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={loadQuarterlies}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Refresh
                </button>
                <span className="text-slate-300">·</span>
                <a
                  href={SSNET_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  ssnet.org <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          {ssError && (
            <div className="rounded-xl border border-amber-200 bg-gradient-to-r from-[#FFFBEB] to-white p-4 text-sm text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{ssError}</span>
              </div>
              <a
                href={GC_ABSG_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 shrink-0"
              >
                Open absg.adventist.org <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {loadingQuarterlies || loadingLessons ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-600 bg-white border border-blue-200/80 rounded-2xl">
              <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
              Loading Sabbath School lessons...
            </div>
          ) : (
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              {/* Weekly Lessons Column */}
              <div className="lg:col-span-4 bg-gradient-to-b from-[#F4F8FF] to-white border border-blue-200/80 rounded-2xl p-4 shadow-sm space-y-2">
                <div className="px-2 pb-2 border-b border-blue-100 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#12326B]">Weekly Lessons</h3>
                  <span className="text-xs font-mono text-blue-700">{lessons.length} weeks</span>
                </div>
                <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
                  {lessons.map((lesson, idx) => {
                    const isActive = lesson.id === selectedLessonId;
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => setSelectedLessonId(lesson.id)}
                        className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-center gap-3 ${
                          isActive
                            ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white border-transparent shadow-sm'
                            : 'bg-white border-blue-100 text-slate-800 hover:bg-blue-50/70'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                            isActive ? 'bg-white/20 text-[#FDE68A]' : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">{lesson.title}</div>
                          {lesson.start_date && lesson.end_date && (
                            <div
                              className={`text-[11px] mt-0.5 font-mono ${
                                isActive ? 'text-blue-100' : 'text-slate-500'
                              }`}
                            >
                              {lesson.start_date} – {lesson.end_date}
                            </div>
                          )}
                        </div>
                        <ChevronRight className="w-4 h-4 shrink-0 opacity-70" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Daily Lesson Reader Column */}
              <div className="lg:col-span-8 space-y-4">
                {/* Day Pills */}
                <div className="flex flex-wrap gap-2">
                  {days.map((day, idx) => {
                    const active = day.id === selectedDayId;
                    const dayColors = [
                      'from-[#1D4ED8] to-[#3B82F6]',
                      'from-[#059669] to-[#10B981]',
                      'from-[#B4842E] to-[#F59E0B]',
                      'from-[#6D28D9] to-[#8B5CF6]',
                      'from-[#0F766E] to-[#14B8A6]',
                      'from-[#BE123C] to-[#FB7185]',
                      'from-[#12326B] to-[#2563EB]',
                    ];
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => setSelectedDayId(day.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                          active
                            ? `bg-gradient-to-r ${dayColors[idx % dayColors.length]} text-white border-transparent shadow-sm`
                            : 'bg-white border-blue-200/80 text-slate-700 hover:bg-blue-50'
                        }`}
                      >
                        {day.date ? `${day.date} · ` : ''}
                        {day.title.length > 18 ? `${day.title.slice(0, 18)}…` : day.title}
                      </button>
                    );
                  })}
                </div>

                {/* Reading Surface */}
                <div className="bg-gradient-to-br from-[#FFFDF7] via-white to-[#F4F8FF] border border-amber-200/80 rounded-2xl overflow-hidden shadow-sm">
                  <div className="h-1.5 bg-gradient-to-r from-[#12326B] via-[#D97706] to-[#059669]" />
                  <div className="p-6 sm:p-8 space-y-5">
                    {loadingDay ? (
                      <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-600">
                        <Loader2 className="w-4 h-4 animate-spin text-amber-700" />
                        Loading daily reading...
                      </div>
                    ) : dayContent ? (
                      <>
                        <div className="border-b border-amber-200/70 pb-4">
                          <div className="text-xs font-mono font-semibold text-amber-700 mb-1">
                            {dayContent.date || 'Daily Study'}
                          </div>
                          <h3 className="text-2xl sm:text-3xl font-serif font-semibold text-[#12326B]">
                            {dayContent.title}
                          </h3>
                        </div>

                        <div className="space-y-4 text-slate-800 leading-[1.85] font-serif text-base">
                          {safeBlocks.map((block, idx) => {
                            if (block.type === 'heading') {
                              return (
                                <h4 key={idx} className="text-lg font-semibold text-[#12326B] pt-2">
                                  {block.text}
                                </h4>
                              );
                            }
                            if (block.type === 'quote') {
                              return (
                                <blockquote
                                  key={idx}
                                  className="rounded-xl bg-gradient-to-r from-[#FFFBEB] to-[#EFF6FF] border border-amber-200/80 p-4 text-sm italic text-slate-800"
                                >
                                  {block.text}
                                </blockquote>
                              );
                            }
                            if (block.type === 'list' && block.items) {
                              return (
                                <ul key={idx} className="list-disc list-inside space-y-1.5 text-sm font-sans text-slate-700 pl-1">
                                  {block.items.map((item, i) => (
                                    <li key={i}>{item}</li>
                                  ))}
                                </ul>
                              );
                            }
                            return <p key={idx}>{block.text}</p>;
                          })}
                        </div>

                        <div className="pt-4 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                          <span>
                            Lesson content sourced from the General Conference Adult Bible Study Guide via the open Adventech feed.
                          </span>
                          <a
                            href={GC_ABSG_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                          >
                            Read on absg.adventist.org <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </>
                    ) : (
                      <div className="py-10 text-center space-y-3 text-sm text-slate-600">
                        <p>Select a lesson and day above, or read directly on the General Conference portal.</p>
                        <a
                          href={GC_ABSG_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#12326B] text-white hover:bg-[#1D4ED8]"
                        >
                          Open absg.adventist.org <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ---------------- SDA HYMNAL TAB ---------------- */
        <div className="space-y-6">
          {/* Quick Hymn Number Lookup */}
          <div className="bg-gradient-to-br from-[#0E244B] via-[#153977] to-[#1D4ED8] text-white rounded-2xl p-6 shadow-md border border-blue-400/30">
            <div className="grid lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7 space-y-2">
                <div className="text-xs uppercase tracking-[0.14em] text-[#FDE68A] font-semibold">
                  Seventh-day Adventist Hymnal (1985)
                </div>
                <h2 className="text-2xl sm:text-3xl font-serif font-semibold">
                  Quick Hymn Number Lookup
                </h2>
                <p className="text-sm text-blue-100 leading-relaxed max-w-2xl">
                  Enter any hymn number (1–695) to open lyrics, tunes, and worship references online. For copyright compliance, licensed choir scores and approved lyrics are kept inside your Choir Music Library.
                </p>
              </div>
              <div className="lg:col-span-5 bg-white/12 border border-white/25 rounded-xl p-4 space-y-3 backdrop-blur-sm">
                <label className="block text-xs font-semibold text-[#FDE68A]">
                  Jump to Hymn Number (1 – 695)
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Hash className="w-4 h-4 text-blue-900/60 absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      type="number"
                      min="1"
                      max="896"
                      value={hymnNumber}
                      onChange={(e) => setHymnNumber(e.target.value)}
                      placeholder="e.g. 214"
                      className="w-full pl-9 pr-3 py-2 text-sm font-mono font-semibold text-slate-900 bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FDE68A]"
                    />
                  </div>
                  <a
                    href={getHymnUrl(parsedHymnNum)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg btn-primary-action whitespace-nowrap shrink-0"
                  >
                    Open #{parsedHymnNum} <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-100">
                  <a
                    href={getHymnaryUrl(parsedHymnNum)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-white underline"
                  >
                    View #{parsedHymnNum} on Hymnary.org <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={HYMNARY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-white underline"
                  >
                    Full Index <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Search Bar */}
          <div className="bg-gradient-to-r from-[#EFF5FF] via-[#F8FAFF] to-[#FBF7EE] border border-blue-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-blue-600 absolute left-3 top-2.5 pointer-events-none" />
              <input
                value={hymnSearch}
                onChange={(e) => setHymnSearch(e.target.value)}
                placeholder="Search favorite hymns by number, title, theme, or your choir library..."
                className={`${inputClass} pl-9`}
              />
            </div>
            <SecondaryButton onClick={() => setRoute('music')}>
              <Library className="w-3.5 h-3.5" />
              Open Choir Music Library
            </SecondaryButton>
          </div>

          {/* Favorite Quick-Jump Hymns */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-serif font-semibold text-[#12326B]">
                Frequently Sung Hymns ({filteredQuickHymns.length})
              </h3>
              <span className="text-xs text-slate-500">Click any hymn to open lyrics & tune online</span>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {filteredQuickHymns.map((h, idx) => {
                const themes = [
                  'from-[#EFF6FF] to-white border-blue-200/80 text-blue-800',
                  'from-[#FFFBEB] to-white border-amber-200/80 text-amber-800',
                  'from-[#ECFDF5] to-white border-emerald-200/80 text-emerald-800',
                  'from-[#F5F3FF] to-white border-violet-200/80 text-violet-800',
                ];
                return (
                  <a
                    key={h.number}
                    href={getHymnUrl(h.number)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`bg-gradient-to-br ${themes[idx % themes.length]} border rounded-xl p-3.5 shadow-sm hover:shadow-md transition-all flex items-start justify-between gap-2 group`}
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold">#{h.number} · {h.section}</div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5 truncate group-hover:underline">
                        {h.title}
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60 mt-0.5" />
                  </a>
                );
              })}
            </div>
          </div>

          {/* Hymnal Sections Grid */}
          <div className="space-y-3">
            <h3 className="text-lg font-serif font-semibold text-[#12326B]">
              Browse by Hymnal Section
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {HYMNAL_SECTIONS.map((sec) => (
                <a
                  key={sec.title}
                  href={getHymnUrl(sec.start)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`bg-gradient-to-br ${sec.surface} border rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all`}
                >
                  <div className={`h-1.5 bg-gradient-to-r ${sec.bar}`} />
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className={`text-xs font-mono font-semibold ${sec.accent}`}>
                        Hymns {sec.range}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5">{sec.title}</div>
                    </div>
                    <ChevronRight className={`w-4 h-4 shrink-0 ${sec.accent}`} />
                  </div>
                </a>
              ))}
            </div>
          </div>

          {/* Uploaded Choir Music Library Matches */}
          <div className="bg-gradient-to-br from-[#F4F8FF] via-white to-[#ECFDF5]/60 border border-emerald-200/80 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-emerald-900">
                  In Your Choir Music Library
                </h3>
                <p className="text-xs text-slate-600">
                  PDF sheet music, lyrics, and audio recordings uploaded by your Choir Librarian.
                </p>
              </div>
              <PrimaryButton onClick={() => setRoute('music')}>
                <Music className="w-3.5 h-3.5" /> View All Songs
              </PrimaryButton>
            </div>
            {libraryLoading ? (
              <div className="text-xs text-slate-500 flex items-center gap-2 py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" /> Loading choir songs...
              </div>
            ) : matchingChoirSongs.length === 0 ? (
              <div className="text-xs text-slate-600 bg-white/80 border border-emerald-100 rounded-lg p-3.5">
                No matching songs uploaded in your Choir Music Library yet. Your Choir Librarian can upload public-domain hymns and licensed PDF sheet music inside the Music Library.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {matchingChoirSongs.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setRoute('music')}
                    className="text-left bg-white border border-emerald-200/70 rounded-xl p-3.5 hover:bg-emerald-50/60 cursor-pointer transition-colors"
                  >
                    <div className="text-xs font-semibold text-emerald-700">{s.category}</div>
                    <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">{s.title}</div>
                    <div className="text-xs text-slate-500 truncate">{s.composer}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
