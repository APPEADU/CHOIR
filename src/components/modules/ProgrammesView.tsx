import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Plus, Calendar as CalendarIcon, List, Check, Edit2, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { PROGRAMME_CATEGORIES, ROLE_GROUPS } from '../../lib/constants';
import { Programme } from '../../types';
import { canAccess, formatDateGH, formatGHS, logAudit, safeDocId, todayISO } from '../../lib/utils';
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

const BLANK: Omit<Programme, 'id'> = {
  title: '',
  category: PROGRAMME_CATEGORIES[0],
  date: todayISO(),
  startTime: '09:30',
  endTime: '12:00',
  venue: 'Main Sanctuary, Ashongman Estate SDA',
  description: '',
  dressCode: 'Royal Navy & Gold Robes',
  organisingCommittee: 'Music & Worship Committee',
  budget: 0,
  status: 'Upcoming',
  assignedSongs: [],
  confirmedMemberIds: [],
  isPublic: true,
};

export function ProgrammesView() {
  const { userAccount, linkedMember, notify } = useApp();
  const canManage = canAccess(userAccount?.role, ROLE_GROUPS.memberManagers);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Programme, 'id'>>(BLANK);
  const [songsText, setSongsText] = useState('');
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'programmes'), limit(150)));
      setProgrammes(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Programme, 'id'>) }))
          .sort((a, b) => a.date.localeCompare(b.date))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'programmes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = editingId || safeDocId('prog');
      const assignedSongs = songsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 30);
      const payload = { ...form, budget: Number(form.budget || 0), assignedSongs };
      await setDoc(doc(db, 'programmes', id), payload, { merge: true });
      await logAudit('Programmes', editingId ? 'Updated Programme' : 'Scheduled Programme', `${form.title} (${formatDateGH(form.date)})`, userAccount?.displayName);
      setModalOpen(false);
      notify('Programme saved to calendar.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'programmes');
    }
  };

  const toggleConfirm = async (p: Programme) => {
    const myKey = linkedMember?.membershipId || userAccount?.uid || '';
    if (!myKey) return;
    const current = p.confirmedMemberIds || [];
    const next = current.includes(myKey)
      ? current.filter((id) => id !== myKey)
      : [...current, myKey];
    try {
      await updateDoc(doc(db, 'programmes', p.id), { confirmedMemberIds: next });
      notify(current.includes(myKey) ? 'Participation confirmation withdrawn.' : 'Thank you! Participation confirmed.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `programmes/${p.id}`);
    }
  };

  const handleDelete = async (p: Programme) => {
    try {
      await deleteDoc(doc(db, 'programmes', p.id));
      notify('Programme removed.', 'info');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `programmes/${p.id}`);
    }
  };

  // Interactive month calendar math
  const firstDay = new Date(monthCursor.year, monthCursor.month, 1).getDay();
  const daysInMonth = new Date(monthCursor.year, monthCursor.month + 1, 0).getDate();
  const monthLabel = new Date(monthCursor.year, monthCursor.month, 1).toLocaleString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

  const shiftMonth = (delta: number) => {
    setMonthCursor((c) => {
      const next = new Date(c.year, c.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const myKey = linkedMember?.membershipId || userAccount?.uid || '';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Programmes & Event Calendar"
        subtitle="Manage Sabbath ministrations, concerts, anniversaries, outreach events, assigned songs, and member confirmations."
        actions={
          <>
            <div className="inline-flex items-center gap-1 p-1 bg-white/15 border border-white/25 rounded-xl backdrop-blur-sm">
              <button onClick={() => setViewMode('list')} className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${viewMode === 'list' ? 'bg-white text-[#12326B] shadow-sm' : 'text-blue-50 hover:bg-white/15'}`}>
                <List className="w-3.5 h-3.5" /> List
              </button>
              <button onClick={() => setViewMode('calendar')} className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${viewMode === 'calendar' ? 'bg-white text-[#12326B] shadow-sm' : 'text-blue-50 hover:bg-white/15'}`}>
                <CalendarIcon className="w-3.5 h-3.5" /> Calendar
              </button>
            </div>
            {canManage && (
              <PrimaryButton onClick={() => { setEditingId(null); setForm(BLANK); setSongsText(''); setModalOpen(true); }}>
                <Plus className="w-3.5 h-3.5" />
                Schedule Programme
              </PrimaryButton>
            )}
          </>
        }
      />

      {loading ? (
        <div className="h-64 bg-slate-200 rounded-xl animate-pulse" />
      ) : viewMode === 'calendar' ? (
        <div className="bg-gradient-to-br from-[#F4F8FF] via-white to-[#FBF8EE] border border-blue-200/80 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <SecondaryButton onClick={() => shiftMonth(-1)}>Previous</SecondaryButton>
            <h3 className="text-xl font-serif font-semibold text-[#12326B]">{monthLabel}</h3>
            <SecondaryButton onClick={() => shiftMonth(1)}>Next</SecondaryButton>
          </div>
          <div className="grid grid-cols-7 gap-px bg-blue-200/70 border border-blue-200/80 rounded-xl overflow-hidden">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="bg-gradient-to-b from-[#E6EEFC] to-[#F3F7FE] px-2 py-2 text-[11px] font-semibold text-[#12326B] text-center">
                {d}
              </div>
            ))}
            {Array.from({ length: firstDay }).map((_, i) => (
              <div key={`e-${i}`} className="bg-white min-h-[84px]" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${monthCursor.year}-${String(monthCursor.month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const dayProgs = programmes.filter((p) => p.date === iso);
              return (
                <div key={iso} className="bg-white p-2 min-h-[84px] flex flex-col gap-1">
                  <div className="text-xs font-mono text-slate-500">{day}</div>
                  {dayProgs.map((p) => (
                    <div key={p.id} className="px-1.5 py-1 rounded bg-[#E8EEF7] text-[#122B56] text-[10px] font-medium truncate" title={p.title}>
                      {p.title}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : programmes.length === 0 ? (
        <EmptyState
          title="No Programmes Scheduled"
          description="Create your next Sabbath ministration, concert, or outreach event."
          action={canManage ? <PrimaryButton onClick={() => setModalOpen(true)}>Schedule Programme</PrimaryButton> : undefined}
        />
      ) : (
        <div className="space-y-4">
          {programmes.map((p, idx) => {
            const confirmed = (p.confirmedMemberIds || []).includes(myKey);
            const progThemes = [
              { surface: 'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80', bar: 'from-[#1D4ED8] to-[#3B82F6]', accent: 'text-blue-700' },
              { surface: 'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80', bar: 'from-[#B4842E] to-[#F59E0B]', accent: 'text-amber-700' },
              { surface: 'from-[#ECFDF5] via-[#F5FDF9] to-white border-emerald-200/80', bar: 'from-[#059669] to-[#10B981]', accent: 'text-emerald-700' },
              { surface: 'from-[#F5F3FF] via-[#FAF9FF] to-white border-violet-200/80', bar: 'from-[#6D28D9] to-[#8B5CF6]', accent: 'text-violet-700' },
            ];
            const t = progThemes[idx % progThemes.length];
            return (
              <div key={p.id} className={`bg-gradient-to-br ${t.surface} border rounded-xl overflow-hidden shadow-sm`}>
                <div className={`h-1.5 bg-gradient-to-r ${t.bar}`} />
                <div className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5 flex-1">
                    <div className="text-xs text-slate-600">
                      <span className={`font-semibold ${t.accent}`}>{p.category}</span> · <span className="font-mono font-medium">{formatDateGH(p.date)}</span>
                      {p.startTime ? ` · ${p.startTime}–${p.endTime || ''}` : ''} · <TextStatus status={p.status} />
                    </div>
                    <h3 className="text-xl font-serif font-semibold text-slate-900">{p.title}</h3>
                    {p.description && <p className="text-sm text-slate-600 max-w-3xl">{p.description}</p>}
                    <div className="text-xs text-slate-600 pt-1">
                      Venue: <span className="font-medium text-slate-800">{p.venue}</span>
                      {p.dressCode ? ` · Attire: ${p.dressCode}` : ''}
                      {p.organisingCommittee ? ` · Committee: ${p.organisingCommittee}` : ''}
                      {canManage && p.budget ? ` · Budget: ${formatGHS(p.budget)}` : ''}
                    </div>
                    {(p.assignedSongs || []).length > 0 && (
                      <div className={`text-xs font-medium ${t.accent} pt-1`}>
                        Assigned songs: {(p.assignedSongs || []).join(', ')}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center flex-wrap gap-2 shrink-0">
                    {p.status === 'Upcoming' && (
                      <button
                        onClick={() => toggleConfirm(p)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                          confirmed
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-white border-blue-200 text-blue-800 hover:bg-blue-50'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {confirmed ? 'Confirmed' : 'Confirm Attendance'}
                      </button>
                    )}
                    {canManage && (
                      <>
                        <button
                          onClick={() => {
                            setEditingId(p.id);
                            setForm({ title: p.title, category: p.category, date: p.date, startTime: p.startTime || '', endTime: p.endTime || '', venue: p.venue, description: p.description || '', dressCode: p.dressCode || '', organisingCommittee: p.organisingCommittee || '', budget: p.budget || 0, status: p.status, assignedSongs: p.assignedSongs || [], confirmedMemberIds: p.confirmedMemberIds || [], isPublic: p.isPublic ?? true });
                            setSongsText((p.assignedSongs || []).join(', '));
                            setModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button onClick={() => handleDelete(p)} className="p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer" title="Delete programme">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Programme' : 'Schedule Programme'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Programme Title *</label>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputClass}>
                {PROGRAMME_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Programme['status'] })} className={inputClass}>
                <option value="Upcoming">Upcoming</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Date *</label>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputClass} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelClass}>Start Time</label>
                <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>End Time</label>
                <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className={inputClass} />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Venue *</label>
              <input required value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Dress Code</label>
              <input value={form.dressCode} onChange={(e) => setForm({ ...form, dressCode: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Budget (GHS)</label>
              <input type="number" min="0" step="0.01" value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} className={inputClass} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Organising Committee</label>
              <input value={form.organisingCommittee} onChange={(e) => setForm({ ...form, organisingCommittee: e.target.value })} className={inputClass} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Assigned Songs (comma-separated)</label>
              <input value={songsText} onChange={(e) => setSongsText(e.target.value)} placeholder="e.g. Great Is Thy Faithfulness, The Heavens Declare" className={inputClass} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Description</label>
              <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputClass} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input type="checkbox" checked={Boolean(form.isPublic)} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} />
            Display on the public AESDAC Choir homepage
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Programme</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
