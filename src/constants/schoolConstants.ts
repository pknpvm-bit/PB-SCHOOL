import type {
  AppointmentType,
  ClassGroup,
  DayOfWeek,
  PeriodSlotTiming,
  SchoolProfile,
  TeacherRole,
  TeacherStream,
} from '../types/school';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const SHORT_DAY_LABELS: Record<DayOfWeek, string> = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
};

export const TEACHER_ROLES: TeacherRole[] = [
  'HT',
  'AT',
  'TIC',
  'PARA TEACHER',
  'PART TIMER',
];

export const TEACHER_STREAMS: TeacherStream[] = ['Arts', 'Science', 'Commerce'];

export const APPOINTMENT_OPTIONS: AppointmentType[] = [
  'HT / TIC (Head / In-Charge)',
  'Primary (Classes I–IV)',
  'AT - Normal Section (V–VIII)',
  'AT - Secondary Hons/PG (IX–X)',
  'AT - Higher Secondary PG (XI–XII)',
  'Para Teacher',
  'Part-Timer',
];

export const CLASS_GROUP_OPTIONS: ClassGroup[] = [
  'All Classes',
  'Primary (Classes I–IV)',
  'Classes V–VII',
  'Classes V–VIII',
  'Classes IX–X',
  'Classes XI–XII',
  'Classes V–X',
  'Classes V–XII',
];

export const WB_INDIAN_SUBJECTS: string[] = [
  'Bengali',
  'English',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'History',
  'Geography',
  'Political Science',
  'Economics',
  'Accountancy',
  'Business Studies',
  'Computer Science/Application',
  'Sanskrit',
  'Hindi',
  'Environmental Studies',
  'Physical Education',
  'Art/Drawing',
];

export const CORE_BEFORE_TIFFIN_SUBJECTS = new Set([
  'Bengali',
  'English',
  'Mathematics',
]);

export const SUBJECT_STREAM_MAP: Record<string, TeacherStream> = {
  Bengali: 'Arts',
  English: 'Arts',
  History: 'Arts',
  Geography: 'Arts',
  'Political Science': 'Arts',
  Sanskrit: 'Arts',
  Hindi: 'Arts',
  'Environmental Studies': 'Arts',
  'Art/Drawing': 'Arts',
  'Physical Education': 'Arts',
  Mathematics: 'Science',
  Physics: 'Science',
  Chemistry: 'Science',
  Biology: 'Science',
  'Physical Science': 'Science',
  'Life Science': 'Science',
  'Computer Science/Application': 'Science',
  Computer: 'Science',
  Economics: 'Commerce',
  Accountancy: 'Commerce',
  'Business Studies': 'Commerce',
};

export const TEACHER_COLOR_PALETTE: string[] = [
  '#4338CA', // Indigo
  '#0F766E', // Teal
  '#B45309', // Amber-Brown
  '#BE185D', // Rose
  '#1D4ED8', // Royal Blue
  '#047857', // Emerald
  '#7C3AED', // Violet
  '#C2410C', // Burnt Orange
  '#0369A1', // Ocean Cyan
  '#9333EA', // Purple
  '#15803D', // Forest Green
  '#A21CAF', // Fuchsia
  '#334155', // Slate
  '#B91C1C', // Crimson
  '#0D9488', // Turquoise
  '#6D28D9', // Deep Purple
  '#D97706', // Ochre
  '#1E40AF', // Cobalt
  '#4D7C0F', // Olive Green
  '#9F1239', // Ruby
  '#0E7490', // Dark Cyan
  '#5B21B6', // Plum
  '#854D0E', // Bronze
  '#065F46', // Pine
];

const ROMAN_NUMERALS: Record<number, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
  6: 'VI',
  7: 'VII',
  8: 'VIII',
  9: 'IX',
  10: 'X',
  11: 'XI',
  12: 'XII',
};

export function toRomanClass(num: number): string {
  return ROMAN_NUMERALS[num] ?? String(num);
}

export function generateClassLabels(totalClasses: number, startClassNumber: number): string[] {
  const safeStart = Math.max(1, Math.min(12, startClassNumber));
  const maxAllowed = 13 - safeStart; // Supports up to Class XII
  const safeTotal = Math.max(1, Math.min(maxAllowed, totalClasses));
  const labels: string[] = [];
  for (let i = 0; i < safeTotal; i++) {
    const num = safeStart + i;
    if (num <= 12) {
      labels.push(`Class ${toRomanClass(num)}`);
    }
  }
  return labels;
}

export function generateSectionLabels(sectionsPerClass: number): string[] {
  const safe = Math.max(1, Math.min(8, sectionsPerClass));
  return Array.from({ length: safe }, (_, idx) => String.fromCharCode(65 + idx));
}

export function getClassNumericValue(classLabel: string): number {
  const cleaned = classLabel.replace(/^Class\s+/i, '').trim();
  const entry = Object.entries(ROMAN_NUMERALS).find(([, roman]) => roman === cleaned);
  if (entry) return Number(entry[0]);
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isNaN(parsed) ? 5 : parsed;
}

export function isClassVToX(classLabel: string): boolean {
  const num = getClassNumericValue(classLabel);
  return num >= 5 && num <= 10;
}

