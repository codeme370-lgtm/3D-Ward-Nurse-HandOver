export const DEFAULT_WARD_SHIFTS = [
  { id: "shift-day", name: "Day", startTime: "07:00", endTime: "19:30" },
  { id: "shift-night", name: "Night", startTime: "19:30", endTime: "07:00" },
];

export const MAX_WARD_SHIFTS = 12;

function getMinutes(time) {
  if (typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function normalizeWardShifts(shifts) {
  if (!Array.isArray(shifts) || shifts.length === 0 || shifts.every((shift) => typeof shift === "string")) {
    return DEFAULT_WARD_SHIFTS.map((shift) => ({ ...shift }));
  }
  if (shifts.some((shift) => !shift || typeof shift !== "object" || typeof shift.name !== "string")) {
    return DEFAULT_WARD_SHIFTS.map((shift) => ({ ...shift }));
  }
  return shifts.map((shift, index) => ({
    id: typeof shift.id === "string" && shift.id ? shift.id : `shift-${index + 1}`,
    name: shift.name,
    startTime: typeof shift.startTime === "string" ? shift.startTime : "",
    endTime: typeof shift.endTime === "string" ? shift.endTime : "",
  }));
}

export function validateWardShifts(shifts, { allowIncomplete = false } = {}) {
  if (!Array.isArray(shifts) || shifts.length < 1 || shifts.length > MAX_WARD_SHIFTS) {
    return { error: `Configure between 1 and ${MAX_WARD_SHIFTS} shifts.` };
  }

  const names = new Set();
  const ranges = [];
  for (const [index, shift] of shifts.entries()) {
    const name = typeof shift?.name === "string" ? shift.name.trim() : "";
    const start = getMinutes(shift?.startTime);
    const end = getMinutes(shift?.endTime);
    if (!name || name.length > 40 || names.has(name.toLowerCase())) {
      return { error: "Each shift needs a unique name of 1 to 40 characters." };
    }
    names.add(name.toLowerCase());
    if (allowIncomplete && (!shift.startTime || !shift.endTime)) continue;
    if (start === null || end === null || start === end) {
      return { error: `Enter a valid start and end time for ${name}.` };
    }
    if (start < end) ranges.push({ index, name, intervals: [[start, end]] });
    else ranges.push({ index, name, intervals: [[start, 1440], [0, end]] });
  }

  if (!allowIncomplete) {
    for (let first = 0; first < ranges.length; first += 1) {
      for (let second = first + 1; second < ranges.length; second += 1) {
        const overlaps = ranges[first].intervals.some(([firstStart, firstEnd]) =>
          ranges[second].intervals.some(([secondStart, secondEnd]) =>
            Math.max(firstStart, secondStart) < Math.min(firstEnd, secondEnd)));
        if (overlaps) return { error: `${ranges[first].name} and ${ranges[second].name} have overlapping times.` };
      }
    }
  }

  return {
    error: null,
    shifts: shifts.map((shift, index) => ({
      id: typeof shift.id === "string" && shift.id ? shift.id : `shift-${index + 1}`,
      name: shift.name.trim(),
      startTime: shift.startTime || "",
      endTime: shift.endTime || "",
    })),
  };
}

export function getCurrentWardShift(shifts, date = new Date()) {
  const minutes = date.getHours() * 60 + date.getMinutes();
  return (Array.isArray(shifts) ? shifts : []).find((shift) => {
    const start = getMinutes(shift?.startTime);
    const end = getMinutes(shift?.endTime);
    if (start === null || end === null || start === end) return false;
    return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
  }) || null;
}
