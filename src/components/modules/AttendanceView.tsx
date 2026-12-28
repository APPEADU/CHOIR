import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Plus, Save, MessageSquareWarning, Check, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ROLE_GROUPS } from '../../lib/constants';
import {
  AttendanceRecord,
  AttendanceRequest,
  AttendanceStatus,
  ChoirMember,
  Programme,
  Rehearsal,
} from '../../types';
import { canAccess, formatDateGH, logAudit, safeDocId, todayISO } from '../../lib/utils';
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/exports';
import {
  EmptyState,
  ExportMenu,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatMetric,
  TextStatus,
  inputClass,
  labelClass,
} from '../UI';

const STATUS_OPTIONS: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

export function AttendanceView() {
  const { userAccount, linkedMember, notify } = useApp();
  const isStaff = canAccess(userAccount?.role, ROLE_GROUPS.attendanceStaff);

  const [tab, setTab] = useState<'my' | 'rehearsals' | 'record' | 'requests'>(isStaff ? 'record' : 'my');
  const [rehearsals, setRehearsals] = useState<Rehearsal[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [members, setMembers] = useState<ChoirMember[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [requests, setRequests] = useState<AttendanceRequest[]>([]);
  const [loading, setLoading] = useState(true);

  // Selected event for recording
  const [selectedEventKey, setSelectedEventKey] = useState('');
  const [draftStatuses, setDraftStatuses] = useState<Record<string, { status: AttendanceStatus; notes: string }>>({});
  const [savingRoll, setSavingRoll] = useState(false);

  // Rehearsal modal
  const [rehOpen, setRehOpen] = useState(false);
  const [rehForm, setRehForm] = useState<Omit<Rehearsal, 'id'>>({
    title: '',
    date: todayISO(),
    startTime: '18:30',
    endTime: '20:30',
    venue: 'Choir Fellowship Hall',
    director: '',
    songs: [],
    instructions: '',
    feedback: '',
    status: 'Scheduled',
  });
  const [rehSongsText, setRehSongsText] = useState('');

  // Member correction request modal
  const [reqTarget, setReqTarget] = useState<AttendanceRecord | null>(null);
  const [reqStatus, setReqStatus] = useState<AttendanceStatus>('PRESENT');
  const [reqReason, setReqReason] = useState('');

  const load = async () => {
    if (!userAccount) return;
    setLoading(true);
    try {
      const [rSnap, pSnap] = await Promise.all([
        getDocs(query(collection(db, 'rehearsals'), where('status', 'in', ['Scheduled', 'Completed', 'Cancelled']), limit(80))),
        getDocs(query(collection(db, 'programmes'), where('isPublic', '==', true), limit(80))),
      ]);
      const rList = rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Rehearsal, 'id'>) })).sort((a, b) => b.date.localeCompare(a.date));
      const pList = pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Programme, 'id'>) })).sort((a, b) => b.date.localeCompare(a.date));
      setRehearsals(rList);
      setProgrammes(pList);

      if (isStaff) {
        const [mSnap, aSnap, reqSnap] = await Promise.all([
          getDocs(query(collection(db, 'members'), limit(400))),
          getDocs(query(collection(db, 'attendance'), limit(600))),
          getDocs(query(collection(db, 'attendanceRequests'), limit(150))),
        ]);
        setMembers(mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChoirMember, 'id'>) })).sort((a, b) => a.fullName.localeCompare(b.fullName)));
        setRecords(aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) })).sort((a, b) => b.eventDate.localeCompare(a.eventDate)));
        setRequests(reqSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRequest, 'id'>) })));
      } else {
        const [aSnap, reqSnap] = await Promise.all([
          getDocs(query(collection(db, 'attendance'), where('authUid', '==', userAccount.uid), limit(200))),
          getDocs(query(collection(db, 'attendanceRequests'), where('authUid', '==', userAccount.uid), limit(50))),
        ]);
        setRecords(aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) })).sort((a, b) => b.eventDate.localeCompare(a.eventDate)));
        setRequests(reqSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRequest, 'id'>) })));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'attendance');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userAccount?.uid, isStaff]);

  const combinedEvents = [
    ...rehearsals.map((r) => ({ key: `reh|${r.id}`, id: r.id, title: r.title, date: r.date, type: 'Rehearsal' as const })),
    ...programmes.map((p) => ({ key: `prog|${p.id}`, id: p.id, title: p.title, date: p.date, type: 'Programme' as const })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  useEffect(() => {
    if (!selectedEventKey && combinedEvents.length > 0) {
      setSelectedEventKey(combinedEvents[0].key);
    }
  }, [combinedEvents.length, selectedEventKey]);

  // Populate draft roll when selectedEventKey changes
  useEffect(() => {
    if (!selectedEventKey || members.length === 0) return;
    const evId = selectedEventKey.split('|')[1];
    const existingForEv = records.filter((r) => r.eventId === evId);
    const nextDraft: Record<string, { status: AttendanceStatus; notes: string }> = {};
    members.forEach((m) => {
      const found = existingForEv.find((x) => x.membershipId === m.membershipId);
      nextDraft[m.id] = {
        status: found?.status || 'PRESENT',
        notes: found?.notes || '',
      };
    });
    setDraftStatuses(nextDraft);
  }, [selectedEventKey, members, records]);

  const saveRollCall = async () => {
    const ev = combinedEvents.find((e) => e.key === selectedEventKey);
    if (!ev || members.length === 0) return;
    setSavingRoll(true);
    try {
      const batch = writeBatch(db);
      const now = new Date().toISOString();
      members.forEach((m) => {
        const entry = draftStatuses[m.id] || { status: 'PRESENT', notes: '' };
        const recId = `att_${ev.id}_${m.id}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
        batch.set(doc(db, 'attendance', recId), {
          eventId: ev.id,
          eventTitle: ev.title,
          eventType: ev.type,
          eventDate: ev.date,
          memberDocId: m.id,
          membershipId: m.membershipId,
          memberName: m.fullName,
          authUid: m.authUid || '',
          voiceCategory: m.voiceCategory,
          status: entry.status,
          notes: entry.notes || '',
          recordedBy: userAccount?.displayName || 'Secretary',
          updatedAt: now,
        });
      });
      await batch.commit();
      await logAudit('Attendance', 'Saved Attendance Roll', `${ev.title} (${formatDateGH(ev.date)}) — ${members.length} member(s)`, userAccount?.displayName);
      notify(`Attendance saved for ${ev.title}. Members can now view their records.`, 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'attendance');
    } finally {
      setSavingRoll(false);
    }
  };

  const handleSaveRehearsal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = safeDocId('reh');
      const songs = rehSongsText.split(',').map((s) => s.trim()).filter(Boolean);
      await setDoc(doc(db, 'rehearsals', id), { ...rehForm, songs });
      await logAudit('Rehearsals', 'Scheduled Rehearsal', `${rehForm.title} (${formatDateGH(rehForm.date)})`, userAccount?.displayName);
      setRehOpen(false);
      setRehSongsText('');
      notify('Rehearsal scheduled.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'rehearsals');
    }
  };

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqTarget || !userAccount) return;
    try {
      const id = safeDocId('attreq');
      await setDoc(doc(db, 'attendanceRequests', id), {
        attendanceId: reqTarget.id,
        eventTitle: reqTarget.eventTitle,
        eventDate: reqTarget.eventDate,
        currentStatus: reqTarget.status,
        requestedStatus: reqStatus,
        reason: reqReason.trim(),
        memberName: linkedMember?.fullName || userAccount.displayName,
        membershipId: linkedMember?.membershipId || reqTarget.membershipId,
        authUid: userAccount.uid,
        requestStatus: 'Pending',
        createdAt: new Date().toISOString(),
      });
      setReqTarget(null);
      setReqReason('');
      notify('Correction request sent to the Choir Secretary.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'attendanceRequests');
    }
  };

  const handleResolveRequest = async (req: AttendanceRequest, decision: 'Approved' | 'Declined') => {
    try {
      await updateDoc(doc(db, 'attendanceRequests', req.id), {
        requestStatus: decision,
        secretaryNote: `${decision} by ${userAccount?.displayName} on ${formatDateGH(new Date())}`,
      });
      if (decision === 'Approved') {
        await updateDoc(doc(db, 'attendance', req.attendanceId), {
          status: req.requestedStatus,
          notes: `Corrected via request: ${req.reason}`,
          recordedBy: userAccount?.displayName || 'Secretary',
          updatedAt: new Date().toISOString(),
        });
      }
      await logAudit('Attendance', `Correction ${decision}`, `${req.memberName} · ${req.eventTitle} -> ${req.requestedStatus}`, userAccount?.displayName);
      notify(`Request ${decision.toLowerCase()}.`, 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `attendanceRequests/${req.id}`);
    }
  };

  // Summary metrics
  const present = records.filter((r) => r.status === 'PRESENT').length;
  const late = records.filter((r) => r.status === 'LATE').length;
  const absent = records.filter((r) => r.status === 'ABSENT').length;
  const excused = records.filter((r) => r.status === 'EXCUSED').length;
  const pct = records.length > 0 ? Math.round(((present + late) / records.length) * 100) : 0;

  const exportRows = records.map((r) => ({
    Date: formatDateGH(r.eventDate),
    Activity: r.eventTitle,
    Type: r.eventType || 'Rehearsal',
    'Membership ID': r.membershipId,
    Member: r.memberName,
    Voice: r.voiceCategory || '',
    Status: r.status,
    Notes: r.notes || '',
    'Recorded By': r.recordedBy || '',
  }));

  const exportAttendance = (format: 'csv' | 'excel' | 'pdf') => {
    if (records.length === 0) {
      notify('No attendance records available to export.', 'info');
      return;
    }
    if (format === 'excel') {
      exportToExcel('AESDAC_Attendance_Report', 'Attendance', exportRows);
    } else if (format === 'csv') {
      exportToCSV('AESDAC_Attendance_Report', exportRows);
    } else {
      exportToPDF(
        'AESDAC_Attendance_Report',
        isStaff ? 'Choir Attendance Report' : 'Personal Attendance History',
        `${records.length} record(s) · ${pct}% overall rate`,
        ['Date', 'Activity', 'Type', 'ID', 'Member', 'Voice', 'Status', 'Notes'],
        records.map((r) => [
          formatDateGH(r.eventDate),
          r.eventTitle,
          r.eventType || 'Rehearsal',
          r.membershipId,
          r.memberName,
          r.voiceCategory || '—',
          r.status,
          r.notes || '—',
        ])
      );
    }
  };

  const exportRehearsals = (format: 'csv' | 'excel' | 'pdf') => {
    if (rehearsals.length === 0) {
      notify('No rehearsals available to export.', 'info');
      return;
    }
    const rows = rehearsals.map((r) => ({
      Date: formatDateGH(r.date),
      Time: `${r.startTime || ''}${r.endTime ? ` - ${r.endTime}` : ''}`.trim() || '—',
      Title: r.title,
      Venue: r.venue,
      Director: r.director || '',
      'Practice Songs': (r.songs || []).join(', '),
      Instructions: r.instructions || '',
      Status: r.status,
    }));
    if (format === 'excel') {
      exportToExcel('AESDAC_Rehearsal_Schedule', 'Rehearsals', rows);
    } else if (format === 'csv') {
      exportToCSV('AESDAC_Rehearsal_Schedule', rows);
    } else {
      exportToPDF(
        'AESDAC_Rehearsal_Schedule',
        'Choir Rehearsal Schedule',
        `${rehearsals.length} rehearsal(s) listed`,
        ['Date', 'Time', 'Title', 'Venue', 'Director', 'Songs', 'Status'],
        rehearsals.map((r) => [
          formatDateGH(r.date),
          `${r.startTime || ''}${r.endTime ? `–${r.endTime}` : ''}`.trim() || '—',
          r.title,
          r.venue,
          r.director || '—',
          (r.songs || []).join(', ') || '—',
          r.status,
        ])
      );
    }
  };

  const exportRollCall = (format: 'csv' | 'excel' | 'pdf') => {
    const ev = combinedEvents.find((e) => e.key === selectedEventKey);
    if (!ev || members.length === 0) {
      notify('Select a rehearsal/programme with registered members to export.', 'info');
      return;
    }
    const rows = members.map((m) => {
      const entry = draftStatuses[m.id] || { status: 'PRESENT' as AttendanceStatus, notes: '' };
      return {
        Date: formatDateGH(ev.date),
        Activity: ev.title,
        Type: ev.type,
        'Membership ID': m.membershipId,
        Member: m.fullName,
        Voice: m.voiceCategory,
        Status: entry.status,
        Remark: entry.notes || '',
      };
    });
    const safeDate = ev.date || 'roll';
    const fileBase = `AESDAC_Roll_Call_${safeDate}`;
    if (format === 'excel') {
      exportToExcel(fileBase, 'Roll Call', rows);
    } else if (format === 'csv') {
      exportToCSV(fileBase, rows);
    } else {
      const rollPresent = rows.filter((r) => r.Status === 'PRESENT' || r.Status === 'LATE').length;
      const rollPct = rows.length > 0 ? Math.round((rollPresent / rows.length) * 100) : 0;
      exportToPDF(
        fileBase,
        `${ev.type} Attendance Sheet`,
        `${ev.title} · ${formatDateGH(ev.date)} · ${rows.length} member(s) · ${rollPct}% attendance`,
        ['ID', 'Member Name', 'Voice', 'Status', 'Remark'],
        rows.map((r) => [r['Membership ID'], r.Member, r.Voice, r.Status, r.Remark || '—'])
      );
    }
  };

  const exportRequests = (format: 'csv' | 'excel' | 'pdf') => {
    if (requests.length === 0) {
      notify('No correction requests available to export.', 'info');
      return;
    }
    const rows = requests.map((req) => ({
      Date: formatDateGH(req.eventDate),
      Activity: req.eventTitle || '',
      'Membership ID': req.membershipId || '',
      Member: req.memberName || '',
      'Current Status': req.currentStatus || '',
      'Requested Status': req.requestedStatus,
      Reason: req.reason,
      Decision: req.requestStatus,
      Note: req.secretaryNote || '',
    }));
    if (format === 'excel') {
      exportToExcel('AESDAC_Attendance_Requests', 'Requests', rows);
    } else if (format === 'csv') {
      exportToCSV('AESDAC_Attendance_Requests', rows);
    } else {
      exportToPDF(
        'AESDAC_Attendance_Requests',
        'Attendance Correction Requests',
        `${requests.length} request(s)`,
        ['Date', 'Activity', 'Member', 'Current', 'Requested', 'Reason', 'Status'],
        requests.map((req) => [
          formatDateGH(req.eventDate),
          req.eventTitle || '—',
          req.memberName || '—',
          req.currentStatus || '—',
          req.requestedStatus,
          req.reason,
          req.requestStatus,
        ])
      );
    }
  };

  const headerExportLabel =
    tab === 'rehearsals'
      ? 'Export Schedule'
      : tab === 'record'
      ? 'Export Roll Call'
      : tab === 'requests'
      ? 'Export Requests'
      : 'Export Attendance';

  const handleHeaderExport = (format: 'csv' | 'excel' | 'pdf') => {
    if (tab === 'rehearsals') return exportRehearsals(format);
    if (tab === 'record') return exportRollCall(format);
    if (tab === 'requests') return exportRequests(format);
    return exportAttendance(format);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rehearsals & Attendance"
        subtitle={
          isStaff
            ? 'Schedule rehearsals, record roll calls, review correction requests, and export PDF/Excel/CSV reports.'
            : 'View and export your personal attendance history and choir rehearsal schedule.'
        }
        actions={
          <>
            <ExportMenu
              label={headerExportLabel}
              onExcel={() => handleHeaderExport('excel')}
              onCSV={() => handleHeaderExport('csv')}
              onPDF={() => handleHeaderExport('pdf')}
            />
            {isStaff && (
              <PrimaryButton onClick={() => setRehOpen(true)}>
                <Plus className="w-3.5 h-3.5" />
                Schedule Rehearsal
              </PrimaryButton>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatMetric label="Attendance Rate" value={`${pct}%`} tone="navy" />
        <StatMetric label="Present" value={present} tone="green" />
        <StatMetric label="Late" value={late} tone="amber" />
        <StatMetric label="Absent" value={absent} tone="red" />
        <StatMetric label="Excused" value={excused} />
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-gradient-to-r from-[#E6EEFC] to-[#FBF3E0] border border-blue-200/70 rounded-xl shadow-sm">
        {isStaff && (
          <button onClick={() => setTab('record')} className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${tab === 'record' ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm' : 'text-slate-700 hover:bg-white/70'}`}>
            Mark Attendance
          </button>
        )}
        <button onClick={() => setTab('my')} className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${tab === 'my' ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm' : 'text-slate-700 hover:bg-white/70'}`}>
          {isStaff ? 'All Records' : 'My Attendance'}
        </button>
        <button onClick={() => setTab('rehearsals')} className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${tab === 'rehearsals' ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm' : 'text-slate-700 hover:bg-white/70'}`}>
          Rehearsal Schedule
        </button>
        <button onClick={() => setTab('requests')} className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${tab === 'requests' ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm' : 'text-slate-700 hover:bg-white/70'}`}>
          Correction Requests ({requests.filter((r) => r.requestStatus === 'Pending').length})
        </button>
      </div>

      {loading ? (
        <div className="h-56 bg-slate-200 rounded-xl animate-pulse" />
      ) : tab === 'record' && isStaff ? (
        <div className="bg-gradient-to-br from-[#F4F8FF] via-white to-[#FBF8EE] border border-blue-200/80 rounded-2xl p-5 space-y-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex-1 max-w-md">
              <label className={labelClass}>Select Rehearsal / Programme</label>
              <select value={selectedEventKey} onChange={(e) => setSelectedEventKey(e.target.value)} className={inputClass}>
                {combinedEvents.map((ev) => (
                  <option key={ev.key} value={ev.key}>
                    {formatDateGH(ev.date)} — {ev.title} ({ev.type})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <ExportMenu
                label="Export Roll Call"
                onExcel={() => exportRollCall('excel')}
                onCSV={() => exportRollCall('csv')}
                onPDF={() => exportRollCall('pdf')}
              />
              <PrimaryButton onClick={saveRollCall} disabled={savingRoll || members.length === 0}>
                <Save className="w-3.5 h-3.5" />
                {savingRoll ? 'Saving Roll Call...' : 'Save Attendance'}
              </PrimaryButton>
            </div>
          </div>

          {members.length === 0 ? (
            <EmptyState title="No Members Registered" description="Register members in the Membership module before marking attendance." />
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 text-left text-xs text-slate-600 border-b border-slate-200">
                    <th className="px-4 py-2.5 font-medium">Member</th>
                    <th className="px-4 py-2.5 font-medium">Voice</th>
                    <th className="px-4 py-2.5 font-medium">Attendance Status</th>
                    <th className="px-4 py-2.5 font-medium">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((m) => {
                    const entry = draftStatuses[m.id] || { status: 'PRESENT' as AttendanceStatus, notes: '' };
                    return (
                      <tr key={m.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-slate-900">{m.fullName}</div>
                          <div className="text-[11px] font-mono text-slate-500">{m.membershipId}</div>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">{m.voiceCategory}</td>
                        <td className="px-4 py-2.5">
                          <div className="inline-flex flex-wrap gap-1">
                            {STATUS_OPTIONS.map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setDraftStatuses((prev) => ({ ...prev, [m.id]: { ...entry, status: st } }))}
                                className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                                  entry.status === st
                                    ? st === 'PRESENT'
                                      ? 'bg-emerald-700 border-emerald-700 text-white'
                                      : st === 'LATE'
                                      ? 'bg-amber-600 border-amber-600 text-white'
                                      : st === 'ABSENT'
                                      ? 'bg-red-700 border-red-700 text-white'
                                      : 'bg-[#122B56] border-[#122B56] text-white'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            value={entry.notes}
                            onChange={(e) => setDraftStatuses((prev) => ({ ...prev, [m.id]: { ...entry, notes: e.target.value } }))}
                            placeholder="Optional note"
                            className="w-full px-2.5 py-1 text-xs border border-slate-200 rounded"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : tab === 'my' ? (
        records.length === 0 ? (
          <EmptyState title="No Attendance Records Yet" description="Attendance recorded by the Choir Secretary will appear here automatically." />
        ) : (
          <div className="bg-white border border-blue-200/80 rounded-xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-blue-200/70 text-left text-xs">
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold">Activity</th>
                    {isStaff && <th className="px-4 py-3 font-semibold">Member</th>}
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Notes</th>
                    {!isStaff && <th className="px-4 py-3 font-semibold text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">{formatDateGH(r.eventDate)}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{r.eventTitle}</div>
                        <div className="text-[11px] text-slate-500">{r.eventType || 'Rehearsal'}</div>
                      </td>
                      {isStaff && (
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {r.memberName} <span className="font-mono text-slate-400">({r.membershipId})</span>
                        </td>
                      )}
                      <td className="px-4 py-3"><TextStatus status={r.status} /></td>
                      <td className="px-4 py-3 text-xs text-slate-500">{r.notes || '—'}</td>
                      {!isStaff && (
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => { setReqTarget(r); setReqStatus('PRESENT'); }}
                            className="inline-flex items-center gap-1 text-xs text-[#122B56] hover:underline cursor-pointer"
                          >
                            <MessageSquareWarning className="w-3.5 h-3.5" />
                            Request Review
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : tab === 'rehearsals' ? (
        rehearsals.length === 0 ? (
          <EmptyState title="No Rehearsals Scheduled" description="Schedule weekly sectionals and combined dress rehearsals." />
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs font-medium text-slate-600">{rehearsals.length} scheduled rehearsal(s)</div>
              <ExportMenu
                label="Export Schedule"
                onExcel={() => exportRehearsals('excel')}
                onCSV={() => exportRehearsals('csv')}
                onPDF={() => exportRehearsals('pdf')}
              />
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              {rehearsals.map((r, idx) => {
                const themes = [
                  { surface: 'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80', bar: 'from-[#1D4ED8] to-[#3B82F6]', accent: 'text-blue-700' },
                  { surface: 'from-[#ECFDF5] via-[#F5FDF9] to-white border-emerald-200/80', bar: 'from-[#059669] to-[#10B981]', accent: 'text-emerald-700' },
                  { surface: 'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80', bar: 'from-[#B4842E] to-[#F59E0B]', accent: 'text-amber-700' },
                  { surface: 'from-[#F5F3FF] via-[#FAF9FF] to-white border-violet-200/80', bar: 'from-[#6D28D9] to-[#8B5CF6]', accent: 'text-violet-700' },
                ];
                const t = themes[idx % themes.length];
                return (
                  <div key={r.id} className={`bg-gradient-to-br ${t.surface} border rounded-xl overflow-hidden shadow-sm`}>
                    <div className={`h-1.5 bg-gradient-to-r ${t.bar}`} />
                    <div className="p-5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className={`font-mono font-semibold ${t.accent}`}>{formatDateGH(r.date)} · {r.startTime}–{r.endTime}</span>
                        <TextStatus status={r.status} />
                      </div>
                      <h3 className="text-lg font-serif font-semibold text-slate-900">{r.title}</h3>
                      <div className="text-xs text-slate-700">Venue: <span className="font-medium">{r.venue}</span>{r.director ? ` · Director: ${r.director}` : ''}</div>
                      {(r.songs || []).length > 0 && <div className={`text-xs ${t.accent} font-medium`}>Practice songs: {(r.songs || []).join(', ')}</div>}
                      {r.instructions && <p className="text-xs text-slate-600 pt-1">{r.instructions}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )
      ) : (
        requests.length === 0 ? (
          <EmptyState title="No Correction Requests" description="Members can request attendance clarifications from their personal attendance list." />
        ) : (
          <div className="space-y-3">
            {requests.map((req, idx) => {
              const reqThemes = [
                'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80',
                'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80',
                'from-[#F5F3FF] via-[#FAF9FF] to-white border-violet-200/80',
              ];
              return (
                <div key={req.id} className={`bg-gradient-to-r ${reqThemes[idx % reqThemes.length]} border rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm`}>
                  <div className="space-y-1">
                    <div className="text-xs text-slate-600">
                      <span className="font-semibold text-[#12326B]">{req.memberName}</span> ({req.membershipId}) · {formatDateGH(req.eventDate)} · <TextStatus status={req.requestStatus} />
                    </div>
                    <div className="text-sm font-semibold text-slate-900">
                      {req.eventTitle}: <span className="text-slate-600">{req.currentStatus}</span> → <span className="text-blue-700">{req.requestedStatus}</span>
                    </div>
                    <p className="text-xs text-slate-600">{req.reason}</p>
                  </div>
                  {isStaff && req.requestStatus === 'Pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <PrimaryButton onClick={() => handleResolveRequest(req, 'Approved')}>
                        <Check className="w-3.5 h-3.5" /> Approve
                      </PrimaryButton>
                      <SecondaryButton onClick={() => handleResolveRequest(req, 'Declined')}>
                        <X className="w-3.5 h-3.5" /> Decline
                      </SecondaryButton>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Schedule Rehearsal Modal */}
      <Modal open={rehOpen} onClose={() => setRehOpen(false)} title="Schedule Choir Rehearsal">
        <form onSubmit={handleSaveRehearsal} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Rehearsal Title *</label>
              <input required value={rehForm.title} onChange={(e) => setRehForm({ ...rehForm, title: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Date *</label>
              <input type="date" required value={rehForm.date} onChange={(e) => setRehForm({ ...rehForm, date: e.target.value })} className={inputClass} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className={labelClass}>Start</label><input type="time" value={rehForm.startTime} onChange={(e) => setRehForm({ ...rehForm, startTime: e.target.value })} className={inputClass} /></div>
              <div><label className={labelClass}>End</label><input type="time" value={rehForm.endTime} onChange={(e) => setRehForm({ ...rehForm, endTime: e.target.value })} className={inputClass} /></div>
            </div>
            <div><label className={labelClass}>Venue *</label><input required value={rehForm.venue} onChange={(e) => setRehForm({ ...rehForm, venue: e.target.value })} className={inputClass} /></div>
            <div><label className={labelClass}>Music Director</label><input value={rehForm.director} onChange={(e) => setRehForm({ ...rehForm, director: e.target.value })} className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Songs for Practice (comma-separated)</label><input value={rehSongsText} onChange={(e) => setRehSongsText(e.target.value)} className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Rehearsal Instructions</label><textarea rows={3} value={rehForm.instructions} onChange={(e) => setRehForm({ ...rehForm, instructions: e.target.value })} className={inputClass} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setRehOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Schedule Rehearsal</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Member Correction Request Modal */}
      <Modal open={Boolean(reqTarget)} onClose={() => setReqTarget(null)} title="Request Attendance Correction" maxWidth="max-w-md">
        {reqTarget && (
          <form onSubmit={submitCorrection} className="space-y-4">
            <div className="text-xs text-blue-900 bg-gradient-to-r from-[#EFF6FF] to-[#FFFBEB] border border-blue-200/80 rounded-xl p-3.5">
              <strong className="text-[#12326B]">{reqTarget.eventTitle}</strong> ({formatDateGH(reqTarget.eventDate)}) · Current status: <strong className="text-amber-800">{reqTarget.status}</strong>
            </div>
            <div>
              <label className={labelClass}>Requested Status</label>
              <select value={reqStatus} onChange={(e) => setReqStatus(e.target.value as AttendanceStatus)} className={inputClass}>
                {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass}>Explanation / Reason *</label>
              <textarea required rows={3} value={reqReason} onChange={(e) => setReqReason(e.target.value)} placeholder="Explain clearly for the Choir Secretary to review..." className={inputClass} />
            </div>
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setReqTarget(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit">Submit Request</PrimaryButton>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
