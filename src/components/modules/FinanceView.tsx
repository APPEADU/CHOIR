import React, { useEffect, useState } from 'react';
import { collection, doc, getDocs, limit, query, setDoc } from 'firebase/firestore';
import { Plus } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../../lib/constants';
import { FinancialTransaction, MemberDue } from '../../types';
import { formatDateGH, formatGHS, logAudit, safeDocId, todayISO } from '../../lib/utils';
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

export function FinanceView() {
  const { userAccount, notify } = useApp();
  const [tab, setTab] = useState<'cashbook' | 'income' | 'expense' | 'dues'>('cashbook');
  const [income, setIncome] = useState<FinancialTransaction[]>([]);
  const [expenses, setExpenses] = useState<FinancialTransaction[]>([]);
  const [dues, setDues] = useState<MemberDue[]>([]);
  const [loading, setLoading] = useState(true);

  const [txOpen, setTxOpen] = useState<'income' | 'expense' | null>(null);
  const [txForm, setTxForm] = useState({
    date: todayISO(),
    category: '',
    description: '',
    amount: '',
    paymentMethod: 'MTN Mobile Money',
    party: '',
    reference: '',
  });

  const [dueOpen, setDueOpen] = useState(false);
  const [dueForm, setDueForm] = useState({
    membershipId: '',
    memberName: '',
    title: `${new Date().getFullYear()} Annual Choir Dues`,
    period: String(new Date().getFullYear()),
    amountDue: '240',
    amountPaid: '0',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [iSnap, eSnap, dSnap] = await Promise.all([
        getDocs(query(collection(db, 'income'), limit(300))),
        getDocs(query(collection(db, 'expenses'), limit(300))),
        getDocs(query(collection(db, 'dues'), limit(300))),
      ]);
      setIncome(iSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialTransaction, 'id'>) })).sort((a, b) => b.date.localeCompare(a.date)));
      setExpenses(eSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialTransaction, 'id'>) })).sort((a, b) => b.date.localeCompare(a.date)));
      setDues(dSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MemberDue, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'income');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openTx = (type: 'income' | 'expense') => {
    setTxOpen(type);
    setTxForm({
      date: todayISO(),
      category: type === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
      description: '',
      amount: '',
      paymentMethod: 'MTN Mobile Money',
      party: '',
      reference: '',
    });
  };

  const saveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txOpen) return;
    const amt = Number(txForm.amount);
    if (!amt || amt <= 0) {
      notify('Enter a valid amount in GHS.', 'error');
      return;
    }
    try {
      const col = txOpen === 'income' ? 'income' : 'expenses';
      await setDoc(doc(db, col, safeDocId(txOpen)), {
        type: txOpen,
        date: txForm.date,
        category: txForm.category,
        description: txForm.description.trim(),
        amount: amt,
        paymentMethod: txForm.paymentMethod,
        party: txForm.party.trim(),
        reference: txForm.reference.trim(),
        recordedBy: userAccount?.displayName || 'Treasurer',
        approvalStatus: 'Approved',
        createdAt: new Date().toISOString(),
      });
      await logAudit('Finance', `Recorded ${txOpen}`, `${txForm.category}: ${formatGHS(amt)}`, userAccount?.displayName);
      setTxOpen(null);
      notify(`${txOpen === 'income' ? 'Income' : 'Expenditure'} recorded in ledger.`, 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, txOpen);
    }
  };

  const saveDue = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const amountDue = Number(dueForm.amountDue || 0);
      const amountPaid = Number(dueForm.amountPaid || 0);
      const status = amountPaid >= amountDue ? 'Paid' : amountPaid > 0 ? 'Partial' : 'Unpaid';
      await setDoc(doc(db, 'dues', safeDocId('due')), {
        membershipId: dueForm.membershipId.toUpperCase(),
        memberName: dueForm.memberName.trim(),
        title: dueForm.title.trim(),
        period: dueForm.period.trim(),
        amountDue,
        amountPaid,
        status,
      });
      setDueOpen(false);
      notify('Member due assessed.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'dues');
    }
  };

  const totalIncome = income.filter((i) => i.approvalStatus === 'Approved').reduce((s, x) => s + Number(x.amount), 0);
  const totalExpense = expenses.filter((i) => i.approvalStatus === 'Approved').reduce((s, x) => s + Number(x.amount), 0);
  const balance = totalIncome - totalExpense;
  const totalOutstanding = dues.reduce((s, d) => s + Math.max(0, d.amountDue - d.amountPaid), 0);

  const cashbook = [...income, ...expenses].sort((a, b) => b.date.localeCompare(a.date));
  const exportRows = cashbook.map((t) => ({
    Date: formatDateGH(t.date),
    Type: t.type.toUpperCase(),
    Category: t.category,
    Description: t.description,
    'Payer / Recipient': t.party || '',
    Method: t.paymentMethod || '',
    Reference: t.reference || '',
    'Amount (GHS)': t.type === 'income' ? t.amount : -t.amount,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Management & Ledgers"
        subtitle="Track income, expenditure, cashbook balance, and outstanding member dues in Ghana Cedis (GHS)."
        actions={
          <>
            <ExportMenu
              onExcel={() => exportToExcel('AESDAC_Financial_Statement', 'Cashbook', exportRows)}
              onCSV={() => exportToCSV('AESDAC_Financial_Statement', exportRows)}
              onPDF={() =>
                exportToPDF(
                  'AESDAC_Financial_Statement',
                  'Choir Financial Cashbook',
                  `Income: ${formatGHS(totalIncome)} · Expenditure: ${formatGHS(totalExpense)} · Balance: ${formatGHS(balance)}`,
                  ['Date', 'Type', 'Category', 'Description', 'Method', 'Amount (GHS)'],
                  cashbook.map((t) => [
                    formatDateGH(t.date),
                    t.type.toUpperCase(),
                    t.category,
                    t.description,
                    t.paymentMethod || '—',
                    t.type === 'income' ? `+${t.amount.toFixed(2)}` : `-${t.amount.toFixed(2)}`,
                  ])
                )
              }
            />
            <SecondaryButton onClick={() => openTx('expense')}>
              <Plus className="w-3.5 h-3.5" /> Record Expense
            </SecondaryButton>
            <PrimaryButton onClick={() => openTx('income')}>
              <Plus className="w-3.5 h-3.5" /> Record Income
            </PrimaryButton>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatMetric label="Total Income" value={formatGHS(totalIncome)} tone="green" />
        <StatMetric label="Total Expenditure" value={formatGHS(totalExpense)} tone="red" />
        <StatMetric label="Available Balance" value={formatGHS(balance)} tone="navy" />
        <StatMetric label="Outstanding Dues" value={formatGHS(totalOutstanding)} tone={totalOutstanding > 0 ? 'amber' : 'default'} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-gradient-to-r from-[#E6EEFC] to-[#FBF3E0] border border-blue-200/70 rounded-xl shadow-sm">
          {(['cashbook', 'income', 'expense', 'dues'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg capitalize cursor-pointer transition-colors ${tab === t ? 'bg-gradient-to-r from-[#12326B] to-[#1D4ED8] text-white shadow-sm' : 'text-slate-700 hover:bg-white/70'}`}>
              {t === 'dues' ? 'Member Dues' : t}
            </button>
          ))}
        </div>
        {tab === 'dues' && (
          <SecondaryButton onClick={() => setDueOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> Assess Due
          </SecondaryButton>
        )}
      </div>

      {loading ? (
        <div className="h-56 bg-slate-200 rounded-xl animate-pulse" />
      ) : tab === 'dues' ? (
        dues.length === 0 ? (
          <EmptyState title="No Dues Records" description="Assess annual or monthly choir dues to monitor outstanding balances." />
        ) : (
          <div className="bg-white border border-blue-200/80 rounded-xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-blue-200/70 text-left text-xs">
                    <th className="px-4 py-3 font-semibold">Member</th>
                    <th className="px-4 py-3 font-semibold">Assessment</th>
                    <th className="px-4 py-3 font-semibold text-right">Due</th>
                    <th className="px-4 py-3 font-semibold text-right">Paid</th>
                    <th className="px-4 py-3 font-semibold text-right">Balance</th>
                    <th className="px-4 py-3 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dues.map((d) => (
                    <tr key={d.id}>
                      <td className="px-4 py-3"><div className="font-semibold text-[#12326B]">{d.memberName}</div><div className="text-[11px] font-mono text-blue-700/80">{d.membershipId}</div></td>
                      <td className="px-4 py-3 text-xs text-slate-700">{d.title}</td>
                      <td className="px-4 py-3 font-mono text-xs text-right">{formatGHS(d.amountDue)}</td>
                      <td className="px-4 py-3 font-mono text-xs text-right font-semibold text-emerald-700">{formatGHS(d.amountPaid)}</td>
                      <td className="px-4 py-3 font-mono text-xs text-right font-semibold text-amber-800">{formatGHS(Math.max(0, d.amountDue - d.amountPaid))}</td>
                      <td className="px-4 py-3 text-right"><TextStatus status={d.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        (() => {
          const rows = tab === 'cashbook' ? cashbook : tab === 'income' ? income : expenses;
          return rows.length === 0 ? (
            <EmptyState title="No Transactions Recorded" description="Record choir income or approved expenses to maintain the cashbook." />
          ) : (
            <div className="bg-white border border-blue-200/80 rounded-xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-blue-200/70 text-left text-xs">
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Category</th>
                      <th className="px-4 py-3 font-medium">Description</th>
                      <th className="px-4 py-3 font-medium">Payer / Recipient</th>
                      <th className="px-4 py-3 font-medium">Reference</th>
                      <th className="px-4 py-3 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">{formatDateGH(t.date)}</td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-800">{t.category}</td>
                        <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">{t.description}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{t.party || '—'}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">{t.reference || '—'}</td>
                        <td className={`px-4 py-3 font-mono text-xs font-semibold text-right ${t.type === 'income' ? 'text-emerald-700' : 'text-red-700'}`}>
                          {t.type === 'income' ? '+' : '-'}{formatGHS(t.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()
      )}

      {/* Transaction Modal */}
      <Modal open={Boolean(txOpen)} onClose={() => setTxOpen(null)} title={txOpen === 'income' ? 'Record Income Transaction' : 'Record Expenditure Transaction'}>
        <form onSubmit={saveTx} className="space-y-4">
          <div className={`grid sm:grid-cols-2 gap-4 rounded-xl border p-4 ${txOpen === 'income' ? 'bg-gradient-to-br from-[#ECFDF5] to-white border-emerald-200/80' : 'bg-gradient-to-br from-[#FFF1F2] to-white border-rose-200/80'}`}>
            <div><label className={labelClass}>Date *</label><input type="date" required value={txForm.date} onChange={(e) => setTxForm({ ...txForm, date: e.target.value })} className={inputClass} /></div>
            <div>
              <label className={labelClass}>Category *</label>
              <select value={txForm.category} onChange={(e) => setTxForm({ ...txForm, category: e.target.value })} className={inputClass}>
                {(txOpen === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div><label className={labelClass}>Amount (GHS) *</label><input type="number" step="0.01" min="0.01" required value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} className={`${inputClass} font-mono`} /></div>
            <div>
              <label className={labelClass}>Payment Method</label>
              <select value={txForm.paymentMethod} onChange={(e) => setTxForm({ ...txForm, paymentMethod: e.target.value })} className={inputClass}>
                <option value="MTN Mobile Money">MTN Mobile Money</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
            <div><label className={labelClass}>{txOpen === 'income' ? 'Payer' : 'Recipient'}</label><input value={txForm.party} onChange={(e) => setTxForm({ ...txForm, party: e.target.value })} className={inputClass} /></div>
            <div><label className={labelClass}>Reference Number</label><input value={txForm.reference} onChange={(e) => setTxForm({ ...txForm, reference: e.target.value })} className={`${inputClass} font-mono`} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Description *</label><textarea required rows={2} value={txForm.description} onChange={(e) => setTxForm({ ...txForm, description: e.target.value })} className={inputClass} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setTxOpen(null)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Transaction</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Assess Due Modal */}
      <Modal open={dueOpen} onClose={() => setDueOpen(false)} title="Assess Member Due" maxWidth="max-w-md">
        <form onSubmit={saveDue} className="space-y-4">
          <MemberSelect
            label="Member Name"
            idLabel="Membership ID"
            nameValue={dueForm.memberName}
            idValue={dueForm.membershipId}
            onSelect={(m) =>
              setDueForm((prev) => ({
                ...prev,
                memberName: m.fullName,
                membershipId: m.membershipId,
              }))
            }
          />
          <div><label className={labelClass}>Title *</label><input required value={dueForm.title} onChange={(e) => setDueForm({ ...dueForm, title: e.target.value })} className={inputClass} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelClass}>Amount Due (GHS)</label><input type="number" required value={dueForm.amountDue} onChange={(e) => setDueForm({ ...dueForm, amountDue: e.target.value })} className={`${inputClass} font-mono`} /></div>
            <div><label className={labelClass}>Already Paid (GHS)</label><input type="number" value={dueForm.amountPaid} onChange={(e) => setDueForm({ ...dueForm, amountPaid: e.target.value })} className={`${inputClass} font-mono`} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setDueOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Assessment</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
