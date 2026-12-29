import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  ClipboardList,
  Edit2,
  Eye,
  FilePlus2,
  RefreshCw,
  Send,
  Trash2,
  AlertCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ROLE_GROUPS } from '../../lib/constants';
import {
  AttendanceRecord,
  ChoirMember,
  DisciplinaryCase,
  FinancialTransaction,
  Meeting,
  MusicResource,
  OfficeReport,
  OfficeReportMetric,
  OfficeReportStatus,
  PaymentSubmission,
  Programme,
  Receipt,
  Rehearsal,
  Robe,
  UserRole,
  WelfareRecord,
} from '../../types';
import {
  canAccess,
  formatDateGH,
  formatGHS,
  logAudit,
  safeDocId,
  todayISO,
} from '../../lib/utils';
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/exports';
import {
  EmptyState,
  ExportMenu,
  Modal,
  PrimaryButton,
  SecondaryButton,
  inputClass,
  labelClass,
} from '../UI';

type OfficeRole = Exclude<UserRole, 'General Member'>;

const ALL_OFFICE_ROLES = ROLE_GROUPS.officeReportRoles as OfficeRole[];

function startOfCurrentMonthISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

function defaultPeriodLabel(start: string, end: string): string {
  if (!start || !end) return 'Reporting Period';
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) {
    return `${formatDateGH(start)} – ${formatDateGH(end)}`;
  }
  if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) {
    return s.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }
  return `${formatDateGH(start)} – ${formatDateGH(end)}`;
}

function inRange(dateStr: string | undefined, start: string, end: string): boolean {
  if (!dateStr) return false;
  const d = dateStr.slice(0, 10);
  if (start && d < start) return false;
  if (end && d > end) return false;
  return true;
}

const STATUS_STYLE: Record<OfficeReportStatus, string> = {
  Draft: 'text-slate-600 bg-slate-100 border-slate-200',
  Submitted: 'text-blue-800 bg-blue-50 border-blue-200',
  Reviewed: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  'Needs Revision': 'text-amber-800 bg-amber-50 border-amber-200',
};

const OFFICE_DESCRIPTIONS: Record<OfficeRole, string> = {
  'System Administrator': 'Cross-system administration, accounts, audit, and operational readiness.',
  'Choir Leader': 'Overall supervision, executive coordination, programmes, and attendance oversight.',
  'Choir Secretary': 'Membership register, attendance logs, meetings, minutes, and correspondence.',
  'Choir Treasurer': 'Income, expenditure, Mobile Money verification, receipts, and treasury balance.',
  'Choir Chaplain': 'Spiritual care, visitation, birthdays, bereavement, and welfare support.',
  'Choir Librarian': 'Music catalogue, approved scores, repertoire categories, and library updates.',
  Organist: 'Accompaniment readiness, rehearsals, programmes, and assigned music repertoire.',
  'Choir Director': 'Rehearsals conducted, vocal preparation, attendance rates, and performances.',
  'Music Director': 'Musical standards, repertoire planning, rehearsals, and programme readiness.',
  'Elder in Charge': 'Church board oversight, governance, spiritual direction, and choir health.',
  'Robe Overseer': 'Robe stock counts, issued items, maintenance needs, and missing garments.',
  'Disciplinary Committee Member': 'Aggregate disciplinary case counts only (confidential details kept private).',
};

