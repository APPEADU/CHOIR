import React, { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, query, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { Upload, RotateCcw, Save, Database, Trash2, Copy, Check, RefreshCw, ShieldCheck, AlertTriangle, Search, Plus, KeyRound, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType, BOOTSTRAPPED_ADMIN_EMAIL } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ALL_ROLES, DEFAULT_IMAGES, DEFAULT_SETTINGS, ROLE_RESPONSIBILITIES } from '../../lib/constants';
import { AuditLog, ChoirMember, ExternalAccessEmail, SystemSettings, UserAccount, UserRole } from '../../types';
import { compressImageFile, isValidEmailFormat, logAudit, normalizeEmail } from '../../lib/utils';
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/exports';
import { removeDemoData, seedDemoData } from '../../lib/demoData';
import { ExportMenu, PageHeader, PrimaryButton, SafeImage, SecondaryButton, inputClass, labelClass } from '../UI';

function parsePos(pos?: string): { x: number; y: number } {
  if (!pos) return { x: 50, y: 50 };
  const m = pos.match(/(\d+)%\s+(\d+)%/);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: 50, y: 50 };
}

export function SettingsView() {
  const { settings, updateSettingsState, userAccount, notify } = useApp();
  const [tab, setTab] = useState<'branding' | 'momo' | 'users' | 'audit'>('branding');
  const [draft, setDraft] = useState<SystemSettings>(settings);
  const [saving, setSaving] = useState(false);

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [members, setMembers] = useState<ChoirMember[]>([]);
  const [audits, setAudits] = useState<AuditLog[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditModuleFilter, setAuditModuleFilter] = useState('All');
  const [registeredEmailsCount, setRegisteredEmailsCount] = useState<number>(0);
  const [externalAccess, setExternalAccess] = useState<ExternalAccessEmail[]>([]);
  const [showExtForm, setShowExtForm] = useState(false);
  const [extName, setExtName] = useState('');
  const [extEmail, setExtEmail] = useState('');
  const [extRole, setExtRole] = useState<Exclude<UserRole, 'System Administrator'>>('Music Director');
  const [extPosition, setExtPosition] = useState('');
  const [extAffiliation, setExtAffiliation] = useState('');
  const [savingExt, setSavingExt] = useState(false);
  const [confirmRemoveExtEmail, setConfirmRemoveExtEmail] = useState<string | null>(null);
  const [removingExtEmail, setRemovingExtEmail] = useState<string | null>(null);
  const [syncingEmails, setSyncingEmails] = useState(false);
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [removingUid, setRemovingUid] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [copiedUid, setCopiedUid] = useState<string | null>(null);
  const [linkingUid, setLinkingUid] = useState<string | null>(null);

  const externalAllowedRoles = ALL_ROLES.filter(
    (r): r is Exclude<UserRole, 'System Administrator'> => r !== 'System Administrator'
  );

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const loadAdminData = async () => {
    try {
      const [uSnap, mSnap, aSnap, rSnap, eSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(200))),
        getDocs(query(collection(db, 'members'), limit(300))),
        getDocs(query(collection(db, 'auditLogs'), limit(150))),
        getDocs(query(collection(db, 'registeredEmails'), limit(400))).catch(() => null),
        getDocs(query(collection(db, 'externalAccessEmails'), limit(200))).catch(() => null),
      ]);
      setUsers(
        uSnap.docs
          .map((d) => d.data() as UserAccount)
          .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''))
      );
      setMembers(
        mSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChoirMember, 'id'>) }))
          .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''))
      );
      setAudits(
        aSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      );
      setRegisteredEmailsCount(rSnap ? rSnap.size : 0);
      setExternalAccess(
        eSnap
          ? eSnap.docs
              .map((d) => d.data() as ExternalAccessEmail)
              .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''))
          : []
      );
    } catch {
      // handled gracefully
    }
  };

  useEffect(() => {
    if (tab === 'users' || tab === 'audit') loadAdminData();
  }, [tab]);

  const handleImageUpload = async (field: 'logoUrl' | 'bannerUrl' | 'groupPhotoUrl', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const maxDim = field === 'logoUrl' ? 400 : 1200;
      const dataUrl = await compressImageFile(file, maxDim, 0.78);
      setDraft((prev) => ({ ...prev, [field]: dataUrl }));
      notify('Image loaded into preview. Click Save Settings to publish globally.', 'info');
    } catch {
      notify('Unable to read image file.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(doc(db, 'systemSettings', 'branding'), draft);
      updateSettingsState(draft);
      await logAudit('System Settings', 'Updated Settings & Branding', `Updated ${draft.choirName} branding/payment config`, userAccount?.displayName);
      notify('Branding and system settings saved globally.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'systemSettings/branding');
    } finally {
      setSaving(false);
    }
  };

  const updateUserRole = async (uid: string, role: UserRole) => {
    try {
      await updateDoc(doc(db, 'users', uid), { role, updatedAt: new Date().toISOString() });
      await logAudit('Administration', 'Updated User Role', `UID ${uid} -> ${role}`, userAccount?.displayName);
      notify(`Role updated to ${role}.`, 'success');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const updateUserStatus = async (uid: string, status: UserAccount['status']) => {
    try {
      await updateDoc(doc(db, 'users', uid), { status, updatedAt: new Date().toISOString() });
      await logAudit('Administration', 'Updated Account Status', `UID ${uid} -> ${status}`, userAccount?.displayName);
      notify(`Account ${status}.`, 'info');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const syncRegisteredEmails = async () => {
    setSyncingEmails(true);
    try {
      const now = new Date().toISOString();
      const validMembers = members.filter((m) => isValidEmailFormat(m.email));
      const desiredEmails = new Set(validMembers.map((m) => normalizeEmail(m.email)));
      const existingSnap = await getDocs(query(collection(db, 'registeredEmails'), limit(400)));

      // Chunk writes safely (<= 400 ops per batch)
      let batch = writeBatch(db);
      let ops = 0;
      const flush = async () => {
        if (ops === 0) return;
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      };

      for (const m of validMembers) {
        const emailKey = normalizeEmail(m.email);
        batch.set(doc(db, 'registeredEmails', emailKey), {
          email: emailKey,
          memberDocId: m.id,
          membershipId: m.membershipId,
          status: m.status,
          updatedAt: now,
        });
        ops++;
        if (ops >= 380) await flush();
      }

      // Remove stale allowlist entries no longer present in the Membership Register
      for (const d of existingSnap.docs) {
        if (!desiredEmails.has(d.id)) {
          batch.delete(d.ref);
          ops++;
          if (ops >= 380) await flush();
        }
      }
      await flush();

      await logAudit(
        'Administration',
        'Synced Registered Emails',
        `Synchronized ${validMembers.length} member emails to sign-in allowlist`,
        userAccount?.displayName
      );
      notify(`Synced ${validMembers.length} registered member emails to the sign-in allowlist.`, 'success');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'registeredEmails');
    } finally {
      setSyncingEmails(false);
    }
  };

  const removeUserAccount = async (target: UserAccount) => {
    if (target.uid === userAccount?.uid || normalizeEmail(target.email) === normalizeEmail(BOOTSTRAPPED_ADMIN_EMAIL)) {
      notify('You cannot remove the System Administrator account.', 'error');
      return;
    }
    setRemovingUid(target.uid);
    const now = new Date().toISOString();
    try {
      const batch = writeBatch(db);
      members
        .filter((m) => m.authUid === target.uid)
        .forEach((m) => {
          batch.update(doc(db, 'members', m.id), { authUid: '', updatedAt: now });
        });
      batch.delete(doc(db, 'users', target.uid));
      await batch.commit();

      await logAudit(
        'Administration',
        'Removed Unregistered/User Account',
        `Removed account ${target.displayName} (${target.email}) from Accounts & Roles`,
        userAccount?.displayName
      );
      setConfirmRemoveUid(null);
      notify(`Removed ${target.displayName} from Accounts & Roles. They will need to be registered in the Membership Register to sign in.`, 'info');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${target.uid}`);
    } finally {
      setRemovingUid(null);
    }
  };

  const handleAddExternalAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailKey = normalizeEmail(extEmail);
    const fullName = extName.trim();
    if (!fullName || !isValidEmailFormat(emailKey)) {
      notify('Please enter a full name and valid email address.', 'error');
      return;
    }
    setSavingExt(true);
    try {
      const payload: ExternalAccessEmail = {
        email: emailKey,
        fullName,
        role: extRole,
        status: 'Active',
        position: extPosition.trim(),
        affiliation: extAffiliation.trim(),
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'externalAccessEmails', emailKey), payload);
      await logAudit(
        'Administration',
        'Approved Non-Member Executive',
        `${fullName} (${emailKey}) as ${extRole}`,
        userAccount?.displayName
      );
      setExtName('');
      setExtEmail('');
      setExtPosition('');
      setExtAffiliation('');
      setShowExtForm(false);
      notify(`${fullName} can now sign in with ${emailKey} as ${extRole}.`, 'success');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'externalAccessEmails');
    } finally {
      setSavingExt(false);
    }
  };

  const updateExternalRole = async (emailKey: string, role: Exclude<UserRole, 'System Administrator'>) => {
    try {
      await updateDoc(doc(db, 'externalAccessEmails', emailKey), {
        role,
        updatedAt: new Date().toISOString(),
      });
      await logAudit('Administration', 'Updated External Exec Role', `${emailKey} -> ${role}`, userAccount?.displayName);
      notify(`Updated pre-approved role to ${role}.`, 'success');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `externalAccessEmails/${emailKey}`);
    }
  };

  const updateExternalStatus = async (emailKey: string, status: ExternalAccessEmail['status']) => {
    try {
      await updateDoc(doc(db, 'externalAccessEmails', emailKey), {
        status,
        updatedAt: new Date().toISOString(),
      });
      await logAudit('Administration', 'Updated External Exec Status', `${emailKey} -> ${status}`, userAccount?.displayName);
      notify(`External access marked as ${status}.`, 'info');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `externalAccessEmails/${emailKey}`);
    }
  };

  const removeExternalAccess = async (entry: ExternalAccessEmail) => {
    setRemovingExtEmail(entry.email);
    try {
      await deleteDoc(doc(db, 'externalAccessEmails', entry.email));
      await logAudit(
        'Administration',
        'Removed External Exec Access',
        `Removed pre-approval for ${entry.fullName} (${entry.email})`,
        userAccount?.displayName
      );
      setConfirmRemoveExtEmail(null);
      notify(`Removed pre-approval for ${entry.fullName}.`, 'info');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `externalAccessEmails/${entry.email}`);
    } finally {
      setRemovingExtEmail(null);
    }
  };

  const copyUid = async (uid: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(uid);
      } else {
        const el = document.createElement('textarea');
        el.value = uid;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedUid(uid);
      notify('Auth UID copied to clipboard.', 'success');
      window.setTimeout(() => {
        setCopiedUid((curr) => (curr === uid ? null : curr));
      }, 1800);
    } catch {
      notify('Unable to copy UID automatically. Please select and copy it manually.', 'error');
    }
  };

  const linkUserToMember = async (targetUser: UserAccount, memberId: string) => {
    setLinkingUid(targetUser.uid);
    const now = new Date().toISOString();
    try {
      const batch = writeBatch(db);
      const previouslyLinked = members.filter((m) => m.authUid === targetUser.uid);

      if (!memberId) {
        previouslyLinked.forEach((m) => {
          batch.update(doc(db, 'members', m.id), { authUid: '', updatedAt: now });
        });
        batch.update(doc(db, 'users', targetUser.uid), { membershipId: '', updatedAt: now });
        await batch.commit();
        await logAudit(
          'Administration',
          'Unlinked Member Profile',
          `${targetUser.email} unlinked from member record`,
          userAccount?.displayName
        );
        notify(`Unlinked ${targetUser.displayName} from member records.`, 'info');
      } else {
        const selected = members.find((m) => m.id === memberId);
        if (!selected) return;

        // Clear any previous member links for this user
        previouslyLinked
          .filter((m) => m.id !== selected.id)
          .forEach((m) => {
            batch.update(doc(db, 'members', m.id), { authUid: '', updatedAt: now });
          });

        // Clear stale membershipId on a different user if this member was previously linked elsewhere
        if (selected.authUid && selected.authUid !== targetUser.uid) {
          const prevUserExists = users.some((u) => u.uid === selected.authUid);
          if (prevUserExists) {
            batch.update(doc(db, 'users', selected.authUid), { membershipId: '', updatedAt: now });
          }
        }

        const sharedPhoto = selected.photoUrl || targetUser.photoUrl || '';
        const safeSharedPhoto = sharedPhoto.length <= 350000 ? sharedPhoto : '';

        batch.update(doc(db, 'members', selected.id), {
          authUid: targetUser.uid,
          updatedAt: now,
          ...(!selected.photoUrl && safeSharedPhoto ? { photoUrl: safeSharedPhoto } : {}),
        });
        if (!selected.photoUrl && safeSharedPhoto) {
          batch.set(
            doc(db, 'memberDirectory', selected.id),
            {
              membershipId: selected.membershipId,
              fullName: selected.fullName,
              voiceCategory: selected.voiceCategory,
              status: selected.status,
              consentGallery: Boolean(selected.consentGallery),
              photoUrl: safeSharedPhoto,
            },
            { merge: true }
          );
        }
        batch.update(doc(db, 'users', targetUser.uid), {
          membershipId: selected.membershipId,
          updatedAt: now,
          ...(!targetUser.photoUrl && safeSharedPhoto ? { photoUrl: safeSharedPhoto } : {}),
        });
        await batch.commit();
        await logAudit(
          'Administration',
          'Linked Member Profile',
          `${targetUser.email} -> ${selected.fullName} (${selected.membershipId})`,
          userAccount?.displayName
        );
        notify(`Linked ${targetUser.displayName} to ${selected.fullName} (${selected.membershipId}).`, 'success');
      }
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${targetUser.uid}`);
    } finally {
      setLinkingUid(null);
    }
  };

  const bannerPos = parsePos(draft.bannerPos);
  const groupPos = parsePos(draft.groupPhotoPos);

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Administration & Branding"
        subtitle="Manage choir logo, homepage banner & group photograph crop/position, Mobile Money config, roles, and audit logs."
        actions={
          <div className="flex items-center gap-2">
            <SecondaryButton
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  const n = await seedDemoData(userAccount?.displayName || 'Admin');
                  notify(`Seeded ${n} demo records.`, 'success');
                } finally {
                  setSeeding(false);
                }
              }}
            >
              <Database className="w-3.5 h-3.5" /> Seed Demo Data
            </SecondaryButton>
            <SecondaryButton
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  const n = await removeDemoData();
                  notify(`Removed ${n} demo records.`, 'info');
                } finally {
                  setSeeding(false);
                }
              }}
            >
              <Trash2 className="w-3.5 h-3.5 text-red-600" /> Purge Demo Data
            </SecondaryButton>
          </div>
        }
      />

      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-gradient-to-r from-[#E6EEFC] to-[#FBF3E0] border border-blue-200/70 rounded-xl shadow-sm">
        {[
          { id: 'branding', label: 'Branding & Photos' },
          { id: 'momo', label: 'Mobile Money & Contact' },
          { id: 'users', label: 'Accounts & Roles' },
          { id: 'audit', label: 'Audit Trail' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
              tab === t.id ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm' : 'text-slate-700 hover:bg-white/70'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'branding' && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          <div className="bg-gradient-to-br from-[#EFF6FF] via-white to-[#F9FBFF] border border-blue-200/80 rounded-2xl p-6 space-y-5 shadow-sm">
            <h3 className="text-base font-semibold text-[#12326B]">Choir Logo</h3>
            <div className="flex flex-wrap items-center gap-5">
              <div className="w-24 h-24 rounded-full border border-slate-200 overflow-hidden bg-white p-1.5">
                <SafeImage src={draft.logoUrl} alt="Logo preview" className="w-full h-full object-contain rounded-full" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5" /> Replace Logo
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload('logoUrl', e)} />
                </label>
                <SecondaryButton onClick={() => setDraft({ ...draft, logoUrl: DEFAULT_IMAGES.logo })}>
                  <RotateCcw className="w-3.5 h-3.5" /> Restore Default
                </SecondaryButton>
                <SecondaryButton onClick={() => setDraft({ ...draft, logoUrl: '' })}>Remove</SecondaryButton>
              </div>
            </div>
          </div>

          {/* Homepage Banner Crop / Reposition / Zoom */}
          <div className="bg-gradient-to-br from-[#FFFBEB] via-white to-[#FFFDF5] border border-amber-200/80 rounded-2xl p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-amber-900">Homepage Sanctuary Banner</h3>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5" /> Upload / Replace
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload('bannerUrl', e)} />
                </label>
                <SecondaryButton onClick={() => setDraft({ ...draft, bannerUrl: DEFAULT_IMAGES.banner, bannerPos: '50% 45%', bannerZoom: 1 })}>Reset</SecondaryButton>
              </div>
            </div>
            <div className="h-56 rounded-lg overflow-hidden border border-slate-200 bg-slate-900">
              <SafeImage src={draft.bannerUrl} alt="Banner preview" objectPosition={draft.bannerPos} zoom={draft.bannerZoom} className="w-full h-full object-cover" />
            </div>
            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-slate-600 mb-1">Horizontal Focus ({bannerPos.x}%)</label>
                <input type="range" min="0" max="100" value={bannerPos.x} onChange={(e) => setDraft({ ...draft, bannerPos: `${e.target.value}% ${bannerPos.y}%` })} className="w-full" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Vertical Focus ({bannerPos.y}%)</label>
                <input type="range" min="0" max="100" value={bannerPos.y} onChange={(e) => setDraft({ ...draft, bannerPos: `${bannerPos.x}% ${e.target.value}%` })} className="w-full" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Zoom ({Number(draft.bannerZoom || 1).toFixed(2)}×)</label>
                <input type="range" min="1" max="1.8" step="0.05" value={draft.bannerZoom || 1} onChange={(e) => setDraft({ ...draft, bannerZoom: Number(e.target.value) })} className="w-full" />
              </div>
            </div>
          </div>

          {/* Group Photograph Crop / Reposition / Zoom */}
          <div className="bg-gradient-to-br from-[#ECFDF5] via-white to-[#F5FDF9] border border-emerald-200/80 rounded-2xl p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-emerald-900">Official Choir Group Photograph</h3>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5" /> Upload / Replace
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload('groupPhotoUrl', e)} />
                </label>
                <SecondaryButton onClick={() => setDraft({ ...draft, groupPhotoUrl: DEFAULT_IMAGES.groupPhoto, groupPhotoPos: '50% 35%', groupPhotoZoom: 1 })}>Reset</SecondaryButton>
              </div>
            </div>
            <div className="h-56 rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
              <SafeImage src={draft.groupPhotoUrl} alt="Group photo preview" objectPosition={draft.groupPhotoPos} zoom={draft.groupPhotoZoom} className="w-full h-full object-cover" />
            </div>
            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-slate-600 mb-1">Horizontal Focus ({groupPos.x}%)</label>
                <input type="range" min="0" max="100" value={groupPos.x} onChange={(e) => setDraft({ ...draft, groupPhotoPos: `${e.target.value}% ${groupPos.y}%` })} className="w-full" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Vertical Focus ({groupPos.y}%)</label>
                <input type="range" min="0" max="100" value={groupPos.y} onChange={(e) => setDraft({ ...draft, groupPhotoPos: `${groupPos.x}% ${e.target.value}%` })} className="w-full" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Zoom ({Number(draft.groupPhotoZoom || 1).toFixed(2)}×)</label>
                <input type="range" min="1" max="1.8" step="0.05" value={draft.groupPhotoZoom || 1} onChange={(e) => setDraft({ ...draft, groupPhotoZoom: Number(e.target.value) })} className="w-full" />
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-[#F5F3FF] via-white to-[#FAF9FF] border border-violet-200/80 rounded-2xl p-6 space-y-4 shadow-sm">
            <h3 className="text-base font-semibold text-violet-900">Homepage Copy</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <div><label className={labelClass}>Application / Choir Name</label><input value={draft.choirName} onChange={(e) => setDraft({ ...draft, choirName: e.target.value })} className={inputClass} /></div>
              <div><label className={labelClass}>Church Name</label><input value={draft.churchName} onChange={(e) => setDraft({ ...draft, churchName: e.target.value })} className={inputClass} /></div>
              <div className="sm:col-span-2"><label className={labelClass}>Hero Tagline</label><input value={draft.tagline} onChange={(e) => setDraft({ ...draft, tagline: e.target.value })} className={inputClass} /></div>
              <div className="sm:col-span-2"><label className={labelClass}>Welcome Heading</label><input value={draft.welcomeTitle} onChange={(e) => setDraft({ ...draft, welcomeTitle: e.target.value })} className={inputClass} /></div>
              <div className="sm:col-span-2"><label className={labelClass}>Welcome Message</label><textarea rows={3} value={draft.welcomeMessage} onChange={(e) => setDraft({ ...draft, welcomeMessage: e.target.value })} className={inputClass} /></div>
            </div>

            <div className="pt-4 border-t border-violet-200/70 space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-[#12326B]">Choir Greeting &amp; Response</h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Customize the greeting (call) and response lines shown right below the homepage banner photo. Leave any row blank to hide it.
                </p>
              </div>
              <div className="space-y-3">
                {[
                  {
                    callKey: 'greetingCall1' as const,
                    respKey: 'greetingResponse1' as const,
                    label: 'Line 1',
                    cardClass: 'from-[#EFF6FF] to-white border-blue-200/80',
                    labelClass: 'text-blue-800',
                  },
                  {
                    callKey: 'greetingCall2' as const,
                    respKey: 'greetingResponse2' as const,
                    label: 'Line 2',
                    cardClass: 'from-[#ECFDF5] to-white border-emerald-200/80',
                    labelClass: 'text-emerald-800',
                  },
                  {
                    callKey: 'greetingCall3' as const,
                    respKey: 'greetingResponse3' as const,
                    label: 'Line 3',
                    cardClass: 'from-[#FFFBEB] to-white border-amber-200/80',
                    labelClass: 'text-amber-800',
                  },
                ].map((row) => (
                  <div
                    key={row.callKey}
                    className={`grid sm:grid-cols-12 gap-3 p-3.5 rounded-xl border bg-gradient-to-r ${row.cardClass}`}
                  >
                    <div className="sm:col-span-4">
                      <label className={`block text-xs font-semibold mb-1 ${row.labelClass}`}>
                        {row.label} · Greeting / Call
                      </label>
                      <input
                        value={draft[row.callKey] ?? ''}
                        maxLength={80}
                        onChange={(e) => setDraft({ ...draft, [row.callKey]: e.target.value })}
                        placeholder="e.g. Sing:"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-8">
                      <label className={`block text-xs font-semibold mb-1 ${row.labelClass}`}>
                        {row.label} · Response
                      </label>
                      <input
                        value={draft[row.respKey] ?? ''}
                        maxLength={160}
                        onChange={(e) => setDraft({ ...draft, [row.respKey]: e.target.value })}
                        placeholder="e.g. I Will Go!"
                        className={inputClass}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Live Preview of Greeting & Response */}
              <div className="rounded-xl bg-gradient-to-r from-[#0E244B] via-[#12326B] to-[#1D4ED8] border border-[#FDE68A]/50 p-5 shadow-md space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-200 mb-2">
                  Live Homepage Preview
                </div>
                {[
                  {
                    call: draft.greetingCall1,
                    response: draft.greetingResponse1,
                    callColor: 'text-[#93C5FD]',
                    respColor: 'text-[#FDE68A]',
                  },
                  {
                    call: draft.greetingCall2,
                    response: draft.greetingResponse2,
                    callColor: 'text-[#6EE7B7]',
                    respColor: 'text-white',
                  },
                  {
                    call: draft.greetingCall3,
                    response: draft.greetingResponse3,
                    callColor: 'text-[#FDBA74]',
                    respColor: 'text-[#FDE047]',
                  },
                ]
                  .filter((line) => (line.call || '').trim() || (line.response || '').trim())
                  .map((line, idx) => (
                    <div key={idx} className="flex flex-wrap items-baseline gap-2.5 leading-snug">
                      {(line.call || '').trim() && (
                        <span className={`font-sans text-sm sm:text-base font-bold tracking-[0.14em] uppercase ${line.callColor}`}>
                          {line.call}
                        </span>
                      )}
                      {(line.response || '').trim() && (
                        <span className={`font-serif italic font-bold text-xl sm:text-2xl ${line.respColor}`}>
                          {line.response}
                        </span>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <PrimaryButton type="submit" disabled={saving} className="px-6 py-2.5">
              <Save className="w-4 h-4" /> {saving ? 'Publishing...' : 'Save & Publish Branding'}
            </PrimaryButton>
          </div>
        </form>
      )}

      {tab === 'momo' && (
        <form onSubmit={handleSaveSettings} className="bg-gradient-to-br from-[#F4F8FF] via-white to-[#FBF8EE] border border-blue-200/80 rounded-2xl p-6 space-y-4 max-w-2xl shadow-sm">
          <h3 className="text-base font-semibold text-[#12326B]">Official Mobile Money & Contact Details</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div><label className={labelClass}>Mobile Money Network</label><input value={draft.momoNetwork} onChange={(e) => setDraft({ ...draft, momoNetwork: e.target.value })} className={inputClass} /></div>
            <div><label className={labelClass}>Mobile Money Number *</label><input required value={draft.momoNumber} onChange={(e) => setDraft({ ...draft, momoNumber: e.target.value })} className={`${inputClass} font-mono`} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Registered Account Name *</label><input required value={draft.momoAccountName} onChange={(e) => setDraft({ ...draft, momoAccountName: e.target.value })} className={inputClass} /></div>
            <div><label className={labelClass}>Contact Phone</label><input value={draft.contactPhone} onChange={(e) => setDraft({ ...draft, contactPhone: e.target.value })} className={inputClass} /></div>
            <div><label className={labelClass}>Contact Email</label><input value={draft.contactEmail} onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })} className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Church Location</label><input value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Rehearsal Schedule</label><input value={draft.rehearsalSchedule} onChange={(e) => setDraft({ ...draft, rehearsalSchedule: e.target.value })} className={inputClass} /></div>
          </div>
          <div className="flex justify-between pt-2">
            <SecondaryButton onClick={() => setDraft(DEFAULT_SETTINGS)}>Reset Defaults</SecondaryButton>
            <PrimaryButton type="submit" disabled={saving}><Save className="w-3.5 h-3.5" /> Save Settings</PrimaryButton>
          </div>
        </form>
      )}

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-[#ECFDF5] via-white to-[#EFF6FF] border border-emerald-200/80 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed text-slate-700">
                <div className="font-semibold text-[#12326B] text-sm">
                  Sign-In Restricted to Registered Members &amp; Approved Non-Member Executives
                </div>
                <p className="mt-0.5">
                  New sign-ins are blocked unless the verified email is <strong>Active</strong> in the Membership Register or approved below as a Non-Member Executive.{' '}
                  <span className="font-semibold text-emerald-800">
                    {registeredEmailsCount} member email{registeredEmailsCount === 1 ? '' : 's'}
                  </span>{' '}
                  synced ({members.filter((m) => isValidEmailFormat(m.email)).length} in register) ·{' '}
                  <span className="font-semibold text-amber-800">
                    {externalAccess.filter((e) => e.status === 'Active').length} external executive{externalAccess.filter((e) => e.status === 'Active').length === 1 ? '' : 's'}
                  </span>{' '}
                  approved.
                </p>
              </div>
            </div>
            <PrimaryButton onClick={syncRegisteredEmails} disabled={syncingEmails} className="shrink-0">
              <RefreshCw className={`w-3.5 h-3.5 ${syncingEmails ? 'animate-spin' : ''}`} />
              {syncingEmails ? 'Syncing...' : 'Sync Emails from Register'}
            </PrimaryButton>
          </div>

          {/* Non-Member / External Executive Sign-In Allowlist */}
          <div className="bg-gradient-to-br from-[#FFFBEB] via-white to-[#EFF6FF] border border-amber-200/80 rounded-2xl p-4 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700">
                  <div className="font-semibold text-[#12326B] text-sm">
                    Approved Non-Member Executives (Music Director, Elder in Charge, etc.)
                  </div>
                  <p className="mt-0.5">
                    Let non-member leaders sign in and receive their role automatically — they are never added to the Membership Register or removed by email sync.
                  </p>
                </div>
              </div>
              <SecondaryButton onClick={() => setShowExtForm((v) => !v)} className="shrink-0">
                {showExtForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                {showExtForm ? 'Cancel' : 'Approve Non-Member Executive'}
              </SecondaryButton>
            </div>

            {showExtForm && (
              <form onSubmit={handleAddExternalAccess} className="bg-white border border-amber-200/70 rounded-xl p-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>Full Name *</label>
                  <input
                    required
                    value={extName}
                    onChange={(e) => setExtName(e.target.value)}
                    placeholder="e.g. Elder Kwame Mensah"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Login Email *</label>
                  <input
                    required
                    type="email"
                    value={extEmail}
                    onChange={(e) => setExtEmail(e.target.value)}
                    placeholder="e.g. elder@gmail.com"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Assigned Portal Role *</label>
                  <select
                    value={extRole}
                    onChange={(e) => setExtRole(e.target.value as Exclude<UserRole, 'System Administrator'>)}
                    className={inputClass}
                  >
                    {externalAllowedRoles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Position / Title</label>
                  <input
                    value={extPosition}
                    onChange={(e) => setExtPosition(e.target.value)}
                    placeholder="e.g. Elder in Charge of Choir"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Affiliation / Organization</label>
                  <input
                    value={extAffiliation}
                    onChange={(e) => setExtAffiliation(e.target.value)}
                    placeholder="e.g. Church Board Oversight"
                    className={inputClass}
                  />
                </div>
                <div className="flex items-end">
                  <PrimaryButton type="submit" disabled={savingExt} className="w-full justify-center">
                    {savingExt ? 'Saving...' : 'Save Approval'}
                  </PrimaryButton>
                </div>
              </form>
            )}

            {externalAccess.length > 0 && (
              <div className="bg-white border border-amber-200/70 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-amber-200/60 bg-amber-50/40 text-left text-xs">
                        <th className="px-4 py-2.5 font-semibold">Executive</th>
                        <th className="px-4 py-2.5 font-semibold">Email</th>
                        <th className="px-4 py-2.5 font-semibold">Pre-Assigned Role</th>
                        <th className="px-4 py-2.5 font-semibold">Status</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {externalAccess.map((entry) => (
                        <tr key={entry.email}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900 whitespace-nowrap">{entry.fullName}</div>
                            {(entry.position || entry.affiliation) && (
                              <div className="text-[11px] text-slate-500 whitespace-nowrap">
                                {[entry.position, entry.affiliation].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">{entry.email}</td>
                          <td className="px-4 py-2.5">
                            <select
                              value={entry.role}
                              onChange={(e) =>
                                updateExternalRole(entry.email, e.target.value as Exclude<UserRole, 'System Administrator'>)
                              }
                              className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                            >
                              {externalAllowedRoles.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-2.5">
                            <select
                              value={entry.status}
                              onChange={(e) =>
                                updateExternalStatus(entry.email, e.target.value as ExternalAccessEmail['status'])
                              }
                              className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="Active">Active</option>
                              <option value="Inactive">Inactive</option>
                              <option value="Suspended">Suspended</option>
                            </select>
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            {confirmRemoveExtEmail === entry.email ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={removingExtEmail === entry.email}
                                  onClick={() => removeExternalAccess(entry)}
                                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-rose-600 text-white hover:bg-rose-700 cursor-pointer disabled:opacity-60"
                                >
                                  {removingExtEmail === entry.email ? 'Removing...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveExtEmail(null)}
                                  className="px-2 py-1 text-xs font-semibold rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveExtEmail(entry.email)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Remove
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white border border-blue-200/80 rounded-xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-blue-200/70 text-left text-xs">
                    <th className="px-4 py-3 font-semibold">User</th>
                    <th className="px-4 py-3 font-semibold">Email</th>
                    <th className="px-4 py-3 font-semibold">Register Check</th>
                    <th className="px-4 py-3 font-semibold">Auth UID</th>
                    <th className="px-4 py-3 font-semibold">Link to Member</th>
                    <th className="px-4 py-3 font-semibold">Assigned Role</th>
                    <th className="px-4 py-3 font-semibold">Account Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const linkedMember = members.find((m) => m.authUid === u.uid);
                    const emailMatchedMember = members.find(
                      (m) => normalizeEmail(m.email) && normalizeEmail(m.email) === normalizeEmail(u.email)
                    );
                    const externalMatch = externalAccess.find(
                      (e) => normalizeEmail(e.email) === normalizeEmail(u.email)
                    );
                    const isBootstrapRow =
                      normalizeEmail(u.email) === normalizeEmail(BOOTSTRAPPED_ADMIN_EMAIL);
                    const isSelfRow = u.uid === userAccount?.uid;
                    const canRemove = !isBootstrapRow && !isSelfRow;
                    const shortUid =
                      u.uid.length > 14 ? `${u.uid.slice(0, 6)}…${u.uid.slice(-5)}` : u.uid;
                    return (
                      <tr key={u.uid} className={!isBootstrapRow && !emailMatchedMember && !linkedMember && !externalMatch ? 'bg-rose-50/40' : ''}>
                        <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                          {u.displayName}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {u.email}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs">
                          {isBootstrapRow ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                              <ShieldCheck className="w-3.5 h-3.5" /> Admin
                            </span>
                          ) : externalMatch ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <ShieldCheck className="w-3.5 h-3.5" /> External Exec
                            </span>
                          ) : emailMatchedMember || linkedMember ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <ShieldCheck className="w-3.5 h-3.5" /> Registered
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                              <AlertTriangle className="w-3.5 h-3.5" /> Not in Register
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200 bg-slate-50">
                            <span
                              className="font-mono text-[11px] text-slate-700 select-all"
                              title={u.uid}
                            >
                              {shortUid}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyUid(u.uid)}
                              className="p-0.5 text-slate-500 hover:text-[#122B56] transition-colors cursor-pointer"
                              title="Copy full Auth UID"
                              aria-label={`Copy Auth UID for ${u.displayName}`}
                            >
                              {copiedUid === u.uid ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={linkedMember?.id || ''}
                            disabled={linkingUid === u.uid}
                            onChange={(e) => linkUserToMember(u, e.target.value)}
                            className="max-w-[230px] px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white disabled:opacity-60"
                            aria-label={`Link member profile for ${u.displayName}`}
                          >
                            <option value="">— Unlinked —</option>
                            {members.map((m) => {
                              const linkedOther = Boolean(m.authUid && m.authUid !== u.uid);
                              return (
                                <option key={m.id} value={m.id}>
                                  {m.fullName} ({m.membershipId})
                                  {linkedOther ? ' · linked' : ''}
                                </option>
                              );
                            })}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={u.role}
                            onChange={(e) => updateUserRole(u.uid, e.target.value as UserRole)}
                            className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            {ALL_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={u.status}
                            onChange={(e) =>
                              updateUserStatus(u.uid, e.target.value as UserAccount['status'])
                            }
                            className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="active">active</option>
                            <option value="suspended">suspended</option>
                            <option value="pending">pending</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {canRemove ? (
                            confirmRemoveUid === u.uid ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={removingUid === u.uid}
                                  onClick={() => removeUserAccount(u)}
                                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-rose-600 text-white hover:bg-rose-700 cursor-pointer disabled:opacity-60"
                                >
                                  {removingUid === u.uid ? 'Removing...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveUid(null)}
                                  className="px-2 py-1 text-xs font-semibold rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveUid(u.uid)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                                title={`Remove ${u.displayName} from Accounts & Roles`}
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Remove
                              </button>
                            )
                          ) : (
                            <span className="text-[11px] text-slate-400">Protected</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-gradient-to-br from-[#F4F8FF] via-white to-[#FBF8EE] border border-blue-200/80 rounded-2xl p-5 shadow-sm">
            <h4 className="text-sm font-semibold text-[#12326B] mb-3">Role Responsibility Reference</h4>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {ALL_ROLES.map((r, idx) => {
                const roleThemes = [
                  'bg-gradient-to-br from-[#EFF6FF] to-white border-blue-200/80 text-blue-800',
                  'bg-gradient-to-br from-[#FFFBEB] to-white border-amber-200/80 text-amber-800',
                  'bg-gradient-to-br from-[#ECFDF5] to-white border-emerald-200/80 text-emerald-800',
                  'bg-gradient-to-br from-[#F5F3FF] to-white border-violet-200/80 text-violet-800',
                  'bg-gradient-to-br from-[#F0FDFA] to-white border-teal-200/80 text-teal-800',
                  'bg-gradient-to-br from-[#FFF1F2] to-white border-rose-200/80 text-rose-800',
                ];
                return (
                  <div key={r} className={`border rounded-xl p-3 ${roleThemes[idx % roleThemes.length]}`}>
                    <div className="font-semibold">{r}</div>
                    <div className="text-slate-700 mt-1 leading-relaxed">{ROLE_RESPONSIBILITIES[r]}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && (() => {
        const auditModules = Array.from(new Set(audits.map((a) => a.module).filter(Boolean))).sort();
        const q = auditSearch.trim().toLowerCase();
        const filteredAudits = audits.filter((a) => {
          const matchModule = auditModuleFilter === 'All' || a.module === auditModuleFilter;
          const matchQuery =
            !q ||
            a.action.toLowerCase().includes(q) ||
            a.module.toLowerCase().includes(q) ||
            (a.actorName || '').toLowerCase().includes(q) ||
            (a.details || '').toLowerCase().includes(q);
          return matchModule && matchQuery;
        });

        const formatAuditTime = (ts: string) =>
          new Date(ts).toLocaleString('en-GB', { timeZone: 'Africa/Accra' });

        const exportRows = filteredAudits.map((a) => ({
          Timestamp: formatAuditTime(a.timestamp),
          Module: a.module,
          Action: a.action,
          Actor: a.actorName,
          Details: a.details || '',
        }));

        const ensureRows = () => {
          if (filteredAudits.length === 0) {
            notify('No audit log entries match the current filter to export.', 'info');
            return false;
          }
          return true;
        };

        return (
          <div className="space-y-4">
            <div className="bg-gradient-to-r from-[#EFF5FF] via-[#F8FAFF] to-[#FBF7EE] border border-blue-200/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center gap-3 shadow-sm">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-blue-600 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search audit logs by action, actor, module, or details..."
                  className={`${inputClass} pl-9`}
                />
              </div>
              <select
                value={auditModuleFilter}
                onChange={(e) => setAuditModuleFilter(e.target.value)}
                className="px-3 py-2 text-xs font-medium border border-blue-200/80 rounded-lg bg-white text-slate-800"
                aria-label="Filter audit logs by module"
              >
                <option value="All">All Modules</option>
                {auditModules.map((mod) => (
                  <option key={mod} value={mod}>
                    {mod}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2 shrink-0">
                <SecondaryButton onClick={loadAdminData}>
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </SecondaryButton>
                <ExportMenu
                  label="Export Logs"
                  onExcel={() => {
                    if (!ensureRows()) return;
                    exportToExcel('AESDAC_Audit_Trail_Logs', 'Audit Trail', exportRows);
                    notify(`Exported ${filteredAudits.length} audit log entries to Excel.`, 'success');
                  }}
                  onCSV={() => {
                    if (!ensureRows()) return;
                    exportToCSV('AESDAC_Audit_Trail_Logs', exportRows);
                    notify(`Exported ${filteredAudits.length} audit log entries to CSV.`, 'success');
                  }}
                  onPDF={() => {
                    if (!ensureRows()) return;
                    exportToPDF(
                      'AESDAC_Audit_Trail_Logs',
                      'Audit Trail Logs',
                      `${filteredAudits.length} ${auditModuleFilter === 'All' ? 'total' : auditModuleFilter} entries`,
                      ['Timestamp', 'Module', 'Action', 'Actor', 'Details'],
                      filteredAudits.map((a) => [
                        formatAuditTime(a.timestamp),
                        a.module,
                        a.action,
                        a.actorName,
                        a.details || '—',
                      ])
                    );
                    notify(`Exported ${filteredAudits.length} audit log entries to PDF.`, 'success');
                  }}
                />
              </div>
            </div>

            <div className="bg-white border border-blue-200/80 rounded-xl overflow-hidden shadow-sm">
              <div className="px-4 py-2.5 bg-gradient-to-r from-[#F4F8FF] to-white border-b border-blue-100 text-xs text-slate-600">
                Showing <strong className="text-[#12326B]">{filteredAudits.length}</strong> of {audits.length} audit trail entries (Africa/Accra time).
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-blue-200/70 text-left text-xs">
                      <th className="px-4 py-3 font-semibold">Timestamp</th>
                      <th className="px-4 py-3 font-semibold">Module</th>
                      <th className="px-4 py-3 font-semibold">Action</th>
                      <th className="px-4 py-3 font-semibold">Actor</th>
                      <th className="px-4 py-3 font-semibold">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAudits.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">
                          No audit log entries found matching your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredAudits.map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {formatAuditTime(a.timestamp)}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-medium text-[#122B56]">{a.module}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-900">{a.action}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-700">{a.actorName}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-500 max-w-xs truncate" title={a.details}>
                            {a.details}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
