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
import { Plus, Search, Eye, Edit2, Trash2, Upload } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ROLE_GROUPS } from '../../lib/constants';
import { ChoirMember, MemberStatus, VoiceCategory } from '../../types';
import {
  canAccess,
  compressImageFile,
  formatDateGH,
  generateMembershipId,
  logAudit,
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
      const payload = {
        ...form,
        fullName: form.fullName.trim(),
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
      await logAudit('Members', 'Deleted Member', `${m.fullName} (${m.membershipId})`, userAccount?.displayName);
      notify('Member removed from register.', 'info');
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
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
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
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
                  <th className="px-4 py-3 font-medium">Member</th>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Voice</th>
                  <th className="px-4 py-3 font-medium">Gender</th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full overflow-hidden border border-slate-200 shrink-0">
                          <SafeImage src={m.photoUrl} alt={m.fullName} fallbackText={m.fullName} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{m.fullName}</div>
                          <div className="text-xs text-slate-500 truncate">Joined {formatDateGH(m.dateJoined)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{m.membershipId}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{m.voiceCategory}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{m.gender}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{m.phone || '—'}</td>
                    <td className="px-4 py-3"><TextStatus status={m.status} /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => setViewMember(m)} className="p-1.5 rounded hover:bg-slate-100 text-slate-600 cursor-pointer" title="View profile">
                          <Eye className="w-4 h-4" />
                        </button>
                        {canManage && (
                          <button onClick={() => openEdit(m)} className="p-1.5 rounded hover:bg-slate-100 text-slate-600 cursor-pointer" title="Edit member">
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {isAdmin && (
                          <button onClick={() => handleDelete(m)} className="p-1.5 rounded hover:bg-red-50 text-red-600 cursor-pointer" title="Delete member">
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
          <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
            <div className="w-16 h-16 rounded-full overflow-hidden border border-slate-200 shrink-0">
              <SafeImage src={form.photoUrl} alt="Preview" fallbackText={form.fullName} className="w-full h-full object-cover" />
            </div>
            <div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Profile Photograph
                <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
              </label>
              <p className="text-[11px] text-slate-500 mt-1">Automatically resized for cloud storage.</p>
            </div>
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
            <div>
              <label className={labelClass}>Linked Auth UID (Optional)</label>
              <input value={form.authUid} onChange={(e) => setForm({ ...form, authUid: e.target.value })} placeholder="Firebase Auth UID" className={`${inputClass} font-mono text-xs`} />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className={labelClass}>Residential Address</label>
              <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={inputClass} />
            </div>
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
            <div className="sm:col-span-2">
              <label className={labelClass}>Musical Experience</label>
              <input value={form.musicalExperience} onChange={(e) => setForm({ ...form, musicalExperience: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Special Musical Skills</label>
              <input value={form.specialSkills} onChange={(e) => setForm({ ...form, specialSkills: e.target.value })} className={inputClass} />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.consentGallery)}
              onChange={(e) => setForm({ ...form, consentGallery: e.target.checked })}
              className="rounded border-slate-300"
            />
            Member consents to displaying their name, voice part, and photo in the Members’ Photo Gallery.
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Update Member' : 'Register Member'}</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Profile Detail Modal */}
      <Modal open={Boolean(viewMember)} onClose={() => setViewMember(null)} title="Member Profile" maxWidth="max-w-xl">
        {viewMember && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-full overflow-hidden border border-slate-200 shrink-0">
                <SafeImage src={viewMember.photoUrl} alt={viewMember.fullName} fallbackText={viewMember.fullName} className="w-full h-full object-cover" />
              </div>
              <div>
                <h3 className="text-2xl font-serif font-semibold text-slate-900">{viewMember.fullName}</h3>
                <div className="text-xs text-slate-500 font-mono mt-0.5">{viewMember.membershipId}</div>
                <div className="text-xs text-slate-600 mt-1">
                  {viewMember.voiceCategory} · {viewMember.gender} · <TextStatus status={viewMember.status} />
                </div>
              </div>
            </div>
            <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm border-t border-slate-100 pt-4">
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
              ].map(([k, v]) => (
                <div key={k} className="border-b border-slate-100 pb-2">
                  <dt className="text-xs text-slate-500">{k}</dt>
                  <dd className="text-slate-900 mt-0.5">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </Modal>
    </div>
  );
}
