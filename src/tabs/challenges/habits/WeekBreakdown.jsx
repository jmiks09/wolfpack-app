import { countsForPenalty } from "../../../lib/habits";

// ── WEEK BREAKDOWN ───────────────────────────────────────────────────────────
// Day by day, why a week came out the way it did: each goal's days plus the
// verdict ("5 of 7 — needed 7"). Opens when you tap a person in the week view.
const MARK = {
  hit: { t: "✓", bg: "rgba(46,204,113,0.18)", fg: "var(--green)" },
  miss: { t: "✗", bg: "rgba(231,76,60,0.15)", fg: "var(--red)" },
  partial: { t: "◐", bg: "rgba(243,156,18,0.15)", fg: "#f39c12" },
  pass: { t: "🎟️", bg: "rgba(124,92,191,0.18)", fg: "var(--accent2)" },
  steps: { t: "👟", bg: "rgba(46,204,113,0.18)", fg: "var(--green)" },
  open: { t: "·", bg: "var(--bg3)", fg: "var(--muted)" },
  future: { t: "", bg: "transparent", fg: "var(--muted)" },
};
const dayLetter = d => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "narrow" });
const dayNum = d => Number(d.slice(8));

function verdict(h, s) {
  const tickets = s.bonus ? ` (+${s.bonus} 🎟️)` : "";
  if (s.kind === "daily") {
    const base = `${s.hits} done · ${s.misses} missed${tickets} · ${s.grace} miss${s.grace === 1 ? "" : "es"} allowed`;
    return { text: base, ok: s.passed === true ? true : s.passed === false ? false : null };
  }
  if (s.kind === "count") return { text: `${s.count} of ${s.target}${tickets} · needed ${s.target}`, ok: s.passed };
  return { text: "Running total — not judged by day", ok: null };
}

export function WeekBreakdown({ ch, week, row, personal = [], showAll = true }) {
  const days = Object.keys(Object.values(row.habits)[0]?.marks || {});
  if (!days.length) return null;
  const all = [...ch.habits.map(h => ({ h, s: row.habits[h.id], penalty: countsForPenalty(h) })), ...personal];
  const anyPenalty = all.some(g => g.penalty);
  const goals = showAll || !anyPenalty ? all : all.filter(g => g.penalty);
  return (
    <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.06)" }} onClick={e => e.stopPropagation()}>
      <div style={{ display: "grid", gridTemplateColumns: `1fr repeat(${days.length},22px)`, gap: 3, alignItems: "center" }}>
        <div />
        {days.map(d => (
          <div key={d} style={{ textAlign: "center", fontSize: 9, color: "var(--muted)", lineHeight: 1.1 }}>
            {dayLetter(d)}<br />{dayNum(d)}
          </div>
        ))}
        {goals.map(({ h, s, penalty, personalGoal }) => {
          if (!s || s.kind === "total") return null;
          const v = verdict(h, s);
          return [
            <div key={h.id + "l"} style={{ minWidth: 0, paddingRight: 4 }}>
              <div style={{ fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {h.icon} {h.label}{penalty ? " 💸" : ""}{personalGoal ? " (personal)" : ""}
              </div>
              <div style={{ fontSize: 10, color: v.ok === true ? "var(--green)" : v.ok === false ? "var(--red)" : "var(--muted)" }}>
                {v.ok === true ? "✓ " : v.ok === false ? "✗ " : ""}{v.text}
              </div>
            </div>,
            ...days.map(d => {
              const m = MARK[s.marks?.[d] || "future"];
              return (
                <div key={h.id + d} aria-label={`${h.label} ${d}: ${s.marks?.[d]}`}
                  style={{ height: 22, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, background: m.bg, color: m.fg }}>
                  {m.t}
                </div>
              );
            }),
          ];
        })}
      </div>
      <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 8, lineHeight: 1.5 }}>
        {!showAll && goals.length < all.length ? `Showing penalty goals · ${all.length - goals.length} other goal${all.length - goals.length === 1 ? "" : "s"} hidden. ` : ""}
        ✓ done · 👟 counted from steps · ✗ missed · ◐ logged a workout that didn't count (too short or wrong type) · 🎟️ pass · 💸 counts for the penalty
        {week.from < ch.penaltyStart ? " · trial week, no charges" : ""}
      </div>
    </div>
  );
}
