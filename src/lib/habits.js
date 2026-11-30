// ── HABIT CHALLENGES ─────────────────────────────────────────────────────────
// Pure scoring logic for multi-habit challenges like Winter Arc.
// Dates are local "YYYY-MM-DD" strings. Weeks run Monday–Sunday.
//
// Habit types
//   check    — tap to mark done; target = times per week          (Read 3×/week)
//   workout  — counted automatically from logged workouts;
//              filter any | strength | cardio; target = days/week  (Workout 7×, Strength 3×)
//   max      — number entered daily, must be ≤ target              (Screen time ≤ 60 min)
//   min      — number entered daily, must be ≥ target              (Water ≥ 8 glasses)
//   protein  — grams entered daily, must be ≥ perLb × goal weight  (0.7 g per lb)
// Daily types (max, min, protein) pass a week when the misses that week
// are no more than the challenge's graceDays.

export const HABIT_TYPES = {
  check:   { label: "Check off",          daily: false, icon: "✅" },
  workout: { label: "Workout (automatic)", daily: false, icon: "💪" },
  max:     { label: "Daily limit",         daily: true,  icon: "⏱️" },
  min:     { label: "Daily minimum",       daily: true,  icon: "🎯" },
  protein: { label: "Protein",             daily: true,  icon: "🥩" },
  total:   { label: "Running total",       daily: false, icon: "💰", personalOnly: true },
};
// total — personal only: amounts add up toward a goal by a deadline (savings, miles).

export const countsForPenalty = h => h.penalty !== false;
export const penaltyMode = ch => (ch.money?.mode === "flat" ? "flat" : "perHabit");
export const fmtAmount = (n, unit) => {
  const v = Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return unit === "$" ? `$${v}` : unit ? `${v} ${unit}` : v;
};

const STRENGTH_IDS = ["lift"];
const CARDIO_IDS = ["run", "bike", "hiit", "cardio"];

export function winterArcTemplate(startDate) {
  const year = Number(startDate.slice(0, 4));
  return {
    name: "Winter Arc",
    emoji: "❄️",
    start: startDate,
    end: `${year}-12-31`,
    penaltyStart: startDate,
    graceDays: 1,
    passesPerWeek: 1,
    restDays: 0, // rest days allowed per week while in the challenge; null = no limit
    money: { buyIn: 25, missFee: 5, payoutPct: 90 },
    habits: [
      { id: "read",     type: "check",   label: "Read",                    icon: "📖", target: 3 },
      { id: "workout",  type: "workout", label: "Workout",                 icon: "🔥", target: 7, filter: "any" },
      { id: "strength", type: "workout", label: "Strength training",       icon: "🏋️", target: 3, filter: "strength" },
      { id: "cardio",   type: "workout", label: "Cardio, 20-min activity, or 10k steps", icon: "🏃", target: 4, filter: "cardio", minMinutes: 20, steps: 10000 },
      { id: "screen",   type: "max",     label: "Screen time",             icon: "📵", target: 60, unit: "min" },
      { id: "protein",  type: "protein", label: "Protein",                 icon: "🥩", perLb: 0.7 },
    ],
  };
}

export function blankHabit(type) {
  const id = `${type}_${Math.random().toString(36).slice(2, 7)}`;
  if (type === "check") return { id, type, label: "", icon: "✅", target: 3 };
  if (type === "workout") return { id, type, label: "Workout", icon: "💪", target: 3, filter: "any", minMinutes: 20 };
  if (type === "max") return { id, type, label: "", icon: "⏱️", target: 60, unit: "min" };
  if (type === "min") return { id, type, label: "", icon: "🎯", target: 8, unit: "" };
  if (type === "total") return { id, type, label: "", icon: "💰", target: 1000, unit: "$" };
  return { id, type: "protein", label: "Protein", icon: "🥩", perLb: 0.7 };
}

// ── dates ──
const toDate = s => new Date(s + "T12:00:00");
const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return fmt(d); };
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
export const mondayOf = s => { const d = toDate(s); const back = (d.getDay() + 6) % 7; return addDays(s, -back); };
export const dateRange = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };
export const minDate = (a, b) => (a < b ? a : b);
export const maxDate = (a, b) => (a > b ? a : b);

