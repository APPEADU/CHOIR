import { SystemSettings, UserRole } from '../types';

export const DEFAULT_IMAGES = {
  logo: '/src/assets/images/aesdac_choir_logo_1798329010713.jpg',
  banner: '/src/assets/images/aesdac_hero_banner_1798329011856.jpg',
  groupPhoto: '/src/assets/images/aesdac_choir_group_1798329011490.jpg',
  rehearsal: '/src/assets/images/aesdac_rehearsal_moment_1798329012461.jpg',
  concert: '/src/assets/images/aesdac_concert_worship_1798329012443.jpg',
  archive: '/src/assets/images/aesdac_archive_heritage_1798329012400.jpg',
};

export const DEFAULT_SETTINGS: SystemSettings = {
  choirName: 'AESDAC CHOIR',
  churchName: 'Ashongman Estate Seventh-day Adventist Church',
  tagline: 'Singing the Everlasting Gospel in Harmony, Holiness & Service',
  welcomeTitle: 'Welcome to Ashongman Estate SDA Church Choir',
  welcomeMessage:
    'We are a Christ-centred musical ministry committed to uplifting worship, disciplined fellowship, and proclaiming the Three Angels’ Messages through sacred choral excellence in Accra, Ghana. Every Sabbath and every season, our voices unite in praise to God.',
  greetingCall1: 'Sing:',
  greetingResponse1: 'I Will Go!',
  greetingCall2: 'Sing:',
  greetingResponse2: 'Chosen For Mission!',
  greetingCall3: 'Sing:',
  greetingResponse3: 'To Win Souls For Christ!',
  logoUrl: DEFAULT_IMAGES.logo,
  bannerUrl: DEFAULT_IMAGES.banner,
  bannerPos: '50% 45%',
  bannerZoom: 1,
  groupPhotoUrl: DEFAULT_IMAGES.groupPhoto,
  groupPhotoPos: '50% 35%',
  groupPhotoZoom: 1,
  momoNetwork: 'MTN Mobile Money',
  momoNumber: '0597434742',
  momoAccountName: 'ASHONGMAN ESTATE SDA CHURCH',
  contactPhone: '+233 59 743 4742',
  contactEmail: 'choir@ashongmanestatesda.org',
  location: 'Ashongman Estate, Greater Accra Region, Ghana',
  rehearsalSchedule: 'Thursdays, 7:00 PM – 9:00 PM (every week)',
};

export const ALL_ROLES: UserRole[] = [
  'System Administrator',
  'Choir Leader',
  'Choir Secretary',
  'Choir Treasurer',
  'Choir Chaplain',
  'Choir Librarian',
  'Organist',
  'Choir Director',
  'Music Director',
  'Elder in Charge',
  'Robe Overseer',
  'Disciplinary Committee Member',
  'General Member',
];

export const ROLE_RESPONSIBILITIES: Record<UserRole, string> = {
  'System Administrator': 'Complete system administration, accounts, roles, branding, backups, and audit oversight.',
  'Choir Leader': 'Overall supervision, coordination of executives and committees, and management reports.',
  'Choir Secretary': 'Membership registration, attendance recording, programme scheduling, minutes, and announcements.',
  'Choir Treasurer': 'Income and expenditure ledgers, Mobile Money verification, receipts, and financial statements.',
  'Choir Chaplain': 'Spiritual programmes, devotionals, prayer sessions, and member welfare care.',
  'Choir Librarian': 'Digital music library, lyrics, musical scores, audio recordings, and archive organisation.',
  'Organist': 'Accompaniment coordination, musical schedules, and assigned repertoire.',
  'Choir Director': 'Directing rehearsals, vocal drills, and choir worship performances.',
  'Music Director': 'Musical standards, repertoire planning, arrangements, and song selection.',
  'Elder in Charge': 'Church board oversight, spiritual governance, and access to executive reports.',
  'Robe Overseer': 'Robe inventory, distribution, returns, cleaning, and maintenance records.',
  'Disciplinary Committee Member': 'Confidential disciplinary cases, investigations, hearings, and resolutions.',
  'General Member': 'Personal dashboard, schedules, attendance visibility, approved music, payments, and receipts.',
};

export const PROGRAMME_CATEGORIES = [
  'Sabbath Worship & Church Service',
  'Concert',
  'Wedding',
  'Funeral',
  'Musical Festival',
  'Evangelistic Programme',
  'Church Anniversary',
  'Choir Anniversary',
  'Retreat',
  'Conference',
  'Outreach Programme',
  'Special Ministration',
  'Other Choir Activity',
];

export const INCOME_CATEGORIES = [
  'Monthly Choir Dues',
  'Annual Choir Dues',
  'Registration Fees',
  'Donations',
  'Fundraising Proceeds',
  'Concert Proceeds',
  'Welfare Contributions',
  'Special Programme Contributions',
  'Other Income',
];

export const EXPENSE_CATEGORIES = [
  'Transportation',
  'Feeding',
  'Musical Instruments',
  'Choir Robes',
  'Music Materials',
  'Accommodation',
  'Programme Organisation',
  'Maintenance',
  'Welfare',
  'Administration',
  'Other Approved Expenses',
];

