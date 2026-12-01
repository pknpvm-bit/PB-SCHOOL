import {
  CORE_BEFORE_TIFFIN_SUBJECTS,
  DAYS_OF_WEEK,
  SUBJECT_STREAM_MAP,
  doesClassMatchGroup,
  generateClassLabels,
  generateSectionLabels,
  isClassVToX,
} from '../constants/schoolConstants';
import type {
  ClassSubjectConfig,
  DayOfWeek,
  RoutineSettings,
  RoutineSlot,
  SchoolProfile,
  Teacher,
} from '../types/school';

export interface GenerationResult {
  slots: RoutineSlot[];
  warnings: string[];
  stats: {
    totalSlotsFilled: number;
    totalTargetSlots: number;
    teacherWeeklyCounts: Record<string, number>;
  };
}

function isTeacherAvailableOnDay(teacher: Teacher, day: DayOfWeek): boolean {
  if (teacher.role === 'HT' || teacher.role === 'TIC') {
    return teacher.takesRegularClasses && teacher.regularDays.includes(day);
  }
  if (teacher.role === 'PART TIMER') {
    if (teacher.partTimerMode === 'specific_days') {
      return teacher.partTimerDays.includes(day);
    }
    return true;
  }
  return true;
}

function normalizeActivitySubject(subject: string): 'sports' | 'computer' | 'drawing' | null {
  const lower = subject.toLowerCase();
  if (lower.includes('physical education') || lower.includes('sports')) return 'sports';
  if (lower.includes('computer')) return 'computer';
  if (lower.includes('drawing') || lower.includes('art')) return 'drawing';
  return null;
}

