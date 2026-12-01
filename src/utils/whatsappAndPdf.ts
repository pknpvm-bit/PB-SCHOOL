import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DAYS_OF_WEEK,
  SHORT_DAY_LABELS,
  formatTime12Hour,
  generateClassLabels,
  generateSectionLabels,
  getTiffinTimeRange,
} from '../constants/schoolConstants';
import type {
  DailyAbsence,
  DailyProxy,
  DayOfWeek,
  RoutineSlot,
  SchoolProfile,
  Teacher,
} from '../types/school';

export function buildDailyProxyWhatsappText(params: {
  profile: SchoolProfile;
  dateLabel: string;
  dayName: DayOfWeek;
  absences: DailyAbsence[];
  proxies: DailyProxy[];
  routineSlots: RoutineSlot[];
  teachers: Teacher[];
}): string {
  const { profile, dateLabel, dayName, absences, proxies, routineSlots, teachers } = params;
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const timingMap = new Map(
    profile.periodTimings.map((pt) => [
      pt.periodNumber,
      `${formatTime12Hour(pt.startTime)}–${formatTime12Hour(pt.endTime)}`,
    ])
  );

  const absentNames = absences
    .map((a) => teacherMap.get(a.teacherId)?.name)
    .filter(Boolean)
    .join(', ');

  const lines: string[] = [
    `*${profile.schoolName}*`,
    `Target Group: ${profile.whatsappGroupName || "School Teachers' Group"}`,
    `Daily Proxy & Updated Class Chart — *${dayName}, ${dateLabel}*`,
    `Approved by: ${profile.headRole} ${profile.headName}`,
    '',
    `Absent Teacher(s): ${absentNames || 'None'}`,
    '',
    '*Proxy Substitute Assignments:*',
  ];

  const sortedProxies = [...proxies].sort((a, b) => a.periodNumber - b.periodNumber);
  if (sortedProxies.length === 0) {
    lines.push('• No substitute slots assigned yet.');
  } else {
    for (const p of sortedProxies) {
      const subName = teacherMap.get(p.substituteTeacherId)?.name ?? 'TBA';
      const absName = teacherMap.get(p.absentTeacherId)?.name ?? 'Absent Teacher';
      const timeStr = timingMap.get(p.periodNumber) ?? `Period ${p.periodNumber}`;
      lines.push(
        `• *P${p.periodNumber}* (${timeStr}) | *${p.classLabel}-${p.section}* | ${p.subject} -> *Substitute: ${subName}* (for ${absName})`
      );
    }
  }

  // Highlight updated class chart summary for today's affected classes
  const affectedClasses = Array.from(
    new Set(sortedProxies.map((p) => `${p.classLabel}-${p.section}`))
  );
  if (affectedClasses.length > 0) {
    lines.push('');
    lines.push("*Today's Updated Class Chart (Affected Classes):*");
    const todaySlots = routineSlots.filter((s) => s.day === dayName);
    const maxP = profile.dayPeriods[dayName] ?? 7;

    for (const clsKey of affectedClasses) {
      const [clsLabel, sec] = clsKey.split('-');
      const rowParts: string[] = [];
      for (let p = 1; p <= maxP; p++) {
        const proxy = sortedProxies.find(
          (pr) => pr.periodNumber === p && pr.classLabel === clsLabel && pr.section === sec
        );
        if (proxy) {
          const subT = teacherMap.get(proxy.substituteTeacherId)?.name ?? 'Sub';
          rowParts.push(`P${p}: ${proxy.subject} [*${subT}*]`);
        } else {
          const reg = todaySlots.find(
            (s) => s.periodNumber === p && s.classLabel === clsLabel && s.section === sec
          );
          if (reg) {
            const regT = teacherMap.get(reg.teacherId)?.name ?? '';
            rowParts.push(`P${p}: ${reg.subject} (${regT})`);
          }
        }
      }
      lines.push(`*${clsKey}*: ${rowParts.join(' | ')}`);
    }
  }

  lines.push('');
  lines.push('— Sent via PB School Routine');
  return lines.join('\n');
}

