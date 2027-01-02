import React, { useEffect, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  query,
  where,
  updateDoc,
  doc,
} from 'firebase/firestore';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import {
  Database,
  Trash2,
  Edit3,
  ArrowRight,
  Users,
  Wallet,
  Smartphone,
  CalendarDays,
  TrendingDown,
  Shirt,
  Music2,
  ShieldAlert,
  Megaphone,
  Clock,
  ClipboardCheck,
  Receipt as ReceiptIcon,
  CalendarClock,
  Upload,
  Camera,
  Headphones,
  Video,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ROLE_GROUPS } from '../../lib/constants';
import { canAccess, compressImageFile, formatDateGH, formatGHS, logAudit } from '../../lib/utils';
import { seedDemoData, removeDemoData } from '../../lib/demoData';
import {
  Announcement,
  AttendanceRecord,
  ChoirMember,
  FinancialTransaction,
  MemberDue,
  MusicResource,
  PaymentSubmission,
  Programme,
  Receipt,
  Rehearsal,
  Robe,
} from '../../types';
import { InlineMediaPlayer, VOICE_THEME } from '../MediaPlayer';
import {
  Modal,
  PrimaryButton,
  SafeImage,
  SecondaryButton,
  TextStatus,
  inputClass,
  labelClass,
} from '../UI';

const VOICE_COLORS: Record<string, string> = {
  Soprano: '#2563EB', // Royal Sapphire
  Alto: '#059669',    // Sanctuary Emerald
  Tenor: '#D97706',   // Burnished Gold
  Bass: '#7C3AED',    // Deep Royal Violet
};

const GENDER_COLORS = ['#1D4ED8', '#D97706']; // Sapphire & Burnished Gold

function formatShortMonthDay(isoDate?: string): { month: string; day: string } {
  if (!isoDate) return { month: 'TBD', day: '--' };
  const parts = isoDate.split('-');
  if (parts.length !== 3) return { month: 'DATE', day: isoDate.slice(0, 2) };
  const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const m = Number(parts[1]);
  return {
    month: monthNames[m - 1] || parts[1],
    day: parts[2].padStart(2, '0'),
  };
}

interface ColorKpiCardProps {
  label: string;
  value: string | number;
  note: string;
  icon: React.ComponentType<{ className?: string }>;
  surfaceClass: string;
  borderClass: string;
  topBarClass: string;
  iconBgClass: string;
  valueClass: string;
  onClick?: () => void;
}

function ColorKpiCard({
  label,
  value,
  note,
  icon: Icon,
  surfaceClass,
  borderClass,
  topBarClass,
  iconBgClass,
  valueClass,
  onClick,
}: ColorKpiCardProps) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative overflow-hidden rounded-2xl border ${borderClass} bg-gradient-to-br ${surfaceClass} p-4 sm:p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        onClick ? 'cursor-pointer w-full' : ''
      }`}
    >
      <div className={`absolute inset-x-0 top-0 h-1 ${topBarClass}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-600 truncate">{label}</div>
          <div className={`mt-2 text-2xl sm:text-[26px] font-mono font-semibold tabular-nums leading-tight ${valueClass}`}>
            {value}
          </div>
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBgClass}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-500">
        <span className="truncate">{note}</span>
        {onClick && (
          <ArrowRight className="w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700" />
        )}
      </div>
    </Tag>
  );
}

function announcementColorClass(category?: string): string {
  const c = (category || '').toLowerCase();
  if (c.includes('finance') || c.includes('dues')) return 'text-emerald-700';
  if (c.includes('rehearsal') || c.includes('music')) return 'text-indigo-700';
  if (c.includes('welfare') || c.includes('care')) return 'text-rose-700';
  if (c.includes('urgent') || c.includes('important')) return 'text-amber-700';
  return 'text-blue-700';
}