async function computeOfficeMetrics(
  officeRole: OfficeRole,
  callerRole: UserRole,
  periodStart: string,
  periodEnd: string
): Promise<{ metrics: OfficeReportMetric[]; draftSummary: string }> {
  const canMembers =
    canAccess(callerRole, ROLE_GROUPS.memberManagers) ||
    canAccess(callerRole, ROLE_GROUPS.financeStaff) ||
    canAccess(callerRole, ROLE_GROUPS.attendanceStaff) ||
    canAccess(callerRole, ROLE_GROUPS.robeStaff) ||
    canAccess(callerRole, ROLE_GROUPS.welfareStaff);
  const canAttendance =
    canAccess(callerRole, ROLE_GROUPS.attendanceStaff) ||
    canAccess(callerRole, ROLE_GROUPS.executive);
  const canFinance = canAccess(callerRole, ROLE_GROUPS.financeStaff);
  const canMusicAll = canAccess(callerRole, ROLE_GROUPS.musicStaff);
  const canWelfare = canAccess(callerRole, ROLE_GROUPS.welfareStaff);
  const canDisciplinary = canAccess(callerRole, ROLE_GROUPS.disciplinaryStaff);
  const canMeetingsAll =
    canAccess(callerRole, ROLE_GROUPS.executive) ||
    canAccess(callerRole, ROLE_GROUPS.disciplinaryStaff);

  const safeList = async <T,>(
    needed: boolean,
    promise: Promise<{ docs: Array<{ id: string; data: () => unknown }> }>
  ): Promise<T[]> => {
    if (!needed) return [];
    try {
      const snap = await promise;
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
    } catch {
      return [];
    }
  };

  const needsMembers =
    ['System Administrator', 'Choir Leader', 'Choir Secretary', 'Choir Chaplain', 'Elder in Charge'].includes(
      officeRole
    ) && canMembers;
  const needsAttendance =
    ['System Administrator', 'Choir Leader', 'Choir Secretary', 'Choir Director', 'Music Director', 'Elder in Charge'].includes(
      officeRole
    ) && canAttendance;
  const needsRehearsals = [
    'System Administrator',
    'Choir Leader',
    'Choir Secretary',
    'Choir Director',
    'Music Director',
    'Organist',
    'Elder in Charge',
  ].includes(officeRole);
  const needsProgrammes = [
    'System Administrator',
    'Choir Leader',
    'Choir Secretary',
    'Choir Director',
    'Music Director',
    'Organist',
    'Elder in Charge',
  ].includes(officeRole);
  const needsFinance =
    ['System Administrator', 'Choir Treasurer', 'Elder in Charge', 'Choir Leader'].includes(officeRole) &&
    canFinance;
  const needsMusic = [
    'System Administrator',
    'Choir Librarian',
    'Music Director',
    'Organist',
    'Choir Director',
  ].includes(officeRole);
  const needsRobes = ['System Administrator', 'Robe Overseer', 'Choir Leader', 'Choir Secretary'].includes(
    officeRole
  );
  const needsWelfare = ['System Administrator', 'Choir Chaplain', 'Elder in Charge'].includes(officeRole) && canWelfare;
  const needsMeetings = ['System Administrator', 'Choir Secretary', 'Choir Leader', 'Elder in Charge'].includes(
    officeRole
  );
  const needsDisciplinary =
    ['System Administrator', 'Disciplinary Committee Member', 'Elder in Charge'].includes(officeRole) &&
    canDisciplinary;

  const [
    members,
    attendance,
    rehearsals,
    programmes,
    income,
    expenses,
    payments,
    receipts,
    music,
    robes,
    welfare,
    meetings,
    cases,
  ] = await Promise.all([
    safeList<ChoirMember>(needsMembers, getDocs(query(collection(db, 'members'), limit(400)))),
    safeList<AttendanceRecord>(needsAttendance, getDocs(query(collection(db, 'attendance'), limit(600)))),
    safeList<Rehearsal>(
      needsRehearsals,
      getDocs(
        query(
          collection(db, 'rehearsals'),
          where('status', 'in', ['Scheduled', 'Completed', 'Cancelled']),
          limit(200)
        )
      )
    ),
    safeList<Programme>(needsProgrammes, getDocs(query(collection(db, 'programmes'), limit(200)))),
    safeList<FinancialTransaction>(needsFinance, getDocs(query(collection(db, 'income'), limit(300)))),
    safeList<FinancialTransaction>(needsFinance, getDocs(query(collection(db, 'expenses'), limit(300)))),
    safeList<PaymentSubmission>(needsFinance, getDocs(query(collection(db, 'payments'), limit(300)))),
    safeList<Receipt>(needsFinance, getDocs(query(collection(db, 'receipts'), limit(300)))),
    safeList<MusicResource>(
      needsMusic,
      canMusicAll
        ? getDocs(query(collection(db, 'musicResources'), limit(300)))
        : getDocs(query(collection(db, 'musicResources'), where('approved', '==', true), limit(300)))
    ),
    safeList<Robe>(
      needsRobes,
      getDocs(
        query(
          collection(db, 'robes'),
          where('status', 'in', ['Available', 'Issued', 'Maintenance', 'Missing']),
          limit(300)
        )
      )
    ),
    safeList<WelfareRecord>(needsWelfare, getDocs(query(collection(db, 'welfare'), limit(250)))),
    safeList<Meeting>(
      needsMeetings,
      canMeetingsAll
        ? getDocs(query(collection(db, 'meetings'), limit(200)))
        : getDocs(query(collection(db, 'meetings'), where('confidential', '==', false), limit(200)))
    ),
    safeList<DisciplinaryCase>(
      needsDisciplinary,
      getDocs(query(collection(db, 'disciplinaryCases'), limit(200)))
    ),
  ]);

  const attInRange = attendance.filter((a) => inRange(a.eventDate, periodStart, periodEnd));
  const attCount = attInRange.length;
  const attPresent = attInRange.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
  const attRate = attCount > 0 ? Math.round((attPresent / attCount) * 100) : 0;

  const rehInRange = rehearsals.filter((r) => inRange(r.date, periodStart, periodEnd));
  const progInRange = programmes.filter((p) => inRange(p.date, periodStart, periodEnd));
  const meetInRange = meetings.filter((m) => inRange(m.date, periodStart, periodEnd));
  const incInRange = income.filter((x) => inRange(x.date, periodStart, periodEnd));
  const expInRange = expenses.filter((x) => inRange(x.date, periodStart, periodEnd));
  const payInRange = payments.filter((p) => inRange(p.paymentDate, periodStart, periodEnd));
  const recInRange = receipts.filter((r) => inRange(r.issuedDate, periodStart, periodEnd));
  const welfareInRange = welfare.filter((w) => inRange(w.date, periodStart, periodEnd));

  const sumAmt = (arr: Array<{ amount?: number }>) => arr.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const activeMembers = members.filter((m) => m.status === 'Active').length;
  const newMembers = members.filter((m) => inRange(m.dateJoined, periodStart, periodEnd)).length;

  const metrics: OfficeReportMetric[] = [];
  let draftSummary = '';

  switch (officeRole) {
    case 'Choir Treasurer': {
      const inc = sumAmt(incInRange);
      const exp = sumAmt(expInRange);
      const pendingPay = payInRange.filter((p) => p.status === 'Pending Verification').length;
      metrics.push(
        { label: 'Income (Period)', value: formatGHS(inc) },
        { label: 'Expenditure (Period)', value: formatGHS(exp) },
        { label: 'Net Period Balance', value: formatGHS(inc - exp) },
        { label: 'Payments Pending', value: String(pendingPay) },
        { label: 'Receipts Issued', value: String(recInRange.length) },
        { label: 'Total Ledger Entries', value: String(incInRange.length + expInRange.length) }
      );
      draftSummary = `During this period, the Treasurer's office recorded ${formatGHS(inc)} in income and ${formatGHS(exp)} in expenditure, leaving a net balance of ${formatGHS(inc - exp)}. ${recInRange.length} official receipt(s) were issued and ${pendingPay} Mobile Money submission(s) await verification.`;
      break;
    }
    case 'Choir Chaplain': {
      const completed = welfareInRange.filter((w) => w.status === 'Completed').length;
      const supportTotal = welfareInRange.reduce((s, w) => s + (Number(w.amountSupport) || 0), 0);
      const visitations = welfareInRange.filter((w) => w.category === 'Member Visitation').length;
      const bereavement = welfareInRange.filter((w) => w.category === 'Bereavement Support').length;
      metrics.push(
        { label: 'Welfare Cases (Period)', value: String(welfareInRange.length) },
        { label: 'Completed Care Actions', value: String(completed) },
        { label: 'Visitations Logged', value: String(visitations) },
        { label: 'Bereavement Support', value: String(bereavement) },
        { label: 'Total Support Value', value: formatGHS(supportTotal) },
        { label: 'Active Members', value: String(activeMembers) }
      );
      draftSummary = `The Chaplaincy office logged ${welfareInRange.length} welfare and pastoral care record(s) during the period, including ${visitations} visitation(s) and ${bereavement} bereavement support entry(ies), with ${completed} completed action(s).`;
      break;
    }
    case 'Choir Librarian': {
      const approved = music.filter((m) => m.approved).length;
      const pending = music.length - approved;
      const categories = new Set(music.map((m) => m.category)).size;
      metrics.push(
        { label: 'Total Music Resources', value: String(music.length) },
        { label: 'Approved Scores', value: String(approved) },
        { label: 'Pending Approval', value: String(pending) },
        { label: 'Music Categories', value: String(categories) }
      );
      draftSummary = `The Music Library currently holds ${music.length} catalogued resource(s) across ${categories} category(ies), with ${approved} approved for choir use and ${pending} awaiting review.`;
      break;
    }
    case 'Organist': {
      const approved = music.filter((m) => m.approved).length;
      metrics.push(
        { label: 'Rehearsals (Period)', value: String(rehInRange.length) },
        { label: 'Programmes (Period)', value: String(progInRange.length) },
        { label: 'Available Approved Music', value: String(approved) }
      );
      draftSummary = `Accompaniment covered ${rehInRange.length} scheduled rehearsal(s) and ${progInRange.length} programme(s) during this period, drawing from ${approved} approved score(s) in the music library.`;
      break;
    }
    case 'Choir Director': {
      const completedReh = rehInRange.filter((r) => r.status === 'Completed').length;
      metrics.push(
        { label: 'Rehearsals (Period)', value: String(rehInRange.length) },
        { label: 'Completed Rehearsals', value: String(completedReh) },
        { label: 'Attendance Rate', value: `${attRate}%` },
        { label: 'Attendance Entries', value: String(attCount) },
        { label: 'Programmes (Period)', value: String(progInRange.length) },
        { label: 'Approved Repertoire', value: String(music.filter((m) => m.approved).length) }
      );
      draftSummary = `The Choir Director's office coordinated ${rehInRange.length} rehearsal(s) (${completedReh} completed) and ${progInRange.length} programme(s), achieving an attendance rate of ${attRate}% across ${attCount} logged entry(ies).`;
      break;
    }
    case 'Music Director': {
      const approved = music.filter((m) => m.approved).length;
      const pending = music.length - approved;
      metrics.push(
        { label: 'Total Repertoire Items', value: String(music.length) },
        { label: 'Approved Scores', value: String(approved) },
        { label: 'Pending Review', value: String(pending) },
        { label: 'Rehearsals (Period)', value: String(rehInRange.length) },
        { label: 'Programmes (Period)', value: String(progInRange.length) },
        { label: 'Attendance Rate', value: `${attRate}%` }
      );
      draftSummary = `The Music Director's office oversaw ${rehInRange.length} rehearsal(s) and ${progInRange.length} programme(s), maintaining ${approved} approved music resource(s) (${pending} pending review) with a ${attRate}% rehearsal attendance rate.`;
      break;
    }
    case 'Robe Overseer': {
      const avail = robes.filter((r) => r.status === 'Available').length;
      const issued = robes.filter((r) => r.status === 'Issued').length;
      const maint = robes.filter((r) => r.status === 'Maintenance').length;
      const missing = robes.filter((r) => r.status === 'Missing').length;
      metrics.push(
        { label: 'Total Robes', value: String(robes.length) },
        { label: 'Available', value: String(avail) },
        { label: 'Issued to Members', value: String(issued) },
        { label: 'Under Maintenance', value: String(maint) },
        { label: 'Missing', value: String(missing) }
      );
      draftSummary = `Current choir robe inventory stands at ${robes.length} item(s): ${avail} available, ${issued} issued, ${maint} in maintenance, and ${missing} reported missing.`;
      break;
    }
    case 'Disciplinary Committee Member': {
      const open = cases.filter((c) => ['Open', 'Under Investigation', 'Hearing Scheduled'].includes(c.status)).length;
      const resolved = cases.filter((c) => c.status === 'Resolved' || c.status === 'Closed').length;
      const appealed = cases.filter((c) => c.status === 'Appealed').length;
      metrics.push(
        { label: 'Total Cases Logged', value: String(cases.length) },
        { label: 'Open / Under Review', value: String(open) },
        { label: 'Resolved / Closed', value: String(resolved) },
        { label: 'Appealed', value: String(appealed) }
      );
      draftSummary = `Confidential summary (names omitted): ${cases.length} total disciplinary case(s) recorded — ${open} open or under review, ${resolved} resolved/closed, and ${appealed} appealed.`;
      break;
    }
    case 'Elder in Charge': {
      const inc = sumAmt(incInRange);
      const exp = sumAmt(expInRange);
      const openCases = cases.filter((c) => ['Open', 'Under Investigation', 'Hearing Scheduled'].includes(c.status)).length;
      metrics.push(
        { label: 'Active Members', value: String(activeMembers) },
        { label: 'Attendance Rate', value: `${attRate}%` },
        { label: 'Programmes (Period)', value: String(progInRange.length) },
        { label: 'Meetings (Period)', value: String(meetInRange.length) },
        { label: 'Net Period Balance', value: formatGHS(inc - exp) },
        { label: 'Open Disciplinary Cases', value: String(openCases) }
      );
      draftSummary = `Oversight summary for the period: ${activeMembers} active member(s), ${attRate}% attendance rate, ${progInRange.length} programme(s), ${meetInRange.length} meeting(s), net treasury position of ${formatGHS(inc - exp)}, and ${openCases} open disciplinary matter(s).`;
      break;
    }
    case 'Choir Secretary': {
      metrics.push(
        { label: 'Total Members', value: String(members.length) },
        { label: 'Active Members', value: String(activeMembers) },
        { label: 'New Registrations', value: String(newMembers) },
        { label: 'Attendance Rate', value: `${attRate}%` },
        { label: 'Meetings (Period)', value: String(meetInRange.length) },
        { label: 'Programmes (Period)', value: String(progInRange.length) }
      );
      draftSummary = `Secretariat report covering ${members.length} total member(s) (${activeMembers} active, ${newMembers} newly registered in period), ${meetInRange.length} meeting(s), ${progInRange.length} programme(s), and ${attRate}% recorded attendance.`;
      break;
    }
    default: {
      // Choir Leader & System Administrator
      const inc = sumAmt(incInRange);
      const exp = sumAmt(expInRange);
      metrics.push(
        { label: 'Active Members', value: String(activeMembers) },
        { label: 'Attendance Rate', value: `${attRate}%` },
        { label: 'Programmes (Period)', value: String(progInRange.length) },
        { label: 'Rehearsals (Period)', value: String(rehInRange.length) },
        { label: 'Net Period Balance', value: formatGHS(inc - exp) },
        { label: 'Total Robes', value: String(robes.length) }
      );
      draftSummary = `Executive overview for the period: ${activeMembers} active member(s), ${rehInRange.length} rehearsal(s), ${progInRange.length} programme(s), ${attRate}% attendance rate, ${robes.length} robes tracked, and net period treasury balance of ${formatGHS(inc - exp)}.`;
      break;
    }
  }

  return { metrics, draftSummary };
}

