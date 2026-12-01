import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  X,
} from 'lucide-react';
import {
  DAYS_OF_WEEK,
  SHORT_DAY_LABELS,
  WB_INDIAN_SUBJECTS,
  formatTime12Hour,
  generateClassLabels,
  generateSectionLabels,
  getTiffinTimeRange,
} from '../constants/schoolConstants';
import type {
  ClassSubjectConfig,
  DayOfWeek,
  RoutineSlot,
  RoutineValidationIssue,
  SchoolProfile,
  Teacher,
} from '../types/school';
import { validateManualSlotChange } from '../utils/routineValidator';

interface ManualRoutineViewProps {
  profile: SchoolProfile;
  teachers: Teacher[];
  classSubjects: ClassSubjectConfig[];
  routineSlots: RoutineSlot[];
  onSaveSlot: (slot: RoutineSlot) => Promise<void>;
  onDeleteSlot: (
    day: DayOfWeek,
    periodNumber: number,
    classLabel: string,
    section: string
  ) => Promise<void>;
}

export const ManualRoutineView: React.FC<ManualRoutineViewProps> = ({
  profile,
  teachers,
  classSubjects,
  routineSlots,
  onSaveSlot,
  onDeleteSlot,
}) => {
  const classLabels = useMemo(
    () => generateClassLabels(profile.totalClasses, profile.startClassNumber),
    [profile.totalClasses, profile.startClassNumber]
  );
  const sectionLabels = useMemo(
    () => generateSectionLabels(profile.sectionsPerClass),
    [profile.sectionsPerClass]
  );

  const [selectedClass, setSelectedClass] = useState(classLabels[0] ?? 'Class V');
  const [selectedSection, setSelectedSection] = useState(sectionLabels[0] ?? 'A');
  const [editingCell, setEditingCell] = useState<{
    day: DayOfWeek;
    periodNumber: number;
  } | null>(null);
  const [cellSubject, setCellSubject] = useState('');
  const [cellTeacherId, setCellTeacherId] = useState('');
  const [saveNotice, setSaveNotice] = useState('');

  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const maxPeriods = Math.max(...Object.values(profile.dayPeriods), 7);
  const tiffinRange = getTiffinTimeRange(profile);
  const timingMap = new Map(profile.periodTimings.map((pt) => [pt.periodNumber, pt]));

  const availableSubjects = useMemo(() => {
    const clsSubj =
      classSubjects.find((cs) => cs.classLabel === selectedClass)?.subjects ?? [];
    const merged = Array.from(new Set([...clsSubj, ...WB_INDIAN_SUBJECTS]));
    return merged;
  }, [classSubjects, selectedClass]);

  const validationIssues: RoutineValidationIssue[] = useMemo(() => {
    if (!editingCell || !cellSubject || !cellTeacherId) return [];
    return validateManualSlotChange({
      day: editingCell.day,
      periodNumber: editingCell.periodNumber,
      classLabel: selectedClass,
      section: selectedSection,
      subject: cellSubject,
      teacherId: cellTeacherId,
      existingSlots: routineSlots,
      teachers,
      profile,
    });
  }, [
    editingCell,
    cellSubject,
    cellTeacherId,
    selectedClass,
    selectedSection,
    routineSlots,
    teachers,
    profile,
  ]);

  const hardErrors = validationIssues.filter((i) => i.severity === 'error');
  const warnings = validationIssues.filter((i) => i.severity === 'warning');

  const openCellEditor = (day: DayOfWeek, periodNumber: number) => {
    const existing = routineSlots.find(
      (s) =>
        s.day === day &&
        s.periodNumber === periodNumber &&
        s.classLabel === selectedClass &&
        s.section === selectedSection
    );
    setCellSubject(existing?.subject ?? availableSubjects[0] ?? 'Bengali');
    setCellTeacherId(existing?.teacherId ?? teachers[0]?.id ?? '');
    setEditingCell({ day, periodNumber });
  };

  const handleSaveCell = async () => {
    if (!editingCell || !cellSubject || !cellTeacherId) return;
    if (hardErrors.length > 0) return;

    await onSaveSlot({
      id: `slot_${editingCell.day}_${editingCell.periodNumber}_${selectedClass}_${selectedSection}`,
      day: editingCell.day,
      periodNumber: editingCell.periodNumber,
      classLabel: selectedClass,
      section: selectedSection,
      subject: cellSubject,
      teacherId: cellTeacherId,
      isManual: true,
      updatedAt: new Date().toISOString(),
    });
    setEditingCell(null);
    setSaveNotice(
      `Saved ${selectedClass}-${selectedSection} · ${SHORT_DAY_LABELS[editingCell.day]} P${editingCell.periodNumber}`
    );
    setTimeout(() => setSaveNotice(''), 2500);
  };

  const handleClearCell = async () => {
    if (!editingCell) return;
    await onDeleteSlot(
      editingCell.day,
      editingCell.periodNumber,
      selectedClass,
      selectedSection
    );
    setEditingCell(null);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900">
              Manual Routine Editor
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tap any period cell in the ready-made grid to assign or edit · Live rule validation flags conflicts in red
            </p>
          </div>
          {saveNotice && (
            <span className="text-xs font-semibold text-green-700 bg-green-50 border border-green-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{saveNotice}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {classLabels.map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => setSelectedClass(cls)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                selectedClass === cls
                  ? 'bg-indigo-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cls}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 mr-1">Section:</span>
          {sectionLabels.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSelectedSection(sec)}
              className={`min-h-[40px] min-w-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                selectedSection === sec
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>
      </div>

      {/* Ready-Made Timetable Grid */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-700">
              <th className="p-2.5 text-left font-bold border border-slate-200 w-24">
                Day
              </th>
              {Array.from({ length: maxPeriods }, (_, i) => i + 1).map((p) => {
                const timing = timingMap.get(p);
                return (
                  <React.Fragment key={p}>
                    <th className="p-2 text-center font-bold border border-slate-200">
                      <div>Period {p}</div>
                      {timing && (
                        <div className="text-[10px] font-normal text-slate-500 tabular-nums">
                          {formatTime12Hour(timing.startTime)}
                        </div>
                      )}
                    </th>
                    {p === profile.tiffinAfterPeriod && tiffinRange && (
                      <th className="p-2 text-center font-bold border border-amber-200 bg-amber-50 text-amber-900 w-20">
                        <div>Tiffin</div>
                        <div className="text-[10px] font-normal tabular-nums">
                          {formatTime12Hour(tiffinRange.start)}
                        </div>
                      </th>
                    )}
                  </React.Fragment>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {DAYS_OF_WEEK.map((day) => {
              const dayMax = profile.dayPeriods[day] ?? 0;
              return (
                <tr key={day}>
                  <td className="p-2.5 font-bold text-slate-800 border border-slate-200 bg-slate-50">
                    {SHORT_DAY_LABELS[day]}
                  </td>
                  {Array.from({ length: maxPeriods }, (_, i) => i + 1).map((p) => {
                    const slot = routineSlots.find(
                      (s) =>
                        s.day === day &&
                        s.periodNumber === p &&
                        s.classLabel === selectedClass &&
                        s.section === selectedSection
                    );
                    const t = slot ? teacherMap.get(slot.teacherId) : undefined;
                    const disabled = p > dayMax;

                    return (
                      <React.Fragment key={p}>
                        <td className="p-1.5 border border-slate-200 text-center align-middle">
                          {disabled ? (
                            <span className="text-slate-300">—</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openCellEditor(day, p)}
                              className={`w-full min-h-[58px] px-2 py-1.5 rounded-xl border text-center transition-colors flex flex-col items-center justify-center ${
                                slot
                                  ? 'bg-slate-50 border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/40'
                                  : 'bg-white border-dashed border-slate-300 hover:border-indigo-500 text-slate-400'
                              }`}
                            >
                              {slot ? (
                                <>
                                  <span className="font-bold text-slate-900 leading-tight">
                                    {slot.subject}
                                  </span>
                                  {t && (
                                    <span
                                      className="text-[11px] font-semibold mt-0.5 leading-tight"
                                      style={{ color: t.colorHex }}
                                    >
                                      {t.name}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-[11px] font-medium">+ Assign</span>
                              )}
                            </button>
                          )}
                        </td>
                        {p === profile.tiffinAfterPeriod && tiffinRange && (
                          <td className="p-2 border border-amber-200 bg-amber-50/60 text-center text-[10px] font-semibold text-amber-800">
                            Break
                          </td>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Cell Editor Modal with Real-Time Red Rule Validation */}
      {editingCell && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Timetable Cell"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setEditingCell(null)}
          />
          <div className="relative z-10 w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-indigo-700">
                  {selectedClass} - Section {selectedSection} · {editingCell.day} Period{' '}
                  {editingCell.periodNumber}
                </div>
                <h3 className="text-lg font-display font-bold text-slate-900">
                  Assign Subject & Teacher
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Subject
                </label>
                <select
                  value={cellSubject}
                  onChange={(e) => setCellSubject(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  {availableSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Teacher
                </label>
                {teachers.length === 0 ? (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-700">
                    No teachers available. Please add teachers in Teacher Information first.
                  </div>
                ) : (
                  <select
                    value={cellTeacherId}
                    onChange={(e) => setCellTeacherId(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.role} · {t.appointmentSubject} · {t.stream})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* RED Rule Violation Errors */}
              {hardErrors.length > 0 && (
                <div className="rounded-2xl bg-red-50 border-2 border-red-600 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-red-700 uppercase tracking-wide">
                    <AlertOctagon className="w-4 h-4 shrink-0" />
                    <span>Rule Conflict Detected — Cannot Save</span>
                  </div>
                  <ul className="space-y-1.5 text-xs font-semibold text-red-800">
                    {hardErrors.map((err) => (
                      <li key={err.code}>{err.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Advisory Warnings */}
              {warnings.length > 0 && (
                <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Rule Advisory</span>
                  </div>
                  <ul className="space-y-1 text-xs text-amber-800">
                    {warnings.map((w) => (
                      <li key={w.code}>{w.message}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 pb-safe flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleClearCell}
                className="min-h-[46px] px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-bold flex items-center gap-1.5 hover:bg-red-100"
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear Slot</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="min-h-[46px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={hardErrors.length > 0 || !cellTeacherId || !cellSubject}
                  onClick={handleSaveCell}
                  className="min-h-[46px] px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-bold disabled:opacity-45"
                >
                  Save Slot
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
