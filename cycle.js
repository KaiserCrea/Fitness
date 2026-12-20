"use strict";
const Fit = (() => {
  const date = (s) =>
    typeof s === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s);
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const opening = "2027-01-01";
  const firstMonday = "2027-01-04";
  const isMonday = (s) => date(s) && new Date(s).getUTCDay() === 1;
  function monday(day) {
    const d = new Date(day);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  }
  function weeklyAttendance(s, day) {
    const from = monday(day);
    const to = new Date(Date.parse(from) + 6 * 86400000)
      .toISOString()
      .slice(0, 10);
    const inside = (d) => d >= from && d <= to;
    const sessions = [...s.archive.history, ...s.logs].filter((x) =>
      inside(x.date),
    );
    const visits = s.visits.filter(inside);
    return {
      days: new Set([...visits, ...sessions.map((x) => x.date)]).size,
      sessions: sessions.length,
      visits: visits.length,
    };
  }
  function week(start, day, calendar) {
    if (!start || day < start) return -1;
    const anchor = calendar === "civil-2027" ? firstMonday : start;
    if (day < anchor) return 0;
    return 1 + Math.floor((Date.parse(day) - Date.parse(anchor)) / 604800000);
  }
  function attendance(s, year) {
    const match = (x) => x.startsWith(year + "-");
    const sessions = [...s.archive.history, ...s.logs].filter((x) =>
      match(x.date),
    );
    const visits = s.visits.filter(match);
    return {
      days: new Set([...visits, ...sessions.map((x) => x.date)]).size,
      sessions: sessions.length,
      visits: visits.length,
    };
  }
  const circuits = {
    A: "Crunch|20,Crunch inversé|15,Talons total|30,Relevé jambes sol|15,Bicyclette total|30",
    B: "Planche frontale|60s,Latérale droite|30s,Latérale gauche|30s,Inversée|30s",
    C: "V-ups|15,Crunch jambes verticales|20,Russian Twists contrôlés total|30,Crunch inversé jambes tendues|15,Crunch oblique par côté|15",
    D: "Planche longue coudes avancés|30s,Latérale droite|45s,Latérale gauche|45s,Bird Dog droit|30s,Bird Dog gauche|30s,Hollow Body Hold|30s",
    M:
      "Open Book par côté|8,Wall Slide|10,Hanches 90/90 alternées|10,Cheville au mur par côté|10," +
      [
        "Pectoraux au mur",
        "Enfant incliné",
        "Bras croisé",
        "Fente basse en rétroversion",
        "Quadriceps",
        "Ischios allongé",
        "Figure 4",
        "Mollet au mur",
      ]
        .flatMap((x) => [x + " D|30s", x + " G|30s"])
        .join(",") +
      ",Grenouille|45s",
  };
  function guide(k) {
    return {
      steps: circuits[k].split(",").map((x) => {
        const [name, n] = x.split("|");
        return { name, n: parseInt(n), seconds: n.endsWith("s") };
      }),
      rest: k === "M" ? 0 : 30,
      index: 0,
      elapsed: 0,
      mark: 0,
    };
  }
  return {
    date,
    sum,
    attendance,
    monday,
    guide,
    week,
    opening,
    firstMonday,
    isMonday,
    weeklyAttendance,
  };
})();
if (typeof module !== "undefined") module.exports = Fit;