function seededShuffle<T>(arr: T[], seedOffset: number): T[] {
  const copy = [...arr];
  let seed = seedOffset + 137;
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateAutoRoutine(
  profile: SchoolProfile,
  teachers: Teacher[],
  classSubjectsList: ClassSubjectConfig[],
  settings: RoutineSettings
): GenerationResult {
  const warnings: string[] = [];
  const classLabels = generateClassLabels(profile.totalClasses, profile.startClassNumber);
  const sectionLabels = generateSectionLabels(profile.sectionsPerClass);

  const eligibleTeachers = teachers.filter((t) => {
    if (t.role === 'HT' || t.role === 'TIC') {
      return t.takesRegularClasses && t.regularDays.length > 0;
    }
    return true;
  });

  if (eligibleTeachers.length === 0) {
    return {
      slots: [],
      warnings: [
        'No eligible teachers available for regular classes. Add teachers or opt-in HT/TIC regular classes first.',
      ],
      stats: { totalSlotsFilled: 0, totalTargetSlots: 0, teacherWeeklyCounts: {} },
    };
  }

  const subjectMap = new Map<string, string[]>();
  for (const cs of classSubjectsList) {
    subjectMap.set(cs.classLabel, cs.subjects);
  }

  // Trackers to enforce all 9 rules cleanly
  const teacherBusyAt = new Set<string>(); // `${day}|${period}|${teacherId}`
  const teacherSubjectInClassSec = new Map<string, string>(); // `${teacherId}|${classLabel}|${section}` -> subject
  const subjectTeachersSameDay = new Map<string, string>(); // `${day}|${classLabel}|${section}|${subject}` -> teacherId
  const teacherWeeklyCount = new Map<string, number>();
  const teacherDailyCount = new Map<string, number>(); // `${teacherId}|${day}` -> count
  const classSectionWeeklySubjectCount = new Map<string, number>(); // `${classLabel}|${section}|${subject}` -> count

  for (const t of teachers) {
    teacherWeeklyCount.set(t.id, 0);
    for (const d of DAYS_OF_WEEK) {
      teacherDailyCount.set(`${t.id}|${d}`, 0);
    }
  }

  const slots: RoutineSlot[] = [];
  const now = new Date().toISOString();
  let totalTargetSlots = 0;

  // Build all (class, section) pairs
  const classSections: Array<{ classLabel: string; section: string }> = [];
  for (const classLabel of classLabels) {
    for (const section of sectionLabels) {
      classSections.push({ classLabel, section });
    }
  }

  // Helper to check if teacher can take (subject, classLabel, section, day, period)
  function scoreCandidate(
    teacher: Teacher,
    subject: string,
    classLabel: string,
    section: string,
    day: DayOfWeek,
    period: number,
    relaxLevel: 0 | 1 | 2
  ): number | null {
    // Hard Rule: Teacher must be available on that day
    if (!isTeacherAvailableOnDay(teacher, day)) return null;

    // Hard Rule: Teacher cannot be double booked at same day + period
    if (teacherBusyAt.has(`${day}|${period}|${teacher.id}`)) return null;

    // Part-timer fixed class restriction (if not relaxLevel 2)
    if (
      teacher.role === 'PART TIMER' &&
      teacher.partTimerMode === 'all_days_fixed' &&
      teacher.partTimerFixedClasses.length > 0 &&
      relaxLevel < 2
    ) {
      const targetKey = `${classLabel}-${section}`;
      const shortKey = `${classLabel.replace(/^Class\s+/i, '')}-${section}`;
      if (
        !teacher.partTimerFixedClasses.includes(targetKey) &&
        !teacher.partTimerFixedClasses.includes(shortKey) &&
        !teacher.partTimerFixedClasses.includes(classLabel)
      ) {
        return null;
      }
    }

    // Rule 2: Teacher must NOT teach two different subjects in the same class/section
    const existingSubj = teacherSubjectInClassSec.get(
      `${teacher.id}|${classLabel}|${section}`
    );
    if (existingSubj && existingSubj !== subject) {
      if (relaxLevel < 2) return null;
    }

    // Rule 8: Two different teachers must NOT teach the same subject in the same class on the SAME day
    const sameDayTeacher = subjectTeachersSameDay.get(
      `${day}|${classLabel}|${section}|${subject}`
    );
    if (sameDayTeacher && sameDayTeacher !== teacher.id) {
      return null;
    }

    // Rule 1 & 3: Appointment Subject & Class Group match -> Stream match -> General fallback
    const exactSubjectMatch =
      teacher.appointmentSubject.toLowerCase() === subject.toLowerCase();
    const classGroupMatch = doesClassMatchGroup(classLabel, teacher.classGroup);
    const subjectStream = SUBJECT_STREAM_MAP[subject];
    const streamMatch = subjectStream ? teacher.stream === subjectStream : false;

    if (relaxLevel === 0 && !exactSubjectMatch) {
      return null;
    }
    if (relaxLevel === 1 && !exactSubjectMatch && !streamMatch) {
      return null;
    }

    let score = 0;
    if (exactSubjectMatch) score += 1000;
    if (classGroupMatch) score += 300;
    if (streamMatch) score += 180;
    if (existingSubj === subject) score += 90;

    // Rule 6: Balance weekly and daily loads tightly across all teachers
    const weekly = teacherWeeklyCount.get(teacher.id) ?? 0;
    const daily = teacherDailyCount.get(`${teacher.id}|${day}`) ?? 0;
    score -= weekly * 55;
    score -= daily * 140;

    // Slight preference for class teacher on Period 1
    if (
      period === 1 &&
      teacher.assignedClass === classLabel &&
      teacher.assignedSection === section
    ) {
      score += 120;
    }

    return score;
  }

  function assignSlot(
    day: DayOfWeek,
    period: number,
    classLabel: string,
    section: string,
    subject: string,
    teacher: Teacher
  ) {
    slots.push({
      id: `slot_${day}_${period}_${classLabel}_${section}`,
      day,
      periodNumber: period,
      classLabel,
      section,
      subject,
      teacherId: teacher.id,
      isManual: false,
      updatedAt: now,
    });
    teacherBusyAt.add(`${day}|${period}|${teacher.id}`);
    if (!teacherSubjectInClassSec.has(`${teacher.id}|${classLabel}|${section}`)) {
      teacherSubjectInClassSec.set(`${teacher.id}|${classLabel}|${section}`, subject);
    }
    subjectTeachersSameDay.set(`${day}|${classLabel}|${section}|${subject}`, teacher.id);
    teacherWeeklyCount.set(teacher.id, (teacherWeeklyCount.get(teacher.id) ?? 0) + 1);
    teacherDailyCount.set(
      `${teacher.id}|${day}`,
      (teacherDailyCount.get(`${teacher.id}|${day}`) ?? 0) + 1
    );
    const csKey = `${classLabel}|${section}|${subject}`;
    classSectionWeeklySubjectCount.set(
      csKey,
      (classSectionWeeklySubjectCount.get(csKey) ?? 0) + 1
    );
  }

  function findBestTeacherFor(
    subject: string,
    classLabel: string,
    section: string,
    day: DayOfWeek,
    period: number,
    seed: number
  ): { teacher: Teacher; usedFallback: boolean; fallbackReason?: string } | null {
    const shuffled = seededShuffle(eligibleTeachers, seed);
    for (const relaxLevel of [0, 1, 2] as const) {
      let best: Teacher | null = null;
      let bestScore = -Infinity;
      for (const candidate of shuffled) {
        const s = scoreCandidate(
          candidate,
          subject,
          classLabel,
          section,
          day,
          period,
          relaxLevel
        );
        if (s !== null && s > bestScore) {
          bestScore = s;
          best = candidate;
        }
      }
      if (best) {
        if (relaxLevel === 1 && best.appointmentSubject.toLowerCase() !== subject.toLowerCase()) {
          return {
            teacher: best,
            usedFallback: true,
            fallbackReason: `Stream match (${best.stream}) used for ${subject} in ${classLabel}-${section}`,
          };
        }
        if (relaxLevel === 2) {
          return {
            teacher: best,
            usedFallback: true,
            fallbackReason: `Smart fallback assigned ${best.name} to ${subject} in ${classLabel}-${section}`,
          };
        }
        return { teacher: best, usedFallback: false };
      }
    }
    return null;
  }

  // Rule 9: Pre-schedule 1 day/week each of Sports, Computer, Drawing for Class V–X if enabled
  const reservedActivitySlots = new Map<string, string>(); // `${day}|${period}|${classLabel}|${section}` -> subject
  const activitySubjectsToPlace: Array<{ key: 'sports' | 'computer' | 'drawing'; label: string }> = [];
  if (settings.allowSportsVX) activitySubjectsToPlace.push({ key: 'sports', label: 'Physical Education' });
  if (settings.allowComputerVX) activitySubjectsToPlace.push({ key: 'computer', label: 'Computer Science/Application' });
  if (settings.allowDrawingVX) activitySubjectsToPlace.push({ key: 'drawing', label: 'Art/Drawing' });

  classSections.forEach(({ classLabel, section }, csIdx) => {
    if (!isClassVToX(classLabel)) return;
    const classSubjs = subjectMap.get(classLabel) ?? [];
    activitySubjectsToPlace.forEach((act, actIdx) => {
      // Find matching subject name in class subjects or use default label
      const matchedName =
        classSubjs.find((s) => normalizeActivitySubject(s) === act.key) ?? act.label;
      // Place after tiffin whenever possible on spread days
      const dayIdx = (csIdx + actIdx * 2) % DAYS_OF_WEEK.length;
      const day = DAYS_OF_WEEK[dayIdx];
      const maxP = profile.dayPeriods[day] ?? 7;
      const targetPeriod = Math.min(maxP, Math.max(1, profile.tiffinAfterPeriod + 1 + (actIdx % 2)));
      const slotKey = `${day}|${targetPeriod}|${classLabel}|${section}`;
      if (!reservedActivitySlots.has(slotKey)) {
        reservedActivitySlots.set(slotKey, matchedName);
      } else {
        const altPeriod = Math.max(1, maxP - (actIdx % 2));
        const altKey = `${day}|${altPeriod}|${classLabel}|${section}`;
        if (!reservedActivitySlots.has(altKey)) {
          reservedActivitySlots.set(altKey, matchedName);
        }
      }
    });
  });

  const fallbackWarningSet = new Set<string>();
  const usedCellSet = new Set<string>();

  // Step 1: Assign reserved V-X activity slots first
  for (const [key, activitySubject] of reservedActivitySlots.entries()) {
    const [dayStr, periodStr, classLabel, section] = key.split('|');
    const day = dayStr as DayOfWeek;
    const period = Number(periodStr);
    const maxP = profile.dayPeriods[day] ?? 0;
    if (period > maxP) continue;

    const picked = findBestTeacherFor(
      activitySubject,
      classLabel,
      section,
      day,
      period,
      period * 17 + classLabel.length
    );
    if (picked) {
      assignSlot(day, period, classLabel, section, activitySubject, picked.teacher);
      usedCellSet.add(key);
    }
  }

  // Step 2: Schedule all remaining day/period cells, keeping Rule 7 (varied day-wise scheduling) & Rule 4 (core before tiffin)
  DAYS_OF_WEEK.forEach((day, dayIdx) => {
    const periodsOnDay = profile.dayPeriods[day] ?? 0;
    for (let p = 1; p <= periodsOnDay; p++) {
      const isBeforeTiffin = p <= profile.tiffinAfterPeriod || profile.tiffinAfterPeriod === 0;

      // Rotate class-section processing order per day+period so no class monopolizes early slots
      const rotatedCS = [
        ...classSections.slice((dayIdx + p) % classSections.length),
        ...classSections.slice(0, (dayIdx + p) % classSections.length),
      ];

      for (const { classLabel, section } of rotatedCS) {
        totalTargetSlots += 1;
        const cellKey = `${day}|${p}|${classLabel}|${section}`;
        if (usedCellSet.has(cellKey)) {
          // Already assigned an activity slot; note totalTargetSlots was counted here once
          continue;
        }

        const rawSubjects = subjectMap.get(classLabel) ?? ['Bengali', 'English', 'Mathematics'];
        // Filter out disabled V-X activities if toggled off
        const allowedSubjects = rawSubjects.filter((subj) => {
          if (!isClassVToX(classLabel)) return true;
          const act = normalizeActivitySubject(subj);
          if (act === 'sports' && !settings.allowSportsVX) return false;
          if (act === 'computer' && !settings.allowComputerVX) return false;
          if (act === 'drawing' && !settings.allowDrawingVX) return false;
          return true;
        });

        const subjectsPool = allowedSubjects.length > 0 ? allowedSubjects : rawSubjects;

        // Prioritize subjects that:
        // 1. Are Core (Bengali, English, Math) if before Tiffin
        // 2. Have fewest occurrences so far in this class/section this week
        // 3. Haven't already appeared too many times today in this class/section
        const todaySubjectsInClass = new Set(
          slots
            .filter(
              (s) => s.day === day && s.classLabel === classLabel && s.section === section
            )
            .map((s) => s.subject)
        );

        const rankedSubjects = seededShuffle(subjectsPool, dayIdx * 31 + p * 7 + section.charCodeAt(0)).sort(
          (a, b) => {
            const aToday = todaySubjectsInClass.has(a) ? 1 : 0;
            const bToday = todaySubjectsInClass.has(b) ? 1 : 0;
            if (aToday !== bToday) return aToday - bToday;

            const aCore = CORE_BEFORE_TIFFIN_SUBJECTS.has(a) ? 1 : 0;
            const bCore = CORE_BEFORE_TIFFIN_SUBJECTS.has(b) ? 1 : 0;
            if (isBeforeTiffin && aCore !== bCore) return bCore - aCore;
            if (!isBeforeTiffin && aCore !== bCore) return aCore - bCore;

            const aWk = classSectionWeeklySubjectCount.get(`${classLabel}|${section}|${a}`) ?? 0;
            const bWk = classSectionWeeklySubjectCount.get(`${classLabel}|${section}|${b}`) ?? 0;
            return aWk - bWk;
          }
        );

        let assigned = false;
        for (const subj of rankedSubjects) {
          const picked = findBestTeacherFor(
            subj,
            classLabel,
            section,
            day,
            p,
            dayIdx * 13 + p * 5
          );
          if (picked) {
            assignSlot(day, p, classLabel, section, subj, picked.teacher);
            usedCellSet.add(cellKey);
            if (picked.usedFallback && picked.fallbackReason) {
              fallbackWarningSet.add(picked.fallbackReason);
            }
            assigned = true;
            break;
          }
        }

        if (!assigned) {
          warnings.push(
            `No free teacher found for ${classLabel}-${section} on ${day} Period ${p}. Add more teachers or assign manually.`
          );
        }
      }
    }
  });

  // Deduplicate fallback warnings cleanly (limit noise)
  const fallbackList = Array.from(fallbackWarningSet).slice(0, 6);
  const allWarnings = [...warnings.slice(0, 6), ...fallbackList];

  const teacherWeeklyCounts: Record<string, number> = {};
  for (const [tid, cnt] of teacherWeeklyCount.entries()) {
    teacherWeeklyCounts[tid] = cnt;
  }

  return {
    slots,
    warnings: allWarnings,
    stats: {
      totalSlotsFilled: slots.length,
      totalTargetSlots,
      teacherWeeklyCounts,
    },
  };
}
