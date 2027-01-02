import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Globe,
  ShieldCheck,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { MusicResource } from '../../types';
import { PageHeader, PrimaryButton, SecondaryButton, inputClass, labelClass } from '../UI';
import { formatDateGH } from '../../lib/utils';
import {
  GC_CALENDAR_YEAR,
  GC_EVENTS_2027,
  GC_EVENT_CATEGORIES,
  GC_MONTH_NAMES,
  GC_QUARTERLY_PRAYER_DAYS,
  GC_SPECIAL_DAYS_URL,
  GcEventCategory,
} from '../../data/gcCalendar2027';
import {
  ADVENTIST_BELIEFS_URL,
  BELIEF_CATEGORIES,
  BeliefCategory,
  FUNDAMENTAL_BELIEFS,
} from '../../data/fundamentalBeliefs';

const BELIEF_CATEGORY_THEMES: Record<
  BeliefCategory,
  { surface: string; bar: string; accent: string }
> = {
  God: {
    surface: 'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80',
    bar: 'from-[#1D4ED8] to-[#3B82F6]',
    accent: 'text-blue-700',
  },
  Humanity: {
    surface: 'from-[#F0FDFA] via-[#F7FEFC] to-white border-teal-200/80',
    bar: 'from-[#0F766E] to-[#14B8A6]',
    accent: 'text-teal-700',
  },
  Salvation: {
    surface: 'from-[#FFF1F2] via-[#FFF8F9] to-white border-rose-200/80',
    bar: 'from-[#BE123C] to-[#FB7185]',
    accent: 'text-rose-700',
  },
  Church: {
    surface: 'from-[#F5F3FF] via-[#FAF9FF] to-white border-violet-200/80',
    bar: 'from-[#6D28D9] to-[#8B5CF6]',
    accent: 'text-violet-700',
  },
  'Daily Living': {
    surface: 'from-[#ECFDF5] via-[#F5FDF9] to-white border-emerald-200/80',
    bar: 'from-[#059669] to-[#10B981]',
    accent: 'text-emerald-700',
  },
  Restoration: {
    surface: 'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80',
    bar: 'from-[#B4842E] to-[#F59E0B]',
    accent: 'text-amber-700',
  },
};

const GC_CATEGORY_COLORS: Record<GcEventCategory, string> = {
  'Prayer & Revival': 'text-violet-700',
  'Outreach & Mission': 'text-blue-700',
  'Youth & Children': 'text-emerald-700',
  'Family & Health': 'text-teal-700',
  'Ministry & Heritage': 'text-amber-700',
  'Special Offering': 'text-rose-700',
};

const ADVENTECH_ROOT = 'https://sabbath-school.adventech.io/api/v2';
const ADVENTECH_WEB_URL = 'https://sabbath-school.adventech.io/';
const TWI_APP_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.asante.twisabbathschool';
const GC_ABSG_URL = 'https://absg.adventist.org/';
const SSNET_URL = 'https://ssnet.org/';
const SDA_HYMNALS_URL = 'https://sdahymnals.com/Hymnal/';
const HYMNARY_URL = 'https://hymnary.org/hymnal/SDAH1985';
const EGW_WRITINGS_URL = 'https://egwwritings.org/';
const WHITE_ESTATE_URL = 'https://whiteestate.org/';

type SsLanguage = 'en' | 'tw';

interface AdventechLanguage {
  name?: string;
  code?: string;
}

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

interface EgwBook {
  code: string;
  title: string;
  category: 'Conflict of the Ages' | 'Devotional & Growth' | 'Family, Health & Education' | 'Ministry & Prophecy';
  summary: string;
  altUrl?: string;
  altLabel?: string;
}

const EGW_CATEGORIES = [
  'All',
  'Conflict of the Ages',
  'Devotional & Growth',
  'Family, Health & Education',
  'Ministry & Prophecy',
] as const;

