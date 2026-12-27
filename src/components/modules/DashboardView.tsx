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
import { db } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ROLE_GROUPS } from '../../lib/constants';
import { canAccess, formatDateGH, formatGHS, logAudit } from '../../lib/utils';
import { seedDemoData, removeDemoData } from '../../lib/demoData';
import {
  Announcement,
  AttendanceRecord,
  ChoirMember,
  FinancialTransaction,
  MemberDue,
  PaymentSubmission,
  Programme,
  Receipt,
  Rehearsal,
  Robe,
} from '../../types';
import {
  Modal,
  PageHeader,
  PrimaryButton,
  SafeImage,
  SecondaryButton,
  StatMetric,
  TextStatus,
  inputClass,
  labelClass,
} from '../UI';
import { Database, Trash2, Edit3, ArrowRight } from 'lucide-react';

const NAVY_PALETTE = ['#122B56', '#B4842E', '#254D8F', '#64748B'];

export function DashboardView() {
  const { userAccount, linkedMember, setRoute, notify, refreshProfile } = useApp();
  const isAdmin = userAccount?.role === 'System Administrator';
  const isExec = canAccess(userAccount?.role, [...ROLE_GROUPS.executive, ...ROLE_GROUPS.attendanceStaff, ...ROLE_GROUPS.financeStaff]);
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

  // Edit profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({ phone: '', whatsapp: '', address: '', emergencyContactName: '', emergencyContactPhone: '', nextOfKin: '' });

  const loadData = async () => {
    if (!userAccount) return;
    setLoading(true);
    try {
      // Common public/auth reads
      const [pSnap, rSnap, aSnap] = await Promise.all([
        getDocs(query(collection(db, 'programmes'), where('isPublic', '==', true), limit(25))),
        getDocs(query(collection(db, 'rehearsals'), where('status', 'in', ['Scheduled', 'Completed', 'Cancelled']), limit(15))),
        getDocs(query(collection(db, 'announcements'), where('audience', 'in', ['Public', 'All Choir']), limit(6))),
      ]);
      setProgrammes(pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Programme, 'id'>) })).sort((a, b) => a.date.localeCompare(b.date)));
      setRehearsals(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Rehearsal, 'id'>) })).sort((a, b) => a.date.localeCompare(b.date)));
      setAnnouncements(aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) })).sort((a, b) => b.date.localeCompare(a.date)));

      if (isExec) {
        const [mSnap, incSnap, expSnap, paySnap, robeSnap] = await Promise.all([
          getDocs(query(collection(db, 'members'), limit(300))),
          getDocs(query(collection(db, 'income'), limit(200))).catch(() => null),
          getDocs(query(collection(db, 'expenses'), limit(200))).catch(() => null),
          getDocs(query(collection(db, 'payments'), limit(200))).catch(() => null),
          getDocs(query(collection(db, 'robes'), where('status', 'in', ['Available', 'Issued', 'Maintenance', 'Missing']), limit(200))).catch(() => null),
        ]);
        setMembers(mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChoirMember, 'id'>) })));
        if (incSnap) setIncome(incSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialTransaction, 'id'>) })));
        if (expSnap) setExpenses(expSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialTransaction, 'id'>) })));
        if (paySnap) setPendingPayments(paySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentSubmission, 'id'>) })).filter((p) => p.status === 'Pending Verification'));
        if (robeSnap) setRobes(robeSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Robe, 'id'>) })));

        if (isDisciplinary) {
          const dSnap = await getDocs(query(collection(db, 'disciplinaryCases'), limit(100))).catch(() => null);
          if (dSnap) setDiscCount(dSnap.docs.filter((d) => !['Closed', 'Resolved'].includes(d.data().status)).length);
        }
      }

      // Personal member records scoped strictly to authUid
      const [maSnap, mdSnap, mrSnap, mpSnap] = await Promise.all([
        getDocs(query(collection(db, 'attendance'), where('authUid', '==', userAccount.uid), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'dues'), where('authUid', '==', userAccount.uid), limit(50))).catch(() => null),
        getDocs(query(collection(db, 'receipts'), where('authUid', '==', userAccount.uid), limit(50))).catch(() => null),
        getDocs(query(collection(db, 'payments'), where('authUid', '==', userAccount.uid), limit(50))).catch(() => null),
      ]);
      if (maSnap) setMyAttendance(maSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) })));
      if (mdSnap) setMyDues(mdSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MemberDue, 'id'>) })));
      if (mrSnap) setMyReceipts(mrSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Receipt, 'id'>) })));
      if (mpSnap) setMyPayments(mpSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentSubmission, 'id'>) })));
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
      phone: linkedMember?.phone || '',
      whatsapp: linkedMember?.whatsapp || '',
      address: linkedMember?.address || '',
      emergencyContactName: linkedMember?.emergencyContactName || '',
      emergencyContactPhone: linkedMember?.emergencyContactPhone || '',
      nextOfKin: linkedMember?.nextOfKin || '',
    });
    setEditOpen(true);
  };

  const saveProfileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkedMember) return;
    try {
      await updateDoc(doc(db, 'members', linkedMember.id), {
        ...profileForm,
        updatedAt: new Date().toISOString(),
      });
      await refreshProfile();
      setEditOpen(false);
      notify('Your contact details have been updated.', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    }
  };

  // Calculations
  const activeMembers = members.filter((m) => m.status === 'Active').length;
  const inactiveMembers = members.filter((m) => m.status !== 'Active').length;
  const totalIncome = income.filter((i) => i.approvalStatus === 'Approved').reduce((s, x) => s + Number(x.amount || 0), 0);
  const totalExpense = expenses.filter((i) => i.approvalStatus === 'Approved').reduce((s, x) => s + Number(x.amount || 0), 0);
  const balance = totalIncome - totalExpense;
  const hasDemoData = members.some((m) => m.isDemo) || programmes.some((p) => p.isDemo);

  const voiceData = ['Soprano', 'Alto', 'Tenor', 'Bass'].map((v) => ({
    name: v,
    count: members.filter((m) => m.voiceCategory === v).length,
  }));

  const genderData = [
    { name: 'Male', value: members.filter((m) => m.gender === 'Male').length },
    { name: 'Female', value: members.filter((m) => m.gender === 'Female').length },
  ];

  const financeChartData = [
    { name: 'Income', amount: totalIncome },
    { name: 'Expenditure', amount: totalExpense },
    { name: 'Net Balance', amount: Math.max(0, balance) },
  ];

  // Personal attendance stats
  const attPresent = myAttendance.filter((a) => a.status === 'PRESENT').length;
  const attLate = myAttendance.filter((a) => a.status === 'LATE').length;
  const attAbsent = myAttendance.filter((a) => a.status === 'ABSENT').length;
  const attExcused = myAttendance.filter((a) => a.status === 'EXCUSED').length;
  const attPct = myAttendance.length > 0 ? Math.round(((attPresent + attLate) / myAttendance.length) * 100) : 0;
  const outstandingDue = myDues.reduce((s, d) => s + Math.max(0, d.amountDue - d.amountPaid), 0);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-12 bg-slate-200 rounded-lg w-72" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-200 rounded-lg" />
          ))}
        </div>
        <div className="h-64 bg-slate-200 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome, ${userAccount?.displayName || 'Member'}`}
        subtitle={`${userAccount?.role} · ${linkedMember ? `ID: ${linkedMember.membershipId} · ${linkedMember.voiceCategory}` : 'Ashongman Estate SDA Church Choir'}`}
        actions={
          isAdmin && (
            <div className="flex items-center gap-2">
              {!hasDemoData ? (
                <SecondaryButton onClick={handleSeedDemo} disabled={seeding}>
                  <Database className="w-3.5 h-3.5" />
                  {seeding ? 'Loading...' : 'Load Demo Data'}
                </SecondaryButton>
              ) : (
                <SecondaryButton onClick={handleRemoveDemo} disabled={seeding}>
                  <Trash2 className="w-3.5 h-3.5 text-red-600" />
                  {seeding ? 'Removing...' : 'Remove Demo Data'}
                </SecondaryButton>
              )}
            </div>
          )
        }
      />

      {isAdmin && hasDemoData && (
        <div className="px-4 py-3 rounded-lg bg-[#FBF7EE] border border-[#EBDCB8] text-xs text-[#8C641F] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            <strong>Demonstration data active:</strong> Sample records marked as demo are loaded so you can explore every module. Use “Remove Demo Data” before going live.
          </span>
        </div>
      )}

      {/* Executive / Administrative Overview */}
      {isExec && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatMetric label="Total Members" value={members.length} note={`${activeMembers} active · ${inactiveMembers} inactive`} tone="navy" />
            <StatMetric label="Available Balance" value={formatGHS(balance)} note={`Income: ${formatGHS(totalIncome)}`} tone={balance >= 0 ? 'green' : 'red'} />
            <StatMetric label="Pending MoMo Verifications" value={pendingPayments.length} note="Awaiting Treasurer review" tone={pendingPayments.length > 0 ? 'amber' : 'default'} />
            <StatMetric label="Upcoming Programmes" value={programmes.filter((p) => p.status === 'Upcoming').length} note={`${rehearsals.filter((r) => r.status === 'Scheduled').length} rehearsals scheduled`} />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatMetric label="Total Expenditure" value={formatGHS(totalExpense)} note="Approved expenses" />
            <StatMetric label="Choir Robes Available" value={robes.filter((r) => r.status === 'Available').length} note={`${robes.filter((r) => r.status === 'Issued').length} issued · ${robes.filter((r) => r.status === 'Maintenance').length} repair`} />
            <StatMetric label="Soprano / Alto / Tenor / Bass" value={`${voiceData[0].count}/${voiceData[1].count}/${voiceData[2].count}/${voiceData[3].count}`} note="Voice distribution" />
            {isDisciplinary ? (
              <StatMetric label="Active Disciplinary Cases" value={discCount} note="Confidential committee view" tone={discCount > 0 ? 'red' : 'default'} />
            ) : (
              <StatMetric label="Latest Notices" value={announcements.length} note="Published announcements" />
            )}
          </div>

          {/* Interactive Charts */}
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-slate-900">SATB Voice Distribution</h3>
                <span className="text-xs text-slate-500">Registered members</span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={voiceData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#122B56" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-slate-900">Gender Distribution</h3>
                <span className="text-xs text-slate-500">{members.length} total</span>
              </div>
              <div className="h-64 flex flex-col justify-center">
                {members.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center">No member data yet</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={genderData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={78} label>
                        {genderData.map((_, i) => (
                          <Cell key={i} fill={NAVY_PALETTE[i % NAVY_PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-900">Financial Overview (GHS)</h3>
              <button onClick={() => setRoute('finance')} className="text-xs font-medium text-[#122B56] hover:underline flex items-center gap-1 cursor-pointer">
                Open Ledgers <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeChartData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fontSize: 12 }} />
                  <YAxis dataKey="name" type="category" width={95} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val) => formatGHS(Number(val ?? 0))} />
                  <Bar dataKey="amount" fill="#B4842E" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Personal Member Summary Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full overflow-hidden border border-slate-200 shrink-0">
              <SafeImage
                src={linkedMember?.photoUrl || userAccount?.photoUrl}
                alt={linkedMember?.fullName || userAccount?.displayName || 'Member'}
                fallbackText={linkedMember?.fullName || userAccount?.displayName}
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <h2 className="text-2xl font-serif font-semibold text-slate-900">
                {linkedMember?.fullName || userAccount?.displayName}
              </h2>
              <div className="text-xs text-slate-500 mt-0.5 space-x-2">
                <span className="font-mono">{linkedMember?.membershipId || 'Profile awaiting ID link'}</span>
                <span>·</span>
                <span>{linkedMember?.voiceCategory || userAccount?.role}</span>
                <span>·</span>
                <TextStatus status={linkedMember?.status || 'Active'} />
              </div>
            </div>
          </div>
          {linkedMember && (
            <SecondaryButton onClick={openProfileEdit}>
              <Edit3 className="w-3.5 h-3.5" />
              Update Contact Info
            </SecondaryButton>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
          <div>
            <div className="text-xs text-slate-500">Attendance Rate</div>
            <div className="text-2xl font-mono font-semibold text-[#122B56] tabular-nums mt-1">{attPct}%</div>
            <div className="text-xs text-slate-500 mt-0.5">{attPresent}P · {attLate}L · {attAbsent}A · {attExcused}E</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Outstanding Dues</div>
            <div className="text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-1">{formatGHS(outstandingDue)}</div>
            <div className="text-xs text-slate-500 mt-0.5">{myDues.length} dues record(s)</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">My Payment Submissions</div>
            <div className="text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-1">{myPayments.length}</div>
            <div className="text-xs text-slate-500 mt-0.5">{myReceipts.length} verified receipt(s)</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Next Rehearsal</div>
            <div className="text-sm font-semibold text-slate-900 mt-1.5 truncate">
              {rehearsals.find((r) => r.status === 'Scheduled')?.title || 'Check schedule'}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {rehearsals.find((r) => r.status === 'Scheduled') ? formatDateGH(rehearsals.find((r) => r.status === 'Scheduled')?.date) : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Upcoming Programmes & Latest Announcements */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900">Upcoming Programmes</h3>
            <button onClick={() => setRoute('programmes')} className="text-xs text-[#122B56] hover:underline cursor-pointer">
              View All
            </button>
          </div>
          {programmes.filter((p) => p.status === 'Upcoming').length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No upcoming programmes scheduled yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {programmes.filter((p) => p.status === 'Upcoming').slice(0, 4).map((p) => (
                <div key={p.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-900">{p.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {formatDateGH(p.date)} · {p.venue}
                    </div>
                  </div>
                  <TextStatus status={p.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900">Recent Announcements</h3>
            <button onClick={() => setRoute('announcements')} className="text-xs text-[#122B56] hover:underline cursor-pointer">
              View All
            </button>
          </div>
          {announcements.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No recent announcements.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {announcements.slice(0, 4).map((a) => (
                <div key={a.id} className="py-3">
                  <div className="text-xs text-slate-500">{a.category} · {formatDateGH(a.date)}</div>
                  <div className="text-sm font-medium text-slate-900 mt-0.5">{a.title}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Member Personal Attendance Snapshot */}
      {myAttendance.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900">My Recent Attendance</h3>
            <button onClick={() => setRoute('attendance')} className="text-xs text-[#122B56] hover:underline cursor-pointer">
              Full Attendance History
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                  <th className="pb-2 font-medium">Activity</th>
                  <th className="pb-2 font-medium">Date</th>
                  <th className="pb-2 font-medium">Type</th>
                  <th className="pb-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myAttendance.slice(0, 6).map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 text-slate-900">{a.eventTitle}</td>
                    <td className="py-2.5 text-slate-600 font-mono text-xs">{formatDateGH(a.eventDate)}</td>
                    <td className="py-2.5 text-slate-600 text-xs">{a.eventType || 'Rehearsal'}</td>
                    <td className="py-2.5 text-right"><TextStatus status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Contact Details Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Update Permitted Contact Information">
        <form onSubmit={saveProfileEdit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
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
            <SecondaryButton onClick={() => setEditOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Changes</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