export const PAYMENT_PURPOSES = [
  'Monthly Choir Dues',
  'Annual Choir Dues',
  'Registration Fees',
  'Choir Robe Contributions',
  'Concert Contributions',
  'Transportation Contributions',
  'Feeding Contributions',
  'Welfare Contributions',
  'Special Programme Contributions',
  'Fundraising Contributions',
  'Donations',
  'Musical Instrument Contributions',
  'OTHER – SPECIFY PAYMENT PURPOSE',
];

export interface MomoNetworkOption {
  value: string;
  label: string;
  ussd: string;
  color: string;
  steps: (recipientNumber: string, recipientName: string, amount: string) => string[];
}

export const MOMO_NETWORKS: MomoNetworkOption[] = [
  {
    value: 'MTN Mobile Money',
    label: 'MTN Mobile Money (MTN MoMo)',
    ussd: '*170#',
    color: 'from-[#FFCC00]/25 via-[#FFFBEB] to-white border-amber-300',
    steps: (num, name, amt) => [
      'Dial *170# on your MTN phone.',
      'Select 1 (Transfer Money) → 1 (MoMo User).',
      `Enter recipient number: ${num} (re-enter to confirm).`,
      `Enter amount: GHS ${amt || '0.00'}.`,
      `Confirm the account name reads "${name}" before entering your MoMo PIN.`,
    ],
  },
  {
    value: 'Telecel Cash',
    label: 'Telecel Cash (formerly Vodafone Cash)',
    ussd: '*110#',
    color: 'from-[#E60000]/10 via-[#FFF5F5] to-white border-rose-300',
    steps: (num, name, amt) => [
      'Dial *110# on your Telecel phone.',
      'Select 1 (Send Money) → 2 (Other Networks) → MTN.',
      `Enter recipient number: ${num}.`,
      `Enter amount: GHS ${amt || '0.00'}.`,
      `Confirm the account name reads "${name}" before entering your Telecel Cash PIN.`,
    ],
  },
  {
    value: 'AirtelTigo Money',
    label: 'AirtelTigo Money (ATMoney)',
    ussd: '*110#',
    color: 'from-[#0057B8]/10 via-[#EFF6FF] to-white border-blue-300',
    steps: (num, name, amt) => [
      'Dial *110# on your AirtelTigo phone.',
      'Select 1 (Send Money) → 3 (Other Networks) → MTN.',
      `Enter recipient number: ${num}.`,
      `Enter amount: GHS ${amt || '0.00'}.`,
      `Confirm the account name reads "${name}" before entering your ATMoney PIN.`,
    ],
  },
];

export const MUSIC_CATEGORIES = [
  'Hymns',
  'Anthems',
  'Gospel Songs',
  'Choral Arrangements',
  'Special Occasion Songs',
  'Contemporary Christian Music',
];

export const ANNOUNCEMENT_CATEGORIES = [
  'General Announcements',
  'Rehearsal Reminders',
  'Programme Notifications',
  'Meeting Reminders',
  'Financial Updates',
  'Instructions',
  'Emergency Notices',
];

export const WELFARE_CATEGORIES = [
  'Birthday',
  'Member Visitation',
  'Bereavement Support',
  'Illness Assistance',
  'Marriage Celebration',
  'New Baby Celebration',
  'Welfare Contribution',
  'Emergency Support',
];

export const MEETING_CATEGORIES = [
  'Executive Meeting',
  'General Choir Meeting',
  'Music Committee Meeting',
  'Disciplinary Committee Meeting',
  'Special Meeting',
];

export const GALLERY_ALBUM_CATEGORIES = [
  'Church Services',
  'Sabbath Worship',
  'Concerts',
  'Musical Festivals',
  'Evangelistic Programmes',
  'Weddings',
  'Funerals',
  'Church Anniversaries',
  'Choir Anniversaries',
  'Retreats',
  'Conferences',
  'Outreach Programmes',
  'Other Choir Activities',
];

export const ROLE_GROUPS = {
  executive: ['System Administrator', 'Choir Leader', 'Choir Secretary', 'Choir Treasurer', 'Elder in Charge'] as UserRole[],
  memberManagers: ['System Administrator', 'Choir Leader', 'Choir Secretary', 'Elder in Charge'] as UserRole[],
  attendanceStaff: ['System Administrator', 'Choir Leader', 'Choir Secretary', 'Choir Director', 'Music Director', 'Elder in Charge'] as UserRole[],
  financeStaff: ['System Administrator', 'Choir Treasurer', 'Choir Leader', 'Elder in Charge'] as UserRole[],
  musicStaff: ['System Administrator', 'Choir Librarian', 'Music Director', 'Choir Director', 'Organist', 'Choir Leader'] as UserRole[],
  robeStaff: ['System Administrator', 'Robe Overseer', 'Choir Leader', 'Choir Secretary'] as UserRole[],
  disciplinaryStaff: ['System Administrator', 'Disciplinary Committee Member', 'Elder in Charge', 'Choir Leader'] as UserRole[],
  welfareStaff: ['System Administrator', 'Choir Chaplain', 'Choir Leader', 'Choir Secretary', 'Choir Treasurer', 'Elder in Charge'] as UserRole[],
  galleryStaff: ['System Administrator', 'Choir Leader', 'Choir Secretary', 'Choir Librarian'] as UserRole[],
  officeReportRoles: ALL_ROLES.filter((r) => r !== 'General Member'),
  officeReportHub: ['System Administrator', 'Choir Leader', 'Choir Secretary'] as UserRole[],
};
