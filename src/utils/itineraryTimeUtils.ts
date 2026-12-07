export function normalizeHHMM(rawTime?: string | null): string | null {
  const m = String(rawTime || '').trim().match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
  if (!m) return null;
  const hh = Math.min(23, Math.max(0, parseInt(m[1], 10)));
  const mm = Math.min(59, Math.max(0, parseInt(m[2], 10)));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export interface StopLike {
  id?: number | string | null;
  dayNumber?: number | null;
  startTime?: string | null;
  time?: string | null;
  locationName?: string | null;
  title?: string | null;
}

export interface TimeConflict {
  hhmm: string;
  existingTitle: string;
}

export function getDayOccupiedTimes(
  details: StopLike[] | null | undefined,
  dayNumber: number,
  excludeId?: number | string | null
): Map<string, string> {
  const occupied = new Map<string, string>();
  const targetDay = Number(dayNumber) || 1;
  if (!Array.isArray(details)) return occupied;

  for (const item of details) {
    if (excludeId != null && String(item.id) === String(excludeId)) continue;
    if ((Number(item.dayNumber) || 1) !== targetDay) continue;
    const hhmm = normalizeHHMM(item.startTime || item.time);
    if (hhmm && !occupied.has(hhmm)) {
      occupied.set(hhmm, item.locationName || item.title || 'Điểm dừng đã có');
    }
  }
  return occupied;
}

export function findTimeConflict(
  details: StopLike[] | null | undefined,
  dayNumber: number,
  rawTime?: string | null,
  excludeId?: number | string | null
): TimeConflict | null {
  const hhmm = normalizeHHMM(rawTime);
  if (!hhmm) return null;
  const occupied = getDayOccupiedTimes(details, dayNumber, excludeId);
  const existingTitle = occupied.get(hhmm);
  if (!existingTitle) return null;
  return { hhmm, existingTitle };
}

export function suggestNextFreeTime(
  details: StopLike[] | null | undefined,
  dayNumber: number,
  preferredTime = '08:30',
  excludeId?: number | string | null
): string {
  const occupied = getDayOccupiedTimes(details, dayNumber, excludeId);
  const startHHMM = normalizeHHMM(preferredTime) || '08:30';
  const [sh, sm] = startHHMM.split(':').map(Number);
  const startMin = sh * 60 + sm;

  const candidates: number[] = [];
  for (let m = startMin + 30; m <= 22 * 60 + 30; m += 30) candidates.push(m);
  for (let m = 7 * 60; m < startMin; m += 30) candidates.push(m);

  for (const totalMin of candidates) {
    const hh = String(Math.floor(totalMin / 60) % 24).padStart(2, '0');
    const mm = String(totalMin % 60).padStart(2, '0');
    const slot = `${hh}:${mm}`;
    if (!occupied.has(slot)) return slot;
  }
  return startHHMM;
}

