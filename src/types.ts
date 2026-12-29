export type UserRole =
  | 'System Administrator'
  | 'Choir Leader'
  | 'Choir Secretary'
  | 'Choir Treasurer'
  | 'Choir Chaplain'
  | 'Choir Librarian'
  | 'Organist'
  | 'Choir Director'
  | 'Music Director'
  | 'Elder in Charge'
  | 'Robe Overseer'
  | 'Disciplinary Committee Member'
  | 'General Member';

export type VoiceCategory = 'Soprano' | 'Alto' | 'Tenor' | 'Bass';
export type MemberStatus = 'Active' | 'Inactive' | 'Suspended' | 'Resigned';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  membershipId?: string;
  status: 'active' | 'suspended' | 'pending';
  photoUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ExternalAccessEmail {
  email: string;
  fullName: string;
  role: Exclude<UserRole, 'System Administrator'>;
  status: 'Active' | 'Inactive' | 'Suspended';
  position?: string;
  affiliation?: string;
  leadershipId?: string;
  updatedAt?: string;
}

export interface OfficeReportMetric {
  label: string;
  value: string;
}

export type OfficeReportStatus = 'Draft' | 'Submitted' | 'Reviewed' | 'Needs Revision';

export interface OfficeReport {
  id: string;
  title: string;
  officeRole: Exclude<UserRole, 'General Member'>;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  summary: string;
  highlights?: string;
  challenges?: string;
  metrics: OfficeReportMetric[];
  status: OfficeReportStatus;
  authorUid: string;
  authorName: string;
  submittedAt?: string;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ChoirMember {
  id: string;
  membershipId: string;
  authUid?: string;
  fullName: string;
  photoUrl?: string;
  gender: 'Male' | 'Female';
  dateOfBirth?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  nextOfKin?: string;
  dateJoined?: string;
  voiceCategory: VoiceCategory;
  musicalExperience?: string;
  specialSkills?: string;
  status: MemberStatus;
  consentGallery?: boolean;
  isDemo?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MemberDirectoryEntry {
  id: string;
  membershipId: string;
  fullName: string;
  voiceCategory: VoiceCategory;
  photoUrl?: string;
  status: MemberStatus;
  consentGallery: boolean;
  isDemo?: boolean;
}

export interface LeadershipAppointment {
  id: string;
  position: string;
  officerName: string;
  membershipId?: string;
  photoUrl?: string;
  appointmentDate?: string;
  termStart: string;
  termEnd?: string;
  status: 'Current' | 'Historical' | 'Transitioned';
  responsibilities?: string;
  committee?: string;
  isExternal?: boolean;
  affiliation?: string;
  hasPortalAccess?: boolean;
  portalRole?: UserRole;
  isDemo?: boolean;
}

export interface Programme {
  id: string;
  title: string;
  category: string;
  date: string; // YYYY-MM-DD
  startTime?: string;
  endTime?: string;
  venue: string;
  description?: string;
  dressCode?: string;
  organisingCommittee?: string;
  budget?: number;
  status: 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';
  assignedSongs?: string[];
  confirmedMemberIds?: string[];
  isPublic?: boolean;
  isDemo?: boolean;
}

export interface Rehearsal {
  id: string;
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  venue: string;
  director?: string;
  songs?: string[];
  instructions?: string;
  feedback?: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  isDemo?: boolean;
}

export interface AttendanceRecord {
  id: string;
  eventId: string;
  eventTitle: string;
  eventType?: 'Rehearsal' | 'Programme' | 'Meeting' | 'Church Service';
  eventDate: string;
  memberDocId?: string;
  membershipId: string;
  memberName: string;
  authUid?: string;
  voiceCategory?: VoiceCategory;
  status: AttendanceStatus;
  notes?: string;
  recordedBy?: string;
  updatedAt?: string;
  isDemo?: boolean;
}

export interface AttendanceRequest {
  id: string;
  attendanceId: string;
  eventTitle?: string;
  eventDate?: string;
  currentStatus?: AttendanceStatus;
  requestedStatus: AttendanceStatus;
  reason: string;
  memberName?: string;
  membershipId?: string;
  authUid: string;
  requestStatus: 'Pending' | 'Approved' | 'Declined';
  secretaryNote?: string;
  createdAt?: string;
}

export interface FinancialTransaction {
  id: string;
  type: 'income' | 'expense';
  date: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod?: string;
  party?: string;
  reference?: string;
  recordedBy?: string;
  approvalStatus: 'Approved' | 'Pending' | 'Rejected';
  createdAt?: string;
  isDemo?: boolean;
}

export interface MemberDue {
  id: string;
  membershipId: string;
  memberName?: string;
  authUid?: string;
  title: string;
  period?: string;
  amountDue: number;
  amountPaid: number;
  status: 'Unpaid' | 'Partial' | 'Paid';
  isDemo?: boolean;
}

export interface PaymentSubmission {
  id: string;
  membershipId: string;
  memberName: string;
  authUid?: string;
  purpose: string;
  customPurpose?: string;
  description?: string;
  amount: number;
  paymentDate?: string;
  paymentMethod?: string;
  payerPhone?: string;
  transactionRef: string;
  evidenceUrl?: string;
  status: 'Pending Verification' | 'Approved' | 'Rejected';
  remarks?: string;
  verifiedBy?: string;
  receiptNumber?: string;
  createdAt?: string;
  isDemo?: boolean;
}

export interface Receipt {
  id: string;
  receiptNumber: string;
  paymentId: string;
  membershipId: string;
  memberName?: string;
  authUid?: string;
  purpose?: string;
  amount: number;
  transactionRef?: string;
  issuedDate: string;
  issuedBy?: string;
  isDemo?: boolean;
}

export interface MusicResource {
  id: string;
  title: string;
  composer: string;
  category: string;
  language?: string;
  difficulty?: 'Beginner' | 'Intermediate' | 'Advanced';
  voiceArrangements?: string;
  lyrics?: string;
  scoreUrl?: string;
  scoreFileName?: string;
  scoreFileSize?: number;
  scoreChunkCount?: number;
  scoreMimeType?: string;
  audioUrl?: string;
  videoUrl?: string;
  approved: boolean;
  createdAt?: string;
  isDemo?: boolean;
}

export interface DisciplinaryCase {
  id: string;
  caseNumber: string;
  subjectName: string;
  membershipId?: string;
  category?: string;
  incidentDate: string;
  description?: string;
  panel?: string;
  hearingDate?: string;
  findings?: string;
  outcome?: string;
  status: 'Open' | 'Under Investigation' | 'Hearing Scheduled' | 'Resolved' | 'Appealed' | 'Closed';
  createdAt?: string;
  isDemo?: boolean;
}

export interface Robe {
  id: string;
  robeId: string;
  type: string;
  size: 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';
  colour?: string;
  condition: 'Excellent' | 'Good' | 'Needs Repair' | 'Damaged' | 'Missing';
  status: 'Available' | 'Issued' | 'Maintenance' | 'Missing';
  issuedToName?: string;
  issuedToId?: string;
  dateIssued?: string;
  dueReturnDate?: string;
  maintenanceNote?: string;
  isDemo?: boolean;
}

export interface Meeting {
  id: string;
  title: string;
  category: string;
  date: string;
  time?: string;
  venue?: string;
  agenda?: string;
  minutes?: string;
  resolutions?: string;
  actionItems?: string;
  confidential?: boolean;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  isDemo?: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  category: string;
  body: string;
  audience: string;
  authorName?: string;
  date: string;
  isPinned?: boolean;
  createdAt?: string;
  isDemo?: boolean;
}

export interface WelfareRecord {
  id: string;
  memberName: string;
  membershipId?: string;
  category: string;
  date: string;
  description?: string;
  amountSupport?: number;
  status: 'Planned' | 'Active' | 'Completed';
  isDemo?: boolean;
}

export interface GalleryAlbum {
  id: string;
  title: string;
  category: string;
  date: string;
  venue?: string;
  coverUrl?: string;
  description?: string;
  isApproved: boolean;
  isDemo?: boolean;
}

export interface GalleryMedia {
  id: string;
  albumId?: string;
  type: 'photo' | 'video';
  title: string;
  caption?: string;
  url: string;
  date: string;
  venue?: string;
  featuredOnHome?: boolean;
  isDemo?: boolean;
}

export interface ArchiveItem {
  id: string;
  year: string;
  title: string;
  category: string;
  description?: string;
  imageUrl?: string;
  isDemo?: boolean;
}

export interface AuditLog {
  id: string;
  action: string;
  module: string;
  details?: string;
  actorUid: string;
  actorName: string;
  timestamp: string;
}

export interface SystemSettings {
  choirName: string;
  churchName?: string;
  tagline?: string;
  welcomeTitle?: string;
  welcomeMessage?: string;
  greetingCall1?: string;
  greetingResponse1?: string;
  greetingCall2?: string;
  greetingResponse2?: string;
  greetingCall3?: string;
  greetingResponse3?: string;
  logoUrl?: string;
  bannerUrl?: string;
  bannerPos?: string;
  bannerZoom?: number;
  groupPhotoUrl?: string;
  groupPhotoPos?: string;
  groupPhotoZoom?: number;
  momoNetwork?: string;
  momoNumber: string;
  momoAccountName: string;
  contactPhone?: string;
  contactEmail?: string;
  location?: string;
  rehearsalSchedule?: string;
}

export type AppRoute =
  | 'home'
  | 'dashboard'
  | 'members'
  | 'leadership'
  | 'programmes'
  | 'attendance'
  | 'finance'
  | 'payments'
  | 'music'
  | 'worship-resources'
  | 'robes'
  | 'meetings'
  | 'announcements'
  | 'welfare'
  | 'disciplinary'
  | 'gallery-members'
  | 'gallery-events'
  | 'gallery-archives'
  | 'reports'
  | 'settings';