const EGW_BOOKS: EgwBook[] = [
  // Conflict of the Ages Series
  { code: 'PP', title: 'Patriarchs and Prophets', category: 'Conflict of the Ages', summary: 'From Creation through the reign of King David.', altUrl: 'https://patriarchsandprophets.pub', altLabel: 'Web Reader' },
  { code: 'PK', title: 'Prophets and Kings', category: 'Conflict of the Ages', summary: 'From Solomon through the Old Testament prophets.' },
  { code: 'DA', title: 'The Desire of Ages', category: 'Conflict of the Ages', summary: 'The life, ministry, death, and resurrection of Jesus Christ.', altUrl: 'https://desireofages.pub', altLabel: 'Web Reader' },
  { code: 'AA', title: 'The Acts of the Apostles', category: 'Conflict of the Ages', summary: 'The triumph of the early Christian church and the Gospel.' },
  { code: 'GC', title: 'The Great Controversy', category: 'Conflict of the Ages', summary: 'From the destruction of Jerusalem to the earth made new.', altUrl: 'https://thegreatcontroversy.org', altLabel: 'Web Reader' },
  // Devotional & Growth
  { code: 'SC', title: 'Steps to Christ', category: 'Devotional & Growth', summary: 'A beloved guide to knowing Jesus personally and growing in grace.', altUrl: 'https://stepstochrist.pub', altLabel: 'Web Reader' },
  { code: 'MB', title: 'Thoughts From the Mount of Blessing', category: 'Devotional & Growth', summary: 'Devotional insights on the Sermon on the Mount.' },
  { code: 'COL', title: 'Christ’s Object Lessons', category: 'Devotional & Growth', summary: 'Spiritual truths revealed through the parables of Jesus.' },
  { code: 'Mar', title: 'Maranatha', category: 'Devotional & Growth', summary: 'Daily devotional readings on the blessed hope of Christ’s return.' },
  { code: 'OHC', title: 'Our High Calling', category: 'Devotional & Growth', summary: 'Encouragement for victorious daily Christian living.' },
  { code: 'MLT', title: 'My Life Today', category: 'Devotional & Growth', summary: 'Short daily inspiration for every season of the year.' },
  // Family, Health & Education
  { code: 'MH', title: 'The Ministry of Healing', category: 'Family, Health & Education', summary: 'Christ-centred principles for body, mind, and soul wellness.' },
  { code: 'Ed', title: 'Education', category: 'Family, Health & Education', summary: 'True education as the harmonious development of the whole person.' },
  { code: 'AH', title: 'The Adventist Home', category: 'Family, Health & Education', summary: 'Counsels for building joyful, Christ-centred families.' },
  { code: 'CG', title: 'Child Guidance', category: 'Family, Health & Education', summary: 'Practical wisdom for nurturing children in faith and character.' },
  { code: 'MYP', title: 'Messages to Young People', category: 'Family, Health & Education', summary: 'Guidance on purpose, service, music, and relationships.' },
  { code: 'CD', title: 'Counsels on Diet and Foods', category: 'Family, Health & Education', summary: 'Balanced stewardship and Adventist health principles.' },
  // Ministry & Prophecy
  { code: 'EW', title: 'Early Writings', category: 'Ministry & Prophecy', summary: 'Foundational visions and experiences from the early Advent movement.' },
  { code: 'GW', title: 'Gospel Workers', category: 'Ministry & Prophecy', summary: 'Spiritual counsel for ministers, leaders, and church workers.' },
  { code: 'ChS', title: 'Christian Service', category: 'Ministry & Prophecy', summary: 'Mobilizing every member for active ministry and outreach.' },
  { code: 'Ev', title: 'Evangelism', category: 'Ministry & Prophecy', summary: 'Reaching communities with love, clarity, and sacred music.' },
  { code: 'LDE', title: 'Last Day Events', category: 'Ministry & Prophecy', summary: 'Compilation of end-time prophecies and readiness for Christ’s return.' },
  { code: '1T', title: 'Testimonies for the Church, Vol. 1', category: 'Ministry & Prophecy', summary: 'Practical church counsels for revival, unity, and faithfulness.' },
];

