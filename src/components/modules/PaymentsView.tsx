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
} from 'firebase/firestore';
import { Check, X, Upload, Download, AlertTriangle, Receipt as ReceiptIcon, Copy, Smartphone, ShieldCheck } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { MOMO_NETWORKS, PAYMENT_PURPOSES, ROLE_GROUPS } from '../../lib/constants';
import { PaymentSubmission, Receipt } from '../../types';
import {
  canAccess,
  compressImageFile,
  formatDateGH,
  formatGHS,
  generateReceiptNumber,
  logAudit,
  safeDocId,
  todayISO,
} from '../../lib/utils';
import { exportReceiptPDF, exportToCSV, exportToExcel } from '../../lib/exports';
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
import { MemberSelect } from '../MemberSelect';

export function PaymentsView() {
  const { userAccount, linkedMember, settings, notify } = useApp();
  const isTreasurer = canAccess(userAccount?.role, ROLE_GROUPS.financeStaff);

  const [tab, setTab] = useState<'submit' | 'verify' | 'receipts'>(isTreasurer ? 'verify' : 'submit');
  const [payments, setPayments] = useState<PaymentSubmission[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({
    memberName: linkedMember?.fullName || userAccount?.displayName || '',
    membershipId: linkedMember?.membershipId || '',
    purpose: PAYMENT_PURPOSES[0],
    customPurpose: '',
    description: '',
    amount: '',
    paymentDate: todayISO(),
    paymentMethod: MOMO_NETWORKS[0].value,
    payerPhone: linkedMember?.whatsapp || linkedMember?.phone || '',
    transactionRef: '',
    evidenceUrl: '',
  });
  const [authorizedConfirmed, setAuthorizedConfirmed] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Treasurer verification modal
  const [reviewItem, setReviewItem] = useState<PaymentSubmission | null>(null);
  const [remarks, setRemarks] = useState('');

  const load = async () => {
    if (!userAccount) return;
    setLoading(true);
    try {
      const pQ = isTreasurer
        ? query(collection(db, 'payments'), limit(300))
        : query(collection(db, 'payments'), where('authUid', '==', userAccount.uid), limit(100));
      const rQ = isTreasurer
        ? query(collection(db, 'receipts'), limit(300))
        : query(collection(db, 'receipts'), where('authUid', '==', userAccount.uid), limit(100));

      const [pSnap, rSnap] = await Promise.all([getDocs(pQ), getDocs(rQ)]);
      setPayments(
        pSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentSubmission, 'id'>) }))
          .sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''))
      );
      setReceipts(
        rSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Receipt, 'id'>) }))
          .sort((a, b) => b.issuedDate.localeCompare(a.issuedDate))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'payments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userAccount?.uid, isTreasurer]);

  const handleEvidence = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 900, 0.72);
      setForm((f) => ({ ...f, evidenceUrl: dataUrl }));
    } catch {
      notify('Could not process screenshot image.', 'error');
    }
  };

  const copyMomoNumber = async () => {
    const text = settings.momoNumber || '';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedNumber(true);
    notify('Choir Mobile Money number copied.', 'success');
    window.setTimeout(() => setCopiedNumber(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userAccount) return;
    const refTrim = form.transactionRef.trim().toUpperCase();
    const amountNum = Number(form.amount);
    const cleanPhoneDigits = form.payerPhone.replace(/\D/g, '');
    if (!amountNum || amountNum <= 0) {
      notify('Please enter a valid payment amount in GHS.', 'error');
      return;
    }
    if (cleanPhoneDigits.length < 9 || cleanPhoneDigits.length > 13) {
      notify('Please enter a valid Mobile Money phone number (e.g. 0241234567).', 'error');
      return;
    }
    if (!authorizedConfirmed) {
      notify('Please authorize the transfer on your phone and tick the confirmation box.', 'error');
      return;
    }
    if (form.purpose === 'OTHER – SPECIFY PAYMENT PURPOSE' && !form.customPurpose.trim()) {
      notify('Please specify the custom payment purpose.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const id = safeDocId('pay');
      const payload = {
        membershipId: (form.membershipId || linkedMember?.membershipId || 'PENDING-ID').toUpperCase(),
        memberName: form.memberName.trim() || userAccount.displayName,
        authUid: userAccount.uid,
        purpose: form.purpose,
        customPurpose: form.purpose === 'OTHER – SPECIFY PAYMENT PURPOSE' ? form.customPurpose.trim() : '',
        description: form.description.trim(),
        amount: amountNum,
        paymentDate: form.paymentDate,
        paymentMethod: form.paymentMethod,
        payerPhone: form.payerPhone.trim().slice(0, 30),
        transactionRef: refTrim,
        evidenceUrl: form.evidenceUrl,
        status: 'Pending Verification' as const,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'payments', id), payload);
      await logAudit(
        'Payments',
        'Submitted MoMo Payment',
        `${payload.memberName} · ${form.paymentMethod} (${payload.payerPhone}) · ${formatGHS(amountNum)} · Ref: ${refTrim}`,
        userAccount.displayName
      );
      setForm((prev) => ({
        ...prev,
        customPurpose: '',
        description: '',
        amount: '',
        transactionRef: '',
        evidenceUrl: '',
      }));
      setAuthorizedConfirmed(false);
      notify('Payment submitted for Treasurer verification. Official receipt will issue after approval.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'payments');
    } finally {
      setSubmitting(false);
    }
  };

  const detectDuplicate = (ref: string, currentId: string): boolean => {
    const clean = ref.trim().toUpperCase();
    return payments.some((p) => p.id !== currentId && p.transactionRef.trim().toUpperCase() === clean);
  };

  const handleDecision = async (decision: 'Approved' | 'Rejected') => {
    if (!reviewItem || !userAccount) return;
    try {
      const receiptNumber = decision === 'Approved' ? generateReceiptNumber() : '';
      await updateDoc(doc(db, 'payments', reviewItem.id), {
        status: decision,
        remarks: remarks.trim() || (decision === 'Approved' ? 'Verified against MoMo statement.' : 'Unable to verify reference.'),
        verifiedBy: userAccount.displayName,
        ...(receiptNumber ? { receiptNumber } : {}),
      });

      if (decision === 'Approved') {
        const finalPurpose =
          reviewItem.purpose === 'OTHER – SPECIFY PAYMENT PURPOSE' && reviewItem.customPurpose
            ? reviewItem.customPurpose
            : reviewItem.purpose;

        // Generate official receipt
        await setDoc(doc(db, 'receipts', safeDocId('rcpt')), {
          receiptNumber,
          paymentId: reviewItem.id,
          membershipId: reviewItem.membershipId,
          memberName: reviewItem.memberName,
          authUid: reviewItem.authUid || '',
          purpose: finalPurpose,
          amount: reviewItem.amount,
          transactionRef: reviewItem.transactionRef,
          issuedDate: todayISO(),
          issuedBy: userAccount.displayName,
        });

        // Record into official Income Ledger
        await setDoc(doc(db, 'income', safeDocId('inc')), {
          type: 'income',
          date: reviewItem.paymentDate || todayISO(),
          category: finalPurpose.includes('Dues') ? finalPurpose : 'Special Programme Contributions',
          description: `Verified MoMo payment (${receiptNumber}): ${reviewItem.description || finalPurpose}`,
          amount: reviewItem.amount,
          paymentMethod: reviewItem.paymentMethod || 'MTN Mobile Money',
          party: `${reviewItem.memberName} (${reviewItem.membershipId})`,
          reference: reviewItem.transactionRef,
          recordedBy: userAccount.displayName,
          approvalStatus: 'Approved',
          createdAt: new Date().toISOString(),
        });

        // Update matching outstanding due automatically if present
        const dueSnap = await getDocs(
          query(collection(db, 'dues'), where('membershipId', '==', reviewItem.membershipId), limit(5))
        );
        const unpaidDue = dueSnap.docs.find((d) => d.data().status !== 'Paid');
        if (unpaidDue) {
          const data = unpaidDue.data();
          const newPaid = Number(data.amountPaid || 0) + Number(reviewItem.amount);
          const dueAmt = Number(data.amountDue || 0);
          await updateDoc(unpaidDue.ref, {
            amountPaid: newPaid,
            status: newPaid >= dueAmt ? 'Paid' : 'Partial',
          });
        }
      }

      await logAudit('Payments', `Payment ${decision}`, `${reviewItem.memberName} · ${formatGHS(reviewItem.amount)} · Ref: ${reviewItem.transactionRef}`, userAccount.displayName);
      setReviewItem(null);
      setRemarks('');
      notify(decision === 'Approved' ? `Payment verified! Receipt ${receiptNumber} issued and ledger updated.` : 'Payment rejected with remarks.', decision === 'Approved' ? 'success' : 'info');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `payments/${reviewItem.id}`);
    }
  };

  const selectedNetwork =
    MOMO_NETWORKS.find((n) => n.value === form.paymentMethod) || MOMO_NETWORKS[0];

  const pendingCount = payments.filter((p) => p.status === 'Pending Verification').length;
  const approvedTotal = payments.filter((p) => p.status === 'Approved').reduce((s, p) => s + p.amount, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mobile Money Payments"
        subtitle="Pay via MTN MoMo, Telecel Cash, or AirtelTigo Money, verify transactions, and download official digital receipts."
        actions={
          isTreasurer && (
            <ExportMenu
              onExcel={() =>
                exportToExcel(
                  'AESDAC_MoMo_Payments',
                  'Payments',
                  payments.map((p) => ({
                    Date: formatDateGH(p.paymentDate),
                    'Membership ID': p.membershipId,
                    Member: p.memberName,
                    Network: p.paymentMethod || '',
                    'Sender Number': p.payerPhone || '',
                    Purpose: p.customPurpose || p.purpose,
                    Amount: p.amount,
                    Reference: p.transactionRef,
                    Status: p.status,
                    Receipt: p.receiptNumber || '',
                  }))
                )
              }
              onCSV={() =>
                exportToCSV(
                  'AESDAC_MoMo_Payments',
                  payments.map((p) => ({
                    Date: formatDateGH(p.paymentDate),
                    'Membership ID': p.membershipId,
                    Member: p.memberName,
                    Network: p.paymentMethod || '',
                    'Sender Number': p.payerPhone || '',
                    Purpose: p.customPurpose || p.purpose,
                    Amount: p.amount,
                    Reference: p.transactionRef,
                    Status: p.status,
                  }))
                )
              }
            />
          )
        }
      />

      {/* Official MoMo Account Banner */}
      <div className="bg-[#122B56] text-white rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <div className="text-xs uppercase tracking-[0.14em] text-[#EBDCB8] mb-1">
            Official Choir Payment Details ({settings.momoNetwork || 'MTN Mobile Money'})
          </div>
          <div className="text-3xl font-mono font-semibold tabular-nums tracking-wide">
            {settings.momoNumber}
          </div>
          <div className="text-sm text-slate-200 mt-1">
            Registered Name: <strong className="text-white">{settings.momoAccountName}</strong> · Currency: GHS
          </div>
        </div>
        <div className="max-w-md bg-white/10 border border-white/20 rounded-lg p-3.5 text-xs text-slate-100 leading-relaxed">
          <strong className="text-[#EBDCB8]">Important Verification Notice:</strong> Before confirming your MoMo PIN, verify the recipient name reads <strong>{settings.momoAccountName}</strong>. Payments are marked received only after verification by the Choir Treasurer.
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatMetric label="Pending Verification" value={pendingCount} tone={pendingCount > 0 ? 'amber' : 'default'} />
        <StatMetric label="Verified Total (GHS)" value={formatGHS(approvedTotal)} tone="green" />
        <StatMetric label="Digital Receipts Issued" value={receipts.length} tone="navy" />
      </div>

      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        <button onClick={() => setTab('submit')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'submit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
          Submit Payment
        </button>
        <button onClick={() => setTab('verify')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'verify' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
          {isTreasurer ? `Treasurer Verification (${pendingCount})` : 'My Submissions'}
        </button>
        <button onClick={() => setTab('receipts')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'receipts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
          Digital Receipts ({receipts.length})
        </button>
      </div>

      {loading ? (
        <div className="h-56 bg-slate-200 rounded-xl animate-pulse" />
      ) : tab === 'submit' ? (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl">
          <div className="grid sm:grid-cols-2 gap-4">
            <MemberSelect
              label="Member Name"
              idLabel="Membership ID"
              nameValue={form.memberName}
              idValue={form.membershipId}
              onSelect={(m) =>
                setForm((prev) => ({
                  ...prev,
                  memberName: m.fullName,
                  membershipId: m.membershipId,
                }))
              }
            />
            <div className="sm:col-span-2">
              <label className={labelClass}>Payment Purpose *</label>
              <select value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} className={inputClass}>
                {PAYMENT_PURPOSES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            {form.purpose === 'OTHER – SPECIFY PAYMENT PURPOSE' && (
              <div className="sm:col-span-2">
                <label className={labelClass}>Specify Payment Purpose *</label>
                <input required value={form.customPurpose} onChange={(e) => setForm({ ...form, customPurpose: e.target.value })} placeholder="Describe the exact purpose of this payment" className={inputClass} />
              </div>
            )}
            <div>
              <label className={labelClass}>Amount Paid (GHS) *</label>
              <input required type="number" min="1" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="e.g. 50.00" className={`${inputClass} font-mono`} />
            </div>
            <div>
              <label className={labelClass}>Payment Date *</label>
              <input required type="date" value={form.paymentDate} onChange={(e) => setForm({ ...form, paymentDate: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Mobile Money Network (Pay From) *</label>
              <select
                required
                value={form.paymentMethod}
                onChange={(e) => {
                  setForm({ ...form, paymentMethod: e.target.value });
                  setAuthorizedConfirmed(false);
                }}
                className={inputClass}
              >
                {MOMO_NETWORKS.map((net) => (
                  <option key={net.value} value={net.value}>
                    {net.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Your Mobile Money Number *</label>
              <input
                required
                type="tel"
                inputMode="tel"
                value={form.payerPhone}
                onChange={(e) => setForm({ ...form, payerPhone: e.target.value })}
                placeholder="e.g. 024 123 4567"
                className={`${inputClass} font-mono`}
              />
            </div>

            {/* Interactive Phone Authorization Guidance Card */}
            <div className={`sm:col-span-2 rounded-xl border bg-gradient-to-br ${selectedNetwork.color} p-4 space-y-3`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#122B56] text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Authorize Payment via {selectedNetwork.label}
                    </div>
                    <div className="text-xs text-slate-600">
                      Dial <strong className="font-mono text-[#122B56]">{selectedNetwork.ussd}</strong> from{' '}
                      <strong className="font-mono text-slate-900">{form.payerPhone.trim() || 'your phone'}</strong> to send{' '}
                      <strong className="font-mono text-emerald-700">{form.amount ? formatGHS(Number(form.amount)) : 'GHS 0.00'}</strong>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copyMomoNumber}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#12326B] bg-white border border-blue-200 rounded-lg hover:bg-blue-50 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedNumber ? 'Copied!' : `Copy ${settings.momoNumber}`}
                </button>
              </div>

              <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 bg-white/75 rounded-lg p-3 border border-slate-200/70">
                {selectedNetwork
                  .steps(settings.momoNumber, settings.momoAccountName, form.amount)
                  .map((step, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
              </ol>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                Complete the transfer and enter your PIN directly on your phone. Automatic push prompts require a live payment gateway (not yet connected), so please enter your SMS Transaction Reference ID below after authorizing.
              </p>

              <label className="flex items-start gap-2 text-xs text-slate-800 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={authorizedConfirmed}
                  onChange={(e) => setAuthorizedConfirmed(e.target.checked)}
                  className="mt-0.5 shrink-0"
                />
                <span>
                  I have authorized this payment from{' '}
                  <strong className="font-mono">{form.payerPhone.trim() || 'my number'}</strong> ({selectedNetwork.value}) and confirmed the recipient name reads{' '}
                  <strong>{settings.momoAccountName}</strong>.
                </span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>Transaction Reference / ID (from SMS after authorizing) *</label>
              <input
                required
                value={form.transactionRef}
                onChange={(e) => setForm({ ...form, transactionRef: e.target.value })}
                placeholder="e.g. MP261226.1012.A12345"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Description / Additional Notes</label>
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional month or programme details" className={inputClass} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Upload Payment Screenshot / Evidence</label>
              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white border border-blue-200 rounded-lg cursor-pointer hover:bg-blue-50 text-[#12326B]">
                  <Upload className="w-3.5 h-3.5" />
                  Attach Screenshot
                  <input type="file" accept="image/*" className="hidden" onChange={handleEvidence} />
                </label>
                {form.evidenceUrl && <span className="text-xs font-medium text-emerald-700">Screenshot attached</span>}
              </div>
            </div>
          </div>
          <div className="pt-2 flex justify-end">
            <PrimaryButton type="submit" disabled={submitting} className="px-6 py-2.5">
              <ShieldCheck className="w-4 h-4" />
              {submitting ? 'Submitting...' : 'Submit Authorized Payment'}
            </PrimaryButton>
          </div>
        </form>
      ) : tab === 'verify' ? (
        payments.length === 0 ? (
          <EmptyState title="No Payment Submissions" description="Submitted Mobile Money payments will appear here for Treasurer verification." />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Member</th>
                    <th className="px-4 py-3 font-medium">Purpose</th>
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    {isTreasurer && <th className="px-4 py-3 font-medium text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => {
                    const isDup = detectDuplicate(p.transactionRef, p.id);
                    return (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">{formatDateGH(p.paymentDate)}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{p.memberName}</div>
                          <div className="text-[11px] font-mono text-slate-500">{p.membershipId}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {p.purpose === 'OTHER – SPECIFY PAYMENT PURPOSE' ? p.customPurpose : p.purpose}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          <div>{p.transactionRef}</div>
                          {(p.paymentMethod || p.payerPhone) && (
                            <div className="text-[11px] font-sans text-slate-500 mt-0.5">
                              {p.paymentMethod || 'Mobile Money'}
                              {p.payerPhone ? ` · ${p.payerPhone}` : ''}
                            </div>
                          )}
                          {isDup && (
                            <div className="text-red-700 flex items-center gap-1 text-[10px] mt-0.5">
                              <AlertTriangle className="w-3 h-3" /> Duplicate Ref
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900 text-right">{formatGHS(p.amount)}</td>
                        <td className="px-4 py-3"><TextStatus status={p.status} /></td>
                        {isTreasurer && (
                          <td className="px-4 py-3 text-right">
                            <SecondaryButton onClick={() => { setReviewItem(p); setRemarks(p.remarks || ''); }}>
                              Review
                            </SecondaryButton>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : receipts.length === 0 ? (
        <EmptyState title="No Verified Receipts Yet" description="Official digital PDF receipts are generated once the Treasurer approves a payment." />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {receipts.map((rcpt) => (
            <div key={rcpt.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span className="font-mono font-medium text-[#122B56]">{rcpt.receiptNumber}</span>
                  <ReceiptIcon className="w-4 h-4 text-[#B4842E]" />
                </div>
                <div className="text-2xl font-mono font-semibold text-slate-900 tabular-nums">{formatGHS(rcpt.amount)}</div>
                <div className="text-sm font-medium text-slate-800 mt-1">{rcpt.memberName}</div>
                <div className="text-xs text-slate-500 mt-0.5">{rcpt.purpose}</div>
                <div className="text-[11px] font-mono text-slate-400 mt-2">
                  Ref: {rcpt.transactionRef} · {formatDateGH(rcpt.issuedDate)}
                </div>
              </div>
              <SecondaryButton
                onClick={() => exportReceiptPDF(rcpt, settings.momoAccountName)}
                className="w-full mt-4"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF Receipt
              </SecondaryButton>
            </div>
          ))}
        </div>
      )}

      {/* Treasurer Verification Modal */}
      <Modal open={Boolean(reviewItem)} onClose={() => setReviewItem(null)} title="Verify Mobile Money Payment">
        {reviewItem && (
          <div className="space-y-4">
            {detectDuplicate(reviewItem.transactionRef, reviewItem.id) && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Warning: This transaction reference matches another payment submission in the system.
              </div>
            )}
            <dl className="grid grid-cols-2 gap-3 text-xs border-b border-slate-100 pb-4">
              <div><dt className="text-slate-500">Member</dt><dd className="font-medium text-slate-900 mt-0.5">{reviewItem.memberName} ({reviewItem.membershipId})</dd></div>
              <div><dt className="text-slate-500">Amount</dt><dd className="font-mono font-semibold text-slate-900 mt-0.5">{formatGHS(reviewItem.amount)}</dd></div>
              <div><dt className="text-slate-500">Network</dt><dd className="font-medium text-slate-900 mt-0.5">{reviewItem.paymentMethod || 'MTN Mobile Money'}</dd></div>
              <div><dt className="text-slate-500">Sender Number</dt><dd className="font-mono text-slate-900 mt-0.5">{reviewItem.payerPhone || '—'}</dd></div>
              <div><dt className="text-slate-500">Purpose</dt><dd className="text-slate-900 mt-0.5">{reviewItem.customPurpose || reviewItem.purpose}</dd></div>
              <div><dt className="text-slate-500">Transaction Ref</dt><dd className="font-mono text-slate-900 mt-0.5">{reviewItem.transactionRef}</dd></div>
              <div><dt className="text-slate-500">Date</dt><dd className="font-mono text-slate-900 mt-0.5">{formatDateGH(reviewItem.paymentDate)}</dd></div>
              <div><dt className="text-slate-500">Current Status</dt><dd className="mt-0.5"><TextStatus status={reviewItem.status} /></dd></div>
            </dl>
            {reviewItem.evidenceUrl && (
              <div>
                <div className="text-xs font-medium text-slate-700 mb-2">Uploaded Evidence</div>
                <SafeImage src={reviewItem.evidenceUrl} alt="Payment proof" className="max-h-64 rounded-lg border border-slate-200 mx-auto object-contain" />
              </div>
            )}
            <div>
              <label className={labelClass}>Verification Remarks</label>
              <textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Confirm statement match or reason for rejection" className={inputClass} />
            </div>
            {reviewItem.status === 'Pending Verification' && (
              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton onClick={() => handleDecision('Rejected')}>
                  <X className="w-3.5 h-3.5 text-red-600" /> Reject Payment
                </SecondaryButton>
                <PrimaryButton onClick={() => handleDecision('Approved')}>
                  <Check className="w-3.5 h-3.5" /> Approve & Issue Receipt
                </PrimaryButton>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