export function DashboardView() {
  const { userAccount, linkedMember, setRoute, notify, refreshProfile } = useApp();
  const isAdmin = userAccount?.role === 'System Administrator';
  const isExec = canAccess(userAccount?.role, [
    ...ROLE_GROUPS.executive,
    ...ROLE_GROUPS.attendanceStaff,
    ...ROLE_GROUPS.financeStaff,
  ]);
  const isDisciplinary = canAccess(userAccount?.role, ROLE_GROUPS.disciplinaryStaff);

  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  // Executive data
  const [members, setMembers] = useState<ChoirMember[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [rehearsals, setRehearsals] = useState<Rehearsal[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [income, setIncome] = useState<FinancialTransaction[]>([]);
  const [expenses, setExpenses] = useState<FinancialTransaction[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PaymentSubmission[]>([]);
  const [robes, setRobes] = useState<Robe[]>([]);
  const [discCount, setDiscCount] = useState(0);

  // Personal member data
  const [myAttendance, setMyAttendance] = useState<AttendanceRecord[]>([]);
  const [myDues, setMyDues] = useState<MemberDue[]>([]);
  const [myReceipts, setMyReceipts] = useState<Receipt[]>([]);
  const [myPayments, setMyPayments] = useState<PaymentSubmission[]>([]);
  const [practiceSongs, setPracticeSongs] = useState<MusicResource[]>([]);
  const [activePractice, setActivePractice] = useState<{ songId: string; kind: 'audio' | 'video' } | null>(null);

  // Edit profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({
    photoUrl: '',
    phone: '',
    whatsapp: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    nextOfKin: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const loadData = async () => {
    if (!userAccount) return;
    setLoading(true);
    try {
      const [pSnap, rSnap, aSnap] = await Promise.all([
        getDocs(query(collection(db, 'programmes'), where('isPublic', '==', true), limit(25))),
        getDocs(
          query(
            collection(db, 'rehearsals'),
            where('status', 'in', ['Scheduled', 'Completed', 'Cancelled']),
            limit(15)
          )
        ),
        getDocs(query(collection(db, 'announcements'), where('audience', 'in', ['Public', 'All Choir']), limit(6))),
      ]);
      setProgrammes(
        pSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Programme, 'id'>) }))
          .sort((a, b) => a.date.localeCompare(b.date))
      );
      setRehearsals(
        rSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Rehearsal, 'id'>) }))
          .sort((a, b) => a.date.localeCompare(b.date))
      );
      setAnnouncements(
        aSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
          .sort((a, b) => b.date.localeCompare(a.date))
      );

      if (isExec) {
        const [mSnap, incSnap, expSnap, paySnap, robeSnap] = await Promise.all([
          getDocs(query(collection(db, 'members'), limit(300))),
          getDocs(query(collection(db, 'income'), limit(200))).catch(() => null),
          getDocs(query(collection(db, 'expenses'), limit(200))).catch(() => null),
          getDocs(query(collection(db, 'payments'), limit(200))).catch(() => null),
          getDocs(
            query(
              collection(db, 'robes'),
              where('status', 'in', ['Available', 'Issued', 'Maintenance', 'Missing']),
              limit(200)
            )
          ).catch(() => null),
        ]);
        setMembers(mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChoirMember, 'id'>) })));
        if (incSnap)
          setIncome(incSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialTransaction, 'id'>) })));
        if (expSnap)
          setExpenses(expSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialTransaction, 'id'>) })));
        if (paySnap)
          setPendingPayments(
            paySnap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentSubmission, 'id'>) }))
              .filter((p) => p.status === 'Pending Verification')
          );
        if (robeSnap) setRobes(robeSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Robe, 'id'>) })));

        if (isDisciplinary) {
          const dSnap = await getDocs(query(collection(db, 'disciplinaryCases'), limit(100))).catch(() => null);
          if (dSnap) setDiscCount(dSnap.docs.filter((d) => !['Closed', 'Resolved'].includes(d.data().status)).length);
        }
      }

      const [maSnap, mdSnap, mrSnap, mpSnap, musSnap] = await Promise.all([
        getDocs(query(collection(db, 'attendance'), where('authUid', '==', userAccount.uid), limit(100))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'dues'), where('authUid', '==', userAccount.uid), limit(50))).catch(() => null),
        getDocs(query(collection(db, 'receipts'), where('authUid', '==', userAccount.uid), limit(50))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'payments'), where('authUid', '==', userAccount.uid), limit(50))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'musicResources'), where('approved', '==', true), limit(50))).catch(() => null),
      ]);
      if (maSnap) setMyAttendance(maSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) })));
      if (mdSnap) setMyDues(mdSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MemberDue, 'id'>) })));
      if (mrSnap) setMyReceipts(mrSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Receipt, 'id'>) })));
      if (mpSnap) setMyPayments(mpSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentSubmission, 'id'>) })));
      if (musSnap)
        setPracticeSongs(
          musSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<MusicResource, 'id'>) }))
            .sort((a, b) => a.title.localeCompare(b.title))
        );
    } catch (err) {
      console.error('Dashboard load issue:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userAccount?.uid, userAccount?.role]);

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      const count = await seedDemoData(userAccount?.displayName || 'Admin');
      await logAudit('System', 'Seed Demo Data', `Loaded ${count} demonstration records`, userAccount?.displayName);
      notify(`Loaded ${count} clearly labeled demonstration records.`, 'success');
      await loadData();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to seed demo data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleRemoveDemo = async () => {
    setSeeding(true);
    try {
      const count = await removeDemoData();
      await logAudit('System', 'Remove Demo Data', `Removed ${count} demonstration records`, userAccount?.displayName);
      notify(`Removed ${count} demonstration records.`, 'info');
      await loadData();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to remove demo data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const openProfileEdit = () => {
    setProfileForm({
      photoUrl: linkedMember?.photoUrl || userAccount?.photoUrl || '',
      phone: linkedMember?.phone || '',
      whatsapp: linkedMember?.whatsapp || '',
      address: linkedMember?.address || '',
      emergencyContactName: linkedMember?.emergencyContactName || '',
      emergencyContactPhone: linkedMember?.emergencyContactPhone || '',
      nextOfKin: linkedMember?.nextOfKin || '',
    });
    setEditOpen(true);
  };

  const handleProfilePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      let dataUrl = await compressImageFile(file, 520, 0.78);
      if (dataUrl.length > 340000) {
        dataUrl = await compressImageFile(file, 360, 0.68);
      }
      if (dataUrl.length > 340000) {
        notify('Please choose a smaller image file.', 'error');
        return;
      }
      setProfileForm((prev) => ({ ...prev, photoUrl: dataUrl }));
    } catch {
      notify('Could not process image. Please choose a valid JPG or PNG.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const saveProfileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkedMember) return;
    setSavingProfile(true);
    try {
      const now = new Date().toISOString();
      const photoChanged = profileForm.photoUrl !== (linkedMember.photoUrl || '');

      await updateDoc(doc(db, 'members', linkedMember.id), {
        ...profileForm,
        updatedAt: now,
      });

      if (photoChanged) {
        if (userAccount?.uid) {
          await updateDoc(doc(db, 'users', userAccount.uid), {
            photoUrl: profileForm.photoUrl,
            updatedAt: now,
          }).catch(() => undefined);
        }
        await updateDoc(doc(db, 'memberDirectory', linkedMember.id), {
          photoUrl: profileForm.photoUrl,
        }).catch(() => undefined);
      }

      await refreshProfile();
      setEditOpen(false);
      notify(
        photoChanged
          ? 'Your profile picture and contact details have been updated.'
          : 'Your contact details have been updated.',
        'success'
      );
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  // Calculations
  const activeMembers = members.filter((m) => m.status === 'Active').length;
  const inactiveMembers = members.filter((m) => m.status !== 'Active').length;
  const totalIncome = income
    .filter((i) => i.approvalStatus === 'Approved')
    .reduce((s, x) => s + Number(x.amount || 0), 0);
  const totalExpense = expenses
    .filter((i) => i.approvalStatus === 'Approved')
    .reduce((s, x) => s + Number(x.amount || 0), 0);
  const balance = totalIncome - totalExpense;
  const hasDemoData = members.some((m) => m.isDemo) || programmes.some((p) => p.isDemo);

  const voiceData = ['Soprano', 'Alto', 'Tenor', 'Bass'].map((v) => ({
    name: v,
    count: members.filter((m) => m.voiceCategory === v).length,
    fill: VOICE_COLORS[v],
  }));

  const genderData = [
    { name: 'Male', value: members.filter((m) => m.gender === 'Male').length },
    { name: 'Female', value: members.filter((m) => m.gender === 'Female').length },
  ];

  const financeChartData = [
    { name: 'Income', amount: totalIncome, fill: '#059669' },
    { name: 'Expenditure', amount: totalExpense, fill: '#E11D48' },
    { name: 'Net Balance', amount: Math.max(0, balance), fill: '#1D4ED8' },
  ];

  // Personal attendance stats
  const attPresent = myAttendance.filter((a) => a.status === 'PRESENT').length;
  const attLate = myAttendance.filter((a) => a.status === 'LATE').length;
  const attAbsent = myAttendance.filter((a) => a.status === 'ABSENT').length;
  const attExcused = myAttendance.filter((a) => a.status === 'EXCUSED').length;
  const attPct = myAttendance.length > 0 ? Math.round(((attPresent + attLate) / myAttendance.length) * 100) : 0;
  const outstandingDue = myDues.reduce((s, d) => s + Math.max(0, d.amountDue - d.amountPaid), 0);
  const upcomingProgrammes = programmes.filter((p) => p.status === 'Upcoming');
  const nextRehearsal = rehearsals.find((r) => r.status === 'Scheduled');

  // Voice-linked practice tracks for the signed-in member
  const memberVoice = linkedMember?.voiceCategory;
  const voiceSpecificSongs = memberVoice
    ? practiceSongs.filter(
        (s) => Boolean(s.audioByVoice?.[memberVoice] || s.videoByVoice?.[memberVoice])
      )
    : [];
  const generalMediaSongs = practiceSongs.filter(
    (s) =>
      !voiceSpecificSongs.some((vs) => vs.id === s.id) &&
      Boolean(s.audioUrl || s.videoUrl)
  );
  const myPracticeList = [...voiceSpecificSongs, ...generalMediaSongs].slice(0, 4);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-36 bg-slate-200 rounded-2xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-200 rounded-2xl" />
          ))}
        </div>
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-72 bg-slate-200 rounded-2xl" />
          <div className="h-72 bg-slate-200 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Sanctuary Royal Welcome Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B1E45] via-[#163A76] to-[#1D4E89] text-white shadow-lg">
        {/* Soft decorative sanctuary light glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#E5B85C]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 left-1/3 w-72 h-72 rounded-full bg-[#38BDF8]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-[#E5B85C] via-[#FDE68A] to-[#34D399]"
        />

        <div className="relative px-6 py-6 sm:px-8 sm:py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
            <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl overflow-hidden ring-2 ring-[#F3D78B]/60 shadow-md shrink-0 bg-white/10">
              <SafeImage
                src={linkedMember?.photoUrl || userAccount?.photoUrl}
                alt={linkedMember?.fullName || userAccount?.displayName || 'Member'}
                fallbackText={linkedMember?.fullName || userAccount?.displayName}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#F3D78B] tracking-wide">
                Ashongman Estate SDA Church Choir
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-serif font-semibold text-white leading-tight mt-0.5 truncate">
                Welcome, {userAccount?.displayName || 'Member'}
              </h1>
              <div className="text-xs sm:text-[13px] text-blue-100/90 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>{userAccount?.role}</span>
                {linkedMember && (
                  <>
                    <span aria-hidden="true" className="text-[#F3D78B]/70">·</span>
                    <span className="font-mono">{linkedMember.membershipId}</span>
                    <span aria-hidden="true" className="text-[#F3D78B]/70">·</span>
                    <span>{linkedMember.voiceCategory}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setRoute('music')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B1E45] bg-gradient-to-r from-[#F6DA8E] to-[#E5B85C] hover:from-[#FDE68A] hover:to-[#EBC26B] rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Music2 className="w-3.5 h-3.5" />
              Music Library
            </button>
            <button
              type="button"
              onClick={() => setRoute('payments')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-lg backdrop-blur-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Payments
            </button>
            {isAdmin &&
              (!hasDemoData ? (
                <button
                  type="button"
                  onClick={handleSeedDemo}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-blue-50 bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <Database className="w-3.5 h-3.5" />
                  {seeding ? 'Loading...' : 'Load Demo Data'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRemoveDemo}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-rose-100 bg-rose-500/20 hover:bg-rose-500/35 border border-rose-300/30 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {seeding ? 'Removing...' : 'Remove Demo Data'}
                </button>
              ))}
          </div>
        </div>
      </section>

      {isAdmin && hasDemoData && (
        <div className="px-4 py-3 rounded-xl bg-gradient-to-r from-[#FFFBEB] to-[#FEF3C7]/70 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            <strong>Demonstration data active:</strong> Sample records marked as demo are loaded so you can explore every module. Use “Remove Demo Data” before going live.
          </span>
        </div>
      )}

      {/* Executive / Administrative Colorful Overview */}
      {isExec && (
        <div className="space-y-6">
          {/* Primary Metric Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <ColorKpiCard
              label="Total Members"
              value={members.length}
              note={`${activeMembers} active · ${inactiveMembers} inactive`}
              icon={Users}
              surfaceClass="from-[#EFF6FF] via-[#F8FBFF] to-white"
              borderClass="border-blue-200/80"
              topBarClass="bg-gradient-to-r from-[#1D4ED8] to-[#3B82F6]"
              iconBgClass="bg-blue-600 text-white shadow-sm shadow-blue-600/25"
              valueClass="text-[#1E3A8A]"
              onClick={() => setRoute('members')}
            />
            <ColorKpiCard
              label="Available Balance"
              value={formatGHS(balance)}
              note={`Income: ${formatGHS(totalIncome)}`}
              icon={Wallet}
              surfaceClass={balance >= 0 ? 'from-[#ECFDF5] via-[#F4FDF9] to-white' : 'from-[#FFF1F2] via-[#FFF7F8] to-white'}
              borderClass={balance >= 0 ? 'border-emerald-200/80' : 'border-rose-200/80'}
              topBarClass={balance >= 0 ? 'bg-gradient-to-r from-[#059669] to-[#10B981]' : 'bg-gradient-to-r from-[#E11D48] to-[#F43F5E]'}
              iconBgClass={balance >= 0 ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25' : 'bg-rose-600 text-white shadow-sm shadow-rose-600/25'}
              valueClass={balance >= 0 ? 'text-emerald-800' : 'text-rose-800'}
              onClick={() => setRoute('finance')}
            />
            <ColorKpiCard
              label="Pending MoMo Verifications"
              value={pendingPayments.length}
              note="Awaiting Treasurer review"
              icon={Smartphone}
              surfaceClass="from-[#FFFBEB] via-[#FFFDF4] to-white"
              borderClass="border-amber-200/80"
              topBarClass="bg-gradient-to-r from-[#D97706] to-[#F59E0B]"
              iconBgClass="bg-amber-500 text-white shadow-sm shadow-amber-500/25"
              valueClass={pendingPayments.length > 0 ? 'text-amber-800' : 'text-slate-800'}
              onClick={() => setRoute('payments')}
            />
            <ColorKpiCard
              label="Upcoming Programmes"
              value={upcomingProgrammes.length}
              note={`${rehearsals.filter((r) => r.status === 'Scheduled').length} rehearsals scheduled`}
              icon={CalendarDays}
              surfaceClass="from-[#F5F3FF] via-[#FAF9FF] to-white"
              borderClass="border-violet-200/80"
              topBarClass="bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6]"
              iconBgClass="bg-violet-600 text-white shadow-sm shadow-violet-600/25"
              valueClass="text-violet-900"
              onClick={() => setRoute('programmes')}
            />
          </div>

          {/* Secondary Metric Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <ColorKpiCard
              label="Total Expenditure"
              value={formatGHS(totalExpense)}
              note="Approved expenses"
              icon={TrendingDown}
              surfaceClass="from-[#FFF1F2] via-white to-white"
              borderClass="border-rose-200/70"
              topBarClass="bg-gradient-to-r from-[#BE123C] to-[#FB7185]"
              iconBgClass="bg-rose-100 text-rose-700"
              valueClass="text-rose-800"
              onClick={() => setRoute('finance')}
            />
            <ColorKpiCard
              label="Choir Robes Available"
              value={robes.filter((r) => r.status === 'Available').length}
              note={`${robes.filter((r) => r.status === 'Issued').length} issued · ${robes.filter((r) => r.status === 'Maintenance').length} repair`}
              icon={Shirt}
              surfaceClass="from-[#F0FDFA] via-white to-white"
              borderClass="border-teal-200/70"
              topBarClass="bg-gradient-to-r from-[#0F766E] to-[#14B8A6]"
              iconBgClass="bg-teal-100 text-teal-700"
              valueClass="text-teal-900"
              onClick={() => setRoute('robes')}
            />
            <ColorKpiCard
              label="Soprano / Alto / Tenor / Bass"
              value={`${voiceData[0].count}/${voiceData[1].count}/${voiceData[2].count}/${voiceData[3].count}`}
              note="Voice distribution"
              icon={Music2}
              surfaceClass="from-[#FBF7EE] via-white to-white"
              borderClass="border-[#EBDCB8]"
              topBarClass="bg-gradient-to-r from-[#B4842E] to-[#E5B85C]"
              iconBgClass="bg-[#F5E8C8] text-[#8C641F]"
              valueClass="text-[#5E4312]"
              onClick={() => setRoute('members')}
            />
            {isDisciplinary ? (
              <ColorKpiCard
                label="Active Disciplinary Cases"
                value={discCount}
                note="Confidential committee view"
                icon={ShieldAlert}
                surfaceClass="from-[#FEF2F2] via-white to-white"
                borderClass="border-red-200/70"
                topBarClass="bg-gradient-to-r from-[#DC2626] to-[#F87171]"
                iconBgClass="bg-red-100 text-red-700"
                valueClass={discCount > 0 ? 'text-red-800' : 'text-slate-800'}
                onClick={() => setRoute('disciplinary')}
              />
            ) : (
              <ColorKpiCard
                label="Latest Notices"
                value={announcements.length}
                note="Published announcements"
                icon={Megaphone}
                surfaceClass="from-[#F0F9FF] via-white to-white"
                borderClass="border-sky-200/70"
                topBarClass="bg-gradient-to-r from-[#0284C7] to-[#38BDF8]"
                iconBgClass="bg-sky-100 text-sky-700"
                valueClass="text-sky-900"
                onClick={() => setRoute('announcements')}
              />
            )}
          </div>

          {/* Interactive Jewel-Toned Charts */}
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <div>
                  <h3 className="text-lg font-serif font-semibold text-slate-900">SATB Voice Distribution</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Registered choir members by voice part</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  {voiceData.map((v) => (
                    <span key={v.name} className="inline-flex items-center gap-1.5 font-medium">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: v.fill }} aria-hidden="true" />
                      {v.name}
                    </span>
                  ))}
                </div>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={voiceData} barSize={46}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: '#F1F5F9' }}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E2E8F0',
                        boxShadow: '0 6px 20px rgba(15, 23, 42, 0.08)',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                      {voiceData.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h3 className="text-lg font-serif font-semibold text-slate-900">Gender Distribution</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Active roster composition</p>
                </div>
              </div>
              <div className="relative h-56 flex items-center justify-center">
                {members.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center">No member data yet</div>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={genderData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={56}
                          outerRadius={84}
                          paddingAngle={4}
                          cornerRadius={6}
                        >
                          {genderData.map((_, i) => (
                            <Cell key={i} fill={GENDER_COLORS[i % GENDER_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            borderRadius: '10px',
                            border: '1px solid #E2E8F0',
                            boxShadow: '0 6px 20px rgba(15, 23, 42, 0.08)',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-2xl font-mono font-semibold text-slate-900 tabular-nums">{members.length}</span>
                      <span className="text-[11px] text-slate-500">Total</span>
                    </div>
                  </>
                )}
              </div>
              {members.length > 0 && (
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100">
                  {genderData.map((g, i) => {
                    const pct = Math.round((g.value / members.length) * 100);
                    return (
                      <div key={g.name} className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                          <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: GENDER_COLORS[i] }} aria-hidden="true" />
                          {g.name}
                        </span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {g.value} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div>
                <h3 className="text-lg font-serif font-semibold text-slate-900">Financial Overview (GHS)</h3>
                <p className="text-xs text-slate-500 mt-0.5">Approved income, expenditure, and net position</p>
              </div>
              <button
                onClick={() => setRoute('finance')}
                className="text-xs font-semibold text-[#1D4ED8] hover:text-[#1E3A8A] inline-flex items-center gap-1 cursor-pointer"
              >
                Open Ledgers <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeChartData} layout="vertical" barSize={28}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis dataKey="name" type="category" width={96} tick={{ fontSize: 12, fill: '#334155', fontWeight: 500 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val) => formatGHS(Number(val ?? 0))}
                    cursor={{ fill: '#F1F5F9' }}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 6px 20px rgba(15, 23, 42, 0.08)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="amount" radius={[0, 8, 8, 0]}>
                    {financeChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Personal Member Summary Card */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-gradient-to-r from-[#EEF4FF] via-[#FBF7EE] to-[#ECFDF5] px-6 py-5 border-b border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full overflow-hidden ring-2 ring-white shadow-sm shrink-0">
              <SafeImage
                src={linkedMember?.photoUrl || userAccount?.photoUrl}
                alt={linkedMember?.fullName || userAccount?.displayName || 'Member'}
                fallbackText={linkedMember?.fullName || userAccount?.displayName}
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-serif font-semibold text-slate-900">
                {linkedMember?.fullName || userAccount?.displayName}
              </h2>
              <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-mono">{linkedMember?.membershipId || 'Profile awaiting ID link'}</span>
                <span aria-hidden="true">·</span>
                <span>{linkedMember?.voiceCategory || userAccount?.role}</span>
                <span aria-hidden="true">·</span>
                <TextStatus status={linkedMember?.status || 'Active'} />
              </div>
            </div>
          </div>
          {linkedMember && (
            <SecondaryButton onClick={openProfileEdit}>
              <Edit3 className="w-3.5 h-3.5" />
              Update Contact Info & Photo
            </SecondaryButton>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
          <div className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Attendance Rate</span>
              <ClipboardCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-mono font-semibold text-emerald-700 tabular-nums mt-1.5">{attPct}%</div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-emerald-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, attPct))}%` }}
              />
            </div>
            <div className="text-xs text-slate-500 mt-1.5">
              {attPresent}P · {attLate}L · {attAbsent}A · {attExcused}E
            </div>
          </div>
          <div className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Outstanding Dues</span>
              <Wallet className="w-4 h-4 text-amber-600" />
            </div>
            <div className={`text-2xl font-mono font-semibold tabular-nums mt-1.5 ${outstandingDue > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
              {formatGHS(outstandingDue)}
            </div>
            <div className="text-xs text-slate-500 mt-1.5">{myDues.length} dues record(s)</div>
          </div>
          <div className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>My Payment Submissions</span>
              <ReceiptIcon className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-mono font-semibold text-blue-800 tabular-nums mt-1.5">{myPayments.length}</div>
            <div className="text-xs text-slate-500 mt-1.5">{myReceipts.length} verified receipt(s)</div>
          </div>
          <div className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Next Rehearsal</span>
              <CalendarClock className="w-4 h-4 text-violet-600" />
            </div>
            <div className="text-sm font-semibold text-slate-900 mt-2 truncate">
              {nextRehearsal?.title || 'Check schedule'}
            </div>
            <div className="text-xs text-violet-700 font-medium mt-1 flex items-center gap-1">
              <Clock className="w-3 h-3 shrink-0" />
              {nextRehearsal ? formatDateGH(nextRehearsal.date) : 'No date scheduled'}
            </div>
          </div>
        </div>
      </div>

      {/* My Voice Practice Card (Linked to Member's Registered Voice) */}
      {memberVoice && (
        <div className={`bg-gradient-to-br ${VOICE_THEME[memberVoice].surface} border ${VOICE_THEME[memberVoice].border} rounded-2xl p-6 shadow-sm`}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-lg font-serif font-semibold text-slate-900 flex items-center gap-2">
                <Music2 className={`w-5 h-5 ${VOICE_THEME[memberVoice].text}`} />
                My Voice Practice — {memberVoice}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Audio and video tracks linked directly to your registered {memberVoice} voice part
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('music')}
              className={`text-xs font-semibold ${VOICE_THEME[memberVoice].text} hover:underline inline-flex items-center gap-1 cursor-pointer`}
            >
              Open Music Library <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {myPracticeList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-4 py-5 text-center text-xs text-slate-600">
              No {memberVoice} practice audio or video tracks have been uploaded yet. Visit the Music Library to check lyrics and sheet music.
            </div>
          ) : (
            <div className="space-y-3">
              {myPracticeList.map((song) => {
                const voiceAudio = song.audioByVoice?.[memberVoice];
                const voiceVideo = song.videoByVoice?.[memberVoice];
                const audioUrl = voiceAudio || song.audioUrl;
                const videoUrl = voiceVideo || song.videoUrl;
                const isVoiceAudio = Boolean(voiceAudio);
                const isVoiceVideo = Boolean(voiceVideo);
                const audioOpen = activePractice?.songId === song.id && activePractice.kind === 'audio';
                const videoOpen = activePractice?.songId === song.id && activePractice.kind === 'video';

                return (
                  <div
                    key={song.id}
                    className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{song.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">
                          {song.composer} · {song.category}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {audioUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setActivePractice(audioOpen ? null : { songId: song.id, kind: 'audio' })
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                              audioOpen
                                ? VOICE_THEME[memberVoice].activeTab
                                : VOICE_THEME[memberVoice].idleTab
                            }`}
                          >
                            <Headphones className="w-3.5 h-3.5" />
                            {isVoiceAudio ? `${memberVoice} Audio` : 'Full Choir Audio'}
                          </button>
                        )}
                        {videoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setActivePractice(videoOpen ? null : { songId: song.id, kind: 'video' })
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                              videoOpen
                                ? 'bg-rose-700 text-white border-rose-700'
                                : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
                            }`}
                          >
                            <Video className="w-3.5 h-3.5" />
                            {isVoiceVideo ? `${memberVoice} Video` : 'Full Choir Video'}
                          </button>
                        )}
                      </div>
                    </div>

                    {audioOpen && audioUrl && (
                      <div className="pt-2 border-t border-slate-100">
                        <InlineMediaPlayer
                          url={audioUrl}
                          kind="audio"
                          title={`${song.title} — ${isVoiceAudio ? memberVoice : 'Full Choir'} Audio`}
                          compact
                        />
                      </div>
                    )}
                    {videoOpen && videoUrl && (
                      <div className="pt-2 border-t border-slate-100">
                        <InlineMediaPlayer
                          url={videoUrl}
                          kind="video"
                          title={`${song.title} — ${isVoiceVideo ? memberVoice : 'Full Choir'} Video`}
                          compact
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Upcoming Programmes & Latest Announcements */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-serif font-semibold text-slate-900">Upcoming Programmes</h3>
            <button
              onClick={() => setRoute('programmes')}
              className="text-xs font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              View All <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {upcomingProgrammes.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No upcoming programmes scheduled yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingProgrammes.slice(0, 4).map((p, idx) => {
                const { month, day } = formatShortMonthDay(p.date);
                const tileColors = [
                  'bg-blue-50 text-blue-800 border-blue-200',
                  'bg-emerald-50 text-emerald-800 border-emerald-200',
                  'bg-violet-50 text-violet-800 border-violet-200',
                  'bg-amber-50 text-amber-800 border-amber-200',
                ];
                return (
                  <div key={p.id} className="py-3.5 flex items-center gap-3.5 hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors">
                    <div className={`w-12 h-12 rounded-xl border flex flex-col items-center justify-center shrink-0 leading-none ${tileColors[idx % tileColors.length]}`}>
                      <span className="text-[10px] font-semibold tracking-wide">{month}</span>
                      <span className="text-base font-mono font-semibold tabular-nums mt-0.5">{day}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 truncate">{p.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {formatDateGH(p.date)} · {p.venue}
                      </div>
                    </div>
                    <TextStatus status={p.status} />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-serif font-semibold text-slate-900">Recent Announcements</h3>
            <button
              onClick={() => setRoute('announcements')}
              className="text-xs font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              View All <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {announcements.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No recent announcements.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {announcements.slice(0, 4).map((a) => (
                <div key={a.id} className="py-3.5 hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors">
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`font-semibold ${announcementColorClass(a.category)}`}>{a.category}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-slate-500 font-mono">{formatDateGH(a.date)}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 mt-1">{a.title}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Member Personal Attendance Snapshot */}
      {myAttendance.length > 0 && (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-serif font-semibold text-slate-900">My Recent Attendance</h3>
            <button
              onClick={() => setRoute('attendance')}
              className="text-xs font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Full Attendance History <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full text-sm">
              <thead className="bg-[#F4F7FC]">
                <tr className="text-left text-xs text-slate-600 border-b border-slate-200">
                  <th className="py-2.5 px-4 font-semibold">Activity</th>
                  <th className="py-2.5 px-4 font-semibold">Date</th>
                  <th className="py-2.5 px-4 font-semibold">Type</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myAttendance.slice(0, 6).map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 text-slate-900 font-medium">{a.eventTitle}</td>
                    <td className="py-3 px-4 text-slate-600 font-mono text-xs tabular-nums">{formatDateGH(a.eventDate)}</td>
                    <td className="py-3 px-4 text-slate-600 text-xs">{a.eventType || 'Rehearsal'}</td>
                    <td className="py-3 px-4 text-right"><TextStatus status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Contact Details & Profile Picture Modal */}
      <Modal open={editOpen} onClose={() => (!savingProfile ? setEditOpen(false) : undefined)} title="Update Contact Information & Profile Picture">
        <form onSubmit={saveProfileEdit} className="space-y-5">
          {/* Profile Picture Section */}
          <div className="rounded-xl border border-blue-200/80 bg-gradient-to-r from-[#EFF6FF] via-[#F8FAFF] to-[#FFFBEB] p-4 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="relative w-20 h-20 rounded-full overflow-hidden ring-2 ring-blue-300 shadow-sm shrink-0 bg-white">
              <SafeImage
                src={profileForm.photoUrl}
                alt={linkedMember?.fullName || userAccount?.displayName || 'Profile preview'}
                fallbackText={linkedMember?.fullName || userAccount?.displayName}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#12326B]">
                <Camera className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Profile Picture</span>
              </div>
              <p className="text-xs text-slate-600">
                Upload a clear portrait photo (JPG or PNG). It will update across your dashboard, sidebar, and choir directory.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-blue-300 text-[#12326B] rounded-lg cursor-pointer hover:bg-blue-50 transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  {profileForm.photoUrl ? 'Change Photo' : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleProfilePhotoUpload}
                  />
                </label>
                {profileForm.photoUrl && (
                  <button
                    type="button"
                    onClick={() => setProfileForm((prev) => ({ ...prev, photoUrl: '' }))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-rose-50 border border-rose-200 text-rose-700 rounded-lg cursor-pointer hover:bg-rose-100 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Photo
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 rounded-xl border border-emerald-200/80 bg-gradient-to-br from-[#ECFDF5]/60 via-white to-[#F4F8FF] p-4">
            <div>
              <label className={labelClass}>Telephone Number</label>
              <input value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>WhatsApp Number</label>
              <input value={profileForm.whatsapp} onChange={(e) => setProfileForm({ ...profileForm, whatsapp: e.target.value })} className={inputClass} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Residential Address</label>
              <input value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Emergency Contact Name</label>
              <input value={profileForm.emergencyContactName} onChange={(e) => setProfileForm({ ...profileForm, emergencyContactName: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Emergency Contact Phone</label>
              <input value={profileForm.emergencyContactPhone} onChange={(e) => setProfileForm({ ...profileForm, emergencyContactPhone: e.target.value })} className={inputClass} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Next of Kin</label>
              <input value={profileForm.nextOfKin} onChange={(e) => setProfileForm({ ...profileForm, nextOfKin: e.target.value })} className={inputClass} />
            </div>
          </div>
          <p className="text-xs text-slate-500">Sensitive changes (name, voice category, membership status) require Secretary or Administrator approval.</p>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton disabled={savingProfile} onClick={() => setEditOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit" disabled={savingProfile}>
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