// Weeks of the challenge, clipped to its start and end.
export function challengeWeeks(ch) {
  const weeks = [];
  for (let mon = mondayOf(ch.start); mon <= ch.end; mon = addDays(mon, 7)) {
    const from = maxDate(mon, ch.start), to = minDate(addDays(mon, 6), ch.end);
    weeks.push({ monday: mon, from, to, days: daysBetween(from, to) + 1, index: weeks.length });
  }
  return weeks;
}

// ── workouts ──
function workoutMinutes(entry, w) {
  const d = entry.details?.[w.key] || entry.details?.[w.id];
  const m = Number(d?.duration);
  if (m) return m;
  return (entry.workouts || []).length === 1 ? Number(entry.duration) || 0 : 0;
}
// Steps (entry.steps) count toward cardio and "any workout" goals, never strength.
// stepsAt: the step count that makes the day count, or null when steps don't count.
export const STEP_DAY = 10000; // default steps that count as a workout/cardio day
export const stepsThreshold = habit =>
  habit?.type === "workout" && ["cardio", "any", undefined].includes(habit.filter) ? (habit.steps === undefined ? STEP_DAY : habit.steps) : null;
export function workoutKinds(entry, minMinutes = 20, stepsAt = null) {
  const stepDay = stepsAt != null && stepsAt > 0 && Number(entry?.steps) >= stepsAt;
  if (!entry?.done) return { any: stepDay, strength: false, cardio: stepDay };
  const ws = entry.workouts || [];
  const strength = ws.some(w => STRENGTH_IDS.includes(w.id));
  const cardio = ws.some(w => !STRENGTH_IDS.includes(w.id) &&
    (CARDIO_IDS.includes(w.id) || workoutMinutes(entry, w) >= minMinutes));
  return { any: true, strength, cardio: cardio || stepDay };
}

export const proteinTarget = (habit, goalWeight) =>
  goalWeight ? Math.round(habit.perLb * Number(goalWeight)) : null;

// ── PASSES ──
// A pass is applied to one challenge habit for a week: userLog.passes[monday] = [habitId, ...].
//   weekly-count habit → counts as one extra time that week
//   daily habit        → excuses one missed day that week
// A strength or cardio pass also counts as a workout day for any "Workout" habit.
// Older passes were tied to a day (days[d].pass); weeks that still use those keep the old rules.
export const passesForWeek = (userLog, week) => userLog?.passes?.[week.monday] || [];
export const legacyPassMode = (userLog, week) => passesForWeek(userLog, week).length === 0;
// Passes only work on goals that carry the penalty; a pass on any other goal doesn't count.
export const passableHabits = ch => ch.habits.filter(h => h.type !== "total" && countsForPenalty(h));
export const validPassesForWeek = (ch, userLog, week) => {
  const ok = new Set(passableHabits(ch).map(h => h.id));
  return passesForWeek(userLog, week).filter(id => ok.has(id));
};
export function passesUsedInWeek(ch, userLog, week) {
  if (!legacyPassMode(userLog, week)) return validPassesForWeek(ch, userLog, week).length;
  return dateRange(week.from, week.to).filter(d => userLog?.days?.[d]?.pass).length;
}
// For streaks: workout passes used per week ({weeks:{monday:n}}) and old day-style passes ({days:[...]}).
export function streakPasses(ch, userLog) {
  const workoutIds = new Set((ch?.habits || []).filter(h => h.type === "workout").map(h => h.id));
  const weeks = {};
  for (const monday of Object.keys(userLog?.passes || {})) {
    const n = validPassesForWeek(ch, userLog, { monday }).filter(id => workoutIds.has(id)).length;
    if (n) weeks[monday] = n;
  }
  const days = Object.entries(userLog?.days || {}).filter(([, d]) => d?.pass).map(([d]) => d).sort();
  return { weeks, days };
}
export function passBonus(ch, habit, passes) {
  const isWorkoutHabit = id => ch.habits.find(h => h.id === id)?.type === "workout";
  const anyWorkout = habit.type === "workout" && (habit.filter || "any") === "any";
  return passes.filter(p => p === habit.id || (anyWorkout && isWorkoutHabit(p))).length;
}

// Does a single day meet a daily habit? null = nothing entered.
// legacyPass: a day-style pass covers the day (old rules).
export function dailyHit(habit, dayLog, goalWeight, legacyPass = true) {
  if (legacyPass && dayLog?.pass) return true;
  const v = dayLog?.[habit.id];
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  if (habit.type === "max") return n <= habit.target;
  if (habit.type === "min") return n >= habit.target;
  if (habit.type === "protein") { const t = proteinTarget(habit, goalWeight); return t != null && n >= t; }
  return null;
}

