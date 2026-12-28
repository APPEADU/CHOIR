import React, { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { Plus, Download, Trash2, ShieldAlert } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ANNOUNCEMENT_CATEGORIES, MEETING_CATEGORIES, ROLE_GROUPS, WELFARE_CATEGORIES } from '../../lib/constants';
import { Announcement, DisciplinaryCase, Meeting, WelfareRecord } from '../../types';
import { canAccess, formatDateGH, formatGHS, logAudit, safeDocId, todayISO } from '../../lib/utils';
import { exportToPDF } from '../../lib/exports';
import {
  EmptyState,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  TextStatus,
  inputClass,
  labelClass,
} from '../UI';
import { MemberSelect } from '../MemberSelect';

/* ---------------- ANNOUNCEMENTS ---------------- */
export function AnnouncementsView() {
  const { userAccount, notify } = useApp();
  const canPost = canAccess(userAccount?.role, [...ROLE_GROUPS.executive, ...ROLE_GROUPS.attendanceStaff, ...ROLE_GROUPS.welfareStaff]);
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ title: '', category: ANNOUNCEMENT_CATEGORIES[0], body: '', audience: 'All Choir', isPinned: false });

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'announcements'), limit(100)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) })).sort((a, b) => b.date.localeCompare(a.date)));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'announcements');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'announcements', safeDocId('ann')), {
        ...form,
        authorName: userAccount?.displayName || 'Executive',
        date: todayISO(),
        createdAt: new Date().toISOString(),
      });
      await logAudit('Announcements', 'Published Notice', form.title, userAccount?.displayName);
      setModalOpen(false);
      setForm({ title: '', category: ANNOUNCEMENT_CATEGORIES[0], body: '', audience: 'All Choir', isPinned: false });
      notify('Announcement published.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'announcements');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'announcements', id));
      notify('Announcement deleted.', 'info');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements & Notices"
        subtitle="Publish reminders, programme notices, financial updates, and emergency alerts to targeted choir audiences."
        actions={canPost && <PrimaryButton onClick={() => setModalOpen(true)}><Plus className="w-3.5 h-3.5" /> Publish Announcement</PrimaryButton>}
      />
      {loading ? <div className="h-48 bg-slate-200 rounded-xl animate-pulse" /> : items.length === 0 ? (
        <EmptyState title="No Announcements Yet" description="Published choir notices will appear here and on member dashboards." />
      ) : (
        <div className="space-y-4">
          {items.map((a, idx) => {
            const themes = [
              { surface: 'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80', bar: 'from-[#1D4ED8] to-[#3B82F6]', accent: 'text-blue-700' },
              { surface: 'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80', bar: 'from-[#B4842E] to-[#F59E0B]', accent: 'text-amber-700' },
              { surface: 'from-[#ECFDF5] via-[#F5FDF9] to-white border-emerald-200/80', bar: 'from-[#059669] to-[#10B981]', accent: 'text-emerald-700' },
              { surface: 'from-[#F5F3FF] via-[#FAF9FF] to-white border-violet-200/80', bar: 'from-[#6D28D9] to-[#8B5CF6]', accent: 'text-violet-700' },
            ];
            const t = themes[idx % themes.length];
            return (
              <article key={a.id} className={`bg-gradient-to-br ${t.surface} border rounded-xl overflow-hidden shadow-sm`}>
                <div className={`h-1.5 bg-gradient-to-r ${t.bar}`} />
                <div className="p-5 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-600">
                      <span className={`font-semibold ${t.accent}`}>{a.category}</span> · Audience: <span className="font-medium text-slate-800">{a.audience}</span> · {formatDateGH(a.date)}
                      {a.isPinned ? <span className="font-semibold text-amber-700"> · Pinned</span> : ''}
                    </div>
                    <h3 className="text-xl font-serif font-semibold text-slate-900 mt-1">{a.title}</h3>
                    <p className="text-sm text-slate-700 leading-relaxed mt-2 whitespace-pre-wrap">{a.body}</p>
                    <div className={`text-xs font-medium ${t.accent} mt-3`}>Posted by {a.authorName}</div>
                  </div>
                  {canAccess(userAccount?.role, ROLE_GROUPS.executive) && (
                    <button onClick={() => handleDelete(a.id)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Publish Announcement">
        <form onSubmit={handleSave} className="space-y-4">
          <div><label className={labelClass}>Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputClass} /></div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div><label className={labelClass}>Category</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputClass}>{ANNOUNCEMENT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className={labelClass}>Target Audience</label><select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} className={inputClass}>{['Public', 'All Choir', 'Soprano', 'Alto', 'Tenor', 'Bass', 'Executives'].map((au) => <option key={au}>{au}</option>)}</select></div>
          </div>
          <div><label className={labelClass}>Message *</label><textarea required rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className={inputClass} /></div>
          <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={form.isPinned} onChange={(e) => setForm({ ...form, isPinned: e.target.checked })} /> Pin announcement to top</label>
          <div className="flex justify-end gap-2"><SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton><PrimaryButton type="submit">Publish</PrimaryButton></div>
        </form>
      </Modal>
    </div>
  );
}

/* ---------------- MEETINGS & MINUTES ---------------- */
export function MeetingsView() {
  const { userAccount, notify } = useApp();
  const canManage = canAccess(userAccount?.role, ROLE_GROUPS.memberManagers);
  const isExec = canAccess(userAccount?.role, [...ROLE_GROUPS.executive, ...ROLE_GROUPS.disciplinaryStaff]);
  const [items, setItems] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Omit<Meeting, 'id'>>({ title: '', category: MEETING_CATEGORIES[0], date: todayISO(), time: '16:00', venue: 'Church Conference Room', agenda: '', minutes: '', resolutions: '', actionItems: '', confidential: false, status: 'Scheduled' });

  const load = async () => {
    setLoading(true);
    try {
      const q = isExec
        ? query(collection(db, 'meetings'), limit(100))
        : query(collection(db, 'meetings'), where('confidential', '==', false), limit(100));
      const snap = await getDocs(q);
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Meeting, 'id'>) })).sort((a, b) => b.date.localeCompare(a.date)));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'meetings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [isExec]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'meetings', safeDocId('mtg')), form);
      await logAudit('Meetings', 'Saved Meeting', form.title, userAccount?.displayName);
      setModalOpen(false);
      notify('Meeting record saved.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'meetings');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Meetings & Minutes"
        subtitle="Schedule executive, general, and committee meetings, record minutes, resolutions, and export PDFs."
        actions={canManage && <PrimaryButton onClick={() => setModalOpen(true)}><Plus className="w-3.5 h-3.5" /> Record Meeting</PrimaryButton>}
      />
      {loading ? <div className="h-48 bg-slate-200 rounded-xl animate-pulse" /> : items.length === 0 ? (
        <EmptyState title="No Meetings Recorded" description="The Choir Secretary can schedule meetings and publish approved minutes here." />
      ) : (
        <div className="space-y-4">
          {items.map((m, idx) => {
            const themes = [
              { surface: 'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80', bar: 'from-[#1D4ED8] to-[#3B82F6]', accent: 'text-blue-700' },
              { surface: 'from-[#F0FDFA] via-[#F7FEFC] to-white border-teal-200/80', bar: 'from-[#0F766E] to-[#14B8A6]', accent: 'text-teal-700' },
              { surface: 'from-[#F5F3FF] via-[#FAF9FF] to-white border-violet-200/80', bar: 'from-[#6D28D9] to-[#8B5CF6]', accent: 'text-violet-700' },
            ];
            const t = themes[idx % themes.length];
            return (
              <div key={m.id} className={`bg-gradient-to-br ${t.surface} border rounded-xl overflow-hidden shadow-sm`}>
                <div className={`h-1.5 bg-gradient-to-r ${t.bar}`} />
                <div className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-600">
                        <span className={`font-semibold ${t.accent}`}>{m.category}</span> · <span className="font-mono font-medium">{formatDateGH(m.date)}</span> {m.time} · <TextStatus status={m.status} />
                        {m.confidential ? <span className="font-semibold text-rose-700"> · Confidential</span> : ''}
                      </div>
                      <h3 className="text-xl font-serif font-semibold text-slate-900 mt-0.5">{m.title}</h3>
                      <div className="text-xs text-slate-600">Venue: <span className="font-medium text-slate-800">{m.venue}</span></div>
                    </div>
                    <SecondaryButton onClick={() => exportToPDF(`Minutes_${m.date}`, m.title, `${m.category} · ${formatDateGH(m.date)}`, ['Section', 'Details'], [['Agenda', m.agenda || '—'], ['Minutes', m.minutes || '—'], ['Resolutions', m.resolutions || '—'], ['Action Items', m.actionItems || '—']])}>
                      <Download className="w-3.5 h-3.5" /> Export PDF
                    </SecondaryButton>
                  </div>
                  {m.agenda && <div className="text-xs text-slate-700 pt-2 border-t border-slate-200/70"><strong className={t.accent}>Agenda:</strong> <span className="whitespace-pre-wrap">{m.agenda}</span></div>}
                  {m.actionItems && <div className="text-xs text-slate-700"><strong className="text-emerald-700">Action Items:</strong> {m.actionItems}</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Meeting / Record Minutes">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2"><label className={labelClass}>Meeting Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputClass} /></div>
            <div><label className={labelClass}>Category</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputClass}>{MEETING_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className={labelClass}>Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Meeting['status'] })} className={inputClass}><option>Scheduled</option><option>Completed</option><option>Cancelled</option></select></div>
            <div><label className={labelClass}>Date *</label><input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputClass} /></div>
            <div><label className={labelClass}>Time</label><input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Venue</label><input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Agenda</label><textarea rows={2} value={form.agenda} onChange={(e) => setForm({ ...form, agenda: e.target.value })} className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Minutes</label><textarea rows={3} value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Resolutions & Action Items</label><textarea rows={2} value={form.actionItems} onChange={(e) => setForm({ ...form, actionItems: e.target.value })} className={inputClass} /></div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={Boolean(form.confidential)} onChange={(e) => setForm({ ...form, confidential: e.target.checked })} /> Restrict to executives and authorized committees</label>
          <div className="flex justify-end gap-2"><SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton><PrimaryButton type="submit">Save Meeting</PrimaryButton></div>
        </form>
      </Modal>
    </div>
  );
}

/* ---------------- WELFARE CARE ---------------- */
export function WelfareView() {
  const { userAccount, notify } = useApp();
  const [items, setItems] = useState<WelfareRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Omit<WelfareRecord, 'id'>>({ memberName: '', membershipId: '', category: WELFARE_CATEGORIES[0], date: todayISO(), description: '', amountSupport: 0, status: 'Planned' });

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'welfare'), limit(150)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WelfareRecord, 'id'>) })).sort((a, b) => b.date.localeCompare(a.date)));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'welfare');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'welfare', safeDocId('wel')), { ...form, amountSupport: Number(form.amountSupport || 0) });
      await logAudit('Welfare', 'Added Welfare Record', `${form.category}: ${form.memberName}`, userAccount?.displayName);
      setModalOpen(false);
      notify('Welfare record saved.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'welfare');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Welfare & Pastoral Care"
        subtitle="Coordinate member birthdays, visitations, bereavement support, illness assistance, and celebrations."
        actions={<PrimaryButton onClick={() => setModalOpen(true)}><Plus className="w-3.5 h-3.5" /> Add Care Record</PrimaryButton>}
      />
      {loading ? <div className="h-48 bg-slate-200 rounded-xl animate-pulse" /> : items.length === 0 ? (
        <EmptyState title="No Welfare Records" description="Authorized chaplaincy and welfare officers can manage member support records here." />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {items.map((w, idx) => {
            const themes = [
              { surface: 'from-[#ECFDF5] via-[#F5FDF9] to-white border-emerald-200/80', bar: 'from-[#059669] to-[#10B981]', accent: 'text-emerald-700' },
              { surface: 'from-[#FFF1F2] via-[#FFF8F9] to-white border-rose-200/80', bar: 'from-[#BE123C] to-[#FB7185]', accent: 'text-rose-700' },
              { surface: 'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80', bar: 'from-[#B4842E] to-[#F59E0B]', accent: 'text-amber-700' },
              { surface: 'from-[#F0FDFA] via-[#F7FEFC] to-white border-teal-200/80', bar: 'from-[#0F766E] to-[#14B8A6]', accent: 'text-teal-700' },
            ];
            const t = themes[idx % themes.length];
            return (
              <div key={w.id} className={`bg-gradient-to-br ${t.surface} border rounded-xl overflow-hidden shadow-sm`}>
                <div className={`h-1.5 bg-gradient-to-r ${t.bar}`} />
                <div className="p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-semibold ${t.accent}`}>{w.category} · <span className="font-mono">{formatDateGH(w.date)}</span></span>
                    <TextStatus status={w.status} />
                  </div>
                  <h3 className="text-lg font-serif font-semibold text-slate-900">{w.memberName}</h3>
                  {w.description && <p className="text-xs text-slate-700">{w.description}</p>}
                  {Number(w.amountSupport) > 0 && <div className="text-xs font-mono font-semibold text-[#12326B] pt-1">Support allocated: {formatGHS(w.amountSupport)}</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Welfare Care Activity" maxWidth="max-w-md">
        <form onSubmit={handleSave} className="space-y-4">
          <MemberSelect
            label="Member Name"
            idLabel="Membership ID"
            nameValue={form.memberName}
            idValue={form.membershipId || ''}
            onSelect={(m) =>
              setForm((prev) => ({
                ...prev,
                memberName: m.fullName,
                membershipId: m.membershipId,
              }))
            }
          />
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelClass}>Category</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputClass}>{WELFARE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className={labelClass}>Date *</label><input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputClass} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelClass}>Support (GHS)</label><input type="number" min="0" value={form.amountSupport} onChange={(e) => setForm({ ...form, amountSupport: Number(e.target.value) })} className={`${inputClass} font-mono`} /></div>
            <div><label className={labelClass}>Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as WelfareRecord['status'] })} className={inputClass}><option>Planned</option><option>Active</option><option>Completed</option></select></div>
          </div>
          <div><label className={labelClass}>Details</label><textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputClass} /></div>
          <div className="flex justify-end gap-2"><SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton><PrimaryButton type="submit">Save Record</PrimaryButton></div>
        </form>
      </Modal>
    </div>
  );
}

