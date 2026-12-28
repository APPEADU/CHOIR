import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Award,
  CalendarDays,
  ClipboardCheck,
  Wallet,
  Smartphone,
  Music,
  Shirt,
  FileText,
  Megaphone,
  HeartHandshake,
  ShieldAlert,
  Camera,
  Images,
  Archive,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Home,
  KeyRound,
  Eye,
  BookOpenText,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppRoute, UserRole } from '../types';
import { ALL_ROLES, DEFAULT_IMAGES, ROLE_GROUPS } from '../lib/constants';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import { canAccess } from '../lib/utils';
import { Modal, PrimaryButton, SecondaryButton, SafeImage, inputClass, labelClass } from './UI';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  roles?: UserRole[]; // undefined means all authenticated users
  group: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, iconColor: 'text-sky-300', group: 'Overview' },
  { id: 'announcements', label: 'Announcements', icon: Megaphone, iconColor: 'text-amber-300', group: 'Overview' },
  { id: 'members', label: 'Members', icon: Users, iconColor: 'text-blue-300', group: 'People & Governance', roles: [...ROLE_GROUPS.memberManagers, ...ROLE_GROUPS.financeStaff, ...ROLE_GROUPS.attendanceStaff, ...ROLE_GROUPS.robeStaff, ...ROLE_GROUPS.welfareStaff] },
  { id: 'leadership', label: 'Leadership', icon: Award, iconColor: 'text-yellow-300', group: 'People & Governance' },
  { id: 'programmes', label: 'Programmes', icon: CalendarDays, iconColor: 'text-violet-300', group: 'Worship & Operations' },
  { id: 'attendance', label: 'Rehearsals & Attendance', icon: ClipboardCheck, iconColor: 'text-teal-300', group: 'Worship & Operations' },
  { id: 'music', label: 'Music Library', icon: Music, iconColor: 'text-pink-300', group: 'Worship & Operations' },
  { id: 'worship-resources', label: 'Sabbath School & Hymnal', icon: BookOpenText, iconColor: 'text-amber-300', group: 'Worship & Operations' },
  { id: 'robes', label: 'Choir Robes', icon: Shirt, iconColor: 'text-cyan-300', group: 'Worship & Operations' },
  { id: 'payments', label: 'Mobile Money Payments', icon: Smartphone, iconColor: 'text-amber-300', group: 'Finance & Care' },
  { id: 'finance', label: 'Finance & Ledgers', icon: Wallet, iconColor: 'text-emerald-300', group: 'Finance & Care', roles: ROLE_GROUPS.financeStaff },
  { id: 'welfare', label: 'Welfare Care', icon: HeartHandshake, iconColor: 'text-rose-300', group: 'Finance & Care', roles: ROLE_GROUPS.welfareStaff },
  { id: 'meetings', label: 'Meetings & Minutes', icon: FileText, iconColor: 'text-indigo-300', group: 'Administration' },
  { id: 'disciplinary', label: 'Disciplinary Cases', icon: ShieldAlert, iconColor: 'text-red-300', group: 'Administration', roles: ROLE_GROUPS.disciplinaryStaff },
  { id: 'gallery-members', label: 'Members Gallery', icon: Camera, iconColor: 'text-fuchsia-300', group: 'Galleries & Heritage' },
  { id: 'gallery-events', label: 'Events Gallery', icon: Images, iconColor: 'text-orange-300', group: 'Galleries & Heritage' },
  { id: 'gallery-archives', label: 'History & Archives', icon: Archive, iconColor: 'text-[#F3D78B]', group: 'Galleries & Heritage' },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3, iconColor: 'text-emerald-300', group: 'System', roles: [...ROLE_GROUPS.executive, ...ROLE_GROUPS.attendanceStaff, ...ROLE_GROUPS.financeStaff] },
  { id: 'settings', label: 'System & Branding', icon: Settings, iconColor: 'text-sky-300', group: 'System', roles: ['System Administrator'] },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const {
    firebaseUser,
    emailVerified,
    userAccount,
    linkedMember,
    isActualAdmin,
    previewRole,
    setPreviewRole,
    settings,
    route,
    setRoute,
    logout,
    changePassword,
    sendVerificationEmail,
    reloadAndRefreshAuth,
    notify,
  } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);

  const needsAdminEmailVerification =
    Boolean(firebaseUser?.email) &&
    firebaseUser!.email!.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
    !emailVerified;

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.roles || canAccess(userAccount?.role, item.roles)
  );
  const groups = Array.from(new Set(visibleItems.map((i) => i.group)));
  const currentLabel = NAV_ITEMS.find((i) => i.id === route)?.label || 'Dashboard';

  const handlePwSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.length < 6) {
      notify('Password must be at least 6 characters.', 'error');
      return;
    }
    if (newPw !== confirmPw) {
      notify('Passwords do not match.', 'error');
      return;
    }
    setPwSaving(true);
    try {
      await changePassword(newPw);
      setPwOpen(false);
      setNewPw('');
      setConfirmPw('');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to update password.', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#08152E] via-[#0F2652] to-[#0A1833] text-slate-200">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          onClick={() => {
            setRoute('home');
            setSidebarOpen(false);
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <img
            src={settings.logoUrl || DEFAULT_IMAGES.logo}
            alt={settings.choirName}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full object-contain bg-white p-0.5 shrink-0"
          />
          <div className="leading-tight min-w-0">
            <div className="font-serif text-base font-semibold text-white truncate">
              {settings.choirName}
            </div>
            <div className="text-[10px] text-[#EBDCB8] truncate">Ashongman Estate SDA</div>
          </div>
        </button>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 text-slate-300 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((grp) => (
          <div key={grp}>
            <div className="px-3 text-[11px] font-semibold text-[#F3D78B]/80 tracking-wide mb-1.5">{grp}</div>
            <div className="space-y-0.5">
              {visibleItems
                .filter((i) => i.group === grp)
                .map((item) => {
                  const Icon = item.icon;
                  const active = route === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setRoute(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-[#2563EB]/90 via-[#1D4ED8] to-[#1A3A70] text-white shadow-sm ring-1 ring-[#FDE68A]/35'
                          : 'text-slate-200 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FDE68A]' : item.iconColor}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-1 shrink-0">
        <button
          onClick={() => {
            setRoute('home');
            setSidebarOpen(false);
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white rounded-lg cursor-pointer"
        >
          <Home className="w-4 h-4 text-slate-400" />
          Public Homepage
        </button>
        <button
          onClick={() => setPwOpen(true)}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white rounded-lg cursor-pointer"
        >
          <KeyRound className="w-4 h-4 text-slate-400" />
          Change Password
        </button>
        <button
          onClick={logout}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-950/50 hover:text-red-200 rounded-lg cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-[#EEF3FA] via-[#F7F9FC] to-[#F7F3EA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 max-w-[85vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              Portal <span className="mx-1.5 text-blue-300">/</span>
              <span className="font-semibold text-[#12326B]">{currentLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isActualAdmin && (
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <Eye className="w-3.5 h-3.5 text-[#122B56] shrink-0" />
                <label htmlFor="preview-role-select" className="hidden md:inline text-[11px] font-medium text-slate-600 whitespace-nowrap">
                  Preview as
                </label>
                <select
                  id="preview-role-select"
                  value={previewRole || 'System Administrator'}
                  onChange={(e) => {
                    const next = e.target.value as UserRole;
                    setPreviewRole(next === 'System Administrator' ? null : next);
                    if (route === 'settings' && next !== 'System Administrator') {
                      setRoute('dashboard');
                    }
                  }}
                  className="bg-transparent text-xs font-medium text-[#122B56] focus:outline-none cursor-pointer max-w-[140px] sm:max-w-none"
                  aria-label="Preview portal as role"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r === 'System Administrator' ? 'Admin (Actual)' : r}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="hidden sm:block text-right leading-tight">
              <div className="text-xs font-semibold text-slate-900">{userAccount?.displayName}</div>
              <div className="text-[11px] text-slate-500">
                {previewRole ? `${previewRole} (Preview)` : userAccount?.role}
              </div>
            </div>
            <div className="w-9 h-9 rounded-full overflow-hidden border border-slate-200 shrink-0">
              <SafeImage
                src={linkedMember?.photoUrl || userAccount?.photoUrl}
                alt={userAccount?.displayName || 'User'}
                fallbackText={userAccount?.displayName}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </header>

        <main className="portal-main flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          {isActualAdmin && previewRole && (
            <div className="mb-6 rounded-xl border border-[#B4842E]/40 bg-[#FBF6EB] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#5E4312]">
                <Eye className="w-4 h-4 text-[#B4842E] shrink-0" />
                <span>
                  Previewing portal layout as <strong className="font-semibold">{previewRole}</strong>. Database permissions remain System Administrator.
                </span>
              </div>
              <SecondaryButton onClick={() => setPreviewRole(null)} className="py-1.5 px-3 text-xs">
                Exit Preview
              </SecondaryButton>
            </div>
          )}
          {needsAdminEmailVerification && (
            <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-xs text-amber-950 leading-relaxed">
                <strong className="font-semibold">Administrator email verification required.</strong>{' '}
                Your account ({firebaseUser?.email}) is signed in, but your email is not yet verified. Verify your email (or sign in with Google) to unlock System Administrator permissions.
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <SecondaryButton
                  disabled={verifyBusy}
                  onClick={async () => {
                    setVerifyBusy(true);
                    try {
                      await sendVerificationEmail();
                    } catch (err: unknown) {
                      notify(err instanceof Error ? err.message : 'Unable to send verification email.', 'error');
                    } finally {
                      setVerifyBusy(false);
                    }
                  }}
                >
                  Send Link
                </SecondaryButton>
                <PrimaryButton
                  disabled={verifyBusy}
                  onClick={async () => {
                    setVerifyBusy(true);
                    try {
                      await reloadAndRefreshAuth();
                    } catch (err: unknown) {
                      notify(err instanceof Error ? err.message : 'Unable to refresh verification status.', 'error');
                    } finally {
                      setVerifyBusy(false);
                    }
                  }}
                >
                  I Have Verified
                </PrimaryButton>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>

      <Modal open={pwOpen} onClose={() => setPwOpen(false)} title="Change Account Password" maxWidth="max-w-sm">
        <form onSubmit={handlePwSubmit} className="space-y-4">
          <div>
            <label className={labelClass}>New Password</label>
            <input type="password" required value={newPw} onChange={(e) => setNewPw(e.target.value)} className={inputClass} placeholder="At least 6 characters" />
          </div>
          <div>
            <label className={labelClass}>Confirm New Password</label>
            <input type="password" required value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} className={inputClass} />
          </div>
          <p className="text-xs text-slate-500">
            Applies to Email/Password accounts. Google Sign-In accounts manage passwords via Google.
          </p>
          <PrimaryButton type="submit" disabled={pwSaving} className="w-full py-2.5">
            {pwSaving ? 'Updating...' : 'Update Password'}
          </PrimaryButton>
        </form>
      </Modal>
    </div>
  );
}