export function buildMasterRoutineWhatsappText(params: {
  profile: SchoolProfile;
  routineSlots: RoutineSlot[];
  teachers: Teacher[];
}): string {
  const { profile, routineSlots, teachers } = params;
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const classLabels = generateClassLabels(profile.totalClasses, profile.startClassNumber);
  const sectionLabels = generateSectionLabels(profile.sectionsPerClass);

  const lines: string[] = [
    `*${profile.schoolName}*`,
    `Target Group: ${profile.whatsappGroupName || "School Teachers' Group"}`,
    `Updated School Routine Notification`,
    `Issued by: ${profile.headRole} ${profile.headName}`,
    '',
  ];

  for (const cls of classLabels) {
    for (const sec of sectionLabels) {
      const count = routineSlots.filter(
        (s) => s.classLabel === cls && s.section === sec
      ).length;
      lines.push(`• ${cls}-${sec}: ${count} weekly periods scheduled`);
    }
  }

  lines.push('');
  lines.push('Teacher Load Summary:');
  for (const t of teachers) {
    const cnt = routineSlots.filter((s) => s.teacherId === t.id).length;
    if (cnt > 0) {
      lines.push(`• ${t.name} (${t.appointmentSubject}): ${cnt} classes/week`);
    }
  }

  lines.push('');
  lines.push('Please check PB School Routine app for full day-wise period timings.');
  void teacherMap;
  return lines.join('\n');
}

export function openWhatsappGroupShare(messageText: string): void {
  const encoded = encodeURIComponent(messageText);
  // Uses standard WhatsApp text share URI so Admin picks the single configured Teachers' WhatsApp Group
  const url = `https://wa.me/?text=${encoded}`;
  window.location.href = url;
}

