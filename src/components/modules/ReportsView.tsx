import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { db } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ROLE_GROUPS } from '../../lib/constants';
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/exports';
import { canAccess, formatDateGH, formatGHS } from '../../lib/utils';
import { AttendanceRecord, ChoirMember, FinancialTransaction, Robe } from '../../types';
import { EmptyState, ExportMenu, PageHeader, StatMetric } from '../UI';
import { OfficeReportsPanel } from './OfficeReportsPanel';

export function ReportsView() {
  const { userAccount } = useApp();
  const role = userAccount?.role;
  const canViewAnalytics = canAccess(role, [
    ...ROLE_GROUPS.executive,
    ...ROLE_GROUPS.attendanceStaff,
    ...ROLE_GROUPS.financeStaff,
  ]);
  const canViewFinance = canAccess(role, ROLE_GROUPS.financeStaff);
  const canViewMembers =
    canAccess(role, ROLE_GROUPS.memberManagers) ||
    canAccess(role, ROLE_GROUPS.financeStaff) ||
    canAccess(role, ROLE_GROUPS.attendanceStaff) ||
    canAccess(role, ROLE_GROUPS.robeStaff) ||
    canAccess(role, ROLE_GROUPS.welfareStaff);
  const canViewAttendance =
    canAccess(role, ROLE_GROUPS.attendanceStaff) || canAccess(role, ROLE_GROUPS.executive);

  const [tab, setTab] = useState<'offices' | 'analytics'>('offices');
  const [members, setMembers] = useState<ChoirMember[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [income, setIncome] = useState<FinancialTransaction[]>([]);
  const [expenses, setExpenses] = useState<FinancialTransaction[]>([]);
  const [robes, setRobes] = useState<Robe[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (tab !== 'analytics' || !canViewAnalytics) return;
    const load = async () => {
      setLoading(true);
      try {
        const [m, a, i, e, r] = await Promise.all([
          canViewMembers ? getDocs(query(collection(db, 'members'), limit(400))).catch(() => null) : Promise.resolve(null),
          canViewAttendance ? getDocs(query(collection(db, 'attendance'), limit(600))).catch(() => null) : Promise.resolve(null),
          canViewFinance ? getDocs(query(collection(db, 'income'), limit(300))).catch(() => null) : Promise.resolve(null),
          canViewFinance ? getDocs(query(collection(db, 'expenses'), limit(300))).catch(() => null) : Promise.resolve(null),
          getDocs(query(collection(db, 'robes'), where('status', 'in', ['Available', 'Issued', 'Maintenance', 'Missing']), limit(200))).catch(() => null),
        ]);
        if (m) setMembers(m.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChoirMember, 'id'>) })));
        if (a) setAttendance(a.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) })));
        if (i) setIncome(i.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialTransaction, 'id'>) })));
        if (e) setExpenses(e.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialTransaction, 'id'>) })));
        if (r) setRobes(r.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Robe, 'id'>) })));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [tab, canViewAnalytics, canViewMembers, canViewAttendance, canViewFinance]);

  const totalInc = income.reduce((s, x) => s + x.amount, 0);
  const totalExp = expenses.reduce((s, x) => s + x.amount, 0);
  const attRate = attendance.length > 0 ? Math.round((attendance.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length / attendance.length) * 100) : 0;

  const voiceBreakdown = ['Soprano', 'Alto', 'Tenor', 'Bass'].map((v) => ({
    voice: v,
    active: members.filter((m) => m.voiceCategory === v && m.status === 'Active').length,
    inactive: members.filter((m) => m.voiceCategory === v && m.status !== 'Active').length,
  }));

  const attBreakdown = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'].map((s) => ({
    status: s,
    count: attendance.filter((a) => a.status === s).length,
  }));

  const catalogue = [
    ...(canViewMembers
      ? [
          {
            title: 'Complete Membership Register',
            desc: `${members.length} member records including voice parts, gender, contacts, and status.`,
            titleColor: 'text-blue-800',
            excel: () => exportToExcel('AESDAC_Members_Full', 'Members', members.map((m) => ({ ID: m.membershipId, Name: m.fullName, Gender: m.gender, Voice: m.voiceCategory, Status: m.status, Joined: formatDateGH(m.dateJoined) }))),
            csv: () => exportToCSV('AESDAC_Members_Full', members.map((m) => ({ ID: m.membershipId, Name: m.fullName, Gender: m.gender, Voice: m.voiceCategory, Status: m.status }))),
            pdf: () => exportToPDF('AESDAC_Members_Full', 'Membership Register', `${members.length} members`, ['ID', 'Name', 'Gender', 'Voice', 'Status'], members.map((m) => [m.membershipId, m.fullName, m.gender, m.voiceCategory, m.status])),
          },
        ]
      : []),
    ...(canViewFinance
      ? [
          {
            title: 'Income & Expenditure Statement',
            desc: `Income ${formatGHS(totalInc)} · Expenditure ${formatGHS(totalExp)} · Balance ${formatGHS(totalInc - totalExp)}.`,
            titleColor: 'text-emerald-800',
            excel: () => exportToExcel('AESDAC_Finance_Report', 'Ledger', [...income, ...expenses].map((t) => ({ Date: formatDateGH(t.date), Type: t.type, Category: t.category, Description: t.description, Amount: t.amount }))),
            csv: () => exportToCSV('AESDAC_Finance_Report', [...income, ...expenses].map((t) => ({ Date: formatDateGH(t.date), Type: t.type, Category: t.category, Description: t.description, Amount: t.amount }))),
            pdf: () => exportToPDF('AESDAC_Finance_Report', 'Income & Expenditure Report', `Balance ${formatGHS(totalInc - totalExp)}`, ['Date', 'Type', 'Category', 'Description', 'GHS'], [...income, ...expenses].map((t) => [formatDateGH(t.date), t.type.toUpperCase(), t.category, t.description, t.amount.toFixed(2)])),
          },
        ]
      : []),
    {
      title: 'Choir Robe Inventory Report',
      desc: `${robes.length} robes tracked across available, issued, and maintenance states.`,
      titleColor: 'text-violet-800',
      excel: () => exportToExcel('AESDAC_Robes_Report', 'Robes', robes.map((r) => ({ RobeID: r.robeId, Type: r.type, Size: r.size, Condition: r.condition, Status: r.status, IssuedTo: r.issuedToName || '' }))),
      csv: () => exportToCSV('AESDAC_Robes_Report', robes.map((r) => ({ RobeID: r.robeId, Type: r.type, Size: r.size, Condition: r.condition, Status: r.status, IssuedTo: r.issuedToName || '' }))),
      pdf: () => exportToPDF('AESDAC_Robes_Report', 'Choir Robe Inventory', `${robes.length} items`, ['Robe ID', 'Type', 'Size', 'Condition', 'Status', 'Issued To'], robes.map((r) => [r.robeId, r.type, r.size, r.condition, r.status, r.issuedToName || '—'])),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Office Reports & Analytics"
        subtitle="Generate reports for every choir office (linked directly to the Choir Secretary and Choir Leader) plus live Excel, CSV, and PDF exports."
      />

      <div className="inline-flex items-center gap-1 p-1 bg-gradient-to-r from-[#E6EEFC] to-[#FBF3E0] border border-blue-200/70 rounded-xl shadow-sm">
        <button
          type="button"
          onClick={() => setTab('offices')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
            tab === 'offices'
              ? 'bg-gradient-to-r from-[#12326B] to-[#2563EB] text-white shadow-sm'
              : 'text-[#1E3A6E] hover:bg-white/70'
          }`}
        >
          Office Reports
        </button>
        {canViewAnalytics && (
          <button
            type="button"
            onClick={() => setTab('analytics')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              tab === 'analytics'
                ? 'bg-gradient-to-r from-[#12326B] to-[#2563EB] text-white shadow-sm'
                : 'text-[#1E3A6E] hover:bg-white/70'
            }`}
          >
            Analytics &amp; Exports
          </button>
        )}
      </div>

      {tab === 'offices' ? (
        <OfficeReportsPanel />
      ) : !canViewAnalytics ? (
        <EmptyState
          title="Analytics Restricted"
          description="Cross-choir analytics are available to leadership, attendance, and finance officers. Use Office Reports to generate reports for your office."
        />
      ) : loading ? (
        <div className="h-64 bg-slate-200 rounded-xl animate-pulse" />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {canViewMembers && (
              <StatMetric label="Total Membership" value={members.length} note={`${members.filter((m) => m.status === 'Active').length} active`} tone="navy" />
            )}
            {canViewAttendance && (
              <StatMetric label="Attendance Rate" value={`${attRate}%`} note={`${attendance.length} logged entries`} tone="green" />
            )}
            {canViewFinance && (
              <StatMetric label="Net Treasury Balance" value={formatGHS(totalInc - totalExp)} note={`Income ${formatGHS(totalInc)}`} />
            )}
            <StatMetric label="Robe Inventory" value={robes.length} note={`${robes.filter((r) => r.status === 'Available').length} available`} />
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            {canViewMembers && (
              <div className="bg-gradient-to-br from-[#EFF6FF] via-white to-[#F4F8FF] border border-blue-200/80 rounded-2xl p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-semibold text-[#12326B]">Membership by Voice &amp; Status</h3>
                  <ExportMenu
                    label="Export"
                    onExcel={() => exportToExcel('AESDAC_Voice_Report', 'Voice', voiceBreakdown)}
                    onCSV={() => exportToCSV('AESDAC_Voice_Report', voiceBreakdown)}
                    onPDF={() => exportToPDF('AESDAC_Voice_Report', 'Voice Section Report', `${members.length} total members`, ['Voice', 'Active', 'Inactive'], voiceBreakdown.map((v) => [v.voice, v.active, v.inactive]))}
                  />
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={voiceBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#DBEAFE" />
                      <XAxis dataKey="voice" tick={{ fontSize: 12, fill: '#1E3A8A' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="active" name="Active" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="inactive" name="Inactive" fill="#93C5FD" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {canViewAttendance && (
              <div className="bg-gradient-to-br from-[#FFFBEB] via-white to-[#FBF8EE] border border-amber-200/80 rounded-2xl p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-semibold text-amber-900">Attendance Status Summary</h3>
                  <ExportMenu
                    label="Export"
                    onExcel={() => exportToExcel('AESDAC_Attendance_Summary', 'Summary', attBreakdown)}
                    onCSV={() => exportToCSV('AESDAC_Attendance_Summary', attBreakdown)}
                    onPDF={() => exportToPDF('AESDAC_Attendance_Summary', 'Attendance Summary', `${attRate}% rate`, ['Status', 'Count'], attBreakdown.map((x) => [x.status, x.count]))}
                  />
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={attBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#FEF3C7" />
                      <XAxis dataKey="status" tick={{ fontSize: 12, fill: '#92400E' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#D97706" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>

          {/* Exportable Report Catalogue */}
          <div className="bg-gradient-to-br from-white via-[#F9FBFF] to-[#FBF8EE] border border-blue-200/80 rounded-2xl divide-y divide-blue-100 shadow-sm">
            {catalogue.map((rep) => (
              <div key={rep.title} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-blue-50/40 transition-colors">
                <div>
                  <div className={`text-sm font-semibold ${rep.titleColor}`}>{rep.title}</div>
                  <div className="text-xs text-slate-600 mt-0.5">{rep.desc}</div>
                </div>
                <ExportMenu label="Download Report" onExcel={rep.excel} onCSV={rep.csv} onPDF={rep.pdf} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
