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
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F4F7FB] to-[#E8EEF7] text-[#122B56] ${className}`}
      >
        {fallbackText ? (
          <span className="font-semibold tracking-wide text-sm">{getInitials(fallbackText)}</span>
        ) : (
          <Music2 className="w-6 h-6 opacity-50" />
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
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
      <div>
        <h1 className="text-3xl font-serif font-semibold text-slate-900 tracking-tight leading-tight">
          {title}
        </h1>
        {subtitle && <p className="text-sm text-slate-600 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center flex-wrap gap-2 shrink-0">{actions}</div>}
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h3 className="text-xl font-serif font-semibold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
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
  const valueTone =
    tone === 'navy'
      ? 'text-[#122B56]'
      : tone === 'green'
      ? 'text-emerald-700'
      : tone === 'amber'
      ? 'text-amber-700'
      : tone === 'red'
      ? 'text-red-700'
      : 'text-slate-900';

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`text-2xl font-mono font-semibold tabular-nums mt-1.5 ${valueTone}`}>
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
        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        {label}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-1.5 w-44 z-30 bg-white border border-slate-200 rounded-lg shadow-lg py-1">
            {onExcel && (
              <button
                onClick={() => {
                  setOpen(false);
                  onExcel();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                Export Excel (.xlsx)
              </button>
            )}
            {onCSV && (
              <button
                onClick={() => {
                  setOpen(false);
                  onCSV();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-slate-600" />
                Export CSV (.csv)
              </button>
            )}
            {onPDF && (
              <button
                onClick={() => {
                  setOpen(false);
                  onPDF();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-red-700" />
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
    <div className="border border-dashed border-slate-300 rounded-xl bg-slate-50/50 px-6 py-12 text-center">
      <h4 className="text-base font-semibold text-slate-800">{title}</h4>
      <p className="text-sm text-slate-500 max-w-md mx-auto mt-1 mb-4">{description}</p>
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
  if (['ACTIVE', 'PRESENT', 'APPROVED', 'PAID', 'CURRENT', 'COMPLETED', 'AVAILABLE', 'EXCELLENT', 'GOOD', 'RESOLVED'].includes(s)) {
    color = 'text-emerald-700';
  } else if (['LATE', 'PARTIAL', 'PENDING', 'PENDING VERIFICATION', 'UPCOMING', 'SCHEDULED', 'MAINTENANCE', 'NEEDS REPAIR', 'UNDER INVESTIGATION', 'HEARING SCHEDULED', 'PLANNED'].includes(s)) {
    color = 'text-amber-700';
  } else if (['ABSENT', 'REJECTED', 'SUSPENDED', 'UNPAID', 'CANCELLED', 'DAMAGED', 'MISSING', 'DECLINED', 'OPEN', 'APPEALED'].includes(s)) {
    color = 'text-red-700';
  }
  return <span className={`font-medium text-xs ${color} ${className}`}>{status}</span>;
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
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#122B56] rounded-lg hover:bg-[#1A3A70] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer ${className}`}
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
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

export const inputClass =
  'w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#122B56]/25 focus:border-[#122B56] transition-colors';

export const labelClass = 'block text-xs font-medium text-slate-700 mb-1';