export function OfficeReportsPanel() {
  const { userAccount, notify } = useApp();
  const userRole = (userAccount?.role || 'General Member') as UserRole;
  const isAdmin = userRole === 'System Administrator';
  const isHubViewer = canAccess(userRole, ROLE_GROUPS.officeReportHub);
  const canSubmit = userRole !== 'General Member';

  const [reports, setReports] = useState<OfficeReport[]>([]);
  const [loading, setLoading] = useState(true);

  const [officeFilter, setOfficeFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchText, setSearchText] = useState('');

  // Composer modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingReport, setEditingReport] = useState<OfficeReport | null>(null);
  const [formOffice, setFormOffice] = useState<OfficeRole>(
    userRole !== 'General Member' ? (userRole as OfficeRole) : 'Choir Secretary'
  );
  const [formStart, setFormStart] = useState(startOfCurrentMonthISO());
  const [formEnd, setFormEnd] = useState(todayISO());
  const [formPeriodLabel, setFormPeriodLabel] = useState(
    defaultPeriodLabel(startOfCurrentMonthISO(), todayISO())
  );
  const [formTitle, setFormTitle] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formHighlights, setFormHighlights] = useState('');
  const [formChallenges, setFormChallenges] = useState('');
  const [formMetrics, setFormMetrics] = useState<OfficeReportMetric[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  // Detail & review modal
  const [viewReport, setViewReport] = useState<OfficeReport | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    if (!canSubmit) {
      setReports([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const q = isHubViewer
        ? query(collection(db, 'officeReports'), limit(200))
        : query(collection(db, 'officeReports'), where('officeRole', '==', userRole), limit(100));
      const snap = await getDocs(q);
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<OfficeReport, 'id'>) }))
        .sort((a, b) => (b.submittedAt || b.updatedAt || b.createdAt || '').localeCompare(a.submittedAt || a.updatedAt || a.createdAt || ''));
      setReports(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'officeReports');
    } finally {
      setLoading(false);
    }
  }, [canSubmit, isHubViewer, userRole]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const runAutoGenerate = async (targetOffice: OfficeRole, start: string, end: string, overwriteSummary: boolean) => {
    setGenerating(true);
    try {
      const { metrics, draftSummary } = await computeOfficeMetrics(targetOffice, userRole, start, end);
      setFormMetrics(metrics);
      const label = defaultPeriodLabel(start, end);
      setFormPeriodLabel(label);
      setFormTitle((prev) => (prev && !overwriteSummary ? prev : `${targetOffice} Report — ${label}`));
      if (overwriteSummary || !formSummary.trim()) {
        setFormSummary(draftSummary);
      }
    } finally {
      setGenerating(false);
    }
  };

  const openNewComposer = async (defaultOffice?: OfficeRole) => {
    const start = startOfCurrentMonthISO();
    const end = todayISO();
    const label = defaultPeriodLabel(start, end);
    const chosenOffice: OfficeRole =
      isAdmin && defaultOffice
        ? defaultOffice
        : userRole !== 'General Member'
          ? (userRole as OfficeRole)
          : 'Choir Secretary';

    setEditingReport(null);
    setFormOffice(chosenOffice);
    setFormStart(start);
    setFormEnd(end);
    setFormPeriodLabel(label);
    setFormTitle(`${chosenOffice} Report — ${label}`);
    setFormSummary('');
    setFormHighlights('');
    setFormChallenges('');
    setFormMetrics([]);
    setComposerOpen(true);
    await runAutoGenerate(chosenOffice, start, end, true);
  };

  const openEditComposer = (rep: OfficeReport) => {
    setEditingReport(rep);
    setFormOffice(rep.officeRole);
    setFormStart(rep.periodStart);
    setFormEnd(rep.periodEnd);
    setFormPeriodLabel(rep.periodLabel);
    setFormTitle(rep.title);
    setFormSummary(rep.summary);
    setFormHighlights(rep.highlights || '');
    setFormChallenges(rep.challenges || '');
    setFormMetrics(rep.metrics || []);
    setComposerOpen(true);
  };

  const handleSaveReport = async (targetStatus: 'Draft' | 'Submitted') => {
    if (!userAccount) return;
    const cleanTitle = formTitle.trim();
    const cleanSummary = formSummary.trim();
    if (!cleanTitle || !cleanSummary) {
      notify('Please provide a report title and summary before saving.', 'error');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const id = editingReport?.id || safeDocId('rep');
      const officeRoleToSave: OfficeRole = isAdmin
        ? formOffice
        : (editingReport?.officeRole || (userRole as OfficeRole));

      const payload: Omit<OfficeReport, 'id'> = {
        title: cleanTitle.slice(0, 160),
        officeRole: officeRoleToSave,
        periodLabel: (formPeriodLabel.trim() || defaultPeriodLabel(formStart, formEnd)).slice(0, 80),
        periodStart: formStart,
        periodEnd: formEnd,
        summary: cleanSummary.slice(0, 2000),
        highlights: formHighlights.trim().slice(0, 2000),
        challenges: formChallenges.trim().slice(0, 2000),
        metrics: formMetrics.slice(0, 12),
        status: targetStatus,
        authorUid: editingReport?.authorUid || userAccount.uid,
        authorName: editingReport?.authorName || userAccount.displayName || 'Officer',
        ...(targetStatus === 'Submitted' ? { submittedAt: now } : editingReport?.submittedAt ? { submittedAt: editingReport.submittedAt } : {}),
        createdAt: editingReport?.createdAt || now,
        updatedAt: now,
      };

      await setDoc(doc(db, 'officeReports', id), payload, { merge: false });
      await logAudit(
        'Office Reports',
        targetStatus === 'Submitted' ? 'Submitted Office Report' : 'Saved Report Draft',
        `${officeRoleToSave}: ${cleanTitle}`,
        userAccount.displayName
      );
      setComposerOpen(false);
      notify(
        targetStatus === 'Submitted'
          ? 'Report submitted and linked directly to the Choir Secretary and Choir Leader.'
          : 'Draft report saved for your office.',
        'success'
      );
      await loadReports();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'officeReports');
    } finally {
      setSaving(false);
    }
  };

  const handleReviewDecision = async (status: 'Reviewed' | 'Needs Revision') => {
    if (!viewReport || !userAccount) return;
    if (status === 'Needs Revision' && !reviewNote.trim()) {
      notify('Please include a brief note explaining what needs revision.', 'error');
      return;
    }
    setReviewing(true);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'officeReports', viewReport.id), {
        status,
        reviewNote: reviewNote.trim().slice(0, 1000),
        reviewedBy: userAccount.displayName || userRole,
        reviewedAt: now,
        updatedAt: now,
      });
      await logAudit(
        'Office Reports',
        status === 'Reviewed' ? 'Reviewed Office Report' : 'Requested Report Revision',
        `${viewReport.officeRole}: ${viewReport.title}`,
        userAccount.displayName
      );
      notify(
        status === 'Reviewed'
          ? 'Report marked as Reviewed.'
          : 'Revision requested and note shared with the reporting office.',
        'success'
      );
      setViewReport(null);
      setReviewNote('');
      await loadReports();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `officeReports/${viewReport.id}`);
    } finally {
      setReviewing(false);
    }
  };

  const handleDelete = async (rep: OfficeReport) => {
    try {
      await deleteDoc(doc(db, 'officeReports', rep.id));
      await logAudit('Office Reports', 'Deleted Office Report', `${rep.officeRole}: ${rep.title}`, userAccount?.displayName);
      setConfirmDeleteId(null);
      notify('Report removed.', 'info');
      await loadReports();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `officeReports/${rep.id}`);
    }
  };

  const exportSingleReport = (rep: OfficeReport, format: 'excel' | 'csv' | 'pdf') => {
    const fileBase = `AESDAC_${rep.officeRole.replace(/\s+/g, '_')}_${rep.periodStart}`;
    const rows = [
      { Section: 'Office', Value: rep.officeRole },
      { Section: 'Title', Value: rep.title },
      { Section: 'Period', Value: `${rep.periodLabel} (${formatDateGH(rep.periodStart)} – ${formatDateGH(rep.periodEnd)})` },
      { Section: 'Prepared By', Value: rep.authorName },
      { Section: 'Status', Value: rep.status },
      ...rep.metrics.map((m) => ({ Section: m.label, Value: m.value })),
      { Section: 'Executive Summary', Value: rep.summary },
      ...(rep.highlights ? [{ Section: 'Key Activities & Highlights', Value: rep.highlights }] : []),
      ...(rep.challenges ? [{ Section: 'Challenges & Recommendations', Value: rep.challenges }] : []),
      ...(rep.reviewNote ? [{ Section: `Review Note (${rep.reviewedBy || 'Leadership'})`, Value: rep.reviewNote }] : []),
    ];
    if (format === 'excel') exportToExcel(fileBase, 'OfficeReport', rows);
    if (format === 'csv') exportToCSV(fileBase, rows);
    if (format === 'pdf') {
      exportToPDF(
        fileBase,
        rep.title,
        `${rep.officeRole} · ${rep.periodLabel} · Prepared by ${rep.authorName} · Status: ${rep.status}`,
        ['Section', 'Details'],
        rows.map((r) => [r.Section, r.Value])
      );
    }
  };

  const filteredReports = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return reports.filter((r) => {
      if (isHubViewer && officeFilter !== 'All' && r.officeRole !== officeFilter) return false;
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.title} ${r.officeRole} ${r.authorName} ${r.periodLabel} ${r.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reports, isHubViewer, officeFilter, statusFilter, searchText]);

  const exportConsolidated = (format: 'excel' | 'csv' | 'pdf') => {
    const rows = filteredReports.map((r) => ({
      Office: r.officeRole,
      Title: r.title,
      Period: r.periodLabel,
      Author: r.authorName,
      Status: r.status,
      Metrics: r.metrics.map((m) => `${m.label}: ${m.value}`).join(' | '),
      Summary: r.summary,
      ReviewedBy: r.reviewedBy || '',
      ReviewNote: r.reviewNote || '',
    }));
    const fileBase = `AESDAC_Office_Reports_${todayISO()}`;
    if (format === 'excel') exportToExcel(fileBase, 'OfficeReports', rows);
    if (format === 'csv') exportToCSV(fileBase, rows);
    if (format === 'pdf') {
      exportToPDF(
        fileBase,
        'Consolidated Role Office Reports',
        `${filteredReports.length} report(s) linked to Choir Secretary & Choir Leader`,
        ['Office', 'Title', 'Period', 'Prepared By', 'Status'],
        filteredReports.map((r) => [r.officeRole, r.title, r.periodLabel, r.authorName, r.status])
      );
    }
  };

  const submittedCount = reports.filter((r) => r.status === 'Submitted').length;
  const reviewedCount = reports.filter((r) => r.status === 'Reviewed').length;
  const revisionCount = reports.filter((r) => r.status === 'Needs Revision').length;
  const officesSubmittedSet = new Set(
    reports.filter((r) => r.status !== 'Draft').map((r) => r.officeRole)
  );

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#EFF6FF] via-white to-[#FFFBEB] border border-blue-200/80 rounded-2xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#12326B] to-[#2563EB] flex items-center justify-center text-white shrink-0 shadow-sm">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-serif font-semibold text-[#12326B]">
              {isHubViewer
                ? 'Central Office Reports Hub (Secretary & Choir Leader)'
                : `${userRole} — Office Reports`}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
              {isHubViewer
                ? 'All submitted reports from every choir office are linked directly here for the Choir Secretary, Choir Leader, and System Administrator. General Members and non-members do not have access.'
                : `Generate a period report for the ${userRole} office with live choir metrics. Once submitted, it is automatically linked to the Choir Secretary and Choir Leader for review.`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isHubViewer && filteredReports.length > 0 && (
            <ExportMenu
              label="Export Packet"
              onExcel={() => exportConsolidated('excel')}
              onCSV={() => exportConsolidated('csv')}
              onPDF={() => exportConsolidated('pdf')}
            />
          )}
          <PrimaryButton onClick={() => openNewComposer()}>
            <FilePlus2 className="w-3.5 h-3.5" />
            Generate Office Report
          </PrimaryButton>
        </div>
      </div>

      {/* Quick Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-gradient-to-br from-[#EFF6FF] to-white border border-blue-200/80 rounded-xl p-4 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
            {isHubViewer ? 'Total Reports' : 'Office Reports'}
          </div>
          <div className="text-2xl font-serif font-bold text-[#12326B] mt-1">{reports.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {isHubViewer
              ? `${officesSubmittedSet.size} of ${ALL_OFFICE_ROLES.length} offices submitted`
              : 'Linked to Secretary & Leader'}
          </div>
        </div>
        <div className="bg-gradient-to-br from-[#FFFBEB] to-white border border-amber-200/80 rounded-xl p-4 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
            Awaiting Review
          </div>
          <div className="text-2xl font-serif font-bold text-amber-900 mt-1">{submittedCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Submitted to leadership</div>
        </div>
        <div className="bg-gradient-to-br from-[#ECFDF5] to-white border border-emerald-200/80 rounded-xl p-4 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
            Reviewed
          </div>
          <div className="text-2xl font-serif font-bold text-emerald-900 mt-1">{reviewedCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Acknowledged by leadership</div>
        </div>
        <div className="bg-gradient-to-br from-[#FFF1F2] to-white border border-rose-200/80 rounded-xl p-4 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-rose-700">
            Needs Revision
          </div>
          <div className="text-2xl font-serif font-bold text-rose-900 mt-1">{revisionCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Feedback awaiting update</div>
        </div>
      </div>

      {/* Office Coverage Grid for Secretary & Choir Leader */}
      {isHubViewer && (
        <div className="bg-white border border-blue-200/80 rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[#12326B]">
              Reporting Status by Role Office
            </h4>
            {officeFilter !== 'All' && (
              <button
                type="button"
                onClick={() => setOfficeFilter('All')}
                className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                Show all offices
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {ALL_OFFICE_ROLES.map((office) => {
              const officeReports = reports.filter((r) => r.officeRole === office);
              const latest = officeReports[0];
              const isSelected = officeFilter === office;
              return (
                <button
                  key={office}
                  type="button"
                  onClick={() => setOfficeFilter(isSelected ? 'All' : office)}
                  className={`text-left rounded-xl border p-2.5 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#EFF6FF] border-blue-400 shadow-sm'
                      : 'bg-slate-50/60 border-slate-200/80 hover:bg-blue-50/40'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 truncate">{office}</div>
                  <div className="text-[11px] mt-0.5 flex items-center justify-between gap-1">
                    <span className="text-slate-500">
                      {officeReports.length} report{officeReports.length === 1 ? '' : 's'}
                    </span>
                    {latest ? (
                      <span
                        className={`font-semibold ${
                          latest.status === 'Reviewed'
                            ? 'text-emerald-700'
                            : latest.status === 'Needs Revision'
                              ? 'text-amber-700'
                              : latest.status === 'Submitted'
                                ? 'text-blue-700'
                                : 'text-slate-500'
                        }`}
                      >
                        {latest.status}
                      </span>
                    ) : (
                      <span className="text-slate-400">None yet</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search reports by title, office, author, or period..."
            className={`${inputClass} pl-9`}
          />
        </div>
        {isHubViewer && (
          <select
            value={officeFilter}
            onChange={(e) => setOfficeFilter(e.target.value)}
            className={`${inputClass} w-auto`}
          >
            <option value="All">All Offices</option>
            {ALL_OFFICE_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        )}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${inputClass} w-auto`}
        >
          <option value="All">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Submitted">Submitted</option>
          <option value="Reviewed">Reviewed</option>
          <option value="Needs Revision">Needs Revision</option>
        </select>
        <SecondaryButton onClick={loadReports}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </SecondaryButton>
      </div>

      {/* Reports Table / List */}
      {loading ? (
        <div className="h-44 bg-slate-200 rounded-xl animate-pulse" />
      ) : filteredReports.length === 0 ? (
        <EmptyState
          title="No Office Reports Yet"
          description={
            isHubViewer
              ? 'Reports generated and submitted by choir offices will appear here automatically for the Choir Secretary and Choir Leader.'
              : `Click "Generate Office Report" to create a ${userRole} report populated with live choir data and send it to the Choir Secretary and Choir Leader.`
          }
        />
      ) : (
        <div className="bg-white border border-blue-200/80 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-blue-200/70 bg-gradient-to-r from-[#EFF6FF] to-[#FBF8EE] text-left text-xs text-[#12326B]">
                  <th className="px-4 py-3 font-semibold">Report Title</th>
                  <th className="px-4 py-3 font-semibold">Role Office</th>
                  <th className="px-4 py-3 font-semibold">Period</th>
                  <th className="px-4 py-3 font-semibold">Prepared By</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReports.map((rep) => {
                  const canEdit =
                    isAdmin ||
                    (rep.authorUid === userAccount?.uid &&
                      (rep.status === 'Draft' || rep.status === 'Needs Revision'));
                  const canDelete =
                    isAdmin || (rep.authorUid === userAccount?.uid && rep.status === 'Draft');
                  return (
                    <tr key={rep.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setViewReport(rep);
                            setReviewNote(rep.reviewNote || '');
                          }}
                          className="font-semibold text-slate-900 hover:text-[#1D4ED8] text-left cursor-pointer"
                        >
                          {rep.title}
                        </button>
                        <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1 max-w-md">
                          {rep.summary}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#12326B] whitespace-nowrap">
                        {rep.officeRole}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        <div>{rep.periodLabel}</div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {formatDateGH(rep.periodStart)} – {formatDateGH(rep.periodEnd)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                        {rep.authorName}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border ${STATUS_STYLE[rep.status]}`}
                        >
                          {rep.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setViewReport(rep);
                              setReviewNote(rep.reviewNote || '');
                            }}
                            className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                            title="View report"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditComposer(rep)}
                              className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 cursor-pointer"
                              title="Edit report"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete &&
                            (confirmDeleteId === rep.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(rep)}
                                  className="px-2 py-1 text-[11px] font-semibold rounded bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-[11px] font-semibold rounded border border-slate-300 bg-white text-slate-600 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(rep.id)}
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                title="Delete draft"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Generate / Edit Office Report Modal */}
      <Modal
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        title={editingReport ? `Edit ${formOffice} Report` : 'Generate Role Office Report'}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-blue-200/80 bg-gradient-to-r from-[#EFF6FF] to-[#FFFBEB] p-3.5 text-xs text-slate-700">
            <div className="font-semibold text-[#12326B]">{formOffice}</div>
            <p className="mt-0.5">{OFFICE_DESCRIPTIONS[formOffice]}</p>
            <p className="mt-1 text-[11px] text-blue-800 font-medium">
              Routing: Automatically linked to Choir Secretary &amp; Choir Leader once submitted.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {isAdmin && !editingReport && (
              <div className="sm:col-span-2">
                <label className={labelClass}>Role Office *</label>
                <select
                  value={formOffice}
                  onChange={async (e) => {
                    const nextOffice = e.target.value as OfficeRole;
                    setFormOffice(nextOffice);
                    await runAutoGenerate(nextOffice, formStart, formEnd, true);
                  }}
                  className={inputClass}
                >
                  {ALL_OFFICE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className={labelClass}>Period Start *</label>
              <input
                type="date"
                value={formStart}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormStart(val);
                  setFormPeriodLabel(defaultPeriodLabel(val, formEnd));
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Period End *</label>
              <input
                type="date"
                value={formEnd}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormEnd(val);
                  setFormPeriodLabel(defaultPeriodLabel(formStart, val));
                }}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/50 px-3.5 py-2.5">
              <div className="text-xs text-amber-900 font-medium flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Live data snapshot for {formPeriodLabel}
              </div>
              <SecondaryButton
                onClick={() => runAutoGenerate(formOffice, formStart, formEnd, true)}
                disabled={generating}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
                {generating ? 'Refreshing...' : 'Refresh Live Metrics'}
              </SecondaryButton>
            </div>
          </div>

          {formMetrics.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {formMetrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2"
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {m.label}
                  </div>
                  <div className="text-sm font-bold text-[#12326B] mt-0.5">{m.value}</div>
                </div>
              ))}
            </div>
          )}

          <div>
            <label className={labelClass}>Report Title *</label>
            <input
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder={`${formOffice} Report — ${formPeriodLabel}`}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Executive Summary *</label>
            <textarea
              rows={3}
              value={formSummary}
              onChange={(e) => setFormSummary(e.target.value)}
              className={inputClass}
              placeholder="Summarize key outcomes for this office..."
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Key Activities &amp; Achievements</label>
              <textarea
                rows={3}
                value={formHighlights}
                onChange={(e) => setFormHighlights(e.target.value)}
                className={inputClass}
                placeholder="Programs supported, visits, rehearsals, repairs..."
              />
            </div>
            <div>
              <label className={labelClass}>Challenges &amp; Recommendations</label>
              <textarea
                rows={3}
                value={formChallenges}
                onChange={(e) => setFormChallenges(e.target.value)}
                className={inputClass}
                placeholder="Needs, blockers, or requests for leadership..."
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
            <SecondaryButton onClick={() => setComposerOpen(false)}>Cancel</SecondaryButton>
            <SecondaryButton
              onClick={() => handleSaveReport('Draft')}
              disabled={saving || generating}
            >
              Save Draft
            </SecondaryButton>
            <PrimaryButton
              onClick={() => handleSaveReport('Submitted')}
              disabled={saving || generating}
            >
              <Send className="w-3.5 h-3.5" />
              {saving ? 'Submitting...' : 'Submit to Secretary & Leader'}
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      {/* View & Review Report Modal */}
      <Modal
        open={Boolean(viewReport)}
        onClose={() => setViewReport(null)}
        title="Office Report Details"
        maxWidth="max-w-2xl"
      >
        {viewReport && (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1E45] via-[#163A76] to-[#1D4E89] p-5 text-white">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#FDE68A]">
                {viewReport.officeRole} · {viewReport.periodLabel}
              </div>
              <h3 className="text-xl font-serif font-semibold mt-1">{viewReport.title}</h3>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-blue-100">
                <span>Prepared by {viewReport.authorName}</span>
                <span>·</span>
                <span>
                  {formatDateGH(viewReport.periodStart)} – {formatDateGH(viewReport.periodEnd)}
                </span>
                <span>·</span>
                <span className="font-semibold text-emerald-300">{viewReport.status}</span>
              </div>
            </div>

            {viewReport.metrics.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {viewReport.metrics.map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl border border-blue-200/80 bg-gradient-to-br from-[#EFF6FF] to-white p-3"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                      {m.label}
                    </div>
                    <div className="text-base font-bold text-[#12326B] mt-0.5">{m.value}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3 text-sm">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Executive Summary
                </div>
                <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {viewReport.summary}
                </p>
              </div>
              {viewReport.highlights && (
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 mb-1">
                    Key Activities &amp; Achievements
                  </div>
                  <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {viewReport.highlights}
                  </p>
                </div>
              )}
              {viewReport.challenges && (
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 mb-1">
                    Challenges &amp; Recommendations
                  </div>
                  <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {viewReport.challenges}
                  </p>
                </div>
              )}
              {viewReport.reviewNote && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-800 mb-1">
                    Leadership Review Note ({viewReport.reviewedBy || 'Secretary / Choir Leader'})
                  </div>
                  <p className="text-slate-800 whitespace-pre-wrap">{viewReport.reviewNote}</p>
                </div>
              )}
            </div>

            {isHubViewer && viewReport.status !== 'Draft' && (
              <div className="rounded-xl border border-blue-200/80 bg-gradient-to-br from-[#F4F8FF] to-white p-4 space-y-3">
                <label className={labelClass}>
                  Choir Secretary / Choir Leader Review Note
                </label>
                <textarea
                  rows={2}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Optional acknowledgement note, or explain requested revisions..."
                  className={inputClass}
                />
                <div className="flex flex-wrap justify-end gap-2">
                  <SecondaryButton
                    onClick={() => handleReviewDecision('Needs Revision')}
                    disabled={reviewing}
                  >
                    <AlertCircle className="w-3.5 h-3.5 text-amber-700" />
                    Request Revision
                  </SecondaryButton>
                  <PrimaryButton
                    onClick={() => handleReviewDecision('Reviewed')}
                    disabled={reviewing}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark Reviewed
                  </PrimaryButton>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <ExportMenu
                label="Download Report"
                onExcel={() => exportSingleReport(viewReport, 'excel')}
                onCSV={() => exportSingleReport(viewReport, 'csv')}
                onPDF={() => exportSingleReport(viewReport, 'pdf')}
              />
              <SecondaryButton onClick={() => setViewReport(null)}>Close</SecondaryButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