// Scores one person's habit for one week.
// asOf: today's date; days after it are not judged yet.
// A week pass isn't tied to a day; show it on the first missed day(s) it made up for.
function coverWithPasses(marks, n) {
  for (const d of Object.keys(marks).sort()) {
    if (n <= 0) break;
    if (marks[d] === "miss") { marks[d] = "pass"; n--; }
  }
}
export function scoreHabitWeek(ch, habit, week, userLog, history, user, asOf) {
  const days = userLog?.days || {};
  if (habit.type === "total") return scoreTotal(ch, habit, userLog, asOf);
  const judged = dateRange(week.from, minDate(week.to, asOf));
  const finished = asOf > week.to;
  const legacy = legacyPassMode(userLog, week);
  const passDays = legacy ? judged.filter(d => days[d]?.pass).length : 0;
  const bonus = legacy ? 0 : passBonus(ch, habit, validPassesForWeek(ch, userLog, week));

  // Day-by-day marks for the week breakdown: hit / miss / pass / partial (logged but didn't count) / open (not over yet)
  const marks = {};
  for (const d of dateRange(week.from, week.to)) marks[d] = d > asOf ? "future" : "open";
  if (HABIT_TYPES[habit.type]?.daily) {
    let hits = 0, rawMisses = 0;
    for (const d of judged) {
      const h = dailyHit(habit, days[d], userLog?.goalWeight, legacy);
      if (h) { hits++; marks[d] = legacy && days[d]?.pass ? "pass" : "hit"; }
      else if (h === false || d < asOf) { rawMisses++; marks[d] = "miss"; } // blank counts as a miss once the day is over
    }
    const misses = Math.max(0, rawMisses - bonus);
    coverWithPasses(marks, bonus);
    const grace = ch.graceDays ?? 1;
    const passed = misses <= grace;
    return { kind: "daily", hits, misses, grace, judgedDays: judged.length, weekDays: week.days, bonus, marks,
      passed: finished ? passed : null, failing: misses > grace };
  }

  // Weekly count habits, prorated for partial weeks.
  const target = Math.ceil((habit.target * week.days) / 7);
  const hitDays = new Set();
  for (const d of judged) {
    if (habit.type === "check") { if (days[d]?.[habit.id]) hitDays.add(d); }
    else if (habit.type === "workout") {
      const k = workoutKinds(history?.[d]?.[user], habit.minMinutes ?? 20, stepsThreshold(habit));
      const f = habit.filter || "any";
      if (k[f]) {
        hitDays.add(d);
        // Counted only because of steps (no workout that would count by itself) → 👟
        if (!workoutKinds(history?.[d]?.[user], habit.minMinutes ?? 20, null)[f]) { marks[d] = "steps"; continue; }
      }
      else if (legacy && f === "any" && days[d]?.pass) { hitDays.add(d); marks[d] = "pass"; continue; }
      // Logged a workout that didn't count (too short, or not the right kind). Steps alone that fall short are just a miss.
      else if (history?.[d]?.[user]?.done) { marks[d] = "partial"; continue; }
    }
    if (hitDays.has(d)) marks[d] = "hit";
    else if (d < asOf) marks[d] = "miss";
  }
  const count = hitDays.size + bonus;
  coverWithPasses(marks, bonus);
  // Days still available this week, counting today if it isn't done yet.
  const daysLeft = finished ? 0 : dateRange(maxDate(asOf, week.from), week.to).filter(d => !hitDays.has(d)).length;
  return { kind: "count", count, target, passDays, bonus, marks,
    passed: finished ? count >= target : null,
    failing: !finished && count + daysLeft < target };
}

// Running total toward a goal, with an even pace from start to deadline.
export function scoreTotal(ch, goal, userLog, asOf) {
  const days = userLog?.days || {};
  const total = Object.entries(days).reduce((s, [d, v]) => (d <= asOf ? s + (Number(v?.[goal.id]) || 0) : s), 0);
  const start = goal.start || ch.start, end = goal.deadline || ch.end;
  const span = Math.max(1, daysBetween(start, end) + 1);
  const elapsed = Math.min(span, Math.max(0, daysBetween(start, asOf) + 1));
  const pace = Math.round((goal.target * elapsed) / span * 100) / 100;
  return { kind: "total", total, target: goal.target, pace, onPace: total >= pace,
    passed: total >= goal.target ? true : null, failing: false };
}

