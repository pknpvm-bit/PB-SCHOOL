import {
  SUBJECT_STREAM_MAP,
  doesClassMatchGroup,
} from '../constants/schoolConstants';
import type {
  DailyAbsence,
  DailyProxy,
  DayOfWeek,
  RoutineSlot,
  SchoolProfile,
  SubstituteCandidate,
  Teacher,
} from '../types/school';

export function rankSubstituteTeachers(params: {
  day: DayOfWeek;
  periodNumber: number;
  classLabel: string;
  section: string;
  subject: string;
  teachers: Teacher[];
  routineSlots: RoutineSlot[];
  absencesToday: DailyAbsence[];
  proxiesToday: DailyProxy[];
  profile: SchoolProfile;
}): SubstituteCandidate[] {
  const {
    day,
    periodNumber,
    classLabel,
    subject,
    teachers,
    routineSlots,
    absencesToday,
    proxiesToday,
    profile,
  } = params;

  const absentIds = new Set(absencesToday.map((a) => a.teacherId));
  const todaySlots = routineSlots.filter((s) => s.day === day);
  const periodsToday = profile.dayPeriods[day] ?? 7;

  // Teachers already teaching a regular class or already assigned a proxy in THIS period
  const busyInThisPeriod = new Set<string>();
  for (const s of todaySlots) {
    if (s.periodNumber === periodNumber) {
      busyInThisPeriod.add(s.teacherId);
    }
  }
  for (const p of proxiesToday) {
    if (p.periodNumber === periodNumber) {
      busyInThisPeriod.add(p.substituteTeacherId);
    }
  }

  const candidates: SubstituteCandidate[] = [];

  for (const teacher of teachers) {
    // Cannot substitute if absent today
    if (absentIds.has(teacher.id)) continue;

    // Part-timer only eligible if present on this day
    if (
      teacher.role === 'PART TIMER' &&
      teacher.partTimerMode === 'specific_days' &&
      !teacher.partTimerDays.includes(day)
    ) {
      continue;
    }

    // Must be FREE in this exact period (HT & TIC are explicitly included!)
    if (busyInThisPeriod.has(teacher.id)) continue;

    const regularCountToday = todaySlots.filter(
      (s) => s.teacherId === teacher.id
    ).length;
    const proxyCountToday = proxiesToday.filter(
      (p) => p.substituteTeacherId === teacher.id
    ).length;
    const assignedClassesToday = regularCountToday + proxyCountToday;

    // Teacher has an off/free class today if they have fewer than max periods (or 0 regular classes like HT/TIC/light day)
    const hasOffClassToday = assignedClassesToday < periodsToday;

    const isSubjectMatch =
      teacher.appointmentSubject.toLowerCase() === subject.toLowerCase();
    const subjStream = SUBJECT_STREAM_MAP[subject];
    const isStreamMatch = subjStream ? teacher.stream === subjStream : false;
    const isGroupMatch = doesClassMatchGroup(classLabel, teacher.classGroup);

    // Priority ranking:
    // 1. Fewest classes already assigned today (largest weight)
    // 2. Has off/free class today (bonus)
    // 3. Subject match > Stream match > Class group match
    let score = 10000 - assignedClassesToday * 500;
    if (hasOffClassToday) score += 250;
    if (isSubjectMatch) score += 180;
    else if (isStreamMatch) score += 90;
    if (isGroupMatch) score += 40;

    // Slight tie-breaker so regular ATs with low load rank gently ahead of HT/TIC when tied at 0 unless HT/TIC has fewer classes
    if (teacher.role === 'AT' || teacher.role === 'PARA TEACHER') {
      score += 15;
    }

    const parts: string[] = [
      `${assignedClassesToday} ${assignedClassesToday === 1 ? 'class' : 'classes'} today`,
    ];
    if (hasOffClassToday) {
      parts.push('Free/off slot available');
    }
    if (isSubjectMatch) {
      parts.push(`Subject match (${teacher.appointmentSubject})`);
    } else if (isStreamMatch) {
      parts.push(`${teacher.stream} stream match`);
    }
    if (teacher.role === 'HT' || teacher.role === 'TIC') {
      parts.push(`${teacher.role} available`);
    }

    candidates.push({
      teacher,
      score,
      assignedClassesToday,
      hasOffClassToday,
      isSubjectMatch,
      isStreamMatch,
      reasonSummary: parts.join(' · '),
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}
