import React, { useEffect, useState } from 'react';
import { X, Download, FileSpreadsheet, FileText, FileDown, Music2 } from 'lucide-react';
import { getInitials } from '../lib/utils';

export function SafeImage({
  src,
  alt,
  className = '',
  objectPosition,
  zoom,
  fallbackText,
}: {
  src?: string;
  alt: string;
  className?: string;
  objectPosition?: string;
  zoom?: number;
  fallbackText?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#DBEAFE] via-[#EEF2FF] to-[#FEF3C7] text-[#1E3A8A] ${className}`}
      >
        {fallbackText ? (
          <span className="font-semibold tracking-wide text-sm">{getInitials(fallbackText)}</span>
        ) : (
          <Music2 className="w-6 h-6 opacity-60" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      style={
        objectPosition || (zoom && zoom !== 1)
          ? {
              objectPosition: objectPosition || '50% 50%',
              transform: zoom && zoom !== 1 ? `scale(${zoom})` : undefined,
            }
          : undefined
      }
    />
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="page-header-banner relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1E45] via-[#163A76] to-[#1D4E89] px-6 py-5 sm:px-7 sm:py-6 mb-6 shadow-md text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full bg-[#E5B85C]/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-[#E5B85C] via-[#FDE68A] to-[#34D399]"
      />
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-serif font-semibold text-white tracking-tight leading-tight">
            {title}
          </h1>
          {subtitle && <p className="text-xs sm:text-sm text-blue-100/90 mt-1">{subtitle}</p>}
        </div>
        {actions && (
          <div className="flex items-center flex-wrap gap-2 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#08152E]/65 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col bg-white rounded-2xl border border-blue-200/70 shadow-2xl overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative flex items-start justify-between gap-4 px-6 py-4 bg-gradient-to-r from-[#0B1E45] via-[#163A76] to-[#1D4E89] text-white shrink-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-[#E5B85C] via-[#FDE68A] to-[#34D399]"
          />
          <div>
            <h3 className="text-xl font-serif font-semibold text-white">{title}</h3>
            {subtitle && <p className="text-xs text-[#F3D78B] mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto bg-gradient-to-b from-[#F8FAFF] to-white">{children}</div>
      </div>
    </div>
  );
}

export function StatMetric({
  label,
  value,
  note,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  note?: string;
  tone?: 'default' | 'navy' | 'green' | 'amber' | 'red';
}) {
  const styles =
    tone === 'navy'
      ? {
          card: 'from-[#EFF6FF] via-[#F8FBFF] to-white border-blue-200/80',
          bar: 'bg-gradient-to-r from-[#1D4ED8] to-[#3B82F6]',
          value: 'text-[#1E3A8A]',
        }
      : tone === 'green'
      ? {
          card: 'from-[#ECFDF5] via-[#F4FDF9] to-white border-emerald-200/80',
          bar: 'bg-gradient-to-r from-[#059669] to-[#10B981]',
          value: 'text-emerald-800',
        }
      : tone === 'amber'
      ? {
          card: 'from-[#FFFBEB] via-[#FFFDF4] to-white border-amber-200/80',
          bar: 'bg-gradient-to-r from-[#D97706] to-[#F59E0B]',
          value: 'text-amber-800',
        }
      : tone === 'red'
      ? {
          card: 'from-[#FFF1F2] via-[#FFF7F8] to-white border-rose-200/80',
          bar: 'bg-gradient-to-r from-[#E11D48] to-[#F43F5E]',
          value: 'text-rose-800',
        }
      : {
          card: 'from-[#F5F3FF] via-[#FAF9FF] to-white border-violet-200/70',
          bar: 'bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6]',
          value: 'text-[#2E1065]',
        };

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${styles.card} border rounded-xl p-4 shadow-sm transition-shadow hover:shadow-md`}
    >
      <div className={`absolute inset-x-0 top-0 h-1 ${styles.bar}`} />
      <div className="text-xs font-medium text-slate-600">{label}</div>
      <div className={`text-2xl font-mono font-semibold tabular-nums mt-1.5 ${styles.value}`}>
        {value}
      </div>
      {note && <div className="text-xs text-slate-500 mt-1">{note}</div>}
    </div>
  );
}

export function ExportMenu({
  onCSV,
  onExcel,
  onPDF,
  label = 'Export',
}: {
  onCSV?: () => void;
  onExcel?: () => void;
  onPDF?: () => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#12326B] bg-white border border-blue-200 rounded-lg hover:bg-blue-50 hover:border-blue-300 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-[#1D4ED8]" />
        {label}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-1.5 w-44 z-30 bg-white border border-blue-200/80 rounded-xl shadow-xl py-1 overflow-hidden">
            {onExcel && (
              <button
                onClick={() => {
                  setOpen(false);
                  onExcel();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Export Excel (.xlsx)
              </button>
            )}
            {onCSV && (
              <button
                onClick={() => {
                  setOpen(false);
                  onCSV();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-800 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-blue-600" />
                Export CSV (.csv)
              </button>
            )}
            {onPDF && (
              <button
                onClick={() => {
                  setOpen(false);
                  onPDF();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-800 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-rose-600" />
                Export PDF (.pdf)
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="border-2 border-dashed border-blue-200/90 rounded-2xl bg-gradient-to-br from-[#F4F8FF] via-white to-[#FBF7EE] px-6 py-12 text-center">
      <h4 className="text-base font-serif font-semibold text-[#12326B]">{title}</h4>
      <p className="text-sm text-slate-600 max-w-md mx-auto mt-1 mb-4">{description}</p>
      {action}
    </div>
  );
}

export function TextStatus({
  status,
  className = '',
}: {
  status: string;
  className?: string;
}) {
  const s = status.toUpperCase();
  let color = 'text-slate-600';
  if (
    ['ACTIVE', 'PRESENT', 'APPROVED', 'PAID', 'CURRENT', 'COMPLETED', 'AVAILABLE', 'EXCELLENT', 'GOOD', 'RESOLVED'].includes(s)
  ) {
    color = 'text-emerald-700';
  } else if (
    ['LATE', 'PARTIAL', 'PENDING', 'PENDING VERIFICATION', 'UPCOMING', 'SCHEDULED', 'MAINTENANCE', 'NEEDS REPAIR', 'UNDER INVESTIGATION', 'HEARING SCHEDULED', 'PLANNED'].includes(s)
  ) {
    color = 'text-amber-700';
  } else if (
    ['ABSENT', 'REJECTED', 'SUSPENDED', 'UNPAID', 'CANCELLED', 'DAMAGED', 'MISSING', 'DECLINED', 'OPEN', 'APPEALED'].includes(s)
  ) {
    color = 'text-rose-700';
  }
  return <span className={`font-semibold text-xs ${color} ${className}`}>{status}</span>;
}

export function PrimaryButton({
  children,
  onClick,
  type = 'button',
  disabled = false,
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`btn-primary-action inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#12326B] via-[#1D4ED8] to-[#2563EB] rounded-lg hover:from-[#0F2652] hover:via-[#1E40AF] hover:to-[#1D4ED8] shadow-sm shadow-blue-700/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  onClick,
  type = 'button',
  disabled = false,
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#12326B] bg-white border border-blue-200 rounded-lg hover:bg-blue-50 hover:border-blue-300 disabled:opacity-50 transition-all whitespace-nowrap shrink-0 cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

export const inputClass =
  'w-full px-3 py-2 text-sm text-slate-900 bg-white border border-blue-200/90 rounded-lg hover:border-blue-300 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)]';

export const labelClass = 'block text-xs font-semibold text-[#1E3A6E] mb-1';
