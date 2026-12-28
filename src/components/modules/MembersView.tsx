import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
} from 'firebase/firestore';
import { Plus, Search, Eye, Edit2, Trash2, Upload, User, Phone, ShieldAlert, Music2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ROLE_GROUPS } from '../../lib/constants';
import { ChoirMember, MemberStatus, VoiceCategory } from '../../types';
import {
  canAccess,
  compressImageFile,
  formatDateGH,
  generateMembershipId,
  isValidEmailFormat,
  logAudit,
  normalizeEmail,
  safeDocId,
  todayISO,
} from '../../lib/utils';
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/exports';
import {
  EmptyState,
  ExportMenu,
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

const BLANK_FORM: Omit<ChoirMember, 'id'> = {
  membershipId: '',
  authUid: '',
  fullName: '',
  photoUrl: '',
  gender: 'Female',
  dateOfBirth: '',
  phone: '',
  whatsapp: '',
  email: '',
  address: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  nextOfKin: '',
  dateJoined: todayISO(),
  voiceCategory: 'Soprano',
  musicalExperience: '',
  specialSkills: '',
  status: 'Active',
  consentGallery: true,
};

function voiceTextClass(voice: VoiceCategory): string {
  if (voice === 'Soprano') return 'text-blue-700 font-semibold';
  if (voice === 'Alto') return 'text-emerald-700 font-semibold';
  if (voice === 'Tenor') return 'text-amber-700 font-semibold';
  return 'text-violet-700 font-semibold';
}

function voiceRingClass(voice: VoiceCategory): string {
  if (voice === 'Soprano') return 'ring-2 ring-blue-300';
  if (voice === 'Alto') return 'ring-2 ring-emerald-300';
  if (voice === 'Tenor') return 'ring-2 ring-amber-300';
  return 'ring-2 ring-violet-300';
}

const PROFILE_FIELD_THEMES = [
  'bg-gradient-to-br from-[#EFF6FF] to-white border-blue-200/80 text-blue-700',
  'bg-gradient-to-br from-[#ECFDF5] to-white border-emerald-200/80 text-emerald-700',
  'bg-gradient-to-br from-[#FFFBEB] to-white border-amber-200/80 text-amber-700',
  'bg-gradient-to-br from-[#F5F3FF] to-white border-violet-200/80 text-violet-700',
  'bg-gradient-to-br from-[#F0FDFA] to-white border-teal-200/80 text-teal-700',
  'bg-gradient-to-br from-[#FFF1F2] to-white border-rose-200/80 text-rose-700',
];

export function MembersView() {
  const { userAccount, notify } = useApp();
  const canManage = canAccess(userAccount?.role, ROLE_GROUPS.memberManagers);
  const isAdmin = userAccount?.role === 'System Administrator';

  const [members, setMembers] = useState<ChoirMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [voiceFilter, setVoiceFilter] = useState('All');
  const [genderFilter, setGenderFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<ChoirMember, 'id'>>(BLANK_FORM);
  const [saving, setSaving] = useState(false);
  const [viewMember, setViewMember] = useState<ChoirMember | null>(null);

  const loadMembers = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'members'), limit(400)));
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ChoirMember, 'id'>) }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName));
      setMembers(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'members');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMembers();
  }, []);

  const filtered = members.filter((m) => {
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      m.fullName.toLowerCase().includes(q) ||
      m.membershipId.toLowerCase().includes(q) ||
      (m.email || '').toLowerCase().includes(q) ||
      (m.phone || '').toLowerCase().includes(q);
    const matchVoice = voiceFilter === 'All' || m.voiceCategory === voiceFilter;
    const matchGender = genderFilter === 'All' || m.gender === genderFilter;
    const matchStatus = statusFilter === 'All' || m.status === statusFilter;
    return matchSearch && matchVoice && matchGender && matchStatus;
  });

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...BLANK_FORM,
      membershipId: generateMembershipId(members.length),
    });
    setModalOpen(true);
  };

  const openEdit = (m: ChoirMember) => {
    setEditingId(m.id);
    setForm({
      membershipId: m.membershipId,
      authUid: m.authUid || '',
      fullName: m.fullName,
      photoUrl: m.photoUrl || '',
      gender: m.gender,
      dateOfBirth: m.dateOfBirth || '',
      phone: m.phone || '',
      whatsapp: m.whatsapp || '',
      email: m.email || '',
      address: m.address || '',
      emergencyContactName: m.emergencyContactName || '',
      emergencyContactPhone: m.emergencyContactPhone || '',
      nextOfKin: m.nextOfKin || '',
      dateJoined: m.dateJoined || todayISO(),
      voiceCategory: m.voiceCategory,
      musicalExperience: m.musicalExperience || '',
      specialSkills: m.specialSkills || '',
      status: m.status,
      consentGallery: m.consentGallery ?? true,
    });
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 600, 0.78);
      setForm((prev) => ({ ...prev, photoUrl: dataUrl }));
    } catch {
      notify('Could not process image. Please choose a valid JPG or PNG.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const docId = editingId || safeDocId('mem');
      const now = new Date().toISOString();
      const previousMember = editingId ? members.find((m) => m.id === editingId) : undefined;
      const previousEmail = normalizeEmail(previousMember?.email);
      const nextEmail = normalizeEmail(form.email);

      const payload = {
        ...form,
        fullName: form.fullName.trim(),
        email: nextEmail,
        membershipId: (form.membershipId || generateMembershipId(members.length)).toUpperCase(),
        updatedAt: now,
        ...(editingId ? {} : { createdAt: now }),
      };

      await setDoc(doc(db, 'members', docId), payload, { merge: true });

      // Synchronize non-PII Members Photo Gallery projection
      await setDoc(doc(db, 'memberDirectory', docId), {
        membershipId: payload.membershipId,
        fullName: payload.fullName,
        voiceCategory: payload.voiceCategory,
        photoUrl: payload.photoUrl || '',
        status: payload.status,
        consentGallery: Boolean(payload.consentGallery),
      });

      // Synchronize minimal non-PII sign-in allowlist
      if (previousEmail && previousEmail !== nextEmail && isValidEmailFormat(previousEmail)) {
        await deleteDoc(doc(db, 'registeredEmails', previousEmail)).catch(() => null);
      }
      if (nextEmail && isValidEmailFormat(nextEmail)) {
        await setDoc(doc(db, 'registeredEmails', nextEmail), {
          email: nextEmail,
          memberDocId: docId,
          membershipId: payload.membershipId,
          status: payload.status,
          updatedAt: now,
        });
      }

      await logAudit(
        'Members',
        editingId ? 'Updated Member' : 'Registered Member',
        `${payload.fullName} (${payload.membershipId})`,
        userAccount?.displayName
      );

      setModalOpen(false);
      notify(editingId ? 'Member record updated and gallery synchronized.' : 'New choir member registered successfully.', 'success');
      await loadMembers();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'members');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (m: ChoirMember) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'members', m.id));
      await deleteDoc(doc(db, 'memberDirectory', m.id)).catch(() => null);
      const emailKey = normalizeEmail(m.email);
      if (emailKey && isValidEmailFormat(emailKey)) {
        await deleteDoc(doc(db, 'registeredEmails', emailKey)).catch(() => null);
      }
      await logAudit('Members', 'Deleted Member', `${m.fullName} (${m.membershipId})`, userAccount?.displayName);
      notify('Member removed from register and sign-in allowlist.', 'info');
      await loadMembers();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `members/${m.id}`);
    }
  };

  const exportRows = filtered.map((m) => ({
    'Membership ID': m.membershipId,
    'Full Name': m.fullName,
    Gender: m.gender,
    'Voice Category': m.voiceCategory,
    Status: m.status,
    Phone: m.phone || '',
    WhatsApp: m.whatsapp || '',
    Email: m.email || '',
    'Date Joined': formatDateGH(m.dateJoined),
    'Next of Kin': m.nextOfKin || '',
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Membership Register"
        subtitle="Manage choir members, SATB voice sections, emergency contacts, and synchronized photo gallery profiles."
        actions={
          <>
            <ExportMenu
              onExcel={() => exportToExcel('AESDAC_Membership_Register', 'Members', exportRows)}
              onCSV={() => exportToCSV('AESDAC_Membership_Register', exportRows)}
              onPDF={() =>
                exportToPDF(
                  'AESDAC_Membership_Register',
                  'Choir Membership Register',
                  `${filtered.length} member(s)`,
                  ['ID', 'Full Name', 'Gender', 'Voice', 'Status', 'Phone', 'Date Joined'],
                  filtered.map((m) => [
                    m.membershipId,
                    m.fullName,
                    m.gender,
                    m.voiceCategory,
                    m.status,
                    m.phone || '—',
                    formatDateGH(m.dateJoined),
                  ])
                )
              }
            />
            {canManage && (
              <PrimaryButton onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" />
                Register Member
              </PrimaryButton>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatMetric label="Total Registered" value={members.length} tone="navy" />
        <StatMetric label="Active Members" value={members.filter((m) => m.status === 'Active').length} tone="green" />
        <StatMetric label="Male / Female" value={`${members.filter((m) => m.gender === 'Male').length} / ${members.filter((m) => m.gender === 'Female').length}`} />
        <StatMetric label="SATB Breakdown" value={`${members.filter((m) => m.voiceCategory === 'Soprano').length}S · ${members.filter((m) => m.voiceCategory === 'Alto').length}A · ${members.filter((m) => m.voiceCategory === 'Tenor').length}T · ${members.filter((m) => m.voiceCategory === 'Bass').length}B`} />
      </div>

      {/* Filters */}
      <div className="bg-gradient-to-r from-[#EFF5FF] via-[#F8FAFF] to-[#FBF7EE] border border-blue-200/80 rounded-2xl p-4 flex flex-col md:flex-row gap-3 shadow-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#1D4ED8] absolute left-3 top-2.5 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, Membership ID, email, or phone..."
            className={`${inputClass} pl-9`}
          />
        </div>
        <select value={voiceFilter} onChange={(e) => setVoiceFilter(e.target.value)} className={`${inputClass} md:w-40`}>
          <option value="All">All Voices</option>
          <option value="Soprano">Soprano</option>
          <option value="Alto">Alto</option>
          <option value="Tenor">Tenor</option>
          <option value="Bass">Bass</option>
        </select>
        <select value={genderFilter} onChange={(e) => setGenderFilter(e.target.value)} className={`${inputClass} md:w-36`}>
          <option value="All">All Genders</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputClass} md:w-40`}>
          <option value="All">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
          <option value="Suspended">Suspended</option>
          <option value="Resigned">Resigned</option>
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="h-56 bg-slate-200 rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No Choir Members Found"
          description="Register your first member or adjust your search filters."
          action={canManage ? <PrimaryButton onClick={openCreate}>Register Member</PrimaryButton> : undefined}
        />
      ) : (
        <div className="bg-white border border-blue-200/80 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-blue-200/70 text-left text-xs">
                  <th className="px-4 py-3 font-semibold">Member</th>
                  <th className="px-4 py-3 font-semibold">ID</th>
                  <th className="px-4 py-3 font-semibold">Voice</th>
                  <th className="px-4 py-3 font-semibold">Gender</th>
                  <th className="px-4 py-3 font-semibold">Phone</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => (
                  <tr key={m.id} className="transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-full overflow-hidden shrink-0 ${voiceRingClass(m.voiceCategory)}`}>
                          <SafeImage src={m.photoUrl} alt={m.fullName} fallbackText={m.fullName} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{m.fullName}</div>
                          <div className="text-xs text-slate-500 truncate">Joined {formatDateGH(m.dateJoined)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-medium text-[#1E3A8A]">{m.membershipId}</td>
                    <td className={`px-4 py-3 text-xs ${voiceTextClass(m.voiceCategory)}`}>{m.voiceCategory}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{m.gender}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{m.phone || '—'}</td>
                    <td className="px-4 py-3"><TextStatus status={m.status} /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => setViewMember(m)} className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer transition-colors" title="View profile">
                          <Eye className="w-4 h-4" />
                        </button>
                        {canManage && (
                          <button onClick={() => openEdit(m)} className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 cursor-pointer transition-colors" title="Edit member">
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {isAdmin && (
                          <button onClick={() => handleDelete(m)} className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer transition-colors" title="Delete member">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Member Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Member Record' : 'Register New Choir Member'}
        subtitle="Changes automatically synchronize with the Members’ Photo Gallery."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="flex items-center gap-4 rounded-xl border border-blue-200/80 bg-gradient-to-r from-[#EFF6FF] via-[#FBF7EE] to-[#ECFDF5] p-4">
            <div className={`w-16 h-16 rounded-full overflow-hidden shrink-0 ${voiceRingClass(form.voiceCategory)}`}>
              <SafeImage src={form.photoUrl} alt="Preview" fallbackText={form.fullName} className="w-full h-full object-cover" />
            </div>
            <div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-white text-[#12326B] border border-blue-200 rounded-lg hover:bg-blue-50 cursor-pointer shadow-sm">
                <Upload className="w-3.5 h-3.5 text-[#1D4ED8]" />
                Upload Profile Photograph
                <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
              </label>
              <p className="text-[11px] text-slate-600 mt-1">Automatically resized and synced across Leadership & Gallery.</p>
            </div>
          </div>

          <div className="rounded-xl border border-blue-200/80 bg-gradient-to-br from-[#EFF6FF]/70 to-white p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1E3A8A]">
              <User className="w-3.5 h-3.5" /> Personal & Choir Identity
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className={labelClass}>Full Name *</label>
                <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Membership ID *</label>
                <input required value={form.membershipId} onChange={(e) => setForm({ ...form, membershipId: e.target.value })} className={`${inputClass} font-mono`} />
              </div>
              <div>
                <label className={labelClass}>Gender *</label>
                <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as 'Male' | 'Female' })} className={inputClass}>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Voice Category *</label>
                <select value={form.voiceCategory} onChange={(e) => setForm({ ...form, voiceCategory: e.target.value as VoiceCategory })} className={inputClass}>
                  <option value="Soprano">Soprano</option>
                  <option value="Alto">Alto</option>
                  <option value="Tenor">Tenor</option>
                  <option value="Bass">Bass</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Membership Status *</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as MemberStatus })} className={inputClass}>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="Suspended">Suspended</option>
                  <option value="Resigned">Resigned</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Date of Birth</label>
                <input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Date Joined Choir</label>
                <input type="date" value={form.dateJoined} onChange={(e) => setForm({ ...form, dateJoined: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Linked Auth UID (Optional)</label>
                <input value={form.authUid} onChange={(e) => setForm({ ...form, authUid: e.target.value })} placeholder="Firebase Auth UID" className={`${inputClass} font-mono text-xs`} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200/80 bg-gradient-to-br from-[#ECFDF5]/70 to-white p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
              <Phone className="w-3.5 h-3.5" /> Contact & Location
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Telephone Number</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+233 ..." className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>WhatsApp Number</label>
                <input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Email Address</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputClass} />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className={labelClass}>Residential Address</label>
                <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={inputClass} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200/80 bg-gradient-to-br from-[#FFFBEB]/80 to-white p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
              <ShieldAlert className="w-3.5 h-3.5" /> Emergency Contact & Next of Kin
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Emergency Contact Person</label>
                <input value={form.emergencyContactName} onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Emergency Contact Phone</label>
                <input value={form.emergencyContactPhone} onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Next of Kin</label>
                <input value={form.nextOfKin} onChange={(e) => setForm({ ...form, nextOfKin: e.target.value })} className={inputClass} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-violet-200/80 bg-gradient-to-br from-[#F5F3FF]/80 to-white p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-800">
              <Music2 className="w-3.5 h-3.5" /> Musical Background
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className={labelClass}>Musical Experience</label>
                <input value={form.musicalExperience} onChange={(e) => setForm({ ...form, musicalExperience: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Special Musical Skills</label>
                <input value={form.specialSkills} onChange={(e) => setForm({ ...form, specialSkills: e.target.value })} className={inputClass} />
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 bg-teal-50/70 border border-teal-200/80 rounded-lg px-3.5 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.consentGallery)}
              onChange={(e) => setForm({ ...form, consentGallery: e.target.checked })}
              className="rounded border-teal-300"
            />
            Member consents to displaying their name, voice part, and photo in the Members’ Photo Gallery.
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-blue-100">
            <SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Update Member' : 'Register Member'}</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Profile Detail Modal */}
      <Modal open={Boolean(viewMember)} onClose={() => setViewMember(null)} title="Member Profile" maxWidth="max-w-2xl">
        {viewMember && (
          <div className="space-y-5">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1E45] via-[#163A76] to-[#1D4E89] p-5 text-white shadow-md">
              <div aria-hidden="true" className="pointer-events-none absolute -top-12 -right-10 w-40 h-40 rounded-full bg-[#E5B85C]/25 blur-2xl" />
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-[#E5B85C] via-[#FDE68A] to-[#34D399]" />
              <div className="relative flex items-center gap-4">
                <div className="w-20 h-20 rounded-full overflow-hidden ring-2 ring-[#F3D78B]/80 shadow-md shrink-0 bg-white/10">
                  <SafeImage src={viewMember.photoUrl} alt={viewMember.fullName} fallbackText={viewMember.fullName} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-2xl font-serif font-semibold text-white truncate">{viewMember.fullName}</h3>
                  <div className="text-xs text-[#F3D78B] font-mono font-medium mt-0.5">{viewMember.membershipId}</div>
                  <div className="text-xs text-blue-100 mt-1 flex flex-wrap items-center gap-x-2">
                    <span>{viewMember.voiceCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span>{viewMember.gender}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-emerald-300">{viewMember.status}</span>
                  </div>
                </div>
              </div>
            </div>

            <dl className="grid sm:grid-cols-2 gap-3 text-sm">
              {[
                ['Date Joined', formatDateGH(viewMember.dateJoined)],
                ['Date of Birth', formatDateGH(viewMember.dateOfBirth)],
                ['Telephone', viewMember.phone || '—'],
                ['WhatsApp', viewMember.whatsapp || '—'],
                ['Email', viewMember.email || '—'],
                ['Address', viewMember.address || '—'],
                ['Next of Kin', viewMember.nextOfKin || '—'],
                ['Emergency Contact', `${viewMember.emergencyContactName || '—'} ${viewMember.emergencyContactPhone ? `(${viewMember.emergencyContactPhone})` : ''}`],
                ['Musical Experience', viewMember.musicalExperience || '—'],
                ['Special Skills', viewMember.specialSkills || '—'],
              ].map(([k, v], idx) => (
                <div
                  key={k}
                  className={`rounded-xl border p-3.5 ${PROFILE_FIELD_THEMES[idx % PROFILE_FIELD_THEMES.length]}`}
                >
                  <dt className="text-[11px] font-semibold uppercase tracking-wide opacity-90">{k}</dt>
                  <dd className="text-slate-900 font-medium mt-1 break-words">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </Modal>
    </div>
  );
}
