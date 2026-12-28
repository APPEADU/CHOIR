import React, { useEffect, useState } from 'react';
import { collection, doc, getDocs, limit, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { Plus, AlertTriangle } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { ROLE_GROUPS } from '../../lib/constants';
import { Robe } from '../../types';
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
import { MemberSelect } from '../MemberSelect';

const BLANK: Omit<Robe, 'id'> = {
  robeId: '',
  type: 'Navy & Gold Gown',
  size: 'M',
  colour: 'Royal Navy / Gold',
  condition: 'Excellent',
  status: 'Available',
  issuedToName: '',
  issuedToId: '',
  dateIssued: '',
  dueReturnDate: '',
  maintenanceNote: '',
};

export function RobesView() {
  const { userAccount, notify } = useApp();
  const isStaff = canAccess(userAccount?.role, ROLE_GROUPS.robeStaff);
  const [robes, setRobes] = useState<Robe[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Omit<Robe, 'id'>>(BLANK);
  const [issueTarget, setIssueTarget] = useState<Robe | null>(null);
  const [issueForm, setIssueForm] = useState({ issuedToName: '', issuedToId: '', dueReturnDate: '' });

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'robes'), where('status', 'in', ['Available', 'Issued', 'Maintenance', 'Missing']), limit(300))
      );
      setRobes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Robe, 'id'>) })).sort((a, b) => a.robeId.localeCompare(b.robeId)));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'robes');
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
      await setDoc(doc(db, 'robes', safeDocId('robe')), { ...form, robeId: form.robeId.toUpperCase() });
      await logAudit('Robes', 'Added Robe', `${form.robeId} (${form.size})`, userAccount?.displayName);
      setModalOpen(false);
      setForm(BLANK);
      notify('Robe added to inventory.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'robes');
    }
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTarget) return;
    try {
      await updateDoc(doc(db, 'robes', issueTarget.id), {
        status: 'Issued',
        issuedToName: issueForm.issuedToName.trim(),
        issuedToId: issueForm.issuedToId.trim().toUpperCase(),
        dateIssued: todayISO(),
        dueReturnDate: issueForm.dueReturnDate,
      });
      await logAudit('Robes', 'Issued Robe', `${issueTarget.robeId} to ${issueForm.issuedToName}`, userAccount?.displayName);
      setIssueTarget(null);
      notify(`Robe ${issueTarget.robeId} issued.`, 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `robes/${issueTarget.id}`);
    }
  };

  const handleReturn = async (r: Robe) => {
    try {
      await updateDoc(doc(db, 'robes', r.id), {
        status: 'Available',
        issuedToName: '',
        issuedToId: '',
        dateIssued: '',
        dueReturnDate: '',
      });
      await logAudit('Robes', 'Returned Robe', `${r.robeId} returned to inventory`, userAccount?.displayName);
      notify(`Robe ${r.robeId} marked available.`, 'info');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `robes/${r.id}`);
    }
  };

  const available = robes.filter((r) => r.status === 'Available').length;
  const issued = robes.filter((r) => r.status === 'Issued').length;
  const maintenance = robes.filter((r) => r.status === 'Maintenance' || r.status === 'Missing').length;
  const overdue = robes.filter((r) => r.status === 'Issued' && r.dueReturnDate && r.dueReturnDate < todayISO());

  return (
    <div className="space-y-6">
      <PageHeader
        title="Choir Robe Inventory"
        subtitle="Track robe distribution, returns, sizes, conditions, cleaning, and overdue return alerts."
        actions={
          <>
            <ExportMenu
              onExcel={() => exportToExcel('AESDAC_Robe_Inventory', 'Robes', robes.map((r) => ({ ID: r.robeId, Type: r.type, Size: r.size, Condition: r.condition, Status: r.status, IssuedTo: r.issuedToName || '', DueReturn: formatDateGH(r.dueReturnDate) })))}
              onCSV={() => exportToCSV('AESDAC_Robe_Inventory', robes.map((r) => ({ ID: r.robeId, Type: r.type, Size: r.size, Condition: r.condition, Status: r.status, IssuedTo: r.issuedToName || '' })))}
              onPDF={() => exportToPDF('AESDAC_Robe_Inventory', 'Choir Robe Inventory', `${available} available · ${issued} issued`, ['Robe ID', 'Type', 'Size', 'Condition', 'Status', 'Issued To'], robes.map((r) => [r.robeId, r.type, r.size, r.condition, r.status, r.issuedToName || '—']))}
            />
            {isStaff && (
              <PrimaryButton onClick={() => setModalOpen(true)}>
                <Plus className="w-3.5 h-3.5" /> Add Robe
              </PrimaryButton>
            )}
          </>
        }
      />

      {(available < 3 || overdue.length > 0) && (
        <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {available < 3 && `Low available inventory (${available} robe(s) ready). `}
            {overdue.length > 0 && `${overdue.length} robe return(s) are overdue.`}
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatMetric label="Total Robes" value={robes.length} tone="navy" />
        <StatMetric label="Available" value={available} tone="green" />
        <StatMetric label="Issued" value={issued} />
        <StatMetric label="Maintenance / Missing" value={maintenance} tone={maintenance > 0 ? 'amber' : 'default'} />
      </div>

      {loading ? (
        <div className="h-48 bg-slate-200 rounded-xl animate-pulse" />
      ) : robes.length === 0 ? (
        <EmptyState title="No Robes Logged" description="Add choir robes to begin tracking issuance, returns, and repairs." />
      ) : (
        <div className="bg-white border border-blue-200/80 rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-blue-200/70 text-left text-xs">
                  <th className="px-4 py-3 font-semibold">Robe ID</th>
                  <th className="px-4 py-3 font-semibold">Type & Colour</th>
                  <th className="px-4 py-3 font-semibold">Size</th>
                  <th className="px-4 py-3 font-semibold">Condition</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Assigned Member</th>
                  {isStaff && <th className="px-4 py-3 font-semibold text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {robes.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#12326B]">{r.robeId}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{r.type} · <span className="text-violet-700 font-medium">{r.colour}</span></td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-amber-800">{r.size}</td>
                    <td className="px-4 py-3"><TextStatus status={r.condition} /></td>
                    <td className="px-4 py-3"><TextStatus status={r.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {r.issuedToName ? <span className="font-medium text-emerald-800">{r.issuedToName} ({r.issuedToId})</span> : '—'}
                      {r.dueReturnDate && <div className="text-[11px] font-mono text-amber-700">Due {formatDateGH(r.dueReturnDate)}</div>}
                    </td>
                    {isStaff && (
                      <td className="px-4 py-3 text-right">
                        {r.status === 'Available' && (
                          <SecondaryButton onClick={() => { setIssueTarget(r); setIssueForm({ issuedToName: '', issuedToId: '', dueReturnDate: '' }); }}>Issue</SecondaryButton>
                        )}
                        {r.status === 'Issued' && (
                          <SecondaryButton onClick={() => handleReturn(r)}>Mark Returned</SecondaryButton>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Choir Robe" maxWidth="max-w-md">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelClass}>Robe ID *</label><input required value={form.robeId} onChange={(e) => setForm({ ...form, robeId: e.target.value })} placeholder="RB-005" className={`${inputClass} font-mono`} /></div>
            <div><label className={labelClass}>Size</label><select value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value as Robe['size'] })} className={inputClass}>{['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((s) => <option key={s}>{s}</option>)}</select></div>
          </div>
          <div><label className={labelClass}>Type</label><input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={inputClass} /></div>
          <div><label className={labelClass}>Colour</label><input value={form.colour} onChange={(e) => setForm({ ...form, colour: e.target.value })} className={inputClass} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelClass}>Condition</label><select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value as Robe['condition'] })} className={inputClass}>{['Excellent', 'Good', 'Needs Repair', 'Damaged', 'Missing'].map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className={labelClass}>Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Robe['status'] })} className={inputClass}>{['Available', 'Issued', 'Maintenance', 'Missing'].map((s) => <option key={s}>{s}</option>)}</select></div>
          </div>
          <div><label className={labelClass}>Maintenance Note</label><textarea rows={2} value={form.maintenanceNote} onChange={(e) => setForm({ ...form, maintenanceNote: e.target.value })} className={inputClass} /></div>
          <div className="flex justify-end gap-2"><SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton><PrimaryButton type="submit">Add Robe</PrimaryButton></div>
        </form>
      </Modal>

      <Modal open={Boolean(issueTarget)} onClose={() => setIssueTarget(null)} title={`Issue Robe ${issueTarget?.robeId}`} maxWidth="max-w-md">
        <form onSubmit={handleIssue} className="space-y-4">
          <MemberSelect
            label="Member Full Name"
            idLabel="Membership ID"
            nameValue={issueForm.issuedToName}
            idValue={issueForm.issuedToId}
            onSelect={(m) =>
              setIssueForm((prev) => ({
                ...prev,
                issuedToName: m.fullName,
                issuedToId: m.membershipId,
              }))
            }
          />
          <div><label className={labelClass}>Expected Return Date</label><input type="date" value={issueForm.dueReturnDate} onChange={(e) => setIssueForm({ ...issueForm, dueReturnDate: e.target.value })} className={inputClass} /></div>
          <div className="flex justify-end gap-2"><SecondaryButton onClick={() => setIssueTarget(null)}>Cancel</SecondaryButton><PrimaryButton type="submit">Confirm Issuance</PrimaryButton></div>
        </form>
      </Modal>
    </div>
  );
}
