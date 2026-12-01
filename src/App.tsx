import { useCallback, useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { AutoRoutineView } from './components/AutoRoutineView';
import { BrandLogo } from './components/BrandLogo';
import {
  ClassSectionView,
  SubjectInformationView,
} from './components/ClassAndSubjectViews';
import { DashboardView } from './components/DashboardView';
import { LoginScreen } from './components/LoginScreen';
import { ManualRoutineView } from './components/ManualRoutineView';
import { PrintAndSaveView } from './components/PrintAndSaveView';
import { SchoolProfileWizard } from './components/SchoolProfileWizard';
import { SideDrawer } from './components/SideDrawer';
import { TeacherInformationView } from './components/TeacherInformationView';
import { generateClassLabels } from './constants/schoolConstants';
import {
  deleteSingleRoutineSlot,
  deleteTeacherById,
  getClassSubjects,
  getDailyAbsences,
  getDailyProxies,
  getRoutineSettings,
  getRoutineSlots,
  getSchoolProfile,
  getSession,
  getTeachers,
  loginSchoolUser,
  logoutSchoolUser,
  markProxiesWhatsappNotified,
  replaceAllRoutineSlots,
  saveClassSubjects,
  saveDailyProxy,
  saveRoutineSettings,
  saveSchoolProfile,
  toggleTeacherAbsence,
  upsertSingleRoutineSlot,
  upsertTeacher,
} from './db/sqliteEngine';
import type {
  AppSession,
  ClassSubjectConfig,
  DailyAbsence,
  DailyProxy,
  DayOfWeek,
  DrawerPage,
  RoutineSettings,
  RoutineSlot,
  SchoolProfile,
  Teacher,
} from './types/school';

function getTodayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const PAGE_TITLES: Record<DrawerPage, string> = {
  dashboard: 'Dashboard',
  teachers: 'Teacher Information',
  classes: 'Class & Section',
  subjects: 'Subject Information',
  'auto-routine': 'Auto Routine Maker',
  'manual-routine': 'Manual Routine',
  'print-save': 'Print & Save',
  'school-profile': 'School Profile Update',
};

export default function App() {
  const [loading, setLoading] = useState(true);
  const [initError, setInitError] = useState('');
  const [session, setSession] = useState<AppSession | null>(null);
  const [profile, setProfile] = useState<SchoolProfile | null>(null);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classSubjects, setClassSubjects] = useState<ClassSubjectConfig[]>([]);
  const [routineSlots, setRoutineSlots] = useState<RoutineSlot[]>([]);
  const [routineSettings, setRoutineSettings] = useState<RoutineSettings | null>(null);
  const [absencesToday, setAbsencesToday] = useState<DailyAbsence[]>([]);
  const [proxiesToday, setProxiesToday] = useState<DailyProxy[]>([]);
  const [activePage, setActivePage] = useState<DrawerPage>('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const todayIso = getTodayIsoDate();

  const loadAllState = useCallback(async () => {
    try {
      const [sess, prof, tchs, slots, rSettings, abs, prx] = await Promise.all([
        getSession(),
        getSchoolProfile(),
        getTeachers(),
        getRoutineSlots(),
        getRoutineSettings(),
        getDailyAbsences(todayIso),
        getDailyProxies(todayIso),
      ]);
      setSession(sess);
      setProfile(prof);
      setTeachers(tchs);
      setRoutineSlots(slots);
      setRoutineSettings(rSettings);
      setAbsencesToday(abs);
      setProxiesToday(prx);

      if (prof) {
        const labels = generateClassLabels(prof.totalClasses, prof.startClassNumber);
        const cs = await getClassSubjects(labels);
        setClassSubjects(cs);
      }
      setInitError('');
    } catch (err) {
      console.error('SQLite initialization error:', err);
      setInitError('Could not initialize local SQLite database on this device.');
    } finally {
      setLoading(false);
    }
  }, [todayIso]);

  useEffect(() => {
    void loadAllState();
  }, [loadAllState]);

  const handleLogin = async (schoolCode: string, adminName: string) => {
    const updated = await loginSchoolUser(schoolCode, adminName);
    setSession(updated);
    setActivePage('dashboard');
  };

  const handleLogout = async () => {
    const updated = await logoutSchoolUser();
    setSession(updated);
    setDrawerOpen(false);
  };

  const handleSaveSchoolProfile = async (nextProfile: SchoolProfile) => {
    const saved = await saveSchoolProfile(nextProfile);
    setProfile(saved);
    const sess = await getSession();
    setSession(sess);
    const labels = generateClassLabels(saved.totalClasses, saved.startClassNumber);
    const cs = await getClassSubjects(labels);
    setClassSubjects(cs);
    setActivePage('dashboard');
  };

  const handleSaveTeacher = async (teacher: Teacher) => {
    const updated = await upsertTeacher(teacher);
    setTeachers(updated);
  };

  const handleDeleteTeacher = async (teacherId: string) => {
    const updated = await deleteTeacherById(teacherId);
    setTeachers(updated);
    const slots = await getRoutineSlots();
    setRoutineSlots(slots);
    const abs = await getDailyAbsences(todayIso);
    setAbsencesToday(abs);
  };

  const handleSaveClassSubjects = async (classLabel: string, subjects: string[]) => {
    await saveClassSubjects(classLabel, subjects);
    if (profile) {
      const labels = generateClassLabels(profile.totalClasses, profile.startClassNumber);
      setClassSubjects(await getClassSubjects(labels));
    }
  };

  const handleSaveGeneratedRoutine = async (
    slots: RoutineSlot[],
    updatedSettings: RoutineSettings
  ) => {
    const savedSlots = await replaceAllRoutineSlots(slots);
    const savedSettings = await saveRoutineSettings(updatedSettings);
    setRoutineSlots(savedSlots);
    setRoutineSettings(savedSettings);
  };

  const handleSaveManualSlot = async (slot: RoutineSlot) => {
    const savedSlots = await upsertSingleRoutineSlot(slot);
    setRoutineSlots(savedSlots);
  };

  const handleDeleteManualSlot = async (
    day: DayOfWeek,
    periodNumber: number,
    classLabel: string,
    section: string
  ) => {
    const savedSlots = await deleteSingleRoutineSlot(
      day,
      periodNumber,
      classLabel,
      section
    );
    setRoutineSlots(savedSlots);
  };

  const handleToggleAbsence = async (teacherId: string) => {
    const res = await toggleTeacherAbsence(todayIso, teacherId);
    setAbsencesToday(res.absences);
    setProxiesToday(res.proxies);
  };

  const handleAssignProxy = async (proxy: DailyProxy) => {
    const updated = await saveDailyProxy(proxy);
    setProxiesToday(updated);
  };

  const handleMarkWhatsappNotified = async () => {
    const updated = await markProxiesWhatsappNotified(todayIso);
    setProxiesToday(updated);
  };

  if (loading || !session) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <BrandLogo size="lg" subtitle="Opening local offline SQLite store..." />
      </div>
    );
  }

  if (initError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-red-200 p-6 text-center space-y-3">
          <div className="text-base font-bold text-red-700">{initError}</div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadAllState();
            }}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-700 text-white text-sm font-semibold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // 1. Login Screen
  if (!session.isLoggedIn) {
    return (
      <LoginScreen
        session={session}
        hasExistingSchool={Boolean(session.setupCompleted && profile)}
        existingSchoolName={profile?.schoolName}
        onLogin={handleLogin}
      />
    );
  }

  // 2. First Login -> School Profile Setup Wizard
  if (!session.setupCompleted || !profile) {
    return (
      <SchoolProfileWizard
        initialProfile={profile}
        isFirstSetup={true}
        onSave={handleSaveSchoolProfile}
      />
    );
  }

  // 3. Main Android App Shell (School Dashboard + 9-Item Side Drawer)
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-10">
      {/* Slow-Motion Auto Colour-Changing Top Header (Red, Blue, Yellow, Green, Purple, Pink) */}
      <header className="pb-animated-header relative overflow-hidden text-white border-b border-black/15 pt-safe no-print">
        {/* Subtle scrim guarantees high contrast even over bright Yellow & Pink frames */}
        <div
          className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/50 to-slate-950/65 pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-white drop-shadow-xs leading-tight">
                {profile.schoolName}
              </h1>
              <div className="mt-1 inline-block rounded-lg bg-slate-950/45 px-2.5 py-0.5 text-sm font-bold text-white">
                {profile.headRole}: {profile.headName}
              </div>
              <p className="mt-1.5 text-xs sm:text-sm text-white/95 font-medium max-w-2xl">
                Welcome back! Manage daily teacher attendance, smart substitute proxies, and school routines smoothly.
              </p>

              {/* Three-Line Menu Button (☰) placed directly below welcome message */}
              <div className="mt-3.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-slate-100 active:scale-[0.98] text-slate-900 text-sm font-bold inline-flex items-center gap-2.5 shadow-md transition-all"
                  aria-label="Open navigation menu"
                >
                  <Menu className="w-5 h-5" />
                  <span>☰ Menu</span>
                </button>
                <span className="rounded-lg bg-slate-950/45 px-3 py-1.5 text-xs sm:text-sm font-display font-bold text-white">
                  {PAGE_TITLES[activePage]}
                </span>
              </div>
            </div>

            <div className="hidden sm:flex items-center bg-white/95 rounded-2xl px-3.5 py-2 shadow-md shrink-0">
              <BrandLogo size="sm" subtitle="Offline SQLite" />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-5">
        {activePage === 'dashboard' && (
          <DashboardView
            profile={profile}
            teachers={teachers}
            routineSlots={routineSlots}
            absencesToday={absencesToday}
            proxiesToday={proxiesToday}
            todayIso={todayIso}
            onToggleAbsence={handleToggleAbsence}
            onAssignProxy={handleAssignProxy}
            onMarkWhatsappNotified={handleMarkWhatsappNotified}
            onNavigate={setActivePage}
          />
        )}

        {activePage === 'teachers' && (
          <TeacherInformationView
            profile={profile}
            teachers={teachers}
            onSaveTeacher={handleSaveTeacher}
            onDeleteTeacher={handleDeleteTeacher}
          />
        )}

        {activePage === 'classes' && (
          <ClassSectionView
            profile={profile}
            teachers={teachers}
            classSubjects={classSubjects}
            routineSlots={routineSlots}
            onNavigate={setActivePage}
          />
        )}

        {activePage === 'subjects' && (
          <SubjectInformationView
            profile={profile}
            classSubjects={classSubjects}
            onSaveClassSubjects={handleSaveClassSubjects}
          />
        )}

        {activePage === 'auto-routine' && routineSettings && (
          <AutoRoutineView
            profile={profile}
            teachers={teachers}
            classSubjects={classSubjects}
            routineSlots={routineSlots}
            settings={routineSettings}
            onSaveGeneratedRoutine={handleSaveGeneratedRoutine}
            onNavigate={setActivePage}
          />
        )}

        {activePage === 'manual-routine' && (
          <ManualRoutineView
            profile={profile}
            teachers={teachers}
            classSubjects={classSubjects}
            routineSlots={routineSlots}
            onSaveSlot={handleSaveManualSlot}
            onDeleteSlot={handleDeleteManualSlot}
          />
        )}

        {activePage === 'print-save' && (
          <PrintAndSaveView
            profile={profile}
            teachers={teachers}
            routineSlots={routineSlots}
          />
        )}

        {activePage === 'school-profile' && (
          <SchoolProfileWizard
            initialProfile={profile}
            isFirstSetup={false}
            onSave={handleSaveSchoolProfile}
            onCancel={() => setActivePage('dashboard')}
          />
        )}
      </main>

      {/* Side Navigation Drawer (☰) — Exact 1–9 Order */}
      <SideDrawer
        open={drawerOpen}
        activePage={activePage}
        profile={profile}
        onClose={() => setDrawerOpen(false)}
        onNavigate={setActivePage}
        onLogout={handleLogout}
      />
    </div>
  );
}
