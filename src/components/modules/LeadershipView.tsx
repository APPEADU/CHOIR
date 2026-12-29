import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { Plus, Edit2, Trash2, Upload, X, Eye, Award, CalendarDays, KeyRound } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ALL_ROLES, ROLE_GROUPS } from '../../lib/constants';
import { ExternalAccessEmail, LeadershipAppointment, MemberDirectoryEntry, UserAccount, UserRole } from '../../types';
import { canAccess, compressImageFile, formatDateGH, isValidEmailFormat, logAudit, normalizeEmail, safeDocId, todayISO } from '../../lib/utils';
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
  isExternal: false,
  affiliation: '',
  hasPortalAccess: false,
};

const EXTERNAL_ALLOWED_ROLES = ALL_ROLES.filter(
  (r): r is Exclude<UserRole, 'System Administrator'> => r !== 'System Administrator'
);

function suggestRoleFromPosition(position: string): Exclude<UserRole, 'System Administrator'> {
  const p = position.trim().toLowerCase();
  if (p.includes('music director')) return 'Music Director';
  if (p.includes('elder')) return 'Elder in Charge';
  if (p.includes('choir director') || p.includes('conductor')) return 'Choir Director';
  if (p.includes('organist') || p.includes('pianist') || p.includes('accompanist')) return 'Organist';
  if (p.includes('chaplain') || p.includes('pastor')) return 'Choir Chaplain';
  if (p.includes('librarian')) return 'Choir Librarian';
  if (p.includes('secretary')) return 'Choir Secretary';
  if (p.includes('treasurer')) return 'Choir Treasurer';
  if (p.includes('robe')) return 'Robe Overseer';
  if (p.includes('disciplinary')) return 'Disciplinary Committee Member';
  if (p.includes('choir leader') || p.includes('president') || p.includes('chairman')) return 'Choir Leader';
  return 'Elder in Charge';
}

interface ExistingPhotoOption {
  key: string;
  label: string;
  photoUrl: string;
}

const LEADER_THEMES = [
  {
    surface: 'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80',
    bar: 'bg-gradient-to-r from-[#1D4ED8] to-[#3B82F6]',
    ring: 'ring-2 ring-blue-300',
    roleText: 'text-blue-700',
    termBg: 'text-blue-800',
  },
  {
    surface: 'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80',
    bar: 'bg-gradient-to-r from-[#B4842E] to-[#F59E0B]',
    ring: 'ring-2 ring-amber-300',
    roleText: 'text-amber-700',
    termBg: 'text-amber-800',
  },
  {
    surface: 'from-[#ECFDF5] via-[#F5FDF9] to-white border-emerald-200/80',
    bar: 'bg-gradient-to-r from-[#059669] to-[#10B981]',
    ring: 'ring-2 ring-emerald-300',
    roleText: 'text-emerald-700',
    termBg: 'text-emerald-800',
  },
  {
    surface: 'from-[#F5F3FF] via-[#FAF9FF] to-white border-violet-200/80',
    bar: 'bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6]',
    ring: 'ring-2 ring-violet-300',
    roleText: 'text-violet-700',
    termBg: 'text-violet-800',
  },
  {
    surface: 'from-[#F0FDFA] via-[#F7FEFC] to-white border-teal-200/80',
    bar: 'bg-gradient-to-r from-[#0F766E] to-[#14B8A6]',
    ring: 'ring-2 ring-teal-300',
    roleText: 'text-teal-700',
    termBg: 'text-teal-800',
  },
  {
    surface: 'from-[#FFF1F2] via-[#FFF8F9] to-white border-rose-200/80',
    bar: 'bg-gradient-to-r from-[#BE123C] to-[#FB7185]',
    ring: 'ring-2 ring-rose-300',
    roleText: 'text-rose-700',
    termBg: 'text-rose-800',
  },
];

