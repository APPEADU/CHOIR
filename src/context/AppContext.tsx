import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  collection,
  query,
  where,
  limit,
  getDocs,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  BOOTSTRAPPED_ADMIN_EMAIL,
  testConnection,
} from '../lib/firebase';
import { DEFAULT_SETTINGS } from '../lib/constants';
import { AppRoute, ChoirMember, SystemSettings, UserAccount, UserRole } from '../types';
import { logAudit, normalizeEmail, isValidEmailFormat } from '../lib/utils';
import { setExportBranding } from '../lib/exports';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

interface Toast {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  emailVerified: boolean;
  userAccount: UserAccount | null;
  isActualAdmin: boolean;
  previewRole: UserRole | null;
  setPreviewRole: (role: UserRole | null) => void;
  linkedMember: ChoirMember | null;
  settings: SystemSettings;
  route: AppRoute;
  setRoute: (route: AppRoute) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  signInGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  reloadAndRefreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
  updateSettingsState: (s: SystemSettings) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [actualUserAccount, setActualUserAccount] = useState<UserAccount | null>(null);
  const [previewRole, setPreviewRoleState] = useState<UserRole | null>(null);
  const [linkedMember, setLinkedMember] = useState<ChoirMember | null>(null);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [route, setRouteState] = useState<AppRoute>('home');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const interactiveSignInRef = useRef(false);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const setRoute = useCallback((r: AppRoute) => {
    setRouteState(r);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Test Firestore connection on mount
  useEffect(() => {
    testConnection();
  }, []);

  // Live listener for public branding & Mobile Money settings
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'systemSettings', 'branding'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<SystemSettings>;
          const legacySchedule = 'Tuesdays & Thursdays, 6:30 PM – 8:30 PM · Fridays, 6:00 PM';
          const rehearsalSchedule =
            !data.rehearsalSchedule || data.rehearsalSchedule === legacySchedule
              ? DEFAULT_SETTINGS.rehearsalSchedule
              : data.rehearsalSchedule;
          setSettings({ ...DEFAULT_SETTINGS, ...data, rehearsalSchedule });
        }
      },
      () => {
        // Fallback to DEFAULT_SETTINGS when uninitialized
      }
    );
    return unsub;
  }, []);

  // Keep PDF/Excel export header branding synced with live logo & choir settings
  useEffect(() => {
    setExportBranding({
      logoUrl: settings.logoUrl,
      choirName: settings.choirName,
      churchName: settings.churchName,
    });
  }, [settings.logoUrl, settings.choirName, settings.churchName]);

  const loadUserAndMember = useCallback(async (u: User): Promise<{ allowed: boolean; error?: string }> => {
    try {
      const userRef = doc(db, 'users', u.uid);
      const snap = await getDoc(userRef);
      const normalizedEmail = normalizeEmail(u.email);
      const isBootstrap =
        normalizedEmail === normalizeEmail(BOOTSTRAPPED_ADMIN_EMAIL) && u.emailVerified;

      let account: UserAccount;
      if (snap.exists()) {
        account = snap.data() as UserAccount;
        // Promote bootstrapped admin if somehow set lower
        if (isBootstrap && account.role !== 'System Administrator') {
          account = { ...account, role: 'System Administrator', status: 'active' };
          await setDoc(userRef, account, { merge: true });
        }
        // Block suspended accounts from entering the portal
        if (!isBootstrap && account.status === 'suspended') {
          await signOut(auth);
          setActualUserAccount(null);
          setPreviewRoleState(null);
          setLinkedMember(null);
          setRouteState('home');
          return {
            allowed: false,
            error: 'Your choir portal account has been suspended. Please contact the Choir Administrator.',
          };
        }
      } else {
        let initialMembershipId = '';
        let initialRole: UserAccount['role'] = isBootstrap ? 'System Administrator' : 'General Member';
        let initialDisplayName = u.displayName || normalizedEmail?.split('@')[0] || 'Choir Member';

        if (!isBootstrap) {
          if (!normalizedEmail || !u.emailVerified || !isValidEmailFormat(normalizedEmail)) {
            await signOut(auth);
            setActualUserAccount(null);
            setPreviewRoleState(null);
            setLinkedMember(null);
            setRouteState('home');
            return {
              allowed: false,
              error: 'Access denied. Only verified emails in the Membership Register or approved Non-Member Executives can sign in.',
            };
          }

          // Check Admin-approved Non-Member Executive allowlist first
          let extSnap;
          try {
            extSnap = await getDoc(doc(db, 'externalAccessEmails', normalizedEmail));
          } catch {
            extSnap = null;
          }

          if (extSnap && extSnap.exists()) {
            const extData = extSnap.data() as {
              status?: string;
              role?: UserAccount['role'];
              fullName?: string;
            };
            if (extData.status !== 'Active') {
              await signOut(auth);
              setActualUserAccount(null);
              setPreviewRoleState(null);
              setLinkedMember(null);
              setRouteState('home');
              return {
                allowed: false,
                error: `Access denied. The external executive access for "${normalizedEmail}" is currently marked as ${extData.status || 'Inactive'}. Contact the Choir Administrator.`,
              };
            }
            if (extData.role && extData.role !== 'System Administrator') {
              initialRole = extData.role;
            }
            if (extData.fullName) {
              initialDisplayName = extData.fullName;
            }
          } else {
            // Fall back to regular Choir Membership Register allowlist
            let regSnap;
            try {
              regSnap = await getDoc(doc(db, 'registeredEmails', normalizedEmail));
            } catch {
              regSnap = null;
            }

            if (!regSnap || !regSnap.exists()) {
              await signOut(auth);
              setActualUserAccount(null);
              setPreviewRoleState(null);
              setLinkedMember(null);
              setRouteState('home');
              return {
                allowed: false,
                error: `Access denied. "${normalizedEmail}" is not in the Membership Register or approved as a Non-Member Executive. Please contact the Choir Secretary or System Administrator.`,
              };
            }

            const regData = regSnap.data() as { status?: string; membershipId?: string };
            if (regData.status !== 'Active') {
              await signOut(auth);
              setActualUserAccount(null);
              setPreviewRoleState(null);
              setLinkedMember(null);
              setRouteState('home');
              return {
                allowed: false,
                error: `Access denied. The membership record for "${normalizedEmail}" is currently marked as ${regData.status || 'Inactive'}. Contact the Choir Secretary for assistance.`,
              };
            }

            initialMembershipId = regData.membershipId || '';
          }
        }

        account = {
          uid: u.uid,
          email: normalizedEmail || u.email || '',
          displayName: initialDisplayName,
          role: initialRole,
          status: 'active',
          ...(initialMembershipId ? { membershipId: initialMembershipId } : {}),
          photoUrl: u.photoURL || '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        await setDoc(userRef, account);
        await logAudit(
          'Authentication',
          'Account Initialised',
          `First verified sign-in for ${account.email} (${account.role})`,
          account.displayName
        );
      }

      setActualUserAccount(account);

      // Look up linked membership record by authUid
      const memQuery = query(
        collection(db, 'members'),
        where('authUid', '==', u.uid),
        limit(1)
      );
      const memSnap = await getDocs(memQuery);
      if (!memSnap.empty) {
        const d = memSnap.docs[0];
        setLinkedMember({ id: d.id, ...(d.data() as Omit<ChoirMember, 'id'>) });
      } else {
        setLinkedMember(null);
      }
      return { allowed: true };
    } catch (err) {
      console.error('Error loading profile:', err);
      return { allowed: false, error: 'Could not verify your choir registration status. Please try again.' };
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        if (interactiveSignInRef.current) return;
        setFirebaseUser(u);
        setEmailVerified(Boolean(u.emailVerified));
        const res = await loadUserAndMember(u);
        if (!res.allowed && res.error) {
          setFirebaseUser(null);
          setEmailVerified(false);
          notify(res.error, 'error');
        }
      } else {
        setFirebaseUser(null);
        setEmailVerified(false);
        setActualUserAccount(null);
        setPreviewRoleState(null);
        setLinkedMember(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserAndMember, notify]);

  const signInGoogle = async () => {
    interactiveSignInRef.current = true;
    try {
      const res = await signInWithPopup(auth, googleProvider);
      setFirebaseUser(res.user);
      setEmailVerified(Boolean(res.user.emailVerified));
      const check = await loadUserAndMember(res.user);
      if (!check.allowed) {
        setFirebaseUser(null);
        setEmailVerified(false);
        throw new Error(check.error || 'Access denied. Only registered choir members may sign in.');
      }
      setAuthModalOpen(false);
      setRoute('dashboard');
      notify('Signed in successfully to AESDAC Choir Portal.', 'success');
    } finally {
      interactiveSignInRef.current = false;
    }
  };

  const signInEmail = async (email: string, password: string) => {
    interactiveSignInRef.current = true;
    try {
      const res = await signInWithEmailAndPassword(auth, email.trim(), password);
      setFirebaseUser(res.user);
      setEmailVerified(Boolean(res.user.emailVerified));
      const check = await loadUserAndMember(res.user);
      if (!check.allowed) {
        setFirebaseUser(null);
        setEmailVerified(false);
        throw new Error(check.error || 'Access denied. Only registered choir members may sign in.');
      }
      setAuthModalOpen(false);
      setRoute('dashboard');
      notify('Welcome back to AESDAC Choir.', 'success');
    } finally {
      interactiveSignInRef.current = false;
    }
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
    notify('Password recovery link sent to your email address.', 'info');
  };

  const changePassword = async (newPassword: string) => {
    if (!auth.currentUser) throw new Error('Not signed in.');
    await updatePassword(auth.currentUser, newPassword);
    notify('Your account password has been updated.', 'success');
  };

  const sendVerificationEmail = async () => {
    if (!auth.currentUser) throw new Error('Not signed in.');
    await sendEmailVerification(auth.currentUser);
    notify('Verification link sent. Open your email, click the link, then click "I have verified".', 'info');
  };

  const reloadAndRefreshAuth = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setEmailVerified(Boolean(auth.currentUser.emailVerified));
    await loadUserAndMember(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      notify('Email verified. Your permissions have been refreshed.', 'success');
    } else {
      notify('Email is not verified yet. Please check your inbox (including spam folder).', 'info');
    }
  };

  const logout = async () => {
    await signOut(auth);
    setActualUserAccount(null);
    setPreviewRoleState(null);
    setLinkedMember(null);
    setEmailVerified(false);
    setRoute('home');
    notify('You have been signed out safely.', 'info');
  };

  const isActualAdmin = actualUserAccount?.role === 'System Administrator';

  const setPreviewRole = useCallback(
    (role: UserRole | null) => {
      if (!isActualAdmin) return;
      if (!role || role === 'System Administrator') {
        setPreviewRoleState(null);
        notify('Returned to System Administrator view.', 'info');
      } else {
        setPreviewRoleState(role);
        notify(`Previewing portal layout as ${role}.`, 'info');
      }
    },
    [isActualAdmin, notify]
  );

  const effectiveUserAccount = useMemo<UserAccount | null>(() => {
    if (!actualUserAccount) return null;
    if (isActualAdmin && previewRole) {
      return { ...actualUserAccount, role: previewRole };
    }
    return actualUserAccount;
  }, [actualUserAccount, isActualAdmin, previewRole]);

  const refreshProfile = async () => {
    if (auth.currentUser) {
      await loadUserAndMember(auth.currentUser);
    }
  };

  return (
    <AppContext.Provider
      value={{
        authReady,
        firebaseUser,
        emailVerified,
        userAccount: effectiveUserAccount,
        isActualAdmin,
        previewRole: isActualAdmin ? previewRole : null,
        setPreviewRole,
        linkedMember,
        settings,
        route,
        setRoute,
        authModalOpen,
        setAuthModalOpen,
        signInGoogle,
        signInEmail,
        resetPassword,
        changePassword,
        sendVerificationEmail,
        reloadAndRefreshAuth,
        logout,
        refreshProfile,
        notify,
        updateSettingsState: setSettings,
      }}
    >
      {children}
      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-[80] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-lg border shadow-lg text-sm bg-white ${
              t.type === 'success'
                ? 'border-emerald-200 text-slate-900'
                : t.type === 'error'
                ? 'border-red-200 text-slate-900'
                : 'border-slate-200 text-slate-900'
            }`}
          >
            {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />}
            {t.type === 'error' && <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />}
            {t.type === 'info' && <Info className="w-4 h-4 text-[#122B56] shrink-0 mt-0.5" />}
            <span className="flex-1 text-xs leading-relaxed">{t.message}</span>
            <button
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
