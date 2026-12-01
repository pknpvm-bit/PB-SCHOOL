import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Info,
  MessageSquare,
  Save,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import {
  DAYS_OF_WEEK,
  SHORT_DAY_LABELS,
  buildDefaultPeriodTimings,
  createDefaultSchoolProfile,
  formatTime12Hour,
  generateClassLabels,
  getTiffinTimeRange,
} from '../constants/schoolConstants';
import type { DayOfWeek, HeadRole, PeriodSlotTiming, SchoolProfile } from '../types/school';
import { BrandLogo } from './BrandLogo';

interface SchoolProfileWizardProps {
  initialProfile: SchoolProfile | null;
  isFirstSetup: boolean;
  onSave: (profile: SchoolProfile) => Promise<void>;
  onCancel?: () => void;
}

export const SchoolProfileWizard: React.FC<SchoolProfileWizardProps> = ({
  initialProfile,
  isFirstSetup,
  onSave,
  onCancel,
}) => {
  const defaults = useMemo(
    () => initialProfile ?? createDefaultSchoolProfile(),
    [initialProfile]
  );

  const [schoolName, setSchoolName] = useState(defaults.schoolName);
  const [headRole, setHeadRole] = useState<HeadRole>(defaults.headRole);
  const [headName, setHeadName] = useState(defaults.headName);
  const [totalClasses, setTotalClasses] = useState(defaults.totalClasses);
  const [startClassNumber, setStartClassNumber] = useState(defaults.startClassNumber);
  const [sectionsPerClass, setSectionsPerClass] = useState(defaults.sectionsPerClass);
  const [totalTeachers, setTotalTeachers] = useState(defaults.totalTeachers);
  const [dayPeriods, setDayPeriods] = useState<Record<DayOfWeek, number>>(
    defaults.dayPeriods
  );
  const [startTime, setStartTime] = useState(defaults.startTime);
  const [periodDurationMin, setPeriodDurationMin] = useState(defaults.periodDurationMin);
  const [tiffinAfterPeriod, setTiffinAfterPeriod] = useState(defaults.tiffinAfterPeriod);
  const [tiffinDurationMin, setTiffinDurationMin] = useState(defaults.tiffinDurationMin);
  const [periodTimings, setPeriodTimings] = useState<PeriodSlotTiming[]>(
    defaults.periodTimings
  );
  const [whatsappGroupName, setWhatsappGroupName] = useState(defaults.whatsappGroupName);
  const [whatsappGroupLink, setWhatsappGroupLink] = useState(defaults.whatsappGroupLink);
  const [whatsappAutoSendEnabled, setWhatsappAutoSendEnabled] = useState(
    defaults.whatsappAutoSendEnabled
  );
  const [whatsappPrivacyApproved, setWhatsappPrivacyApproved] = useState(
    defaults.whatsappPrivacyApproved
  );

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const maxDayPeriods = Math.max(...Object.values(dayPeriods), 1);

  const recalculateTimings = (
    nextMaxPeriods: number,
    nextStart: string,
    nextDuration: number,
    nextTiffinAfter: number,
    nextTiffinDuration: number
  ) => {
    setPeriodTimings(
      buildDefaultPeriodTimings(
        nextMaxPeriods,
        nextStart,
        nextDuration,
        nextTiffinAfter,
        nextTiffinDuration
      )
    );
  };

  const handleDayPeriodsChange = (day: DayOfWeek, val: number) => {
    const safeVal = Math.max(1, Math.min(10, val));
    const next = { ...dayPeriods, [day]: safeVal };
    setDayPeriods(next);
    const newMax = Math.max(...Object.values(next), 1);
    if (newMax !== periodTimings.length) {
      recalculateTimings(
        newMax,
        startTime,
        periodDurationMin,
        tiffinAfterPeriod,
        tiffinDurationMin
      );
    }
  };

  const handleTimingFieldChange = (
    periodNumber: number,
    field: 'startTime' | 'endTime',
    value: string
  ) => {
    setPeriodTimings((prev) =>
      prev.map((slot) =>
        slot.periodNumber === periodNumber ? { ...slot, [field]: value } : slot
      )
    );
  };

  const previewProfile: SchoolProfile = {
    id: 1,
    schoolName,
    headRole,
    headName,
    totalClasses,
    startClassNumber,
    sectionsPerClass,
    totalTeachers,
    dayPeriods,
    periodDurationMin,
    startTime,
    tiffinAfterPeriod,
    tiffinDurationMin,
    periodTimings,
    whatsappGroupName,
    whatsappGroupLink,
    whatsappAutoSendEnabled,
    whatsappPrivacyApproved,
    updatedAt: new Date().toISOString(),
  };
  const tiffinRange = getTiffinTimeRange(previewProfile);
  const previewClasses = generateClassLabels(totalClasses, startClassNumber);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolName.trim()) {
      setError('School Name is required.');
      return;
    }
    if (!headName.trim()) {
      setError('Head Teacher (HT) or Teacher-in-Charge (TIC) Name is required.');
      return;
    }
    if (whatsappAutoSendEnabled && !whatsappPrivacyApproved) {
      setError(
        'Please confirm Admin privacy approval before enabling automatic WhatsApp Group delivery.'
      );
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave({
        ...previewProfile,
        schoolName: schoolName.trim(),
        headName: headName.trim(),
        whatsappGroupName: whatsappGroupName.trim(),
        whatsappGroupLink: whatsappGroupLink.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={isFirstSetup ? 'min-h-screen bg-slate-50 py-6 px-4 sm:px-6' : ''}>
      <div className="max-w-3xl mx-auto">
        {isFirstSetup && (
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
            <BrandLogo size="md" subtitle="First-Time School Profile Setup" />
            <div className="text-xs text-slate-500">
              Smart defaults pre-filled · Edit any field anytime
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-700">
              {error}
            </div>
          )}

          {/* Section 1: School Identity & Leadership */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div>
              <h2 className="text-lg font-display font-bold text-slate-900">
                School Identity & Head
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Stored offline on your Android device in local SQLite
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                School Name *
              </label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="Enter full school name"
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Head Role *
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                  {(['HT', 'TIC'] as const).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setHeadRole(role)}
                      className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
                        headRole === role
                          ? 'bg-indigo-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  {headRole === 'HT' ? 'Head Teacher (HT) Name *' : 'Teacher-in-Charge (TIC) Name *'}
                </label>
                <input
                  type="text"
                  value={headName}
                  onChange={(e) => setHeadName(e.target.value)}
                  placeholder={`Enter ${headRole} full name`}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  required
                />
              </div>
            </div>
          </section>

          {/* Section 2: Classes, Sections & Staff Strength */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-display font-bold text-slate-900">
                  Classes, Sections & Staff Capacity
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Preview: {previewClasses.join(', ')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Starting Class
                </label>
                <select
                  value={startClassNumber}
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    const maxAllowed = Math.max(1, 13 - nextStart);
                    setStartClassNumber(nextStart);
                    if (totalClasses > maxAllowed) {
                      setTotalClasses(maxAllowed);
                    }
                  }}
                  className="w-full min-h-[46px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  <option value={1}>Class I (Primary–HS)</option>
                  <option value={5}>Class V (V–X / V–XII)</option>
                  <option value={6}>Class VI (VI–XII)</option>
                  <option value={9}>Class IX (IX–XII)</option>
                  <option value={11}>Class XI (HS XI–XII)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Total Classes (Max {13 - startClassNumber}) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={13 - startClassNumber}
                  value={totalClasses}
                  onChange={(e) => {
                    const maxAllowed = 13 - startClassNumber;
                    setTotalClasses(
                      Math.max(1, Math.min(maxAllowed, Number(e.target.value) || 1))
                    );
                  }}
                  className="w-full min-h-[46px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Sections / Class *
                </label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={sectionsPerClass}
                  onChange={(e) =>
                    setSectionsPerClass(Math.max(1, Math.min(6, Number(e.target.value) || 1)))
                  }
                  className="w-full min-h-[46px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Total Teachers *
                </label>
                <input
                  type="number"
                  min={1}
                  max={150}
                  value={totalTeachers}
                  onChange={(e) =>
                    setTotalTeachers(Math.max(1, Math.min(150, Number(e.target.value) || 1)))
                  }
                  className="w-full min-h-[46px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </div>
          </section>

          {/* Section 3: Day-Wise Periods, Timings & Tiffin Break */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
            <div>
              <h2 className="text-lg font-display font-bold text-slate-900">
                Day-Wise Periods, Bell Timings & Tiffin
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize periods per weekday, start time (default 11:00 AM), and Tiffin break
              </p>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Number of Periods per Day (Monday – Saturday)
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                {DAYS_OF_WEEK.map((day) => (
                  <div
                    key={day}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center"
                  >
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {SHORT_DAY_LABELS[day]}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={dayPeriods[day]}
                      onChange={(e) =>
                        handleDayPeriodsChange(day, Number(e.target.value) || 1)
                      }
                      className="w-full min-h-[40px] px-2 py-1 rounded-lg border border-slate-300 bg-white text-center text-sm font-bold text-slate-900 tabular-nums"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  School Start Time
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => {
                    const v = e.target.value || '11:00';
                    setStartTime(v);
                    recalculateTimings(
                      maxDayPeriods,
                      v,
                      periodDurationMin,
                      tiffinAfterPeriod,
                      tiffinDurationMin
                    );
                  }}
                  className="w-full min-h-[46px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Period Duration (min)
                </label>
                <input
                  type="number"
                  min={20}
                  max={90}
                  value={periodDurationMin}
                  onChange={(e) => {
                    const v = Math.max(20, Math.min(90, Number(e.target.value) || 40));
                    setPeriodDurationMin(v);
                    recalculateTimings(
                      maxDayPeriods,
                      startTime,
                      v,
                      tiffinAfterPeriod,
                      tiffinDurationMin
                    );
                  }}
                  className="w-full min-h-[46px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tiffin After Period
                </label>
                <select
                  value={tiffinAfterPeriod}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setTiffinAfterPeriod(v);
                    recalculateTimings(
                      maxDayPeriods,
                      startTime,
                      periodDurationMin,
                      v,
                      tiffinDurationMin
                    );
                  }}
                  className="w-full min-h-[46px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm"
                >
                  <option value={0}>No Tiffin Break</option>
                  {Array.from({ length: Math.max(1, maxDayPeriods - 1) }, (_, i) => i + 1).map(
                    (p) => (
                      <option key={p} value={p}>
                        After Period {p}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tiffin Duration (min)
                </label>
                <input
                  type="number"
                  min={10}
                  max={60}
                  disabled={tiffinAfterPeriod === 0}
                  value={tiffinDurationMin}
                  onChange={(e) => {
                    const v = Math.max(10, Math.min(60, Number(e.target.value) || 30));
                    setTiffinDurationMin(v);
                    recalculateTimings(
                      maxDayPeriods,
                      startTime,
                      periodDurationMin,
                      tiffinAfterPeriod,
                      v
                    );
                  }}
                  className="w-full min-h-[46px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm tabular-nums disabled:opacity-50"
                />
              </div>
            </div>

            {/* Editable Period Slot Timings */}
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <Clock className="w-4 h-4 text-indigo-600" />
                  <span>Period & Tiffin Slot Timings (Tap any slot to fine-tune)</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    recalculateTimings(
                      maxDayPeriods,
                      startTime,
                      periodDurationMin,
                      tiffinAfterPeriod,
                      tiffinDurationMin
                    )
                  }
                  className="text-xs font-semibold text-indigo-700 hover:underline min-h-[36px] px-2"
                >
                  Auto-Recalculate
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {periodTimings.map((slot) => (
                  <React.Fragment key={slot.periodNumber}>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 bg-slate-50/70">
                      <span className="text-xs font-bold text-slate-800 w-16 tabular-nums">
                        Period {slot.periodNumber}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={slot.startTime}
                          onChange={(e) =>
                            handleTimingFieldChange(
                              slot.periodNumber,
                              'startTime',
                              e.target.value
                            )
                          }
                          className="min-h-[36px] px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                        />
                        <span className="text-slate-400 text-xs">–</span>
                        <input
                          type="time"
                          value={slot.endTime}
                          onChange={(e) =>
                            handleTimingFieldChange(
                              slot.periodNumber,
                              'endTime',
                              e.target.value
                            )
                          }
                          className="min-h-[36px] px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                        />
                      </div>
                    </div>

                    {slot.periodNumber === tiffinAfterPeriod && tiffinRange && (
                      <div className="sm:col-span-2 flex items-center justify-between rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                        <span>Tiffin / Lunch Break ({tiffinDurationMin} min)</span>
                        <span className="tabular-nums">
                          {formatTime12Hour(tiffinRange.start)} – {formatTime12Hour(tiffinRange.end)}
                        </span>
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </section>

          {/* Section 4: Single Teachers' WhatsApp Group Setup */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-green-50 border border-green-200 flex items-center justify-center shrink-0">
                <MessageSquare className="w-5 h-5 text-green-700" />
              </div>
              <div>
                <h2 className="text-lg font-display font-bold text-slate-900">
                  Teachers&apos; WhatsApp Group (Group-Only Alerts)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Routine updates & daily proxy charts are shared ONLY with this single configured School Teachers&apos; WhatsApp Group — never individual messages to every teacher.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Teachers&apos; WhatsApp Group Name
                </label>
                <input
                  type="text"
                  value={whatsappGroupName}
                  onChange={(e) => setWhatsappGroupName(e.target.value)}
                  placeholder="e.g. PB High School Teachers Group"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Group Invite Link or Group ID (Optional)
                </label>
                <input
                  type="text"
                  value={whatsappGroupLink}
                  onChange={(e) => setWhatsappGroupLink(e.target.value)}
                  placeholder="https://chat.whatsapp.com/..."
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-slate-600">
                <Wifi className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Internet & Privacy Notice:</strong> All school data stays offline on this device. Sending proxy charts or routine updates to WhatsApp requires an active internet connection and transmits only the routine/proxy summary externally to your chosen Teachers&apos; WhatsApp Group.
                </span>
              </div>

              <label className="flex items-start gap-3 cursor-pointer min-h-[44px] py-1">
                <input
                  type="checkbox"
                  checked={whatsappPrivacyApproved}
                  onChange={(e) => setWhatsappPrivacyApproved(e.target.checked)}
                  className="mt-0.5 w-5 h-5 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                />
                <span className="text-xs font-medium text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-green-700 shrink-0" />
                  <span>
                    Admin Privacy Approval: I authorize sharing routine & proxy updates externally with the configured Teachers&apos; WhatsApp Group when internet is available.
                  </span>
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer min-h-[44px] py-1">
                <input
                  type="checkbox"
                  checked={whatsappAutoSendEnabled}
                  onChange={(e) => setWhatsappAutoSendEnabled(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                />
                <span className="text-xs font-medium text-slate-800">
                  Prompt/Auto-send proxy & routine updates to Teachers&apos; WhatsApp Group after confirmation
                </span>
              </label>
            </div>
          </section>

          {/* Submit / Cancel Bar */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-1 pb-6">
            {onCancel && !isFirstSetup && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[48px] px-6 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-50"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] px-6 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
            >
              {isFirstSetup ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>
                {saving
                  ? 'Saving to SQLite...'
                  : isFirstSetup
                    ? 'Save School Profile & Open Dashboard'
                    : 'Update School Profile'}
              </span>
            </button>
          </div>
        </form>

        {isFirstSetup && (
          <div className="mt-2 pb-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Info className="w-3.5 h-3.5" />
            <span>You can update all settings anytime from School Profile Update in the menu.</span>
          </div>
        )}
      </div>
    </div>
  );
};