export function exportRoutinePdf(params: {
  mode: 'class' | 'teacher' | 'master';
  profile: SchoolProfile;
  routineSlots: RoutineSlot[];
  teachers: Teacher[];
  selectedClassLabel?: string;
  selectedSection?: string;
  selectedTeacherId?: string;
}): void {
  const {
    mode,
    profile,
    routineSlots,
    teachers,
    selectedClassLabel,
    selectedSection,
    selectedTeacherId,
  } = params;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const maxPeriods = Math.max(...Object.values(profile.dayPeriods), 7);
  const tiffinRange = getTiffinTimeRange(profile);

  const addBrandHeader = (title: string, subtitle: string) => {
    doc.setFillColor(49, 46, 129); // Indigo-900
    doc.rect(10, 8, 277, 18, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.text(profile.schoolName, 14, 15.5);
    doc.setFontSize(9.5);
    doc.text(
      `${profile.headRole}: ${profile.headName}  |  ${title}  |  ${subtitle}`,
      14,
      22
    );
    doc.setTextColor(224, 231, 255);
    doc.setFontSize(8.5);
    doc.text('PB School Routine', 252, 16);
  };

  const buildPeriodHeaders = (): string[] => {
    const cols: string[] = ['Day'];
    for (let p = 1; p <= maxPeriods; p++) {
      const timing = profile.periodTimings.find((t) => t.periodNumber === p);
      const timeLabel = timing
        ? `\n${formatTime12Hour(timing.startTime)}-${formatTime12Hour(timing.endTime)}`
        : '';
      cols.push(`P${p}${timeLabel}`);
      if (p === profile.tiffinAfterPeriod && tiffinRange) {
        cols.push(`TIFFIN\n${formatTime12Hour(tiffinRange.start)}`);
      }
    }
    return cols;
  };

  if (mode === 'class') {
    const cls = selectedClassLabel ?? generateClassLabels(profile.totalClasses, profile.startClassNumber)[0];
    const sec = selectedSection ?? 'A';
    addBrandHeader(`Class-Wise Routine: ${cls} - Section ${sec}`, `Generated ${new Date().toLocaleDateString()}`);

    const classTeacher = teachers.find(
      (t) => t.assignedClass === cls && t.assignedSection === sec
    );
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(10);
    doc.text(
      `Class Teacher: ${classTeacher ? classTeacher.name : 'Unassigned'}`,
      14,
      32
    );

    const head = [buildPeriodHeaders()];
    const body = DAYS_OF_WEEK.map((day) => {
      const dayMax = profile.dayPeriods[day] ?? 0;
      const row: string[] = [day];
      for (let p = 1; p <= maxPeriods; p++) {
        if (p > dayMax) {
          row.push('—');
        } else {
          const slot = routineSlots.find(
            (s) =>
              s.day === day &&
              s.periodNumber === p &&
              s.classLabel === cls &&
              s.section === sec
          );
          if (slot) {
            const tName = teacherMap.get(slot.teacherId)?.name ?? '';
            row.push(`${slot.subject}\n(${tName})`);
          } else {
            row.push('Free');
          }
        }
        if (p === profile.tiffinAfterPeriod && tiffinRange) {
          row.push('BREAK');
        }
      }
      return row;
    });

    autoTable(doc, {
      startY: 36,
      head,
      body,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2.5, halign: 'center', valign: 'middle' },
      headStyles: { fillColor: [55, 48, 163], textColor: 255, fontSize: 7.5 },
      columnStyles: { 0: { fontStyle: 'bold', fillColor: [241, 245, 249], halign: 'left' } },
    });

    doc.save(`${profile.schoolName.replace(/\s+/g, '_')}_${cls}_${sec}_Routine.pdf`);
    return;
  }

  if (mode === 'teacher') {
    const teacher = teachers.find((t) => t.id === selectedTeacherId) ?? teachers[0];
    if (!teacher) return;
    addBrandHeader(
      `Teacher Routine: ${teacher.name}`,
      `${teacher.role} · ${teacher.appointmentSubject} · ${teacher.stream}`
    );

    const head = [buildPeriodHeaders()];
    const body = DAYS_OF_WEEK.map((day) => {
      const dayMax = profile.dayPeriods[day] ?? 0;
      const row: string[] = [day];
      for (let p = 1; p <= maxPeriods; p++) {
        if (p > dayMax) {
          row.push('—');
        } else {
          const slot = routineSlots.find(
            (s) => s.day === day && s.periodNumber === p && s.teacherId === teacher.id
          );
          row.push(slot ? `${slot.classLabel}-${slot.section}\n${slot.subject}` : 'Free');
        }
        if (p === profile.tiffinAfterPeriod && tiffinRange) {
          row.push('BREAK');
        }
      }
      return row;
    });

    autoTable(doc, {
      startY: 32,
      head,
      body,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2.5, halign: 'center', valign: 'middle' },
      headStyles: { fillColor: [55, 48, 163], textColor: 255, fontSize: 7.5 },
      columnStyles: { 0: { fontStyle: 'bold', fillColor: [241, 245, 249], halign: 'left' } },
    });

    doc.save(`${teacher.name.replace(/\s+/g, '_')}_Routine.pdf`);
    return;
  }

  // Consolidated Master Routine for HT / TIC
  const classLabels = generateClassLabels(profile.totalClasses, profile.startClassNumber);
  const sectionLabels = generateSectionLabels(profile.sectionsPerClass);

  DAYS_OF_WEEK.forEach((day, idx) => {
    if (idx > 0) doc.addPage();
    addBrandHeader(
      `Master Routine — ${day}`,
      `Consolidated School Chart for ${profile.headRole} ${profile.headName}`
    );

    const dayMax = profile.dayPeriods[day] ?? 0;
    const cols: string[] = ['Class / Sec'];
    for (let p = 1; p <= dayMax; p++) {
      const timing = profile.periodTimings.find((t) => t.periodNumber === p);
      cols.push(`P${p}${timing ? `\n${formatTime12Hour(timing.startTime)}` : ''}`);
      if (p === profile.tiffinAfterPeriod && tiffinRange) {
        cols.push('TIFFIN');
      }
    }

    const body: string[][] = [];
    for (const cls of classLabels) {
      for (const sec of sectionLabels) {
        const row: string[] = [`${cls} - ${sec}`];
        for (let p = 1; p <= dayMax; p++) {
          const slot = routineSlots.find(
            (s) =>
              s.day === day &&
              s.periodNumber === p &&
              s.classLabel === cls &&
              s.section === sec
          );
          if (slot) {
            const tName = teacherMap.get(slot.teacherId)?.name ?? '';
            row.push(`${slot.subject}\n${tName}`);
          } else {
            row.push('—');
          }
          if (p === profile.tiffinAfterPeriod && tiffinRange) {
            row.push('Break');
          }
        }
        body.push(row);
      }
    }

    autoTable(doc, {
      startY: 30,
      head: [cols],
      body,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2, halign: 'center', valign: 'middle' },
      headStyles: { fillColor: [55, 48, 163], textColor: 255, fontSize: 7.5 },
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: [241, 245, 249], halign: 'left', cellWidth: 26 },
      },
    });
  });

  doc.save(`${profile.schoolName.replace(/\s+/g, '_')}_Master_Routine_${SHORT_DAY_LABELS.Monday}-${SHORT_DAY_LABELS.Saturday}.pdf`);
}
