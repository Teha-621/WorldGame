export const SIMULATION_SPEEDS = Object.freeze([0, 1, 2, 5, 10]);
export const INITIAL_DATE = '2025-01-01';

export function createClock(date = INITIAL_DATE, paused = true, speed = SIMULATION_SPEEDS[1]) {
  if (!isValidDate(date)) throw new TypeError('Simulation date must be a real ISO calendar date');
  if (typeof paused !== 'boolean') throw new TypeError('Clock paused state must be boolean');
  if (!SIMULATION_SPEEDS.includes(speed)) throw new TypeError('Unsupported simulation speed');
  return { date, paused, speed };
}

export function getSpeedLabel(speed) {
  if (speed === 0) return 'PAUSED';
  if (speed === 1) return '1×';
  if (speed === 2) return '2×';
  if (speed === 5) return '5×';
  if (speed === 10) return '10×';
  return `${speed}×`;
}

export function getNextSpeed(speed) {
  const index = SIMULATION_SPEEDS.indexOf(speed);
  if (index === -1) return SIMULATION_SPEEDS[1];
  return SIMULATION_SPEEDS[(index + 1) % SIMULATION_SPEEDS.length];
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export function advanceClockDays(date, days) {
  if (!isValidDate(date)) throw new TypeError('Cannot advance an invalid simulation date');
  if (!Number.isInteger(days) || days < 0) throw new TypeError('Elapsed simulation days must be a non-negative integer');
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function tickClock(clock, realSeconds, fractionalDays = 0) {
  if (!clock || clock.paused) return { clock, wholeDays: 0, fractionalDays: 0 };
  if (!Number.isFinite(realSeconds) || realSeconds < 0 || !Number.isFinite(fractionalDays) || fractionalDays < 0 || fractionalDays >= 1) {
    throw new TypeError('Clock tick durations must be finite and non-negative');
  }
  const elapsed = realSeconds * clock.speed + fractionalDays;
  const wholeDays = Math.floor(elapsed);
  return {
    clock: wholeDays ? { ...clock, date: advanceClockDays(clock.date, wholeDays) } : clock,
    wholeDays,
    fractionalDays: elapsed - wholeDays
  };
}

const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year, month) {
  if (month < 1 || month > 12) return 0;
  if (month === 2 && isLeapYear(year)) return 29;
  return DAYS_IN_MONTH[month];
}

export function renderCalendar(date) {
  if (!isValidDate(date)) return null;
  const [year, month, day] = date.split('-').map(Number);
  const dateObj = { year, month, day };
  const days = [];
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const startingDay = firstDay.getUTCDay();
  const totalDays = daysInMonth(year, month);
  const prevMonthDays = daysInMonth(year, month === 1 ? year - 1 : year, month === 1 ? 12 : month - 1);

  for (let i = startingDay; i > 0; i--) {
    days.push({ day: prevMonthDays - i + 1, current: false, prev: true });
  }

  for (let d = 1; d <= totalDays; d++) {
    days.push({ day: d, current: true, prev: false });
  }

  const remaining = 7 - (startingDay + totalDays - 1) % 7;
  for (let d = 1; d <= remaining; d++) {
    days.push({ day: d, current: false, next: true });
  }

  return {
    year,
    month,
    monthName: new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en', { month: 'long' }),
    day,
    monthAbbr: new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en', { month: 'short' }),
    days,
    weekDays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  };
}

export function formatDateDetailed(date) {
  if (!isValidDate(date)) return 'Invalid date';
  const [year, month, day] = date.split('-').map(Number);
  const dateObj = new Date(Date.UTC(year, month - 1, day));
  const weekday = dateObj.toLocaleString('en', { weekday: 'long', timeZone: 'UTC' });
  return { weekday, month: month - 1, day, year, monthName: dateObj.toLocaleString('en', { month: 'long', timeZone: 'UTC' }) };
}

export function advanceClockByDays(date, days) {
  return advanceClockDays(date, days);
}

export function parseDateToComponents(date) {
  if (!isValidDate(date)) return null;
  const [year, month, day] = date.split('-').map(Number);
  return { year, month, day };
}

export function dateToISO(date, month, day, year) {
  if (!isValidDate(date)) return null;
  const [y, m, d] = date.split('-').map(Number);
  const targetYear = year !== undefined ? year : y;
  const targetMonth = month !== undefined ? month : m;
  const targetDay = day !== undefined ? day : d;
  const isoDate = `${targetYear.toString().padStart(4, '0')}-${(targetMonth + 1).toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
  return isValidDate(isoDate) ? isoDate : null;
}

export function daysUntilDeadline(startDate, deadlineStr) {
  if (!isValidDate(startDate) || !isValidDate(deadlineStr)) return null;
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const deadline = new Date(`${deadlineStr}T00:00:00.000Z`);
  const diff = Math.ceil((deadline - start) / (1000 * 60 * 60 * 24));
  return diff;
}

export function clockToCalendarGrid(clock, monthsAhead = 12) {
  if (!clock || !isValidDate(clock.date)) return null;
  const result = [];
  let currentDate = clock.date;

  for (let i = 0; i < monthsAhead; i++) {
    const [year, month, day] = currentDate.split('-').map(Number);
    const calendarData = renderCalendar(currentDate);
    if (calendarData) {
      result.push({
        label: calendarData.monthName,
        year: calendarData.year,
        month: calendarData.month,
        days: calendarData.days,
        current: currentDate,
        weekDays: calendarData.weekDays
      });
    }
    currentDate = advanceClockDays(currentDate, daysInMonth(year, month));
  }

  return result;
}

export function getSimulationPhase(date) {
  if (!isValidDate(date)) return 'unknown';
  const [year, month] = date.split('-').map(Number);
  if (month >= 12 || month <= 2) return 'winter';
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  return 'autumn';
}

export function formatDateForDisplay(date) {
  if (!isValidDate(date)) return 'Unknown';
  const [year, month, day] = date.split('-').map(Number);
  const dateObj = new Date(Date.UTC(year, month - 1, day));
  const monthName = dateObj.toLocaleString('en', { month: 'short', timeZone: 'UTC' });
  return `${monthName} ${day}, ${year}`;
}

export function dateDifferenceInDays(fromDate, toDate) {
  if (!isValidDate(fromDate) || !isValidDate(toDate)) return 0;
  const from = new Date(`${fromDate}T00:00:00.000Z`);
  const to = new Date(`${toDate}T00:00:00.000Z`);
  return Math.ceil(Math.abs(to - from) / (1000 * 60 * 60 * 24));
}

export function addMonthsToDate(date, months) {
  if (!isValidDate(date)) return null;
  const [year, month, day] = date.split('-').map(Number);
  const newDate = new Date(Date.UTC(year, month - 1 + months, day));
  return newDate.toISOString().slice(0, 10);
}

export function clockToReadable(clock) {
  if (!clock) return null;
  return {
    date: clock.date,
    displayDate: formatDateForDisplay(clock.date),
    isPaused: clock.paused,
    speed: clock.speed,
    speedLabel: getSpeedLabel(clock.speed),
    phase: getSimulationPhase(clock.date)
  };
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHNAMES = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function renderMinimalCalendar(date) {
  const cal = renderCalendar(date);
  if (!cal) return '';

  const today = new Date();
  const isCurrentMonth = cal.year === today.getUTCFullYear() && cal.month === today.getUTCMonth() + 1;

  let html = `<div class="calendar-mini"><div class="calendar-header"><span class="calendar-year">${cal.year}</span><span class="calendar-month">${cal.monthName}</span></div>`;

  for (const day of cal.days) {
    const classes = ['calendar-day-cell'];
    if (day.current) classes.push('current');
    if (day.prev || day.next) classes.push('other-month');
    if (cal.day === day.day && day.current) classes.push('today');

    html += `<div class="${classes.join(' ')}">${day.day}</div>`;
  }

  html += '</div>';
  return html;
}
