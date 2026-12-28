import { UserRole } from '../types';
import { addDoc, collection } from 'firebase/firestore';
import { db, auth } from './firebase';

/** Format ISO date (YYYY-MM-DD) or Date object to Ghana standard DD/MM/YYYY */
export function formatDateGH(input?: string | Date | null): string {
  if (!input) return '—';
  if (input instanceof Date) {
    const d = String(input.getDate()).padStart(2, '0');
    const m = String(input.getMonth() + 1).padStart(2, '0');
    const y = input.getFullYear();
    return `${d}/${m}/${y}`;
  }
  const str = String(input).trim();
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  return str;
}

/** Today in YYYY-MM-DD for date inputs (Africa/Accra timezone) */
export function todayISO(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Accra',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

/** Format currency in Ghana Cedis (GHS) */
export function formatGHS(amount?: number | null): string {
  const val = Number(amount || 0);
  return `GHS ${val.toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Generate unique AESDAC Membership ID */
export function generateMembershipId(existingCount: number): string {
  const year = new Date().getFullYear();
  const seq = String(existingCount + 1).padStart(3, '0');
  const rand = Math.floor(Math.random() * 90 + 10);
  return `AESDAC-${year}-${seq}${existingCount > 99 ? rand : ''}`;
}

/** Generate official digital receipt number */
export function generateReceiptNumber(): string {
  const year = new Date().getFullYear();
  const code = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `RCPT-${year}-${code}`;
}

/** Generate a safe Firestore document ID */
export function safeDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
  const ts = Date.now().toString(36);
  const rnd = Math.random().toString(36).substring(2, 8);
  return `${cleanPrefix}_${ts}_${rnd}`;
}

/** Check whether user role belongs to allowed list */
export function canAccess(userRole: UserRole | undefined, allowed: UserRole[]): boolean {
  if (!userRole) return false;
  if (userRole === 'System Administrator') return true;
  return allowed.includes(userRole);
}

/** Compress uploaded image file to a safe base64 JPEG data URL (<= ~180KB) for instant Firestore persistence */
export function compressImageFile(file: File, maxDim = 1000, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not initialize image processor.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

/** Log significant actions into the immutable auditLogs collection */
export async function logAudit(
  module: string,
  action: string,
  details: string,
  actorName?: string
): Promise<void> {
  try {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    await addDoc(collection(db, 'auditLogs'), {
      module: module.slice(0, 60),
      action: action.slice(0, 140),
      details: details.slice(0, 1000),
      actorUid: uid,
      actorName: (actorName || auth.currentUser?.displayName || auth.currentUser?.email || 'User').slice(0, 120),
      timestamp: new Date().toISOString(),
    });
  } catch {
    // Non-blocking audit logging
  }
}

/** Check if a URL is a YouTube embed link */
export function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}`;
      if (u.pathname.startsWith('/embed/')) return url;
    }
  } catch {
    return null;
  }
  return null;
}

/** Initials for avatar fallback */
export function getInitials(name?: string): string {
  if (!name) return 'AC';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

/** Normalize an email address for allowlist document IDs and matching */
export function normalizeEmail(email?: string | null): string {
  return String(email || '').trim().toLowerCase();
}

/** Basic strict email format check matching firestore.rules isValidEmailId */
export function isValidEmailFormat(email?: string | null): boolean {
  const normalized = normalizeEmail(email);
  return (
    normalized.length >= 3 &&
    normalized.length <= 160 &&
    /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(normalized)
  );
}
