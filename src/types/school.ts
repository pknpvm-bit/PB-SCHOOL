export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

export type TeacherStream = 'Arts' | 'Science' | 'Commerce';

export type TeacherRole =
  | 'HT'
  | 'AT'
  | 'TIC'
  | 'PARA TEACHER'
  | 'PART TIMER';

export type AppointmentType =
  | 'HT / TIC (Head / In-Charge)'
  | 'Primary (Classes I–IV)'
  | 'AT - Normal Section (V–VIII)'
  | 'AT - Secondary Hons/PG (IX–X)'
  | 'AT - Higher Secondary PG (XI–XII)'
  | 'Para Teacher'
  | 'Part-Timer';

export type ClassGroup =
  | 'All Classes'
  | 'Primary (Classes I–IV)'
  | 'Classes V–VII'
  | 'Classes V–VIII'
  | 'Classes IX–X'
  | 'Classes XI–XII'
  | 'Classes V–X'
  | 'Classes V–XII';

export type PartTimerMode = 'all_days_fixed' | 'all_days_flexible' | 'specific_days';

export type HeadRole = 'HT' | 'TIC';

export interface PeriodSlotTiming {
  periodNumber: number;
  startTime: string; // e.g. "11:00"
  endTime: string;   // e.g. "11:40"
}

export interface SchoolProfile {
  id: number;
  schoolName: string;
  headRole: HeadRole;
  headName: string;
  totalClasses: number;
  startClassNumber: number; // 1 for Class I, 5 for Class V
  sectionsPerClass: number;
  totalTeachers: number;
  dayPeriods: Record<DayOfWeek, number>;
  periodDurationMin: number;
  startTime: string; // "11:00"
  tiffinAfterPeriod: number; // e.g., 4
  tiffinDurationMin: number; // e.g., 30
  periodTimings: PeriodSlotTiming[];
  whatsappGroupName: string;
  whatsappGroupLink: string;
  whatsappAutoSendEnabled: boolean;
  whatsappPrivacyApproved: boolean;
  updatedAt: string;
}

export interface AppSession {
  id: number;
  schoolCode: string;
  adminName: string;
  isLoggedIn: boolean;
  setupCompleted: boolean;
  lastLoginAt: string;
}

export interface Teacher {
  id: string;
  name: string;
  colorHex: string;
  stream: TeacherStream;
  role: TeacherRole;
  appointment: AppointmentType;
  classGroup: ClassGroup;
  appointmentSubject: string;
  takesRegularClasses: boolean;
  regularDays: DayOfWeek[];
  partTimerMode: PartTimerMode;
  partTimerDays: DayOfWeek[];
  partTimerFixedClasses: string[]; // e.g. ["V-A", "VI-B"]
  assignedClass: string; // "" if unassigned
  assignedSection: string; // "" if unassigned
  whatsappMobile: string;
  createdAt: string;
}

export interface ClassSubjectConfig {
  classLabel: string; // e.g. "Class V"
  subjects: string[];
  updatedAt: string;
}

export interface RoutineSlot {
  id: string;
  day: DayOfWeek;
  periodNumber: number;
  classLabel: string;
  section: string;
  subject: string;
  teacherId: string;
  isManual: boolean;
  updatedAt: string;
}

export interface RoutineSettings {
  id: number;
  allowSportsVX: boolean;
  allowComputerVX: boolean;
  allowDrawingVX: boolean;
  lastGeneratedAt: string;
  warnings: string[];
}

export interface DailyAbsence {
  id: string;
  dateIso: string; // YYYY-MM-DD
  teacherId: string;
  markedAt: string;
}

export interface DailyProxy {
  id: string;
  dateIso: string; // YYYY-MM-DD
  dayName: DayOfWeek;
  periodNumber: number;
  classLabel: string;
  section: string;
  absentTeacherId: string;
  subject: string;
  substituteTeacherId: string;
  assignedAt: string;
  whatsappNotified: boolean;
}

export type DrawerPage =
  | 'dashboard'
  | 'teachers'
  | 'classes'
  | 'subjects'
  | 'auto-routine'
  | 'manual-routine'
  | 'print-save'
  | 'school-profile';

export interface SubstituteCandidate {
  teacher: Teacher;
  score: number;
  assignedClassesToday: number;
  hasOffClassToday: boolean;
  isSubjectMatch: boolean;
  isStreamMatch: boolean;
  reasonSummary: string;
}

export interface RoutineValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}
