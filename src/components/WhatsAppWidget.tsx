import { useEffect, useRef, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';

interface WhatsAppContact {
  role: string;
  displayPhone: string;
  waDigits: string;
  note: string;
}

const WHATSAPP_CONTACTS: WhatsAppContact[] = [
  {
    role: 'System Administrator',
    displayPhone: '+233 207615941',
    waDigits: '233207615941',
    note: 'Portal access & technical support',
  },
  {
    role: 'Choir Leader',
    displayPhone: '+233 550509991',
    waDigits: '233550509991',
    note: 'General choir inquiries & leadership',
  },
  {
    role: 'Choir Secretary',
    displayPhone: '+233 549762761',
    waDigits: '233549762761',
    note: 'Membership, programmes & correspondence',
  },
  {
    role: 'Choir Director',
    displayPhone: '+233 559196717',
    waDigits: '233559196717',
    note: 'Music ministry & rehearsals',
  },
  {
    role: 'Choir Treasurer',
    displayPhone: '+233 557831927',
    waDigits: '233557831927',
    note: 'Dues, contributions & payment inquiries',
  },
];

function WhatsAppIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.68-1.42 1.31-1.95 1.39-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.21-4.96-4.41-.14-.2-1.18-1.57-1.18-2.99 0-1.42.75-2.12 1.01-2.41.27-.29.58-.36.78-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.51-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.35 1.45.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.19-.29.39-.24.65-.15.27.1 1.69.8 1.98.94.29.15.48.22.56.34.07.12.07.7-.17 1.38z" />
    </svg>
  );
}

export function WhatsAppWidget() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label="Choose a choir contact on WhatsApp"
          className="w-[calc(100vw-2.5rem)] max-w-xs bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
        >
          <div className="bg-[#122B56] px-4 py-3.5 text-white flex items-start justify-between gap-3">
            <div>
              <div className="font-serif text-lg font-semibold leading-tight">
                Message AESDAC Choir
              </div>
              <p className="text-[11px] text-[#EBDCB8] mt-0.5">
                Select who you would like to chat with on WhatsApp
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp contact menu"
              className="p-1 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {WHATSAPP_CONTACTS.map((c) => {
              const greeting = encodeURIComponent(
                `Hello AESDAC Choir ${c.role}, I would like to make an inquiry.`
              );
              return (
                <a
                  key={c.role}
                  href={`https://wa.me/${c.waDigits}?text=${greeting}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-emerald-50/70 transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-[#25D366]/15 text-[#15803D] flex items-center justify-center shrink-0">
                      <WhatsAppIcon className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 group-hover:text-[#122B56] truncate">
                        {c.role}
                      </div>
                      <div className="text-[11px] font-mono text-slate-600">
                        {c.displayPhone}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{c.note}</div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#15803D] shrink-0" />
                </a>
              );
            })}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? 'Close WhatsApp contacts' : 'Contact AESDAC Choir on WhatsApp'}
        title={open ? 'Close' : 'Contact us on WhatsApp'}
        className="w-11 h-11 inline-flex items-center justify-center rounded-full bg-[#25D366] hover:bg-[#1FB857] text-white shadow-md shadow-slate-900/20 transition-colors cursor-pointer"
      >
        {open ? (
          <X className="w-5 h-5" />
        ) : (
          <WhatsAppIcon className="w-5 h-5" />
        )}
      </button>
    </div>
  );
}