// Full picture for one person: every week, totals, fees.
export function scoreMember(ch, user, logs, history, asOf) {
  const userLog = logs?.byUser?.[user];
  const joined = ch.participants?.[user]?.joinedAt || ch.start;
  const left = ch.participants?.[user]?.leftAt || null; // left people stay on the ledger
  const weeks = challengeWeeks(ch).filter(w => w.from <= asOf);
  const rows = weeks.map(week => {
    const counted = (week.from >= joined || joined <= ch.start) && !(left && week.to >= left);
    const habits = Object.fromEntries(ch.habits.map(h => [h.id, scoreHabitWeek(ch, h, week, userLog, history, user, asOf)]));
    const finished = asOf > week.to;
    const missed = finished ? ch.habits.filter(h => habits[h.id].passed === false).length : 0;
    const missedPenalty = finished ? ch.habits.filter(h => countsForPenalty(h) && habits[h.id].passed === false).length : 0;
    const penalized = finished && counted && week.from >= ch.penaltyStart;
    const fee = !penalized ? 0 : penaltyMode(ch) === "flat"
      ? (missedPenalty > 0 ? Number(ch.money?.flatAmount) || 0 : 0)
      : missedPenalty * (Number(ch.money?.missFee) || 0);
    const passesUsed = passesUsedInWeek(ch, userLog, week);
    return { week, habits, finished, counted, missed, missedPenalty, penalized, fee, passesUsed };
  });
  const done = rows.filter(r => r.finished && r.counted);
  const habitWeeks = done.length * ch.habits.length;
  const passedWeeks = done.reduce((s, r) => s + ch.habits.filter(h => r.habits[h.id].passed).length, 0);
  const fees = rows.reduce((s, r) => s + r.fee, 0);
  const owed = (ch.money?.buyIn || 0) + fees;
  const paid = Object.values(ch.payments?.[user] || {}).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  return { user, left, rows, fees, owed, paid, balance: owed - paid,
    completion: habitWeeks ? Math.round((passedWeeks / habitWeeks) * 100) : null };
}

export function scoreChallenge(ch, logs, history, asOf) {
  const members = Object.keys(ch.participants || {});
  const scores = members.map(u => scoreMember(ch, u, logs, history, asOf));
  cancelAllMissedWeeks(scores);
  const pot = scores.reduce((s, m) => s + m.owed, 0);
  const threshold = ch.money?.payoutPct ?? 90;
  const onTrack = scores.filter(m => !m.left && (m.completion === null || m.completion >= threshold));
  return { scores, pot, threshold, onTrack: onTrack.map(m => m.user),
    payoutEach: onTrack.length ? Math.floor((pot / onTrack.length) * 100) / 100 : 0,
    finished: asOf > ch.end, inTrial: asOf < ch.penaltyStart };
}

// If everyone who counted that week missed it, nobody owes for that week:
// with two people who both missed, the coffees would just go back and forth.
function cancelAllMissedWeeks(scores) {
  const active = scores.filter(m => !m.left);
  const weeks = Math.max(0, ...active.map(m => m.rows.length));
  for (let i = 0; i < weeks; i++) {
    const charged = active.map(m => m.rows[i]).filter(r => r && r.finished && r.counted && r.penalized);
    if (active.length < 2 || charged.length < 2 || !charged.every(r => r.fee > 0)) continue;
    for (const r of charged) { r.canceledFee = r.fee; r.fee = 0; r.canceled = true; }
  }
  for (const m of active) {
    m.fees = m.rows.reduce((s, r) => s + r.fee, 0);
    m.owed = m.owed - m.rows.reduce((s, r) => s + (r.canceledFee || 0), 0);
    m.balance = m.owed - m.paid;
  }
}

// How many days back people can add a forgotten workout or check-in.
export const LATE_DAYS = 7;

// Which days can a person still edit? Today and the LATE_DAYS before it;
// during the no-penalty trial, any day back to the start.
export function editableFrom(ch, asOf) {
  if (asOf < ch.penaltyStart) return ch.start;
  return maxDate(ch.start, addDays(asOf, -LATE_DAYS));
}