export function LeadershipView() {
  const { userAccount, linkedMember, notify } = useApp();
  const isAdmin = userAccount?.role === 'System Administrator';
  const isExec = canAccess(userAccount?.role, ROLE_GROUPS.executive);
  const [items, setItems] = useState<LeadershipAppointment[]>([]);
  const [directory, setDirectory] = useState<MemberDirectoryEntry[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [externalAccess, setExternalAccess] = useState<ExternalAccessEmail[]>([]);
  const [tab, setTab] = useState<'Current' | 'Historical'>('Current');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<LeadershipAppointment, 'id'>>(BLANK);
  const [portalEmail, setPortalEmail] = useState('');
  const [portalRole, setPortalRole] = useState<Exclude<UserRole, 'System Administrator'>>('Elder in Charge');
  const [roleTouched, setRoleTouched] = useState(false);
  const [previousPortalEmail, setPreviousPortalEmail] = useState('');
  const [photoSourceNote, setPhotoSourceNote] = useState('');
  const [viewLeader, setViewLeader] = useState<LeadershipAppointment | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [leadSnap, dirSnap, usersSnap, extSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'leadershipAppointments'),
            where('status', 'in', ['Current', 'Historical', 'Transitioned']),
            limit(100)
          )
        ),
        getDocs(query(collection(db, 'memberDirectory'), limit(400))).catch(() => null),
        isExec ? getDocs(query(collection(db, 'users'), limit(200))).catch(() => null) : Promise.resolve(null),
        isAdmin ? getDocs(query(collection(db, 'externalAccessEmails'), limit(200))).catch(() => null) : Promise.resolve(null),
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
      if (extSnap) {
        setExternalAccess(extSnap.docs.map((d) => d.data() as ExternalAccessEmail));
      } else {
        setExternalAccess([]);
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
  }, [isExec, isAdmin]);

  // Resolve a leader's profile photo automatically from linked member/user records
  const resolveOfficerPhoto = (
    target: Pick<LeadershipAppointment, 'photoUrl' | 'membershipId' | 'officerName' | 'position' | 'isExternal'>
  ): { url: string; source: string } => {
    if (target.photoUrl) {
      return { url: target.photoUrl, source: '' };
    }
    if (target.isExternal) {
      return { url: '', source: '' };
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
      const isExternal = Boolean(form.isExternal);
      const cleanPortalEmail = isExternal && isAdmin ? normalizeEmail(portalEmail) : '';

      if (cleanPortalEmail && !isValidEmailFormat(cleanPortalEmail)) {
        notify('Please enter a valid login email address (or leave it blank).', 'error');
        return;
      }

      const now = new Date().toISOString();
      const payload = {
        ...form,
        isExternal,
        membershipId: isExternal ? '' : (form.membershipId || '').trim(),
        affiliation: isExternal ? (form.affiliation || '').trim() : '',
        hasPortalAccess: isExternal && Boolean(cleanPortalEmail),
        portalRole: isExternal && cleanPortalEmail ? portalRole : '',
        photoUrl: form.photoUrl || resolved.url || '',
      };
      await setDoc(doc(db, 'leadershipAppointments', id), payload, { merge: true });

      if (isAdmin) {
        // Remove previous linked external login email if cleared, changed, or switched to Choir Member
        if (previousPortalEmail && previousPortalEmail !== cleanPortalEmail) {
          await deleteDoc(doc(db, 'externalAccessEmails', previousPortalEmail)).catch(() => null);
        }
        if (isExternal && cleanPortalEmail) {
          const extPayload: ExternalAccessEmail = {
            email: cleanPortalEmail,
            fullName: form.officerName.trim(),
            role: portalRole,
            status: form.status === 'Current' ? 'Active' : 'Inactive',
            position: form.position.trim(),
            affiliation: (form.affiliation || '').trim(),
            leadershipId: id,
            updatedAt: now,
          };
          await setDoc(doc(db, 'externalAccessEmails', cleanPortalEmail), extPayload);
        }
      }

      await logAudit(
        'Leadership',
        editingId ? 'Updated Appointment' : 'Added Appointment',
        `${form.position}: ${form.officerName}${
          isExternal ? ` (Non-Member Executive${cleanPortalEmail ? `, login enabled as ${portalRole}` : ''})` : ''
        }`,
        userAccount?.displayName
      );
      setModalOpen(false);
      notify(
        cleanPortalEmail
          ? `Appointment saved and portal login approved for ${cleanPortalEmail} (${portalRole}).`
          : 'Leadership appointment saved.',
        'success'
      );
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
      if (isAdmin) {
        const linkedExt = externalAccess.filter((e) => e.leadershipId === item.id);
        for (const ext of linkedExt) {
          await deleteDoc(doc(db, 'externalAccessEmails', ext.email)).catch(() => null);
        }
      }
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
                setPortalEmail('');
                setPortalRole('Elder in Charge');
                setRoleTouched(false);
                setPreviousPortalEmail('');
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

      <div className="inline-flex items-center gap-1 p-1 bg-gradient-to-r from-[#E6EEFC] to-[#FBF3E0] border border-blue-200/70 rounded-xl shadow-sm">
        {(['Current', 'Historical'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              tab === t
                ? 'bg-gradient-to-r from-[#12326B] to-[#2563EB] text-white shadow-sm'
                : 'text-[#1E3A6E] hover:bg-white/70'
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
          {filtered.map((item, idx) => {
            const theme = LEADER_THEMES[idx % LEADER_THEMES.length];
            const displayPhoto = resolveOfficerPhoto(item).url;
            return (
              <div
                key={item.id}
                className={`relative overflow-hidden bg-gradient-to-br ${theme.surface} border rounded-2xl p-5 flex flex-col shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md`}
              >
                <div className={`absolute inset-x-0 top-0 h-1.5 ${theme.bar}`} />
                <div className="flex items-start justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setViewLeader(item)}
                    className="flex items-center gap-3.5 text-left cursor-pointer group min-w-0"
                  >
                    <div className={`w-14 h-14 rounded-full overflow-hidden shrink-0 ${theme.ring}`}>
                      <SafeImage src={displayPhoto} alt={item.officerName} fallbackText={item.officerName} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <div className={`text-xs font-semibold truncate ${theme.roleText}`}>{item.position}</div>
                      <h3 className="text-base font-serif font-semibold text-slate-900 group-hover:text-[#1D4ED8] transition-colors truncate">
                        {item.officerName}
                      </h3>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {item.committee || 'Executive'}
                        {item.isExternal && (
                          <span className="text-amber-700 font-medium">
                            {' · '}Non-Member{item.affiliation ? ` (${item.affiliation})` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                  <TextStatus status={item.status} />
                </div>
                {item.responsibilities && (
                  <p className="text-xs text-slate-600 leading-relaxed mt-4 flex-1 line-clamp-3">{item.responsibilities}</p>
                )}
                <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-200/70 text-xs">
                  <span className={`font-mono font-medium ${theme.termBg}`}>
                    {formatDateGH(item.termStart)} – {item.termEnd ? formatDateGH(item.termEnd) : 'Present'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setViewLeader(item)}
                      className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer transition-colors"
                      title="View executive profile"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          onClick={() => {
                            setEditingId(item.id);
                            const existing = resolveOfficerPhoto(item);
                            const linkedExt = externalAccess.find((e) => e.leadershipId === item.id);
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
                              isExternal: Boolean(item.isExternal),
                              affiliation: item.affiliation || '',
                              hasPortalAccess: Boolean(item.hasPortalAccess || linkedExt),
                              portalRole: item.portalRole || linkedExt?.role || undefined,
                            });
                            setPortalEmail(linkedExt?.email || '');
                            setPortalRole(
                              linkedExt?.role ||
                                (item.portalRole && item.portalRole !== 'System Administrator'
                                  ? item.portalRole
                                  : suggestRoleFromPosition(item.position))
                            );
                            setRoleTouched(Boolean(linkedExt || item.portalRole));
                            setPreviousPortalEmail(linkedExt?.email || '');
                            setPhotoSourceNote(item.photoUrl ? '' : existing.source);
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 cursor-pointer transition-colors"
                          title="Edit appointment"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(item)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer transition-colors"
                          title="Delete appointment"
                        >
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Appointment' : 'Record Leadership Appointment'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-blue-200/80 bg-gradient-to-r from-[#EFF6FF] via-[#FBF7EE] to-[#ECFDF5] p-4">
            <div className="w-16 h-16 rounded-full overflow-hidden ring-2 ring-[#E5B85C]/70 shrink-0">
              <SafeImage src={formResolvedPhoto.url} alt="Officer" fallbackText={form.officerName} className="w-full h-full object-cover" />
            </div>
            <div className="flex-1 min-w-[200px] space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold bg-white text-[#12326B] border border-blue-200 rounded-lg cursor-pointer hover:bg-blue-50 shadow-sm">
                  <Upload className="w-3.5 h-3.5 text-[#1D4ED8]" /> Upload Portrait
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
              {!form.isExternal && existingPhotoOptions.length > 0 && (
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
              <label className={labelClass}>Executive Type *</label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      isExternal: false,
                      affiliation: '',
                    }))
                  }
                  className={`px-3 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    !form.isExternal
                      ? 'bg-gradient-to-r from-[#12326B] to-[#2563EB] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white/70'
                  }`}
                >
                  Choir Member
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForm((prev) => ({
                      ...prev,
                      isExternal: true,
                      membershipId: '',
                    }));
                    setPhotoSourceNote((note) =>
                      note.startsWith('Linked from') ? '' : note
                    );
                  }}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    form.isExternal
                      ? 'bg-gradient-to-r from-[#B45309] to-[#D97706] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white/70'
                  }`}
                >
                  Non-Member / External
                </button>
              </div>
              {form.isExternal && (
                <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200/80 rounded-lg px-3 py-2">
                  Recorded in Leadership only — this executive will not be added to the Membership Register.
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Position / Office *</label>
              <input
                required
                value={form.position}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm({ ...form, position: val });
                  if (!roleTouched) {
                    setPortalRole(suggestRoleFromPosition(val));
                  }
                }}
                placeholder="e.g. Choir Secretary or Elder in Charge"
                className={inputClass}
              />
            </div>
            {form.isExternal ? (
              <>
                <div>
                  <label className={labelClass}>Officer Name *</label>
                  <input
                    required
                    value={form.officerName}
                    onChange={(e) => setForm({ ...form, officerName: e.target.value })}
                    placeholder="e.g. Pr. Kwame Mensah"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Affiliation / Church Role</label>
                  <input
                    value={form.affiliation || ''}
                    onChange={(e) => setForm({ ...form, affiliation: e.target.value })}
                    placeholder="e.g. Church Board, Patron, Advisor"
                    className={inputClass}
                  />
                </div>
                {isAdmin && (
                  <div className="sm:col-span-2 rounded-xl border border-blue-200/80 bg-gradient-to-br from-[#EFF6FF] to-white p-3.5 space-y-3">
                    <div className="flex items-start gap-2">
                      <KeyRound className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-semibold text-[#12326B]">
                          Portal Login Access (Optional)
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Enter their verified Google/portal email to let them sign in with the role below — without adding them to the Membership Register.
                        </p>
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>Login Email</label>
                        <input
                          type="email"
                          value={portalEmail}
                          onChange={(e) => setPortalEmail(e.target.value)}
                          placeholder="e.g. elder@gmail.com"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Assigned Portal Role</label>
                        <select
                          value={portalRole}
                          onChange={(e) => {
                            setRoleTouched(true);
                            setPortalRole(e.target.value as Exclude<UserRole, 'System Administrator'>);
                          }}
                          className={inputClass}
                        >
                          {EXTERNAL_ALLOWED_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : (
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
                    isExternal: false,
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
            )}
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

      {/* Executive Profile Detail Modal */}
      <Modal open={Boolean(viewLeader)} onClose={() => setViewLeader(null)} title="Executive Profile" maxWidth="max-w-xl">
        {viewLeader && (
          <div className="space-y-5">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1E45] via-[#163A76] to-[#1D4E89] p-5 text-white shadow-md">
              <div aria-hidden="true" className="pointer-events-none absolute -top-12 -right-10 w-40 h-40 rounded-full bg-[#E5B85C]/25 blur-2xl" />
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-[#E5B85C] via-[#FDE68A] to-[#34D399]" />
              <div className="relative flex items-center gap-4">
                <div className="w-20 h-20 rounded-full overflow-hidden ring-2 ring-[#F3D78B]/80 shadow-md shrink-0 bg-white/10">
                  <SafeImage
                    src={resolveOfficerPhoto(viewLeader).url}
                    alt={viewLeader.officerName}
                    fallbackText={viewLeader.officerName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F3D78B] flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" />
                    {viewLeader.position}
                  </div>
                  <h3 className="text-2xl font-serif font-semibold text-white truncate mt-0.5">{viewLeader.officerName}</h3>
                  <div className="text-xs text-blue-100 mt-1 flex flex-wrap items-center gap-x-2">
                    <span>{viewLeader.committee || 'Executive Committee'}</span>
                    {viewLeader.isExternal && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#FDE68A]">Non-Member Executive</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-emerald-300">{viewLeader.status}</span>
                  </div>
                </div>
              </div>
            </div>

            <dl className="grid sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-blue-200/80 bg-gradient-to-br from-[#EFF6FF] to-white p-3.5">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">Position / Office</dt>
                <dd className="text-slate-900 font-medium mt-1">{viewLeader.position}</dd>
              </div>
              <div className="rounded-xl border border-amber-200/80 bg-gradient-to-br from-[#FFFBEB] to-white p-3.5">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                  {viewLeader.isExternal ? 'Membership Status' : 'Membership ID'}
                </dt>
                <dd className="text-slate-900 font-medium mt-1">
                  {viewLeader.isExternal ? (
                    <>
                      <span>Non-Member / External Executive</span>
                      {viewLeader.affiliation && (
                        <span className="block text-xs text-slate-500 mt-0.5">{viewLeader.affiliation}</span>
                      )}
                      {viewLeader.hasPortalAccess && viewLeader.portalRole && (
                        <span className="block text-xs text-blue-700 font-medium mt-1">
                          Portal Access: {viewLeader.portalRole}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="font-mono">{viewLeader.membershipId || '—'}</span>
                  )}
                </dd>
              </div>
              <div className="rounded-xl border border-emerald-200/80 bg-gradient-to-br from-[#ECFDF5] to-white p-3.5">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Committee</dt>
                <dd className="text-slate-900 font-medium mt-1">{viewLeader.committee || 'Executive Committee'}</dd>
              </div>
              <div className="rounded-xl border border-violet-200/80 bg-gradient-to-br from-[#F5F3FF] to-white p-3.5">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-violet-700 flex items-center gap-1">
                  <CalendarDays className="w-3 h-3" /> Tenure Period
                </dt>
                <dd className="text-slate-900 font-mono text-xs font-medium mt-1">
                  {formatDateGH(viewLeader.termStart)} – {viewLeader.termEnd ? formatDateGH(viewLeader.termEnd) : 'Present'}
                </dd>
              </div>
              <div className="sm:col-span-2 rounded-xl border border-teal-200/80 bg-gradient-to-br from-[#F0FDFA] to-white p-3.5">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-teal-700">Responsibilities & Duties</dt>
                <dd className="text-slate-800 leading-relaxed mt-1">
                  {viewLeader.responsibilities || 'No specific responsibilities recorded yet.'}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </Modal>
    </div>
  );
}