export function getDefaultSubjectsForClass(classLabel: string): string[] {
  const num = getClassNumericValue(classLabel);
  if (num <= 4) {
    return ['Bengali', 'English', 'Mathematics', 'Environmental Studies', 'Art/Drawing'];
  }
  if (num <= 8) {
    return [
      'Bengali',
      'English',
      'Mathematics',
      'History',
      'Geography',
      'Biology',
      'Sanskrit',
      'Physical Education',
      'Computer Science/Application',
      'Art/Drawing',
    ];
  }
  if (num <= 10) {
    return [
      'Bengali',
      'English',
      'Mathematics',
      'Physics',
      'Biology',
      'History',
      'Geography',
      'Physical Education',
      'Computer Science/Application',
      'Art/Drawing',
    ];
  }
  return [
    'Bengali',
    'English',
    'Mathematics',
    'Physics',
    'Chemistry',
    'Biology',
    'History',
    'Political Science',
    'Economics',
    'Accountancy',
    'Business Studies',
    'Computer Science/Application',
  ];
}

export function addMinutesToTime(hhmm: string, minutesToAdd: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number.parseInt(hStr || '11', 10);
  const m = Number.parseInt(mStr || '0', 10);
  const total = h * 60 + m + minutesToAdd;
  const outH = Math.floor(total / 60) % 24;
  const outM = total % 60;
  return `${String(outH).padStart(2, '0')}:${String(outM).padStart(2, '0')}`;
}

export function formatTime12Hour(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number.parseInt(hStr || '11', 10);
  const m = Number.parseInt(mStr || '0', 10);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function buildDefaultPeriodTimings(
  maxPeriods: number,
  startTime: string,
  periodDurationMin: number,
  tiffinAfterPeriod: number,
  tiffinDurationMin: number
): PeriodSlotTiming[] {
  const timings: PeriodSlotTiming[] = [];
  let cursor = startTime || '11:00';
  for (let p = 1; p <= maxPeriods; p++) {
    const end = addMinutesToTime(cursor, periodDurationMin);
    timings.push({
      periodNumber: p,
      startTime: cursor,
      endTime: end,
    });
    cursor = end;
    if (p === tiffinAfterPeriod) {
      cursor = addMinutesToTime(cursor, tiffinDurationMin);
    }
  }
  return timings;
}

export function getTiffinTimeRange(profile: SchoolProfile): { start: string; end: string } | null {
  if (profile.tiffinAfterPeriod <= 0) return null;
  const slotBefore = profile.periodTimings.find(
    (t) => t.periodNumber === profile.tiffinAfterPeriod
  );
  if (!slotBefore) return null;
  const start = slotBefore.endTime;
  const end = addMinutesToTime(start, profile.tiffinDurationMin);
  return { start, end };
}

export function createDefaultSchoolProfile(): SchoolProfile {
  const dayPeriods: Record<DayOfWeek, number> = {
    Monday: 7,
    Tuesday: 7,
    Wednesday: 7,
    Thursday: 7,
    Friday: 7,
    Saturday: 4,
  };
  const startTime = '11:00';
  const periodDurationMin = 40;
  const tiffinAfterPeriod = 4;
  const tiffinDurationMin = 30;
  return {
    id: 1,
    schoolName: 'PB Model High School',
    headRole: 'HT',
    headName: 'Sri Anirban Chatterjee',
    totalClasses: 6,
    startClassNumber: 5,
    sectionsPerClass: 2,
    totalTeachers: 12,
    dayPeriods,
    periodDurationMin,
    startTime,
    tiffinAfterPeriod,
    tiffinDurationMin,
    periodTimings: buildDefaultPeriodTimings(
      7,
      startTime,
      periodDurationMin,
      tiffinAfterPeriod,
      tiffinDurationMin
    ),
    whatsappGroupName: "School Teachers' Official Group",
    whatsappGroupLink: '',
    whatsappAutoSendEnabled: false,
    whatsappPrivacyApproved: false,
    updatedAt: new Date().toISOString(),
  };
}

export function getDefaultClassGroupForAppointment(appointment: AppointmentType): ClassGroup {
  switch (appointment) {
    case 'HT / TIC (Head / In-Charge)':
      return 'All Classes';
    case 'Primary (Classes I–IV)':
      return 'Primary (Classes I–IV)';
    case 'AT - Normal Section (V–VIII)':
      return 'Classes V–VIII';
    case 'AT - Secondary Hons/PG (IX–X)':
      return 'Classes IX–X';
    case 'AT - Higher Secondary PG (XI–XII)':
      return 'Classes XI–XII';
    case 'Para Teacher':
      return 'Classes V–VIII';
    case 'Part-Timer':
      return 'Classes V–XII';
    default:
      return 'All Classes';
  }
}

export function doesClassMatchGroup(classLabel: string, group: ClassGroup): boolean {
  const num = getClassNumericValue(classLabel);
  switch (group) {
    case 'All Classes':
      return true;
    case 'Primary (Classes I–IV)':
      return num >= 1 && num <= 4;
    case 'Classes V–VII':
      return num >= 5 && num <= 7;
    case 'Classes V–VIII':
      return num >= 5 && num <= 8;
    case 'Classes IX–X':
      return num >= 9 && num <= 10;
    case 'Classes XI–XII':
      return num >= 11 && num <= 12;
    case 'Classes V–X':
      return num >= 5 && num <= 10;
    case 'Classes V–XII':
      return num >= 5 && num <= 12;
    default:
      return true;
  }
}
