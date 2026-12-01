import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarCog,
  CheckCircle2,
  Clock,
  Copy,
  MessageSquare,
  ShieldAlert,
  UserCheck,
  UserX,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  DAYS_OF_WEEK,
  formatTime12Hour,
} from '../constants/schoolConstants';
import type {
  DailyAbsence,
  DailyProxy,
  DayOfWeek,
  DrawerPage,
  RoutineSlot,
  SchoolProfile,
  Teacher,
} from '../types/school';
import { rankSubstituteTeachers } from '../utils/substituteRanker';
import {
  buildDailyProxyWhatsappText,
  openWhatsappGroupShare,
} from '../utils/whatsappAndPdf';

interface DashboardViewProps {
  profile: SchoolProfile;
  teachers: Teacher[];
  routineSlots: RoutineSlot[];
  absencesToday: DailyAbsence[];
  proxiesToday: DailyProxy[];
  todayIso: string;
  onToggleAbsence: (teacherId: string) => Promise<void>;
  onAssignProxy: (proxy: DailyProxy) => Promise<void>;
  onMarkWhatsappNotified: () => Promise<void>;
  onNavigate: (page: DrawerPage) => void;
}

function getTodaySchoolDay(date: Date): { dayName: DayOfWeek; isSunday: boolean } {
  const jsDay = date.getDay(); // 0=Sun, 1=Mon...6=Sat
  if (jsDay === 0) {
    return { dayName: 'Monday', isSunday: true };
  }
  return { dayName: DAYS_OF_WEEK[jsDay - 1] ?? 'Monday', isSunday: false };
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  teachers,
  routineSlots,
  absencesToday,
  proxiesToday,
  todayIso,
  onToggleAbsence,
  onAssignProxy,
  onMarkWhatsappNotified,
  onNavigate,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [activeSlotForProxy, setActiveSlotForProxy] = useState<RoutineSlot | null>(null);
  const [selectedSubId, setSelectedSubId] = useState<string>('');
  const [whatsappFeedback, setWhatsappFeedback] = useState<{
    type: 'info' | 'error' | 'success';
    text: string;
  } | null>(null);
  const [copiedPreview, setCopiedPreview] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const { dayName, isSunday } = useMemo(() => getTodaySchoolDay(now), [now]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const absentIds = useMemo(
    () => new Set(absencesToday.map((a) => a.teacherId)),
    [absencesToday]
  );

  const timingMap = useMemo(
    () => new Map(profile.periodTimings.map((pt) => [pt.periodNumber, pt])),
    [profile.periodTimings]
  );

  const liveDateLabel = now.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const liveTimeLabel = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  // Collect all scheduled periods today for ALL teachers marked absent
  const absentScheduledSlots = useMemo(() => {
    if (absentIds.size === 0) return [];
    return routineSlots
      .filter((s) => s.day === dayName && absentIds.has(s.teacherId))
      .sort((a, b) => {
        if (a.periodNumber !== b.periodNumber) return a.periodNumber - b.periodNumber;
        return `${a.classLabel}-${a.section}`.localeCompare(`${b.classLabel}-${b.section}`);
      });
  }, [absentIds, routineSlots, dayName]);

  const proxyBySlotKey = useMemo(() => {
    const map = new Map<string, DailyProxy>();
    for (const p of proxiesToday) {
      map.set(`${p.periodNumber}|${p.classLabel}|${p.section}`, p);
    }
    return map;
  }, [proxiesToday]);

  const candidatesForActiveSlot = useMemo(() => {
    if (!activeSlotForProxy) return [];
    return rankSubstituteTeachers({
      day: dayName,
      periodNumber: activeSlotForProxy.periodNumber,
      classLabel: activeSlotForProxy.classLabel,
      section: activeSlotForProxy.section,
      subject: activeSlotForProxy.subject,
      teachers,
      routineSlots,
      absencesToday,
      proxiesToday,
      profile,
    });
  }, [
    activeSlotForProxy,
    dayName,
    teachers,
    routineSlots,
    absencesToday,
    proxiesToday,
    profile,
  ]);

  const assignedProxyCount = absentScheduledSlots.filter((s) =>
    proxyBySlotKey.has(`${s.periodNumber}|${s.classLabel}|${s.section}`)
  ).length;
  const unassignedProxyCount = absentScheduledSlots.length - assignedProxyCount;

  const openProxySheet = (slot: RoutineSlot) => {
    const existing = proxyBySlotKey.get(
      `${slot.periodNumber}|${slot.classLabel}|${slot.section}`
    );
    const ranked = rankSubstituteTeachers({
      day: dayName,
      periodNumber: slot.periodNumber,
      classLabel: slot.classLabel,
      section: slot.section,
      subject: slot.subject,
      teachers,
      routineSlots,
      absencesToday,
      proxiesToday,
      profile,
    });
    setSelectedSubId(existing?.substituteTeacherId ?? ranked[0]?.teacher.id ?? '');
    setActiveSlotForProxy(slot);
  };

  const handleConfirmSubstitute = async () => {
    if (!activeSlotForProxy || !selectedSubId) return;
    const newProxy: DailyProxy = {
      id: `proxy_${todayIso}_${activeSlotForProxy.periodNumber}_${activeSlotForProxy.classLabel}_${activeSlotForProxy.section}`,
      dateIso: todayIso,
      dayName,
      periodNumber: activeSlotForProxy.periodNumber,
      classLabel: activeSlotForProxy.classLabel,
      section: activeSlotForProxy.section,
      absentTeacherId: activeSlotForProxy.teacherId,
      subject: activeSlotForProxy.subject,
      substituteTeacherId: selectedSubId,
      assignedAt: new Date().toISOString(),
      whatsappNotified: false,
    };
    await onAssignProxy(newProxy);
    setActiveSlotForProxy(null);

    if (profile.whatsappAutoSendEnabled && profile.whatsappPrivacyApproved) {
      if (!navigator.onLine) {
        setWhatsappFeedback({
          type: 'error',
          text: 'Substitute saved offline in SQLite. Internet is required to send the update to the Teachers\' WhatsApp Group.',
        });
      } else {
        setWhatsappFeedback({
          type: 'success',
          text: 'Substitute assigned in GREEN. Tap "Send to Teachers\' WhatsApp Group" below when ready to broadcast the updated chart.',
        });
      }
    }
  };

  const handleSendToWhatsappGroup = async () => {
    if (!profile.whatsappGroupName.trim()) {
      setWhatsappFeedback({
        type: 'error',
        text: "Please configure your School Teachers' WhatsApp Group in School Profile Update first.",
      });
      return;
    }
    if (!profile.whatsappPrivacyApproved) {
      setWhatsappFeedback({
        type: 'error',
        text: 'Admin privacy approval is required in School Profile Update before sharing externally with WhatsApp.',
      });
      return;
    }
    if (!isOnline) {
      setWhatsappFeedback({
        type: 'error',
        text: 'No internet connection detected. WhatsApp delivery requires internet; your proxy assignments remain safely saved offline.',
      });
      return;
    }
    const text = buildDailyProxyWhatsappText({
      profile,
      dateLabel: liveDateLabel,
      dayName,
      absences: absencesToday,
      proxies: proxiesToday,
      routineSlots,
      teachers,
    });
    await onMarkWhatsappNotified();
    setWhatsappFeedback({
      type: 'success',
      text: `Opening WhatsApp to share today's proxy chart with "${profile.whatsappGroupName}".`,
    });
    openWhatsappGroupShare(text);
  };

  const handleCopyWhatsappSummary = async () => {
    const text = buildDailyProxyWhatsappText({
      profile,
      dateLabel: liveDateLabel,
      dayName,
      absences: absencesToday,
      proxies: proxiesToday,
      routineSlots,
      teachers,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPreview(true);
      setTimeout(() => setCopiedPreview(false), 2000);
    } catch {
      setWhatsappFeedback({
        type: 'info',
        text: 'Clipboard unavailable; use the Send to Teachers\' WhatsApp Group button.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Date & Time Banner */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-indigo-700 tracking-tight">
            {isSunday ? 'Sunday · Showing Monday Schedule' : `${dayName} Active Schedule`}
          </div>
          <div className="mt-1 text-xl sm:text-2xl font-display font-bold text-slate-900">
            {liveDateLabel}
          </div>
          <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
            <span>{teachers.length} Teachers</span>
            <span aria-hidden="true">·</span>
            <span>{absencesToday.length} Absent Today</span>
            <span aria-hidden="true">·</span>
            <span>
              {assignedProxyCount}/{absentScheduledSlots.length} Proxies Covered
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 bg-slate-900 text-white rounded-2xl px-4 py-3 shrink-0 self-start sm:self-auto">
          <Clock className="w-5 h-5 text-indigo-300 shrink-0" />
          <div>
            <div className="text-[11px] text-slate-300 font-medium leading-none">
              Live School Clock
            </div>
            <div className="text-lg sm:text-xl font-mono font-semibold tabular-nums mt-1 leading-none">
              {liveTimeLabel}
            </div>
          </div>
        </div>
      </section>

      {/* Main Split Workspace: Teachers Attendance List + Absent Proxy Boxes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Teachers List with Distinct Colours + Absent Button */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900">
                Daily Teacher Attendance
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tap Absent beside any teacher to arrange proxy classes
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('teachers')}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              Manage Staff
            </button>
          </div>

          {teachers.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center mx-auto">
                <Users className="w-6 h-6" />
              </div>
              <div className="text-sm font-semibold text-slate-800">
                No teachers added yet
              </div>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Add your school&apos;s teachers in Teacher Information and generate your routine to enable daily proxy substitution.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('teachers')}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-700 text-white text-sm font-semibold hover:bg-indigo-800"
              >
                Add Teachers Now
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {teachers.map((teacher) => {
                const isAbsent = absentIds.has(teacher.id);
                const todayClasses = routineSlots.filter(
                  (s) => s.day === dayName && s.teacherId === teacher.id
                ).length;

                return (
                  <div
                    key={teacher.id}
                    className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                      isAbsent ? 'bg-red-50/60' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-display font-bold text-sm shrink-0"
                        style={{ backgroundColor: teacher.colorHex }}
                      >
                        {teacher.name
                          .split(' ')
                          .map((p) => p[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div
                          className="text-sm font-bold truncate"
                          style={{ color: isAbsent ? '#DC2626' : teacher.colorHex }}
                        >
                          {teacher.name}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {teacher.role} · {teacher.appointmentSubject} ·{' '}
                          <span className="tabular-nums">{todayClasses} periods today</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleAbsence(teacher.id)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors ${
                        isAbsent
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                      }`}
                    >
                      {isAbsent ? (
                        <>
                          <UserCheck className="w-4 h-4" />
                          <span>Absent (Undo)</span>
                        </>
                      ) : (
                        <>
                          <UserX className="w-4 h-4" />
                          <span>Absent</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Absent Teachers' Scheduled Periods (RED unassigned / GREEN assigned) */}
        <section className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-display font-bold text-slate-900">
                  Absent Teachers&apos; Scheduled Periods
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Red boxes need a substitute · Tap any box to assign · Assigned boxes turn Green
                </p>
              </div>
              {absentScheduledSlots.length > 0 && (
                <div className="text-xs font-semibold tabular-nums">
                  <span className="text-red-600">{unassignedProxyCount} Unassigned</span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="text-green-600">{assignedProxyCount} Assigned</span>
                </div>
              )}
            </div>

            {absencesToday.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-6 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-green-600 mx-auto" />
                <div className="text-sm font-semibold text-slate-800">
                  All teachers marked present for {dayName}
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Tap the <strong>Absent</strong> button next to one or more teachers to view their scheduled periods and assign top-ranked substitute teachers.
                </p>
              </div>
            ) : routineSlots.length === 0 ? (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 space-y-3">
                <div className="flex items-start gap-2.5 text-amber-900">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-bold">No routine created yet</div>
                    <p className="text-xs mt-1">
                      Teachers are marked absent, but no class routine exists in local SQLite yet. Generate a routine first to see their periods here.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('auto-routine')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-semibold flex items-center gap-2 hover:bg-indigo-800"
                >
                  <CalendarCog className="w-4 h-4" />
                  <span>Open Auto Routine Maker</span>
                </button>
              </div>
            ) : absentScheduledSlots.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 text-sm text-slate-600">
                Selected absent teacher(s) have no regular classes scheduled on {dayName}.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {absentScheduledSlots.map((slot) => {
                  const absentT = teacherMap.get(slot.teacherId);
                  const proxy = proxyBySlotKey.get(
                    `${slot.periodNumber}|${slot.classLabel}|${slot.section}`
                  );
                  const subT = proxy ? teacherMap.get(proxy.substituteTeacherId) : undefined;
                  const timing = timingMap.get(slot.periodNumber);
                  const isAssigned = Boolean(proxy && subT);

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => openProxySheet(slot)}
                      className={`text-left rounded-2xl p-4 border-2 transition-all active:scale-[0.99] min-h-[112px] flex flex-col justify-between ${
                        isAssigned
                          ? 'bg-green-50 border-green-600 text-green-950 hover:bg-green-100/70'
                          : 'bg-red-50 border-red-600 text-red-950 hover:bg-red-100/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wide tabular-nums opacity-85">
                            Period {slot.periodNumber}
                            {timing
                              ? ` · ${formatTime12Hour(timing.startTime)}`
                              : ''}
                          </div>
                          <div className="text-base font-display font-extrabold mt-0.5">
                            {slot.classLabel} - {slot.section}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                            isAssigned
                              ? 'bg-green-600 text-white'
                              : 'bg-red-600 text-white'
                          }`}
                        >
                          {isAssigned ? 'Assigned' : 'Unassigned'}
                        </span>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-black/10 space-y-1 w-full">
                        <div className="text-xs font-semibold">
                          Subject: {slot.subject}{' '}
                          <span className="font-normal opacity-80">
                            (Absent: {absentT?.name ?? 'Teacher'})
                          </span>
                        </div>
                        {isAssigned && subT ? (
                          <div className="text-xs font-bold text-green-800 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0" />
                            <span>Substitute: {subT.name} ({subT.role})</span>
                          </div>
                        ) : (
                          <div className="text-xs font-bold text-red-700">
                            Tap to select substitute teacher →
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Single Teachers' WhatsApp Group Dispatch Card */}
            {absentScheduledSlots.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
                {whatsappFeedback && (
                  <div
                    className={`rounded-xl px-4 py-3 text-xs font-medium border ${
                      whatsappFeedback.type === 'error'
                        ? 'bg-red-50 border-red-200 text-red-800'
                        : whatsappFeedback.type === 'success'
                          ? 'bg-green-50 border-green-200 text-green-800'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {whatsappFeedback.text}
                  </div>
                )}

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="text-xs text-slate-600 space-y-0.5">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <MessageSquare className="w-4 h-4 text-green-700" />
                      <span>
                        Group Target:{' '}
                        {profile.whatsappGroupName || 'Not configured yet'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {!isOnline ? (
                        <span className="text-red-600 font-semibold flex items-center gap-1">
                          <WifiOff className="w-3.5 h-3.5" /> Offline — Internet needed for WhatsApp
                        </span>
                      ) : !profile.whatsappPrivacyApproved ? (
                        <span className="text-amber-700 font-semibold flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5" /> Admin privacy approval needed in School Profile
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          Sends proxy slots & updated class chart ONLY to Teachers&apos; WhatsApp Group
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyWhatsappSummary}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50"
                    >
                      <Copy className="w-4 h-4" />
                      <span>{copiedPreview ? 'Copied!' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSendToWhatsappGroup}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>Send to Teachers&apos; Group</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Substitute Teacher Bottom Sheet / Modal */}
      {activeSlotForProxy && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Assign Substitute Teacher"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setActiveSlotForProxy(null)}
          />
          <div className="relative z-10 w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3 sm:hidden" />

            <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-red-600">
                  Period {activeSlotForProxy.periodNumber} · {activeSlotForProxy.classLabel} -{' '}
                  {activeSlotForProxy.section}
                </div>
                <h3 className="text-lg font-display font-bold text-slate-900 mt-0.5">
                  Select Substitute for {activeSlotForProxy.subject}
                </h3>
                <p className="text-xs text-slate-500">
                  Free teachers (including HT & TIC) ranked by fewest classes today, off-slots, & subject match. Your selection is final.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSlotForProxy(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                aria-label="Close substitute picker"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
              {candidatesForActiveSlot.length === 0 ? (
                <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
                  No free teachers found for Period {activeSlotForProxy.periodNumber}. Everyone is either scheduled in another class or marked absent today.
                </div>
              ) : (
                candidatesForActiveSlot.map((cand, idx) => {
                  const isSelected = selectedSubId === cand.teacher.id;
                  const isTopPick = idx === 0;
                  return (
                    <button
                      key={cand.teacher.id}
                      type="button"
                      onClick={() => setSelectedSubId(cand.teacher.id)}
                      className={`w-full text-left rounded-2xl p-3.5 border-2 transition-all flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'border-indigo-700 bg-indigo-50/70'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm shrink-0"
                          style={{ backgroundColor: cand.teacher.colorHex }}
                        >
                          {cand.teacher.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className="text-sm font-bold"
                              style={{ color: cand.teacher.colorHex }}
                            >
                              {cand.teacher.name}
                            </span>
                            {isTopPick && (
                              <span className="text-[11px] font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded-md">
                                Top Suitable
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            {cand.teacher.role} · {cand.reasonSummary}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'border-indigo-700 bg-indigo-700'
                            : 'border-slate-300'
                        }`}
                      >
                        {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 pb-safe flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setActiveSlotForProxy(null)}
                className="min-h-[46px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedSubId}
                onClick={handleConfirmSubstitute}
                className="min-h-[46px] px-5 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold disabled:opacity-50"
              >
                Confirm Substitute
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