function getEgwRefUrl(code: string, page?: string): string {
  const cleanCode = code.trim() || 'SC';
  const cleanPage = (page || '').trim();
  if (cleanPage && /^\d+$/.test(cleanPage)) {
    return `https://egwwritings.org/?ref=en_${encodeURIComponent(cleanCode)}.${cleanPage}`;
  }
  return `https://egwwritings.org/?ref=en_${encodeURIComponent(cleanCode)}`;
}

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
  const [tab, setTab] = useState<'sabbath' | 'hymnal' | 'egw' | 'calendar' | 'beliefs'>('sabbath');

  // Sabbath School state
  const [ssLanguage, setSsLanguage] = useState<SsLanguage>('en');
  const [ssLangCode, setSsLangCode] = useState<string>('en');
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
  const quarterliesReqRef = useRef(0);

  // Hymnal state
  const [hymnNumber, setHymnNumber] = useState('214');
  const [hymnSearch, setHymnSearch] = useState('');
  const [librarySongs, setLibrarySongs] = useState<MusicResource[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);

  // E.G. White Estate state
  const [egwSearch, setEgwSearch] = useState('');
  const [egwCategory, setEgwCategory] = useState<(typeof EGW_CATEGORIES)[number]>('All');
  const [egwRefCode, setEgwRefCode] = useState('SC');
  const [egwRefPage, setEgwRefPage] = useState('1');

  // GC Calendar of Events state
  const [gcSearch, setGcSearch] = useState('');
  const [gcMonth, setGcMonth] = useState<number>(0); // 0 = All months
  const [gcCategory, setGcCategory] = useState<'All' | GcEventCategory>('All');
  const [gcUpcomingOnly, setGcUpcomingOnly] = useState(false);

  // 28 Fundamental Beliefs state
  const [beliefSearch, setBeliefSearch] = useState('');
  const [beliefCategory, setBeliefCategory] = useState<'All' | BeliefCategory>('All');

  const resolveTwiCode = async (): Promise<string[]> => {
    const candidates: string[] = [];
    try {
      const langRes = await fetch(`${ADVENTECH_ROOT}/languages.json`);
      if (langRes.ok) {
        const langs = (await langRes.json()) as AdventechLanguage[];
        const match = langs.find((l) => {
          const name = (l.name || '').toLowerCase();
          const code = (l.code || '').toLowerCase();
          return name.includes('twi') || code === 'tw' || code === 'twi' || name.includes('akan') || code === 'ak';
        });
        if (match?.code) candidates.push(match.code);
      }
    } catch {
      // Fall through to standard ISO codes below
    }
    for (const fallback of ['tw', 'twi', 'ak']) {
      if (!candidates.includes(fallback)) candidates.push(fallback);
    }
    return candidates;
  };

  const loadQuarterlies = async (lang: SsLanguage = ssLanguage) => {
    const reqId = ++quarterliesReqRef.current;
    setLoadingQuarterlies(true);
    setSsError('');
    setQuarterlies([]);
    setSelectedQuarterlyId('');
    setLessons([]);
    setSelectedLessonId('');
    setDays([]);
    setSelectedDayId('');
    setDayContent(null);

    try {
      let data: QuarterlySummary[] | null = null;
      let resolvedCode = 'en';

      if (lang === 'tw') {
        const candidates = await resolveTwiCode();
        for (const code of candidates) {
          if (reqId !== quarterliesReqRef.current) return;
          try {
            const res = await fetch(`${ADVENTECH_ROOT}/${encodeURIComponent(code)}/quarterlies/index.json`);
            if (res.ok) {
              const parsed = (await res.json()) as QuarterlySummary[];
              if (Array.isArray(parsed) && parsed.length > 0) {
                data = parsed;
                resolvedCode = code;
                break;
              }
            }
          } catch {
            // Try next candidate code
          }
        }
        if (!data) {
          throw new Error('Unable to reach Twi Sabbath School feed.');
        }
      } else {
        const res = await fetch(`${ADVENTECH_ROOT}/en/quarterlies/index.json`);
        if (!res.ok) throw new Error('Unable to reach Sabbath School lesson feed.');
        data = (await res.json()) as QuarterlySummary[];
        resolvedCode = 'en';
      }

      if (reqId !== quarterliesReqRef.current) return;

      setSsLangCode(resolvedCode);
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
      if (reqId !== quarterliesReqRef.current) return;
      setSsError(
        lang === 'tw'
          ? 'Could not load the live Twi Sabbath School lessons right now. You can open Adventech or the Twi Sabbath School app directly using the links below, or switch back to English.'
          : 'Could not load the live Sabbath School Study Guide right now. Use the official links below to read directly.'
      );
    } finally {
      if (reqId === quarterliesReqRef.current) {
        setLoadingQuarterlies(false);
      }
    }
  };

  useEffect(() => {
    loadQuarterlies(ssLanguage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ssLanguage]);

  // Load lessons when quarterly changes
  useEffect(() => {
    if (!selectedQuarterlyId) return;
    let active = true;
    const fetchLessons = async () => {
      setLoadingLessons(true);
      setSsError('');
      setDayContent(null);
      try {
        const res = await fetch(
          `${ADVENTECH_ROOT}/${encodeURIComponent(ssLangCode)}/quarterlies/${selectedQuarterlyId}/index.json`
        );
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
  }, [selectedQuarterlyId, ssLangCode]);

  // Load days when lesson changes
  useEffect(() => {
    if (!selectedQuarterlyId || !selectedLessonId) return;
    let active = true;
    const fetchLessonDays = async () => {
      setLoadingDay(true);
      setSsError('');
      try {
        const res = await fetch(
          `${ADVENTECH_ROOT}/${encodeURIComponent(ssLangCode)}/quarterlies/${selectedQuarterlyId}/lessons/${selectedLessonId}/index.json`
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
  }, [selectedQuarterlyId, selectedLessonId, ssLangCode]);

  // Load specific day's content
  useEffect(() => {
    if (!selectedQuarterlyId || !selectedLessonId || !selectedDayId) return;
    let active = true;
    const fetchDayRead = async () => {
      setLoadingDay(true);
      try {
        const res = await fetch(
          `${ADVENTECH_ROOT}/${encodeURIComponent(ssLangCode)}/quarterlies/${selectedQuarterlyId}/lessons/${selectedLessonId}/days/${selectedDayId}/read/index.json`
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
  }, [selectedQuarterlyId, selectedLessonId, selectedDayId, ssLangCode]);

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

  const filteredEgwBooks = useMemo(() => {
    const q = egwSearch.trim().toLowerCase();
    return EGW_BOOKS.filter((b) => {
      const catMatch = egwCategory === 'All' || b.category === egwCategory;
      const textMatch =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.summary.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [egwSearch, egwCategory]);

  const todayIso = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const nextGcEvent = useMemo(
    () =>
      GC_EVENTS_2027.find((ev) => (ev.endDate || ev.startDate) >= todayIso) ||
      GC_EVENTS_2027[0],
    [todayIso]
  );

  const filteredGcEvents = useMemo(() => {
    const q = gcSearch.trim().toLowerCase();
    return GC_EVENTS_2027.filter((ev) => {
      if (gcMonth > 0 && ev.month !== gcMonth) return false;
      if (gcCategory !== 'All' && ev.category !== gcCategory) return false;
      if (gcUpcomingOnly && (ev.endDate || ev.startDate) < todayIso) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.department.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q) ||
        (ev.note || '').toLowerCase().includes(q) ||
        GC_MONTH_NAMES[ev.month - 1].toLowerCase().includes(q)
      );
    });
  }, [gcSearch, gcMonth, gcCategory, gcUpcomingOnly, todayIso]);

  const groupedGcMonths = useMemo(() => {
    const map = new Map<number, typeof filteredGcEvents>();
    for (const ev of filteredGcEvents) {
      const list = map.get(ev.month) || [];
      list.push(ev);
      map.set(ev.month, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [filteredGcEvents]);

  const filteredBeliefs = useMemo(() => {
    const q = beliefSearch.trim().toLowerCase();
    return FUNDAMENTAL_BELIEFS.filter((b) => {
      if (beliefCategory !== 'All' && b.category !== beliefCategory) return false;
      if (!q) return true;
      return (
        String(b.number).includes(q) ||
        b.title.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        b.summary.toLowerCase().includes(q) ||
        b.scriptures.toLowerCase().includes(q)
      );
    });
  }, [beliefSearch, beliefCategory]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sabbath School, Hymnal, E.G. White & Beliefs"
        subtitle="Read the Adult Sabbath School Study Guide, look up 1985 SDA Hymnal songs, explore Ellen G. White Estate books, view the GC Calendar, and study the 28 Fundamental Beliefs."
        actions={
          <>
            <a
              href={GC_ABSG_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/15 border border-white/30 text-white hover:bg-white/25 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" /> GC Study Guide
            </a>
            <a
              href={GC_SPECIAL_DAYS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/15 border border-white/30 text-white hover:bg-white/25 transition-colors"
            >
              <CalendarDays className="w-3.5 h-3.5" /> GC Calendar
            </a>
            <a
              href={EGW_WRITINGS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg btn-primary-action"
            >
              <BookOpenText className="w-3.5 h-3.5" /> EGW Writings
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
        <button
          onClick={() => setTab('egw')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
            tab === 'egw'
              ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <Library className="w-3.5 h-3.5" />
          E.G. White Estate
        </button>
        <button
          onClick={() => setTab('calendar')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
            tab === 'calendar'
              ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          GC Calendar of Events
        </button>
        <button
          onClick={() => setTab('beliefs')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
            tab === 'beliefs'
              ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          28 Fundamental Beliefs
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
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                  General Conference · {ssLanguage === 'tw' ? 'Twi Sabbath School Study Guide' : 'Adult Bible Study Guide'}
                </div>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-gradient-to-r from-[#E6EEFC] to-[#FBF3E0] border border-blue-200/80">
                  <Globe className="w-3.5 h-3.5 text-blue-700 ml-1.5" />
                  <button
                    type="button"
                    onClick={() => setSsLanguage('en')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      ssLanguage === 'en'
                        ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm'
                        : 'text-slate-700 hover:bg-white/70'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setSsLanguage('tw')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      ssLanguage === 'tw'
                        ? 'bg-gradient-to-r from-[#059669] to-[#0F766E] text-white shadow-sm'
                        : 'text-slate-700 hover:bg-white/70'
                    }`}
                  >
                    Twi (Akan)
                  </button>
                </div>
              </div>
              <h2 className="text-2xl font-serif font-semibold text-[#12326B]">
                {activeQuarterly?.title || (ssLanguage === 'tw' ? 'Twi Sabbath School Study Guide' : 'Adult Sabbath School Study Guide')}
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
              <label className={labelClass}>
                {ssLanguage === 'tw' ? 'Choose Twi Quarterly' : 'Choose Quarterly / Edition'}
              </label>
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
                  onClick={() => loadQuarterlies(ssLanguage)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Refresh
                </button>
                <span className="text-slate-300">·</span>
                {ssLanguage === 'tw' ? (
                  <>
                    <a
                      href={ADVENTECH_WEB_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      Adventech <ExternalLink className="w-3 h-3" />
                    </a>
                    <span className="text-slate-300">·</span>
                    <a
                      href={TWI_APP_PLAY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline"
                    >
                      Twi App <ExternalLink className="w-3 h-3" />
                    </a>
                  </>
                ) : (
                  <a
                    href={SSNET_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    ssnet.org <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {ssError && (
            <div className="rounded-xl border border-amber-200 bg-gradient-to-r from-[#FFFBEB] to-white p-4 text-sm text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{ssError}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {ssLanguage === 'tw' && (
                  <a
                    href={TWI_APP_PLAY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
                  >
                    Twi SS App <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <a
                  href={ssLanguage === 'tw' ? ADVENTECH_WEB_URL : GC_ABSG_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700"
                >
                  {ssLanguage === 'tw' ? 'Open Adventech' : 'Open absg.adventist.org'} <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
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
                            Lesson content sourced from the General Conference Adult Bible Study Guide ({ssLanguage === 'tw' ? 'Twi edition' : 'English edition'}) via the open Adventech feed.
                          </span>
                          <a
                            href={ssLanguage === 'tw' ? ADVENTECH_WEB_URL : GC_ABSG_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                          >
                            {ssLanguage === 'tw' ? 'Read on Adventech' : 'Read on absg.adventist.org'} <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </>
                    ) : (
                      <div className="py-10 text-center space-y-3 text-sm text-slate-600">
                        <p>Select a lesson and day above, or read directly on the official Sabbath School portal.</p>
                        <a
                          href={ssLanguage === 'tw' ? ADVENTECH_WEB_URL : GC_ABSG_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#12326B] text-white hover:bg-[#1D4ED8]"
                        >
                          {ssLanguage === 'tw' ? 'Open Adventech' : 'Open absg.adventist.org'} <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : tab === 'hymnal' ? (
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
      ) : tab === 'egw' ? (
        /* ---------------- E.G. WHITE ESTATE TAB ---------------- */
        <div className="space-y-6">
          {/* Official Portal Banner + Direct Reference Jump */}
          <div className="bg-gradient-to-br from-[#0E244B] via-[#153977] to-[#1D4ED8] text-white rounded-2xl p-6 shadow-md border border-blue-400/30">
            <div className="grid lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7 space-y-2">
                <div className="text-xs uppercase tracking-[0.14em] text-[#FDE68A] font-semibold">
                  Ellen G. White Estate · Official Library
                </div>
                <h2 className="text-2xl sm:text-3xl font-serif font-semibold">
                  Read Spirit of Prophecy Books
                </h2>
                <p className="text-sm text-blue-100 leading-relaxed max-w-2xl">
                  Browse the Conflict of the Ages series, devotionals, health, family, and ministry classics straight from the official Ellen G. White Writings platform (<strong className="text-white">egwwritings.org</strong>).
                </p>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <a
                    href={EGW_WRITINGS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg btn-primary-action"
                  >
                    Open egwwritings.org <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={WHITE_ESTATE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-white/15 border border-white/30 text-white hover:bg-white/25 transition-colors"
                  >
                    White Estate Home <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white/12 border border-white/25 rounded-xl p-4 space-y-3 backdrop-blur-sm">
                <div className="text-xs font-semibold text-[#FDE68A]">
                  Jump to a Book Reference (e.g. SC 15, DA 32)
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-7">
                    <select
                      value={egwRefCode}
                      onChange={(e) => setEgwRefCode(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-semibold text-slate-900 bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FDE68A]"
                    >
                      {EGW_BOOKS.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.code} — {b.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-5">
                    <input
                      type="number"
                      min="1"
                      max="1000"
                      value={egwRefPage}
                      onChange={(e) => setEgwRefPage(e.target.value)}
                      placeholder="Page"
                      className="w-full px-3 py-2 text-xs font-mono font-semibold text-slate-900 bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FDE68A]"
                    />
                  </div>
                </div>
                <a
                  href={getEgwRefUrl(egwRefCode, egwRefPage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg btn-primary-action"
                >
                  Open {egwRefCode} {egwRefPage ? `p. ${egwRefPage}` : ''} on EGW Writings <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>

          {/* Search & Category Filter */}
          <div className="bg-gradient-to-r from-[#EFF5FF] via-[#F8FAFF] to-[#FBF7EE] border border-blue-200/80 rounded-xl p-4 flex flex-col sm:flex-row gap-3 shadow-sm">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-blue-600 absolute left-3 top-2.5 pointer-events-none" />
              <input
                value={egwSearch}
                onChange={(e) => setEgwSearch(e.target.value)}
                placeholder="Search E.G. White books by title, code (SC, DA, GC), or topic..."
                className={`${inputClass} pl-9`}
              />
            </div>
            <select
              value={egwCategory}
              onChange={(e) => setEgwCategory(e.target.value as (typeof EGW_CATEGORIES)[number])}
              className={`${inputClass} sm:w-60`}
            >
              {EGW_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Collections' : c}
                </option>
              ))}
            </select>
          </div>

          {/* Books Grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredEgwBooks.map((book, idx) => {
              const cardThemes = [
                { surface: 'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80', bar: 'from-[#1D4ED8] to-[#3B82F6]', accent: 'text-blue-700' },
                { surface: 'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80', bar: 'from-[#B4842E] to-[#F59E0B]', accent: 'text-amber-700' },
                { surface: 'from-[#ECFDF5] via-[#F5FDF9] to-white border-emerald-200/80', bar: 'from-[#059669] to-[#10B981]', accent: 'text-emerald-700' },
                { surface: 'from-[#F5F3FF] via-[#FAF9FF] to-white border-violet-200/80', bar: 'from-[#6D28D9] to-[#8B5CF6]', accent: 'text-violet-700' },
                { surface: 'from-[#F0FDFA] via-[#F7FEFC] to-white border-teal-200/80', bar: 'from-[#0F766E] to-[#14B8A6]', accent: 'text-teal-700' },
                { surface: 'from-[#FFF1F2] via-[#FFF8F9] to-white border-rose-200/80', bar: 'from-[#BE123C] to-[#FB7185]', accent: 'text-rose-700' },
              ];
              const theme = cardThemes[idx % cardThemes.length];
              return (
                <div
                  key={book.code}
                  className={`bg-gradient-to-br ${theme.surface} border rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between`}
                >
                  <div className={`h-1.5 bg-gradient-to-r ${theme.bar}`} />
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <span className={`font-semibold ${theme.accent}`}>{book.category}</span>
                        <span className={`font-mono font-bold ${theme.accent}`}>{book.code}</span>
                      </div>
                      <h3 className="text-xl font-serif font-semibold text-slate-900">
                        {book.title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                        {book.summary}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/70">
                      <a
                        href={getEgwRefUrl(book.code, '1')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#12326B] text-white hover:bg-[#1D4ED8] transition-colors"
                      >
                        Read Book <ExternalLink className="w-3 h-3" />
                      </a>
                      {book.altUrl && (
                        <a
                          href={book.altUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-blue-200 text-[#12326B] hover:bg-blue-50 transition-colors"
                        >
                          {book.altLabel || 'Official Site'} <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {filteredEgwBooks.length === 0 && (
            <div className="bg-white border border-blue-200/80 rounded-xl p-8 text-center text-sm text-slate-600">
              No books matched your filter. Try clearing the search or browse the complete library on{' '}
              <a
                href={EGW_WRITINGS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-blue-700 hover:underline"
              >
                egwwritings.org
              </a>
              .
            </div>
          )}
        </div>
      ) : tab === 'calendar' ? (
        /* ---------------- GC CALENDAR OF EVENTS TAB ---------------- */
        <div className="space-y-6">
          {/* Banner: Next Upcoming Event & Quarterly Days of Prayer */}
          <div className="bg-gradient-to-br from-[#0E244B] via-[#153977] to-[#1D4ED8] text-white rounded-2xl p-6 shadow-md border border-blue-400/30">
            <div className="grid lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7 space-y-2">
                <div className="text-xs uppercase tracking-[0.14em] text-[#FDE68A] font-semibold">
                  General Conference · World Church Calendar {GC_CALENDAR_YEAR}
                </div>
                <h2 className="text-2xl sm:text-3xl font-serif font-semibold">
                  Calendar of Special Days & Events
                </h2>
                <p className="text-sm text-blue-100 leading-relaxed max-w-2xl">
                  Plan choir ministrations, Sabbath worship themes, Weeks of Prayer, and special world mission offerings around the official Seventh-day Adventist General Conference schedule.
                </p>
                {nextGcEvent && (
                  <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-blue-50">
                    <span className="font-semibold text-[#FDE68A]">Next Up:</span>
                    <span className="font-semibold">{nextGcEvent.title}</span>
                    <span aria-hidden="true" className="text-blue-200">·</span>
                    <span className="font-mono">
                      {formatDateGH(nextGcEvent.startDate)}
                      {nextGcEvent.endDate ? ` – ${formatDateGH(nextGcEvent.endDate)}` : ''}
                    </span>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#FDE68A]">
                    Quarterly Days of Prayer ({GC_CALENDAR_YEAR})
                  </span>
                  <a
                    href={GC_SPECIAL_DAYS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-100 hover:text-white underline"
                  >
                    Official Hub <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {GC_QUARTERLY_PRAYER_DAYS.map((qp) => (
                    <div
                      key={qp.quarter}
                      className="rounded-lg bg-white/10 border border-white/15 px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-[#FDE68A]">{qp.quarter}</span>
                      <span className="font-mono text-white">{qp.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Search, Month & Category Filters */}
          <div className="bg-gradient-to-r from-[#EFF5FF] via-[#F8FAFF] to-[#FBF7EE] border border-blue-200/80 rounded-xl p-4 flex flex-col lg:flex-row gap-3 shadow-sm">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-blue-600 absolute left-3 top-2.5 pointer-events-none" />
              <input
                value={gcSearch}
                onChange={(e) => setGcSearch(e.target.value)}
                placeholder="Search special days, weeks of prayer, offerings, or departments..."
                className={`${inputClass} pl-9`}
              />
            </div>
            <select
              value={gcMonth}
              onChange={(e) => setGcMonth(Number(e.target.value))}
              className={`${inputClass} lg:w-44`}
            >
              <option value={0}>All Months</option>
              {GC_MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m} {GC_CALENDAR_YEAR}
                </option>
              ))}
            </select>
            <select
              value={gcCategory}
              onChange={(e) => setGcCategory(e.target.value as 'All' | GcEventCategory)}
              className={`${inputClass} lg:w-52`}
            >
              <option value="All">All Categories</option>
              {GC_EVENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setGcUpcomingOnly((v) => !v)}
              className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                gcUpcomingOnly
                  ? 'bg-[#12326B] text-white border-[#12326B]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50'
              }`}
            >
              {gcUpcomingOnly ? 'Showing Upcoming' : 'Upcoming Only'}
            </button>
          </div>

          {/* Monthly Schedule Grid */}
          {groupedGcMonths.length === 0 ? (
            <div className="bg-white border border-blue-200/80 rounded-xl p-8 text-center text-sm text-slate-600">
              No calendar events matched your filters. Try clearing the search or choosing another month.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-5">
              {groupedGcMonths.map(([monthNum, events]) => {
                const monthBars = [
                  'from-[#1D4ED8] to-[#3B82F6]',
                  'from-[#059669] to-[#10B981]',
                  'from-[#B4842E] to-[#F59E0B]',
                  'from-[#6D28D9] to-[#8B5CF6]',
                  'from-[#0F766E] to-[#14B8A6]',
                  'from-[#BE123C] to-[#FB7185]',
                ];
                return (
                  <div
                    key={monthNum}
                    className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-sm flex flex-col"
                  >
                    <div className={`h-1.5 bg-gradient-to-r ${monthBars[(monthNum - 1) % monthBars.length]}`} />
                    <div className="px-5 py-3.5 bg-gradient-to-r from-[#F4F8FF] to-white border-b border-slate-100 flex items-center justify-between">
                      <h3 className="text-lg font-serif font-semibold text-[#12326B]">
                        {GC_MONTH_NAMES[monthNum - 1]} {GC_CALENDAR_YEAR}
                      </h3>
                      <span className="text-xs font-mono text-slate-500">
                        {events.length} {events.length === 1 ? 'event' : 'events'}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 flex-1">
                      {events.map((ev) => {
                        const isPast = (ev.endDate || ev.startDate) < todayIso;
                        const isNext = nextGcEvent?.id === ev.id;
                        return (
                          <div
                            key={ev.id}
                            className={`px-5 py-3.5 space-y-1 transition-colors ${
                              isNext
                                ? 'bg-amber-50/70'
                                : isPast
                                  ? 'opacity-65'
                                  : 'hover:bg-slate-50/70'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-mono font-semibold text-slate-700 tabular-nums">
                                {formatDateGH(ev.startDate)}
                                {ev.endDate ? ` – ${formatDateGH(ev.endDate)}` : ''}
                              </span>
                              <span className={`font-semibold ${GC_CATEGORY_COLORS[ev.category]}`}>
                                {isNext ? 'Next · ' : ''}
                                {ev.category}
                              </span>
                            </div>
                            <div className="text-sm font-semibold text-slate-900">{ev.title}</div>
                            <div className="text-xs text-slate-600">{ev.department}</div>
                            {ev.note && (
                              <div className="text-[11px] text-slate-500 italic">{ev.note}</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Source & Adaptation Note */}
          <div className="rounded-xl border border-blue-200/80 bg-gradient-to-r from-[#EFF6FF] via-white to-[#FFFBEB] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
            <span>
              Based on the General Conference Calendar of Special Days & Events ({GC_CALENDAR_YEAR}). Local unions, conferences, and churches (including Southern Ghana Conference) may adjust certain emphasis Sabbaths.
            </span>
            <a
              href={GC_SPECIAL_DAYS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#12326B] hover:underline shrink-0"
            >
              View on gc.adventist.org <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      ) : (
        /* ---------------- 28 FUNDAMENTAL BELIEFS TAB ---------------- */
        <div className="space-y-6">
          {/* Official Banner */}
          <div className="bg-gradient-to-br from-[#0E244B] via-[#153977] to-[#1D4ED8] text-white rounded-2xl p-6 shadow-md border border-blue-400/30 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs uppercase tracking-[0.14em] text-[#FDE68A] font-semibold">
                Seventh-day Adventist World Church · Official Statement
              </div>
              <h2 className="text-2xl sm:text-3xl font-serif font-semibold">
                The 28 Fundamental Beliefs
              </h2>
              <p className="text-sm text-blue-100 leading-relaxed">
                Organized into six biblical themes—God, Humanity, Salvation, Church, Daily Living, and Restoration—these core teachings guide our faith, worship, and ministry.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <a
                href={ADVENTIST_BELIEFS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg btn-primary-action"
              >
                Read Full Statements <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Search & Category Filter */}
          <div className="bg-gradient-to-r from-[#EFF5FF] via-[#F8FAFF] to-[#FBF7EE] border border-blue-200/80 rounded-xl p-4 flex flex-col sm:flex-row gap-3 shadow-sm">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-blue-600 absolute left-3 top-2.5 pointer-events-none" />
              <input
                value={beliefSearch}
                onChange={(e) => setBeliefSearch(e.target.value)}
                placeholder="Search by belief number, title, keyword, or Scripture (e.g., Sabbath, 20, Rev. 14)..."
                className={`${inputClass} pl-9`}
              />
            </div>
            <select
              value={beliefCategory}
              onChange={(e) => setBeliefCategory(e.target.value as 'All' | BeliefCategory)}
              className={`${inputClass} sm:w-52`}
            >
              <option value="All">All Six Themes (28)</option>
              {BELIEF_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Theme Filter Row */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setBeliefCategory('All')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                beliefCategory === 'All'
                  ? 'bg-[#12326B] text-white border-[#12326B]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
              }`}
            >
              All ({FUNDAMENTAL_BELIEFS.length})
            </button>
            {BELIEF_CATEGORIES.map((cat) => {
              const count = FUNDAMENTAL_BELIEFS.filter((b) => b.category === cat).length;
              const active = beliefCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBeliefCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#12326B] text-white border-[#12326B]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          {/* Beliefs Grid */}
          {filteredBeliefs.length === 0 ? (
            <div className="bg-white border border-blue-200/80 rounded-xl p-8 text-center text-sm text-slate-600">
              No beliefs matched your search. Try clearing the filter or browse all 28 on{' '}
              <a
                href={ADVENTIST_BELIEFS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-blue-700 hover:underline"
              >
                adventist.org/beliefs
              </a>
              .
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredBeliefs.map((belief) => {
                const theme = BELIEF_CATEGORY_THEMES[belief.category];
                return (
                  <div
                    key={belief.number}
                    className={`bg-gradient-to-br ${theme.surface} border rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between`}
                  >
                    <div className={`h-1.5 bg-gradient-to-r ${theme.bar}`} />
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                          <span className={`font-semibold ${theme.accent}`}>{belief.category}</span>
                          <span className={`font-mono font-bold ${theme.accent}`}>
                            #{String(belief.number).padStart(2, '0')}
                          </span>
                        </div>
                        <h3 className="text-lg font-serif font-semibold text-slate-900 leading-snug">
                          {belief.title}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed mt-2">
                          {belief.summary}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-200/70 space-y-2.5">
                        <div className="text-[11px] font-medium text-slate-700">
                          <span className="font-semibold text-slate-500">Key Texts: </span>
                          {belief.scriptures}
                        </div>
                        <a
                          href={ADVENTIST_BELIEFS_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${theme.accent} hover:underline`}
                        >
                          Read on adventist.org <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Source Footer */}
          <div className="rounded-xl border border-blue-200/80 bg-gradient-to-r from-[#EFF6FF] via-white to-[#FFFBEB] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
            <span>
              Seventh-day Adventists accept the Bible as their only creed. Summaries above are provided for study and quick reference alongside the official statements.
            </span>
            <a
              href={ADVENTIST_BELIEFS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#12326B] hover:underline shrink-0"
            >
              adventist.org/beliefs <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