/* ---------------- DISCIPLINARY COMMITTEE (STRICTLY CONFIDENTIAL) ---------------- */
export function DisciplinaryView() {
  const { userAccount, notify } = useApp();
  const [cases, setCases] = useState<DisciplinaryCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Omit<DisciplinaryCase, 'id'>>({
    caseNumber: `DISC-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 900 + 100))}`,
    subjectName: '',
    membershipId: '',
    category: 'Conduct Review',
    incidentDate: todayISO(),
    description: '',
    panel: '',
    hearingDate: '',
    findings: '',
    outcome: 'Counselling',
    status: 'Open',
  });

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'disciplinaryCases'), limit(100)));
      setCases(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DisciplinaryCase, 'id'>) })).sort((a, b) => b.incidentDate.localeCompare(a.incidentDate)));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'disciplinaryCases');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'disciplinaryCases', safeDocId('disc')), { ...form, createdAt: new Date().toISOString() });
      await logAudit('Disciplinary', 'Opened Confidential Case', form.caseNumber, userAccount?.displayName);
      setModalOpen(false);
      notify('Confidential disciplinary record saved.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'disciplinaryCases');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Disciplinary Committee Records"
        subtitle="Confidential case management restricted strictly to authorized committee members and church leadership."
        actions={<PrimaryButton onClick={() => setModalOpen(true)}><Plus className="w-3.5 h-3.5" /> Register Case</PrimaryButton>}
      />
      <div className="px-4 py-3 rounded-lg bg-slate-900 text-slate-200 text-xs flex items-center gap-2.5">
        <ShieldAlert className="w-4 h-4 text-[#EBDCB8] shrink-0" />
        <span>This module is strictly confidential. Ordinary choir members cannot view or query disciplinary records.</span>
      </div>
      {loading ? <div className="h-48 bg-slate-200 rounded-xl animate-pulse" /> : cases.length === 0 ? (
        <EmptyState title="No Active Cases" description="There are currently no confidential disciplinary cases recorded." />
      ) : (
        <div className="space-y-4">
          {cases.map((c) => (
            <div key={c.id} className="bg-gradient-to-br from-[#FFF1F2] via-[#FFF9FA] to-white border border-rose-200/80 rounded-xl overflow-hidden shadow-sm">
              <div className="h-1.5 bg-gradient-to-r from-[#BE123C] to-[#F43F5E]" />
              <div className="p-5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-rose-700">{c.caseNumber} · {formatDateGH(c.incidentDate)}</span>
                  <TextStatus status={c.status} />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">{c.subjectName} <span className="text-xs font-mono font-normal text-slate-500">({c.membershipId || '—'})</span></h3>
                <p className="text-xs text-slate-700 leading-relaxed">{c.description}</p>
                <div className="text-xs text-slate-600 pt-2 border-t border-rose-200/60">
                  Panel: <span className="font-medium text-slate-800">{c.panel || 'Pending'}</span> · Outcome: <span className="font-medium text-amber-800">{c.outcome || 'Pending'}</span>
                  {c.hearingDate ? ` · Hearing: ${formatDateGH(c.hearingDate)}` : ''}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register Confidential Case">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div><label className={labelClass}>Case Number</label><input required value={form.caseNumber} onChange={(e) => setForm({ ...form, caseNumber: e.target.value })} className={`${inputClass} font-mono`} /></div>
            <div><label className={labelClass}>Incident Date *</label><input type="date" required value={form.incidentDate} onChange={(e) => setForm({ ...form, incidentDate: e.target.value })} className={inputClass} /></div>
            <MemberSelect
              label="Subject Member Name"
              idLabel="Membership ID"
              nameValue={form.subjectName}
              idValue={form.membershipId || ''}
              allowCustom
              onSelect={(m) =>
                setForm((prev) => ({
                  ...prev,
                  subjectName: m.fullName,
                  membershipId: m.membershipId,
                }))
              }
            />
            <div><label className={labelClass}>Outcome / Recommendation</label><select value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })} className={inputClass}>{['Verbal Warning', 'Written Warning', 'Counselling', 'Reprimand', 'Temporary Suspension', 'Referred to Church Leadership'].map((o) => <option key={o}>{o}</option>)}</select></div>
            <div><label className={labelClass}>Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as DisciplinaryCase['status'] })} className={inputClass}>{['Open', 'Under Investigation', 'Hearing Scheduled', 'Resolved', 'Appealed', 'Closed'].map((s) => <option key={s}>{s}</option>)}</select></div>
            <div><label className={labelClass}>Investigation Panel</label><input value={form.panel} onChange={(e) => setForm({ ...form, panel: e.target.value })} className={inputClass} /></div>
            <div><label className={labelClass}>Hearing Date</label><input type="date" value={form.hearingDate} onChange={(e) => setForm({ ...form, hearingDate: e.target.value })} className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Incident Description *</label><textarea required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputClass} /></div>
          </div>
          <div className="flex justify-end gap-2"><SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton><PrimaryButton type="submit">Save Confidential Record</PrimaryButton></div>
        </form>
      </Modal>
    </div>
  );
}
