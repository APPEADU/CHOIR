import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { Plus, Edit2, Trash2, Upload, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ROLE_GROUPS } from '../../lib/constants';
import { LeadershipAppointment, MemberDirectoryEntry, UserAccount } from '../../types';
import { canAccess, compressImageFile, formatDateGH, logAudit, safeDocId, todayISO } from '../../lib/utils';
import {
  EmptyState,
  Modal,
  PageHeader,
  PrimaryButton,
  SafeImage,
  SecondaryButton,
  TextStatus,
  inputClass,
  labelClass,
} from '../UI';
import { MemberSelect } from '../MemberSelect';

const BLANK: Omit<LeadershipAppointment, 'id'> = {
  position: '',
  officerName: '',
  membershipId: '',
  photoUrl: '',
  appointmentDate: todayISO(),
  termStart: todayISO(),
  termEnd: '',
  status: 'Current',
  responsibilities: '',
  committee: 'Executive Committee',
};

interface ExistingPhotoOption {
  key: string;
  label: string;
  photoUrl: string;
}

export function LeadershipView() {
  const { userAccount, linkedMember, notify } = useApp();
  const isAdmin = userAccount?.role === 'System Administrator';
  const isExec = canAccess(userAccount?.role, ROLE_GROUPS.executive);
  const [items, setItems] = useState<LeadershipAppointment[]>([]);
  const [directory, setDirectory] = useState<MemberDirectoryEntry[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [tab, setTab] = useState<'Current' | 'Historical'>('Current');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<LeadershipAppointment, 'id'>>(BLANK);
  const [photoSourceNote, setPhotoSourceNote] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [leadSnap, dirSnap, usersSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'leadershipAppointments'),
            where('status', 'in', ['Current', 'Historical', 'Transitioned']),
            limit(100)
          )
        ),
        getDocs(query(collection(db, 'memberDirectory'), limit(400))).catch(() => null),
        isExec ? getDocs(query(collection(db, 'users'), limit(200))).catch(() => null) : Promise.resolve(null),
      ]);
      setItems(
        leadSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<LeadershipAppointment, 'id'>) }))
          .sort((a, b) => b.termStart.localeCompare(a.termStart))
      );
      if (dirSnap) {
        setDirectory(
          dirSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<MemberDirectoryEntry, 'id'>) }))
            .sort((a, b) => a.fullName.localeCompare(b.fullName))
        );
      }
      if (usersSnap) {
        setUsers(
          usersSnap.docs
            .map((d) => d.data() as UserAccount)
            .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''))
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'leadershipAppointments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExec]);

  // Resolve a leader's profile photo automatically from linked member/user records
  const resolveOfficerPhoto = (
    target: Pick<LeadershipAppointment, 'photoUrl' | 'membershipId' | 'officerName' | 'position'>
  ): { url: string; source: string } => {
    if (target.photoUrl) {
      return { url: target.photoUrl, source: '' };
    }
    const idNorm = (target.membershipId || '').trim().toUpperCase();
    const nameNorm = (target.officerName || '').trim().toLowerCase();
    const posNorm = (target.position || '').trim().toLowerCase();

    const dirMatch = directory.find(
      (m) =>
        Boolean(m.photoUrl) &&
        ((idNorm && m.membershipId.toUpperCase() === idNorm) ||
          (nameNorm && m.fullName.trim().toLowerCase() === nameNorm))
    );
    if (dirMatch?.photoUrl) {
      return { url: dirMatch.photoUrl, source: `Linked from member profile (${dirMatch.fullName})` };
    }

    const userMatch = users.find(
      (u) =>
        Boolean(u.photoUrl) &&
        ((idNorm && (u.membershipId || '').toUpperCase() === idNorm) ||
          (nameNorm && (u.displayName || '').trim().toLowerCase() === nameNorm) ||
          (posNorm && u.role.toLowerCase() === posNorm))
    );
    if (userMatch?.photoUrl) {
      return { url: userMatch.photoUrl, source: `Linked from user account (${userMatch.displayName})` };
    }

    if (
      userAccount &&
      ((idNorm && linkedMember?.membershipId?.toUpperCase() === idNorm) ||
        (nameNorm && userAccount.displayName?.trim().toLowerCase() === nameNorm) ||
        (posNorm && userAccount.role.toLowerCase() === posNorm))
    ) {
      const ownPhoto = linkedMember?.photoUrl || userAccount.photoUrl || '';
      if (ownPhoto) {
        return { url: ownPhoto, source: `Linked from ${userAccount.displayName}'s profile` };
      }
    }

    return { url: '', source: '' };
  };

  // All available existing profile photos so admins can insert/reuse in one click
  const existingPhotoOptions = useMemo<ExistingPhotoOption[]>(() => {
    const options: ExistingPhotoOption[] = [];
    const seen = new Set<string>();
    directory.forEach((m) => {
      if (m.photoUrl && !seen.has(m.photoUrl)) {
        seen.add(m.photoUrl);
        options.push({
          key: `mem:${m.id}`,
          label: `${m.fullName} (${m.membershipId})`,
          photoUrl: m.photoUrl,
        });
      }
    });
    users.forEach((u) => {
      if (u.photoUrl && !seen.has(u.photoUrl)) {
        seen.add(u.photoUrl);
        options.push({
          key: `usr:${u.uid}`,
          label: `${u.displayName} — ${u.role}`,
          photoUrl: u.photoUrl,
        });
      }
    });
    return options;
  }, [directory, users]);

  const filtered = items.filter((i) =>
    tab === 'Current' ? i.status === 'Current' : i.status !== 'Current'
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = editingId || safeDocId('lead');
      const resolved = resolveOfficerPhoto(form);
      const payload = { ...form, photoUrl: form.photoUrl || resolved.url || '' };
      await setDoc(doc(db, 'leadershipAppointments', id), payload, { merge: true });
      await logAudit('Leadership', editingId ? 'Updated Appointment' : 'Added Appointment', `${form.position}: ${form.officerName}`, userAccount?.displayName);
      setModalOpen(false);
      notify('Leadership appointment saved.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'leadershipAppointments');
    }
  };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageFile(file, 500, 0.78);
      setForm((f) => ({ ...f, photoUrl: url }));
      setPhotoSourceNote('Custom photo uploaded');
    } catch {
      notify('Invalid image file.', 'error');
    }
  };

  const handleDelete = async (item: LeadershipAppointment) => {
    try {
      await deleteDoc(doc(db, 'leadershipAppointments', item.id));
      await logAudit('Leadership', 'Deleted Appointment', `${item.position}: ${item.officerName}`, userAccount?.displayName);
      notify('Appointment removed.', 'info');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `leadershipAppointments/${item.id}`);
    }
  };

  const formResolvedPhoto = resolveOfficerPhoto(form);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leadership & Executive Appointments"
        subtitle="Current choir executives, church oversight, and historical leadership transitions."
        actions={
          isAdmin && (
            <PrimaryButton
              onClick={() => {
                setEditingId(null);
                setForm(BLANK);
                setPhotoSourceNote('');
                setModalOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Appointment
            </PrimaryButton>
          )
        }
      />

      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        {(['Current', 'Historical'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t === 'Current' ? 'Current Executives' : 'Historical Archive'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 bg-slate-200 rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={`No ${tab} Appointments`}
          description="Administrators can record choir executives, committees, and historical tenure transitions here."
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const displayPhoto = resolveOfficerPhoto(item).url;
            return (
              <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-full overflow-hidden border border-slate-200 shrink-0">
                      <SafeImage src={displayPhoto} alt={item.officerName} fallbackText={item.officerName} className="w-full h-full object-cover" />
                    </div>
                    <div>
                      <div className="text-xs font-medium text-[#B4842E]">{item.position}</div>
                      <h3 className="text-base font-semibold text-slate-900">{item.officerName}</h3>
                      <div className="text-xs text-slate-500 mt-0.5">{item.committee || 'Executive'}</div>
                    </div>
                  </div>
                  <TextStatus status={item.status} />
                </div>
                {item.responsibilities && (
                  <p className="text-xs text-slate-600 leading-relaxed mt-4 flex-1">{item.responsibilities}</p>
                )}
                <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100 text-xs text-slate-500">
                  <span className="font-mono">
                    {formatDateGH(item.termStart)} – {item.termEnd ? formatDateGH(item.termEnd) : 'Present'}
                  </span>
                  {isAdmin && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditingId(item.id);
                          const existing = resolveOfficerPhoto(item);
                          setForm({
                            position: item.position,
                            officerName: item.officerName,
                            membershipId: item.membershipId || '',
                            photoUrl: item.photoUrl || existing.url || '',
                            appointmentDate: item.appointmentDate || '',
                            termStart: item.termStart,
                            termEnd: item.termEnd || '',
                            status: item.status,
                            responsibilities: item.responsibilities || '',
                            committee: item.committee || '',
                          });
                          setPhotoSourceNote(item.photoUrl ? '' : existing.source);
                          setModalOpen(true);
                        }}
                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(item)} className="p-1 text-red-500 hover:text-red-700 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Appointment' : 'Record Leadership Appointment'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex flex-wrap items-center gap-4 pb-3 border-b border-slate-100">
            <div className="w-16 h-16 rounded-full overflow-hidden border border-slate-200 shrink-0">
              <SafeImage src={formResolvedPhoto.url} alt="Officer" fallbackText={form.officerName} className="w-full h-full object-cover" />
            </div>
            <div className="flex-1 min-w-[200px] space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5" /> Upload Portrait
                  <input type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
                </label>
                {form.photoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setForm((f) => ({ ...f, photoUrl: '' }));
                      setPhotoSourceNote('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Clear
                  </button>
                )}
              </div>
              {existingPhotoOptions.length > 0 && (
                <div>
                  <select
                    value={
                      existingPhotoOptions.find((o) => o.photoUrl === form.photoUrl)?.key || ''
                    }
                    onChange={(e) => {
                      const picked = existingPhotoOptions.find((o) => o.key === e.target.value);
                      if (picked) {
                        setForm((f) => ({ ...f, photoUrl: picked.photoUrl }));
                        setPhotoSourceNote(`Linked from ${picked.label}`);
                      }
                    }}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
                    aria-label="Reuse existing profile photo"
                  >
                    <option value="">— Or link existing profile photo —</option>
                    {existingPhotoOptions.map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {(photoSourceNote || formResolvedPhoto.source) && (
                <p className="text-[11px] text-emerald-700">
                  {photoSourceNote || formResolvedPhoto.source}
                </p>
              )}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Position / Office *</label>
              <input
                required
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value })}
                placeholder="e.g. Choir Secretary"
                className={inputClass}
              />
            </div>
            <MemberSelect
              label="Officer Name"
              idLabel="Membership ID"
              nameValue={form.officerName}
              idValue={form.membershipId || ''}
              allowCustom
              onSelect={(m) => {
                const candidate = resolveOfficerPhoto({
                  photoUrl: m.photoUrl || '',
                  membershipId: m.membershipId,
                  officerName: m.fullName,
                  position: form.position,
                });
                setForm((prev) => ({
                  ...prev,
                  officerName: m.fullName,
                  membershipId: m.membershipId,
                  photoUrl: candidate.url || prev.photoUrl,
                }));
                if (m.photoUrl) {
                  setPhotoSourceNote(`Linked from member profile (${m.fullName})`);
                } else if (candidate.source) {
                  setPhotoSourceNote(candidate.source);
                }
              }}
            />
            <div>
              <label className={labelClass}>Committee</label>
              <input value={form.committee} onChange={(e) => setForm({ ...form, committee: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Term Start *</label>
              <input type="date" required value={form.termStart} onChange={(e) => setForm({ ...form, termStart: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Term End</label>
              <input type="date" value={form.termEnd} onChange={(e) => setForm({ ...form, termEnd: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as LeadershipAppointment['status'] })} className={inputClass}>
                <option value="Current">Current</option>
                <option value="Historical">Historical</option>
                <option value="Transitioned">Transitioned</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Responsibilities</label>
              <textarea rows={3} value={form.responsibilities} onChange={(e) => setForm({ ...form, responsibilities: e.target.value })} className={inputClass} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Appointment</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
