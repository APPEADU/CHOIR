export type GcEventCategory =
  | 'Prayer & Revival'
  | 'Outreach & Mission'
  | 'Youth & Children'
  | 'Family & Health'
  | 'Ministry & Heritage'
  | 'Special Offering';

export interface GcCalendarEvent {
  id: string;
  month: number; // 1–12
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  title: string;
  department: string;
  category: GcEventCategory;
  note?: string;
}

export const GC_CALENDAR_YEAR = 2027;
export const GC_SPECIAL_DAYS_URL = 'https://gc.adventist.org/events/special-days/';

export const GC_EVENT_CATEGORIES: GcEventCategory[] = [
  'Prayer & Revival',
  'Outreach & Mission',
  'Youth & Children',
  'Family & Health',
  'Ministry & Heritage',
  'Special Offering',
];

export const GC_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const GC_QUARTERLY_PRAYER_DAYS = [
  { quarter: 'Q1', date: '2027-01-02', label: '02/01/2027' },
  { quarter: 'Q2', date: '2027-04-03', label: '03/04/2027' },
  { quarter: 'Q3', date: '2027-07-03', label: '03/07/2027' },
  { quarter: 'Q4', date: '2027-10-02', label: '02/10/2027' },
];

export const GC_EVENTS_2027: GcCalendarEvent[] = [
  // January
  {
    id: 'jan-02-prayer',
    month: 1,
    startDate: '2027-01-02',
    title: 'Quarterly Day of Prayer (Q1)',
    department: 'General Conference Revival & Reformation',
    category: 'Prayer & Revival',
  },
  {
    id: 'jan-06-ten-days',
    month: 1,
    startDate: '2027-01-06',
    endDate: '2027-01-16',
    title: 'Ten Days of Prayer',
    department: 'Ministerial Association & Revival',
    category: 'Prayer & Revival',
  },
  {
    id: 'jan-09-health',
    month: 1,
    startDate: '2027-01-09',
    title: 'Health Ministries Sabbath',
    department: 'Health Ministries',
    category: 'Family & Health',
  },
  {
    id: 'jan-16-liberty',
    month: 1,
    startDate: '2027-01-16',
    title: 'Religious Liberty Day',
    department: 'Public Affairs & Religious Liberty',
    category: 'Ministry & Heritage',
  },

  // February
  {
    id: 'feb-06-outreach',
    month: 2,
    startDate: '2027-02-06',
    title: 'Reach the World: Personal Outreach',
    department: 'Personal Ministries',
    category: 'Outreach & Mission',
  },
  {
    id: 'feb-13-family',
    month: 2,
    startDate: '2027-02-13',
    endDate: '2027-02-20',
    title: 'Christian Home and Marriage Week',
    department: 'Family Ministries',
    category: 'Family & Health',
  },

  // March
  {
    id: 'mar-06-womens-prayer',
    month: 3,
    startDate: '2027-03-06',
    title: 'Women’s Day of Prayer',
    department: 'Women’s Ministries',
    category: 'Prayer & Revival',
  },
  {
    id: 'mar-13-awr',
    month: 3,
    startDate: '2027-03-13',
    title: 'Adventist World Radio (AWR) & Special Offering',
    department: 'Adventist World Radio',
    category: 'Special Offering',
    note: 'World broadcast mission offering focus.',
  },
  {
    id: 'mar-20-gyd',
    month: 3,
    startDate: '2027-03-20',
    title: 'Global Youth Day & Global Children’s Day',
    department: 'Youth & Children’s Ministries',
    category: 'Youth & Children',
  },
  {
    id: 'mar-20-youth-wop',
    month: 3,
    startDate: '2027-03-20',
    endDate: '2027-03-27',
    title: 'Youth Week of Prayer',
    department: 'Youth Ministries',
    category: 'Youth & Children',
  },
  {
    id: 'mar-27-education',
    month: 3,
    startDate: '2027-03-27',
    title: 'Christian Education Sabbath',
    department: 'Education Department',
    category: 'Ministry & Heritage',
  },

  // April
  {
    id: 'apr-03-prayer',
    month: 4,
    startDate: '2027-04-03',
    title: 'Quarterly Day of Prayer (Q2) & World Ambassador Day',
    department: 'Revival & Youth Ministries',
    category: 'Prayer & Revival',
  },
  {
    id: 'apr-10-lit-week',
    month: 4,
    startDate: '2027-04-10',
    endDate: '2027-04-16',
    title: 'Literature Evangelism Rally Week',
    department: 'Publishing Ministries',
    category: 'Outreach & Mission',
  },
  {
    id: 'apr-10-friends-hope',
    month: 4,
    startDate: '2027-04-10',
    title: 'Friends of Hope Day (Visitor’s Day) & World Impact Day',
    department: 'Personal & Publishing Ministries',
    category: 'Outreach & Mission',
    note: 'Distribution of the missionary book of the year.',
  },
  {
    id: 'apr-10-hope-channel',
    month: 4,
    startDate: '2027-04-10',
    title: 'Hope Channel International & Special Offering',
    department: 'Hope Channel International',
    category: 'Special Offering',
  },
  {
    id: 'apr-17-possibility',
    month: 4,
    startDate: '2027-04-17',
    title: 'Adventist Possibility Ministries Day',
    department: 'Adventist Possibility Ministries',
    category: 'Ministry & Heritage',
  },

  // May
  {
    id: 'may-01-drug',
    month: 5,
    startDate: '2027-05-01',
    endDate: '2027-05-29',
    title: 'Drug Awareness Month',
    department: 'Health Ministries',
    category: 'Family & Health',
  },
  {
    id: 'may-01-comm',
    month: 5,
    startDate: '2027-05-01',
    title: 'Reach the World: Using Communication Channels',
    department: 'Communication Department',
    category: 'Outreach & Mission',
  },
  {
    id: 'may-08-disaster-offering',
    month: 5,
    startDate: '2027-05-08',
    title: 'Reach the World: In the Community & Disaster/Famine Relief Offering',
    department: 'ADRA & Personal Ministries',
    category: 'Special Offering',
  },
  {
    id: 'may-15-adventurers',
    month: 5,
    startDate: '2027-05-15',
    title: 'Global Adventurers’ Day',
    department: 'Youth & Adventurer Ministries',
    category: 'Youth & Children',
  },
  {
    id: 'may-22-children-risk',
    month: 5,
    startDate: '2027-05-22',
    title: 'World Day of Prayer for Children at Risk',
    department: 'Children’s Ministries',
    category: 'Prayer & Revival',
  },

  // June
  {
    id: 'jun-05-bible-study',
    month: 6,
    startDate: '2027-06-05',
    title: 'Reach the World: Bible Study & Sabbath School Courses',
    department: 'Sabbath School & Personal Ministries',
    category: 'Outreach & Mission',
  },
  {
    id: 'jun-12-womens',
    month: 6,
    startDate: '2027-06-12',
    title: 'Women’s Ministries Emphasis Day',
    department: 'Women’s Ministries',
    category: 'Ministry & Heritage',
  },
  {
    id: 'jun-19-nurture',
    month: 6,
    startDate: '2027-06-19',
    title: 'Reach the World: Nurturing & Reclaiming Members',
    department: 'Personal Ministries & Nurture',
    category: 'Outreach & Mission',
  },
  {
    id: 'jun-19-refugee',
    month: 6,
    startDate: '2027-06-19',
    title: 'Adventist Church World Refugee Day',
    department: 'ADRA & Community Services',
    category: 'Family & Health',
  },
  {
    id: 'jun-26-pcm',
    month: 6,
    startDate: '2027-06-26',
    title: 'World Public Campus Ministries Day',
    department: 'Public Campus Ministries',
    category: 'Youth & Children',
  },

  // July
  {
    id: 'jul-03-prayer',
    month: 7,
    startDate: '2027-07-03',
    title: 'Quarterly Day of Prayer (Q3)',
    department: 'General Conference Revival & Reformation',
    category: 'Prayer & Revival',
  },
  {
    id: 'jul-10-mission',
    month: 7,
    startDate: '2027-07-10',
    title: 'Mission Promotion: World Mission Budget Offering',
    department: 'Adventist Mission',
    category: 'Special Offering',
  },
  {
    id: 'jul-17-media',
    month: 7,
    startDate: '2027-07-17',
    title: 'Reach the World: Media Ministry',
    department: 'Communication Department',
    category: 'Outreach & Mission',
  },
  {
    id: 'jul-24-children',
    month: 7,
    startDate: '2027-07-24',
    title: 'Children’s Sabbath',
    department: 'Children’s Ministries',
    category: 'Youth & Children',
  },

  // August
  {
    id: 'aug-07-gm-evangelism',
    month: 8,
    startDate: '2027-08-07',
    title: 'Global Mission Evangelism',
    department: 'Adventist Mission',
    category: 'Outreach & Mission',
  },
  {
    id: 'aug-14-church-planting',
    month: 8,
    startDate: '2027-08-14',
    title: 'Reach the World: Church Planting',
    department: 'Adventist Mission & Personal Ministries',
    category: 'Outreach & Mission',
  },
  {
    id: 'aug-21-education',
    month: 8,
    startDate: '2027-08-21',
    title: 'Education Day',
    department: 'Education Department',
    category: 'Ministry & Heritage',
  },
  {
    id: 'aug-28-enditnow',
    month: 8,
    startDate: '2027-08-28',
    title: 'enditnow Emphasis Day',
    department: 'Women’s Ministries',
    category: 'Family & Health',
    note: 'Global abuse prevention and awareness Sabbath.',
  },
  {
    id: 'aug-28-lay-evangelism',
    month: 8,
    startDate: '2027-08-28',
    title: 'Lay Evangelism Sabbath',
    department: 'Personal Ministries',
    category: 'Outreach & Mission',
  },

  // September
  {
    id: 'sep-04-youth-commit',
    month: 9,
    startDate: '2027-09-04',
    title: 'Youth Spiritual & Mission Commitment Day',
    department: 'Youth Ministries',
    category: 'Youth & Children',
  },
  {
    id: 'sep-05-family-week',
    month: 9,
    startDate: '2027-09-05',
    endDate: '2027-09-11',
    title: 'Family Togetherness Week',
    department: 'Family Ministries',
    category: 'Family & Health',
  },
  {
    id: 'sep-11-family-prayer',
    month: 9,
    startDate: '2027-09-11',
    title: 'Family Togetherness Day of Prayer',
    department: 'Family Ministries',
    category: 'Prayer & Revival',
  },
  {
    id: 'sep-11-unusual-opp',
    month: 9,
    startDate: '2027-09-11',
    title: 'World Mission Budget — Unusual Opportunities Offering',
    department: 'Adventist Mission',
    category: 'Special Offering',
  },
  {
    id: 'sep-18-pathfinder',
    month: 9,
    startDate: '2027-09-18',
    title: 'World Pathfinder Day',
    department: 'Youth & Pathfinder Ministries',
    category: 'Youth & Children',
  },
  {
    id: 'sep-25-ss-guest',
    month: 9,
    startDate: '2027-09-25',
    title: 'Sabbath School Guest Day',
    department: 'Sabbath School & Personal Ministries',
    category: 'Outreach & Mission',
  },

  // October
  {
    id: 'oct-02-prayer',
    month: 10,
    startDate: '2027-10-02',
    title: 'Quarterly Day of Prayer (Q4)',
    department: 'General Conference Revival & Reformation',
    category: 'Prayer & Revival',
  },
  {
    id: 'oct-09-pastor',
    month: 10,
    startDate: '2027-10-09',
    title: 'Pastor Appreciation Day',
    department: 'Ministerial Association',
    category: 'Ministry & Heritage',
  },
  {
    id: 'oct-16-heritage',
    month: 10,
    startDate: '2027-10-16',
    title: 'Adventist Heritage & Spirit of Prophecy Sabbath',
    department: 'Ellen G. White Estate & Archives',
    category: 'Ministry & Heritage',
  },
  {
    id: 'oct-23-creation',
    month: 10,
    startDate: '2027-10-23',
    title: 'Creation Sabbath',
    department: 'Geoscience Research Institute',
    category: 'Ministry & Heritage',
  },

  // November
  {
    id: 'nov-06-wop',
    month: 11,
    startDate: '2027-11-06',
    endDate: '2027-11-13',
    title: 'Annual Week of Prayer',
    department: 'General Conference',
    category: 'Prayer & Revival',
  },
  {
    id: 'nov-13-sacrifice',
    month: 11,
    startDate: '2027-11-13',
    title: 'Annual Sacrifice Offering (Global Mission)',
    department: 'Adventist Mission',
    category: 'Special Offering',
  },
  {
    id: 'nov-13-ewop',
    month: 11,
    startDate: '2027-11-13',
    endDate: '2027-11-19',
    title: 'e-Week of Prayer for Youth and Young Adults',
    department: 'Youth Ministries',
    category: 'Youth & Children',
  },
  {
    id: 'nov-20-orphans',
    month: 11,
    startDate: '2027-11-20',
    title: 'World Orphans & Vulnerable Children Day',
    department: 'Children’s Ministries & ADRA',
    category: 'Family & Health',
  },
  {
    id: 'nov-27-hiv',
    month: 11,
    startDate: '2027-11-27',
    title: 'HIV/AIDS Awareness Sabbath',
    department: 'Health Ministries',
    category: 'Family & Health',
  },
  {
    id: 'nov-27-stewardship-week',
    month: 11,
    startDate: '2027-11-27',
    endDate: '2027-12-04',
    title: 'Stewardship Revival Week',
    department: 'Stewardship Ministries',
    category: 'Prayer & Revival',
  },

  // December
  {
    id: 'dec-04-stewardship',
    month: 12,
    startDate: '2027-12-04',
    title: 'Annual Stewardship Sabbath',
    department: 'Stewardship Ministries',
    category: 'Ministry & Heritage',
    note: 'Concludes Stewardship Revival Week.',
  },
  {
    id: 'dec-11-health',
    month: 12,
    startDate: '2027-12-11',
    title: 'Health Emphasis Sabbath',
    department: 'Health Ministries',
    category: 'Family & Health',
  },
];
