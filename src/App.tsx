/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider, useApp } from './context/AppContext';
import { AuthModal } from './components/AuthModal';
import { HomePage } from './components/HomePage';
import { DashboardShell } from './components/DashboardShell';
import { DashboardView } from './components/modules/DashboardView';
import { MembersView } from './components/modules/MembersView';
import { LeadershipView } from './components/modules/LeadershipView';
import { ProgrammesView } from './components/modules/ProgrammesView';
import { AttendanceView } from './components/modules/AttendanceView';
import { PaymentsView } from './components/modules/PaymentsView';
import { FinanceView } from './components/modules/FinanceView';
import { ReportsView } from './components/modules/ReportsView';
import { MusicLibraryView } from './components/modules/MusicLibraryView';
import { WorshipResourcesView } from './components/modules/WorshipResourcesView';
import { RobesView } from './components/modules/RobesView';
import {
  AnnouncementsView,
  DisciplinaryView,
  MeetingsView,
  WelfareView,
} from './components/modules/GovernanceViews';
import {
  ArchivesView,
  EventsGalleryView,
  MembersGalleryView,
} from './components/modules/GalleriesViews';
import { SettingsView } from './components/modules/SettingsView';
import { ROLE_GROUPS } from './lib/constants';
import { canAccess } from './lib/utils';
import { ShieldAlert } from 'lucide-react';
import { SecondaryButton } from './components/UI';

function AccessRestricted({ onBack }: { onBack: () => void }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto mt-10">
      <div className="w-12 h-12 rounded-full bg-slate-100 text-[#122B56] mx-auto mb-4 flex items-center justify-center">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <h2 className="text-2xl font-serif font-semibold text-slate-900 mb-2">
        Access Restricted
      </h2>
      <p className="text-sm text-slate-600 mb-6">
        Your current role does not have permission to view this confidential module. Contact the System Administrator if you believe this is an error.
      </p>
      <SecondaryButton onClick={onBack}>Return to Dashboard</SecondaryButton>
    </div>
  );
}

function AppContent() {
  const { authReady, firebaseUser, userAccount, route, setRoute } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FFFFFF]">
        <div className="w-8 h-8 border-2 border-[#122B56] border-t-transparent rounded-full animate-spin mb-3" />
        <div className="text-xs font-medium text-slate-500">Loading AESDAC CHOIR...</div>
      </div>
    );
  }

  if (route === 'home' || !firebaseUser) {
    return (
      <>
        <HomePage />
        <AuthModal />
      </>
    );
  }

  const role = userAccount?.role;
  const goHome = () => setRoute('dashboard');

  const renderModule = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardView />;
      case 'announcements':
        return <AnnouncementsView />;
      case 'members':
        return canAccess(role, [
          ...ROLE_GROUPS.memberManagers,
          ...ROLE_GROUPS.financeStaff,
          ...ROLE_GROUPS.attendanceStaff,
          ...ROLE_GROUPS.robeStaff,
          ...ROLE_GROUPS.welfareStaff,
        ]) ? (
          <MembersView />
        ) : (
          <AccessRestricted onBack={goHome} />
        );
      case 'leadership':
        return <LeadershipView />;
      case 'programmes':
        return <ProgrammesView />;
      case 'attendance':
        return <AttendanceView />;
      case 'music':
        return <MusicLibraryView />;
      case 'worship-resources':
        return <WorshipResourcesView />;
      case 'robes':
        return <RobesView />;
      case 'payments':
        return <PaymentsView />;
      case 'finance':
        return canAccess(role, ROLE_GROUPS.financeStaff) ? (
          <FinanceView />
        ) : (
          <AccessRestricted onBack={goHome} />
        );
      case 'welfare':
        return canAccess(role, ROLE_GROUPS.welfareStaff) ? (
          <WelfareView />
        ) : (
          <AccessRestricted onBack={goHome} />
        );
      case 'meetings':
        return <MeetingsView />;
      case 'disciplinary':
        return canAccess(role, ROLE_GROUPS.disciplinaryStaff) ? (
          <DisciplinaryView />
        ) : (
          <AccessRestricted onBack={goHome} />
        );
      case 'gallery-members':
        return <MembersGalleryView />;
      case 'gallery-events':
        return <EventsGalleryView />;
      case 'gallery-archives':
        return <ArchivesView />;
      case 'reports':
        return canAccess(role, [
          ...ROLE_GROUPS.executive,
          ...ROLE_GROUPS.attendanceStaff,
          ...ROLE_GROUPS.financeStaff,
        ]) ? (
          <ReportsView />
        ) : (
          <AccessRestricted onBack={goHome} />
        );
      case 'settings':
        return role === 'System Administrator' ? (
          <SettingsView />
        ) : (
          <AccessRestricted onBack={goHome} />
        );
      default:
        return <DashboardView />;
    }
  };

  return (
    <>
      <DashboardShell>{renderModule()}</DashboardShell>
      <AuthModal />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
