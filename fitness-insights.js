"use strict";
const FitnessInsights = (() => {
  const groups = [
    "Pectoraux",
    "Dos",
    "Épaules",
    "Biceps",
    "Triceps",
    "Jambes",
    "Abdos",
  ];
  // Preserve the group recorded at execution for historical timing validation.
  const prescribedGroupOf = (entry) => {
    const muscle = entry?.muscle?.toLowerCase();
    if (
      ["abduction", "adduction", "ischios", "mollets", "quadriceps"].includes(
        muscle,
      )
    )
      return "Jambes";
    return groups.find((g) => muscle === g.toLowerCase()) || "Autres";
  };
  const groupOf = entry => (entry?.id || entry?.exerciseId)==="ex-ecarte-unilateral-a-la-poulie-basse"?
    "Pectoraux":prescribedGroupOf(entry);
  function trendPresentation(result,hasHistory){
  if(result?.rhythm){const label=FITNESS_PROGRESSION_2027.trendLabel(result);return ({Progression:["up-light","trendup",label],Stabilité:["flat","trendflat",label],Vigilance:["flat","flag",label],Stagnation:["flat","trendflat",label],"Stagnation prolongée":["flat","trendflat",label],Régression:["down-light","trenddown",label],"En retrait":["down-light","trenddown",label],"Plafond atteint":["reference","target",label],Calibration:["reference","flag",label],"Données insuffisantes":["none","target",label]})[label];}
  if(result?.trend==="stagnation")return ["flat","trendflat","Stagnation"];
  if(result?.trend==="regression_persistante")return ["down-light","trenddown","Régression"];
  return ({
    progression_charge:["up-net","trendup","Progression"],
    progression_reps:["up-light","trendup","Progression"],
    maintien:["flat","trendflat","Stable"],
    en_retrait:["down-light","trenddown","En retrait"],
    charge_hors_cible:["none","target","Hors cible"],
  })[result?.badge] || (hasHistory?["reference","flag","Référence"]:["none","target","À calibrer"]);
}
  const barTypeLabel=e=>FitnessUsage.bar(e)?e.barKind==="fixed"?"Barre préchargée":e.barKind==="plates"||e.loadMode==="plates"?"Barre à disques":"Type de barre non précisé":"";
  const civil = (date) => date.toISOString().slice(0, 10);
  const parse = (day) => new Date(day + "T12:00:00Z");
  const shift = (day, offset) =>
    civil(new Date(parse(day).getTime() + offset * 86400000));
  const monthStart = (year, month) =>
    civil(new Date(Date.UTC(year, month - 1, 1)));
  function move(day, period, delta) {
    const d = parse(day);
    if (period === "year") return monthStart(d.getUTCFullYear() + delta, 1);
    if (period === "month")
      return monthStart(d.getUTCFullYear(), d.getUTCMonth() + 1 + delta);
    return shift(Fit.monday(day), 7 * delta);
  }
  function ranges(period, anchor, years = []) {
    const d = parse(anchor);
    const y = d.getUTCFullYear(),
      m = d.getUTCMonth() + 1;
    const entry = (label, start, end) => ({ label, start, end });
    if (period === "week") {
      const first = Fit.monday(anchor);
      return ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((label, i) =>
        entry(label, shift(first, i), shift(first, i + 1)),
      );
    }
    if (period === "month") {
      const first = monthStart(y, m),
        end = monthStart(y, m + 1);
      const weeks = [];
      for (
        let cursor = Fit.monday(first);
        cursor < end;
        cursor = shift(cursor, 7)
      ) {
        const next = shift(cursor, 7);
        weeks.push(
          entry(
            "S" + (weeks.length + 1),
            cursor < first ? first : cursor,
            next > end ? end : next,
          ),
        );
      }
      return weeks;
    }
    if (period === "year")
      return Array.from({ length: 12 }, (_, i) =>
        entry("JFMAMJJASOND"[i], monthStart(y, i + 1), monthStart(y, i + 2)),
      );
    return (years.length ? years : [y]).map((year) =>
      entry(String(year), monthStart(year, 1), monthStart(year + 1, 1)),
    );
  }
  const inRange = (day, r) => day >= r.start && day < r.end;
  const isComplete = (o) =>
    FITNESS_PROGRESSION_2027.compare(o, o) !== "incomparable";
  function duration(row) {
    if (row.durations) return row.durations.effective / 60000;
    if (!row.archived && (row.reportedStart || row.reportedEnd)) {
      const implicit = (stamp) =>
        new Date(stamp).toLocaleTimeString("fr-FR", {
          hour: "2-digit",
          minute: "2-digit",
        });
      const minutes = (text) => {
        const [h, m] = text.split(":").map(Number);
        return h * 60 + m;
      };
      const from = minutes(row.reportedStart || implicit(row.startedAt)),
        to = minutes(row.reportedEnd || implicit(row.finishedAt));
      return (1440 + to - from) % 1440;
    }
    return row.archived
      ? Number.isFinite(+row.duration) && +row.duration > 0
        ? +row.duration
        : null
      : row.finishedAt > row.startedAt
        ? (row.finishedAt - row.startedAt) / 60000
        : null;
  }
  const mean = (a) => (a.length ? Fit.sum(a) / a.length : null);
  const round = (n) => Math.round(n * 10) / 10;
  const formatMinutes = (n) => {
    const m = Math.round(n);
    return m >= 60
      ? Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0")
      : m + " min";
  };
  const formatDate = (d) =>
    parse(d).toLocaleDateString("fr-FR", { timeZone: "UTC" });
  const maxLoad = (o) => Math.max(...o.sets.map((set) => set.load));
  const reps = (o) => Fit.sum(o.sets.map((set) => set.reps));
  const barNumber = (n) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
  const chartLoadUnit = (o) => FitnessUsage.plates(o) ? "kg/côté" : FitnessUsage.bar(o) ? "kg total" : "kg";
  function comparableSeries(rows, selected) {
    const engine = FITNESS_PROGRESSION_2027;
    const sorted = rows
      .filter(isComplete)
      .sort((a, b) => a.finishedAt - b.finishedAt);
    const last = sorted.find((x) => x.sessionId === selected) || sorted.at(-1);
    return last ? sorted.filter((o) => engine.comparable(o, last)) : [];
  }
  // L’indice original suit les répétitions à charge égale, ou la charge
  // lorsqu’elle varie. Les transitions écartées par le moteur restent visibles
  // comme relevés, avec une interruption de la courbe et sans gain calculé.
  function progressionCurve(ordered) {
    const engine=FITNESS_PROGRESSION_2027;
    let index=100, comparisons=0;
    const points=ordered.map((current,i)=>{
      let gap=false;
      if(i){
        const previous=ordered[i-1];
        const result=engine.compare(current,previous);
        if(result==="incomparable")gap=true;
        else if(current.sets.every((set,j)=>set.load===previous.sets[j].load))index*=reps(current)/reps(previous);
        else if(result==="progression_charge"||result==="en_retrait"){
          index*=mean(current.sets.map((set,j)=>set.load/previous.sets[j].load));
        }else gap=true;
        if(!gap)comparisons++;
      }
      const bar=FitnessUsage.bar(current);
      const loads=current.sets.map((set)=>bar ? set.load : round(set.load));
      const format=bar ? barNumber : String;
      const load = current.loadBasis==="bodyweight" ? "PDC" :
        (new Set(loads).size===1?format(loads[0]):format(Math.min(...loads))+"–"+format(Math.max(...loads)))+" "+chartLoadUnit(current);
      return {x:current.date,y:index,labelText:load,r:current.sets.map((set)=>set.reps).join("/"),gap};
    });
    return {points,comparisons};
  }
  function progressionChange(rows) {
    const {points,comparisons}=progressionCurve(comparableSeries(rows));
    return comparisons?points.at(-1).y-100:null;
  }

  function globalProgress(rows) {
    const exercises = new Map();
    for (const row of rows) {
      const key = row.exerciseId;
      if (!exercises.has(key)) exercises.set(key, []);
      exercises.get(key).push(row);
    }
    return mean(
      [...exercises.values()].map(progressionChange).filter(Number.isFinite),
    );
  }

  function attendancePercent(days, buckets, today) {
    const tomorrow = shift(today, 1);
    const periods = buckets.map(({ start, end }) => ({
      start,
      end: end < tomorrow ? end : tomorrow,
    }));
    const elapsed = Fit.sum(
      periods.map(({ start, end }) =>
        Math.max(0, (parse(end) - parse(start)) / 86400000),
      ),
    );
    if (!elapsed) return null;
    const active = new Set(
      [...days].filter((day) => periods.some((r) => inRange(day, r))),
    );
    return Math.round((100 * active.size) / elapsed);
  }

  const weeklyGoal = () => 5;

  function weeklyObjective(days, bounds, today) {
    const active=new Set(days);
    const covered=new Map();
    const endToday=shift(today,1);
    for(const period of bounds) {
      const end=period.end<endToday?period.end:endToday;
      for(let day=period.start;day<end;day=shift(day,1)) {
        const monday=Fit.monday(day);
        if(!covered.has(monday))covered.set(monday,new Set());
        covered.get(monday).add(day);
      }
    }
    const weeks=[...covered].map(([monday,dates])=>{
      const goal=weeklyGoal(monday);
      const elapsed=dates.size;
      const target=Math.ceil(goal*elapsed/7);
      const achieved=[...dates].filter((day)=>active.has(day)).length;
      return {monday,goal,target,elapsed,achieved};
    });
    const target=Fit.sum(weeks.map((w)=>w.target));
    const credited=Fit.sum(weeks.map((w)=>Math.min(w.target,w.achieved)));
    return {percent:target?Math.round(100*credited/target):null, weeks};
  }

  function annualWeeklyResults(year,today,days) {
    const goal=weeklyGoal();
    const active=new Set(days);
    const counts=Array(8).fill(0);
    const first=monthStart(year,1), stop=monthStart(year+1,1);
    let monday=Fit.monday(first);
    if(monday<first)monday=shift(monday,7);
    for(;monday<stop&&shift(monday,6)<=today;monday=shift(monday,7)){
      const n=Array.from({length:7},(_,i)=>shift(monday,i)).filter((day)=>active.has(day)).length;
      counts[n]++;
    }
    const weeks=Fit.sum(counts);
    const totalDays=Fit.sum(counts.map((n,i)=>n*i));
    const reached=Fit.sum(counts.slice(goal));
    return {counts,goal,weeks,totalDays,reached};
  }
  // Continuous annual options, including years without activity. Never include a future year.
  function annualYears(today,days) {
    const current=+today.slice(0,4);
    const observed=days.map(d=>+d.slice(0,4)).filter(y=>Number.isInteger(y)&&y>=2000&&y<=current);
    const first=Math.min(current,2026,...observed);
    return Array.from({length:current-first+1},(_,i)=>first+i);
  }

  function create({
    esc,
    icon,
    pathUrl,
    button,
    card,
    label,
    bases,
    thumb,
    media,
    series,
    exerciseStatus,
    badgeText,
    data,
    progressRows,
    proposals,
    currentGoal,
    loadLabel,
    nextObjective,
    referenceLabel,
    movementSheetButton,
    today,
  }) {
    const unitFor = (e) => FitnessUsage.plates(e) ? "kg de disques par côté" : bases[e.loadBasis];
    const ui = {
      pview: "overview",
      pp: "all",
      athOpen: false,
      ap: "month",
      aa: "",
      pg: "Tous",
      pf: "all",
      hm: "count",
      pd: "",
      ps: "evolution",
      protocol: "",
      op: "week",
      oa: "",
      hp: "week",
      ha: "",
      ca: "",
      cal: "month",
      returnMonth: "",
      day: "",
      record: "",
    };
    const names = {
      week: "Semaine",
      month: "Mois",
      year: "Année",
      all: "Toutes",
    };
    const subNames = {
      evolution: "Évolution",
      history: "Historique",
      stats: "Statistiques",
    };
    const groupForId = (id) => groupOf(FITNESS_ENGINE_2027.catalog[id]);
    const set = (key, value) => "insight:" + key + ":" + value;
    const tabs = (items, key, classes = "tabs") =>
      `<div class="${classes}">${Object.entries(items)
        .map(
          ([v, n]) =>
            `<button data-do="${esc(set(key, v))}" class="${ui[key] === v ? "on" : ""}" aria-pressed="${ui[key] === v}">${esc(n)}</button>`,
        )
        .join("")}</div>`;
    function change(key, value) {
      if (key === "hm" && value !== "duration") value = "count";
      if (["hs", "os", "as"].includes(key)) {
        const prefix = key[0];
        const target = prefix + "a", p = ui[prefix + "p"];
        ui[target] = move(ui[target] || today(), p, +value);
      } else if (key === "cs") {
        ui.ca = move(ui.ca || today(), ui.cal, +value);
        ui.day = "";
      } else if (key === "cm") {
        ui.ca = ui.returnMonth;
        ui.cal = "month";
        ui.day = "";
        ui.returnMonth = "";
      } else if (key === "athOpen") {
        ui.athOpen = value === "yes";
      } else if (Object.hasOwn(ui, key)) {
        if (key === "cal") {
          ui.returnMonth = value === "year" ? ui.ca || ui.ha || today() : "";
          ui.day = "";
        }
        ui[key] = value;
        if (key === "pd") {
          ui.protocol = "";
          ui.ps = "evolution";
        }
        if (key === "hp") ui.record = "";
        if (key === "day") ui.record = "";
      }
    }
    const periodTitle = (period, anchor) => period==="all"?"Toutes les périodes":
      period==="year"?anchor.slice(0,4):period==="month"?parse(anchor).toLocaleDateString("fr-FR",{month:"long",year:"numeric",timeZone:"UTC"}):
      "Semaine du "+formatDate(Fit.monday(anchor));
    function periodNav(key,period,anchor) {
      const target=key==="ha"?"history":"overview";
      const current=periodTitle(period,anchor)===periodTitle(period,today());
      const choice=`<button type="button" class="${target==="history"?"history-period-title":"period-picker-button"}" id="${target}-period-picker" data-do="period:${target}">
        ${esc(periodTitle(period,anchor))}</button>`;
      return (target==="history"?`<div class="history-year"><button id="prev-year" data-do="${set("hs",-1)}" aria-label="Période précédente" ${period==="all"?"disabled":""}>‹</button>${choice}
        <button id="next-year" data-do="${set("hs",1)}" aria-label="Période suivante" ${period==="all"?"disabled":""}>›</button></div>`:choice)+
        (current||period==="all"?"":`<button class="today-period-btn" id="${target}-today" data-do="${set(key,today())}">Aujourd’hui</button>`);
    }
    function periodPicker(target,browseYear) {
      const history=target==="history";
      const period=history?ui.hp:ui.op, anchor=(history?ui.ha:ui.oa)||today();
      if(history&&period==="all"){
        change("hp","year");
        change("ha",today());
        return "";
      }
      const cancel='<button class="btn ghost" data-do="close">Annuler</button>';
      if(!history&&period==="month"){
        const year=browseYear||+anchor.slice(0,4);
        const months=Array.from({length:12},(_,i)=>monthStart(year,i+1));
        return `<h3>Choisir un mois</h3><div id="overview-month-picker-body">
          <div class="overview-month-year"><button type="button" data-do="periodYear:${year-1}" aria-label="Année précédente">‹</button><b>${year}</b><button type="button" data-do="periodYear:${year+1}" aria-label="Année suivante">›</button></div>
          <div class="overview-month-grid">${months.map((date)=>{
            const key=date.slice(0,7), count=data().logs.filter((log)=>log.date.startsWith(key)).length;
            const name=parse(date).toLocaleDateString("fr-FR",{month:"long",timeZone:"UTC"});
            return `<button type="button" data-do="periodMonth:${date}" class="overview-month-tile ${anchor.startsWith(key)?"selected":""}" aria-label="Afficher ${esc(name)} ${year}"><b>${esc(name)}</b><span>${count?count+" séance"+(count>1?"s":""):"Aucune séance"}</span></button>`;
          }).join("")}</div></div><div class="modal-actions">${cancel}</div>`;
      }
      const type=period==="month"?"month":period==="year"?"number":"date";
      const value=type==="month"?anchor.slice(0,7):type==="number"?anchor.slice(0,4):anchor;
      return `<h3>Choisir ${period==="week"?"une semaine":period==="month"?"un mois":"une année"}</h3>
        <div class="field"><label for="period-choice">Période</label><input id="period-choice" type="${type}" ${type==="number"?'min="2000" max="2100"':""} value="${esc(value)}"></div>
        <div class="modal-actions">${cancel}<button class="btn gold" id="period-confirm" data-do="periodApply:${target}">Afficher</button></div>`;
    }
    function compactStats(entries, cls = "metrics") {
      return `<div class="${cls}">${entries.map(([value, caption]) => `<div class="metric"><b>${esc(value)}</b><span>${esc(caption)}</span></div>`).join("")}</div>`;
    }
    function dataForProgress() {
      const rows = progressRows().filter((o) => o.sets.some((set) => set.reps !== null));
      const root = ui.pp === "all" ? null : move(today(), "month", -+ui.pp);
      return root ? rows.filter((o) => o.date >= root) : rows;
    }
    function nutrition() {
      try {
        return Sync.decode(localStorage.getItem(Sync.cache), "sculptex");
      } catch (_) {
        return [];
      }
    }
    function analyze(o, rows, food) {
      const P=FITNESS_PROGRESSION_2027;
      return P.analyze(o, rows, P.contextChecks(data().checks,data().sleep), food ?? nutrition(), {threshold:data().paceSettings?.[o.id]});
    }
    function overview() {
      const anchor = ui.oa || today(),
        buckets = ranges(ui.op, anchor);
      const current = data().logs.filter((log) =>
        buckets.some((r) => inRange(log.date, r)),
      );
      const exercises = current.flatMap((h) =>
        h.exercises.filter((e) => e.sets.some((x) => x.reps !== null)),
      );
      const legacyGroup=(e)=>["Biceps","Triceps"].includes(groupOf(e))?"Bras":groupOf(e);
      const labels=["Pectoraux","Dos","Épaules","Bras","Jambes","Abdos"];
      const volume=FitnessMuscles.distribution(exercises,legacyGroup,labels);
      const distr=volume.groups;
      const scoped = progressRows().filter(isComplete)
        .filter((o) => buckets.some((r) => inRange(o.date, r)));
      const stage=Fit.week(data().start,today(),data().calendar);
      const cycle=stage<0?"En attente d’activation":stage>12?"Cycle terminé":"Cycle G - Semaine "+stage;
      const minutes=Math.round(Fit.sum(current.map((h)=>duration(h)||0)));
      const global = globalProgress(scoped);
      return (
        tabs(
          { week: "Semaine", month: "Mois", year: "Année" },
          "op",
          "tabs overview-period-tabs",
        ) +
        periodNav("oa", ui.op, anchor) +
        `<div class="overview-title-row"><h2>Résumé global</h2><div><span>Cycle actuel</span><b>${esc(cycle)}</b></div></div>` +
        `<div class="overview-metrics">${[
          [current.length, "Séances<br>réalisées", "dumbbell"],
          [exercises.length, "Exercices<br>effectués", "chart"],
          [
            Math.floor(minutes/60)+"h "+String(minutes%60).padStart(2,"0"),
            "Durée d’entraînement",
            "clock",
          ],
          [
            global === null
              ? "—"
              : (round(global) > 0 ? "+" : "") +
                round(global).toLocaleString("fr-FR") +
                " %",
            "Progression<br>globale*",
            "trend",
          ],
        ]
          .map(
            ([n, l, ic]) =>
              `<div class="overview-metric"><span class="overview-metric-icon">${icon(ic)}</span><b>${esc(n)}</b><span>${l}</span></div>`,
          )
          .join("")}</div>` +
        '<p class="tiny muted overview-progress-method">Moyenne des évolutions par exercice selon les séries comparables. Deux relevés exploitables au minimum.</p>' +
        `<div class="overview-section-head duration-heading"><h2>Évolution du temps d’entraînement</h2><span>${ui.op==="week"?"Semaine "+isoWeekInfo(anchor).week+" / "+isoWeekInfo(isoWeekInfo(anchor).year+"-12-28").week:ui.op==="month"?"Par semaine · mois sélectionné":"Par mois · année sélectionnée"}</span></div>`+
        `<div class="overview-panel duration-panel">${overviewDurationBars(trainingDurationSeries(ui.op,anchor),ui.op==="week"?anchor:"")}</div>`+
        '<div class="overview-section-head"><h2>Répartition par groupe musculaire</h2></div>' +
        `<div class="overview-panel muscle-entry" role="button" tabindex="0" data-do="muscles" aria-label="Ouvrir la cartographie musculaire">${overviewDonut(distr, volume.total)}<span class="muscle-entry-arrow" aria-hidden="true">${icon("chevron")}</span></div>`
      );
    }
    function isoWeekInfo(value) {
      const d=parse(value);
      d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));
      const year=d.getUTCFullYear(), first=new Date(Date.UTC(year,0,1,12));
      const week=Math.ceil((((d-first)/86400000)+1)/7);
      return {year,week};
    }
    function trainingDurationSeries(period,anchor) {
      const entries=data().logs;
      const sampled=period==="week"?Array.from({length:6},(_,i)=>{
        const start=shift(Fit.monday(today()),-(5-i)*7);
        return {start,end:shift(start,7),anchor:start,label:"S"+isoWeekInfo(start).week};
      }):ranges(period,anchor);
      const months=["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Aoû","Sep","Oct","Nov","Déc"];
      return sampled.map((range,i)=>{
        const rows=entries.filter((h)=>inRange(h.date,range));
        return {...range,label:period==="year"?months[i]:range.label,
          value:Fit.sum(rows.map((h)=>duration(h)||0)),missing:rows.filter((h)=>duration(h)===null).length};
      });
    }
function overviewDurationBars(series,selectedAnchor=''){
  const max=Math.max(60,...series.map(x=>x.value)),ceil=Math.ceil(max/60)*60;
  const show=mins=>{const m=Math.round(mins);return m>=60?Math.floor(m/60)+' h '+String(m%60).padStart(2,'0'):m+' min';};
  const compact=mins=>{const m=Math.round(mins);return m>=60?Math.floor(m/60)+'h'+String(m%60).padStart(2,'0'):m+'m';};
  const compactAnnual=series.length===12;
  const selectedWeek=selectedAnchor?Fit.monday(selectedAnchor):'';
  return `<div class="duration-bars${compactAnnual?' is-year':''}" role="${selectedAnchor?'group':'img'}" aria-label="Durées d’entraînement : ${esc(series.map(x=>x.label+', '+show(x.value)).join(' ; '))}">${series.map(x=>{const pct=x.value>0?Math.max(3,Math.round(x.value/ceil*100)):0;const valueLabel=x.value?(compactAnnual?compact(x.value):show(x.value)):"";const title=x.label+' : '+show(x.value)+(x.missing?' · '+x.missing+' séance(s) sans durée renseignée':'');const isSelected=!!x.anchor&&Fit.monday(x.anchor)===selectedWeek;const weekAttrs=x.anchor?` data-do="${set("oa",x.anchor)}" role="button" tabindex="0" aria-pressed="${isSelected?'true':'false'}"`:"";return `<div class="duration-bar-col${x.anchor?' is-clickable':''}${isSelected?' is-selected':''}"${weekAttrs} title="${esc(title)}" aria-label="${esc(title)}"><b>${esc(valueLabel)}${x.missing?'<sup title="Séances sans durée renseignée">*</sup>':''}</b><div class="duration-bar-space"><i class="${x.value?'':'duration-zero'}" style="${x.value?'height:'+pct+'%':'height:4px'}"></i></div><span>${esc(x.label)}</span></div>`;}).join('')}</div>${series.some(x=>x.missing)?'<p class="duration-data-hint">* Certaines séances sans durée ne sont pas comptées comme zéro minute.</p>':''}`;
}
    function trendBadge(result,count){
  const [key,symbol,title]=trendPresentation(result,count);
  return `<div class="trend phase4-trend ${key}"><span class="trend-icon" aria-hidden="true">${icon(symbol)}</span><span class="trend-label">${esc(title)}</span></div>`;
}
    function performanceList() {
      const rows = dataForProgress();
      const items = Object.values(FITNESS_ENGINE_2027.catalog)
        .filter((e) => ui.pg === "Tous" || groupOf(e) === ui.pg)
        .map((e) => {
          const history = rows.filter((o) => o.id === e.id).sort((a, b) => a.finishedAt - b.finishedAt);
          const latestComparable = comparableSeries(history).at(-1);
          const status = latestComparable ? analyze(latestComparable, progressRows().filter(o=>o.id===e.id)) : null;
          return { e, last: history.at(-1), status, contribution: progressionChange(history) };
        });
      const trained = items.filter((item) => item.last);
      const increasing = trained.filter((item) => item.status && FITNESS_PROGRESSION_2027.trendLabel(item.status)==="Progression");
      const contributions = trained.filter((item) => item.contribution !== null);
      const filter = { all: items, trained, increasing, average: contributions };
      const visible = filter[ui.pf] || items;
      return tabs({ 1: "1 mois", 3: "3 mois", 6: "6 mois", 12: "1 an", all: "Toutes" }, "pp") +
        athleticProgress() +
        `<div class="metrics performance-summary">${[
          ["trained", trained.length, "Exercices suivis"],
          ["increasing", (trained.length ? Math.round(100 * increasing.length / trained.length) : 0) + "%", "En progression"],
          ["average", (contributions.length ? round(mean(contributions.map((item) => item.contribution))) : 0) + "%", "Augmentation moyenne"],
        ].map(([key, amount, title]) =>
          `<button type="button" class="metric metric-action ${ui.pf === key || (key === "trained" && ui.pf === "all") ? "is-active" : ""}"
            data-do="${set("pf", ui.pf === key ? "all" : key)}" aria-pressed="${ui.pf === key}"><b>${esc(amount)}</b><span>${title}</span></button>`).join("")}</div>` +
        tabs(Object.fromEntries(["Tous", ...groups, "Autres"].map((g) => [g, g])), "pg", "filter-row") +
        `<div class="panel progress-list">${visible.map(({ e, last, status, contribution }, i) => {
          const image = media(e.id).image;
          const weight = last && FitnessUsage.uniformLoad(last.sets.filter((entry) => entry.reps !== null));
          const load = last ? (weight === null ? "Charges variées" : loadLabel(weight, last)) : "Aucun relevé";
          return `<div class="progress-row" role="button" tabindex="0" data-do="${set("pd", e.id)}">
            <div class="num">${String(i + 1).padStart(2, "0")}</div>
            <div class="thumb"><img class="official-thumb" src="${esc(pathUrl(image || "assets/hero-progress.jpg"))}" loading="lazy" decoding="async" alt=""></div>
            <div><div class="ex-name">${esc(e.name)}</div><div class="ex-sub">${esc(groupOf(e))}</div>
              <b style="font-size:13px">${esc(load)}</b>${last ? `<div class="tiny muted"><span class="performance-last-sets">${esc(last.sets.map((entry) => entry.reps ?? "—").join(" / "))}</span>Dernière séance ${formatDate(last.date)}</div>` : ""}
              ${ui.pf === "average" ? `<div class="performance-contribution">${contribution > 0 ? "+" : ""}${round(contribution)} % sur la période</div>` : ""}</div>
            ${trendBadge(status, last)}</div>`;
        }).join("") || '<div class="empty">Aucun exercice pour ce filtre.</div>'}</div>`;
    }
    function chart(title, points) {
      return `<div class="section-title">${esc(title)}</div><div class="chart performance-chart" tabindex="0">${performanceLineChart(points, title)}</div>`;
    }
    function detail(e) {
      const rows = dataForProgress().filter((o) => o.id === e.id);
      const samples = [...new Map(rows.filter(isComplete)
        .sort((a, b) => a.finishedAt - b.finishedAt)
        .map((o) => [FitnessUsage.protocol(o), o])).values()];
      const selected = comparableSeries(rows, ui.protocol);
      const last = selected.at(-1),
        first = selected[0];
      const currentHistory=last?rows.filter(o=>FitnessUsage.protocol(o)===FitnessUsage.protocol(last)):[];
      const otherHistory=last?rows.filter(o=>FitnessUsage.protocol(o)!==FitnessUsage.protocol(last)):rows;
      const historyMarkup=items=>items.slice().reverse().map(o=>'<div class="last-row"><span>'+formatDate(o.date)+' · '+esc(label(o.code))+' · '+o.sets.length+' séries'+(barTypeLabel(o)?" · "+esc(barTypeLabel(o)):"")+(o.reconciled?" · Matériel confirmé":"")+'</span><b>'+esc(series(o))+'</b></div>').join("");
      const h = performanceHeroProfile(e.id, e);
      const src = media(e.id).image || "assets/hero-progress-v20.jpg";
      const nonBody = last?.loadBasis !== "bodyweight";
      const bar = FitnessUsage.bar(last);
      const changeLabel = (value) =>
        value > 0 ? "+" + round(value) : String(round(value));
      const chargeLabel = (load, delta = false) => {
        if (!bar) return (delta ? changeLabel(load) : load) + " kg";
        return (delta && load > 0 ? "+" : "") + barNumber(load) + " " + unitFor(last);
      };
      const verdict = last ? analyze(last, progressRows().filter(o=>o.id===e.id)) : null;
      const combined=progressionCurve(selected);
      const evolution=`<div class="chart performance-chart" tabindex="0" role="region" aria-label="Graphique de performance, défilement horizontal si nécessaire">
        ${performanceLineChart(combined.points,"Évolution de performance, charges et séries réalisées")}</div>
        <div class="tiny muted">L’indice part de 100. Les charges et les répétitions apparaissent ensemble. Une rupture indique une transition écartée par le moteur.</div>`+
        compactStats([
          [nonBody&&selected.length>1?chargeLabel(maxLoad(last)-maxLoad(first),true):"—","Évolution charge"],
          [selected.length>1&&last.sets.every((set,i)=>set.load===first.sets[i].load)?changeLabel(reps(last)-reps(first))+" rép.":"—","Évolution répétitions"],
          [verdict ? FITNESS_PROGRESSION_2027.trendLabel(verdict) : "—","Tendance"],
        ])+
        `<details class="card"><summary>Courbes séparées</summary>${chart("Évolution des charges",
          nonBody?selected.map((o)=>({x:o.date,y:maxLoad(o),labelText:(bar ? barNumber(maxLoad(o)) : maxLoad(o))+" "+chartLoadUnit(o)})):[])}
          ${chart("Évolution des répétitions",selected.map((o)=>({x:o.date,y:reps(o),r:o.sets.map((x)=>x.reps).join("/")})))}</details>`;
      const body =
        ui.ps === "history"
          ? card('<h3>Historique du protocole sélectionné</h3>'+(historyMarkup(currentHistory)||"Aucune séance comparable enregistrée.")+
              (otherHistory.length?'<details class="movement-other-history"><summary>Autres protocoles · '+otherHistory.length+'</summary>'+historyMarkup(otherHistory)+'</details>':""))
          : ui.ps === "stats"
            ? compactStats([
                [selected.length, "Séances comparables"],
                [
                  nonBody && selected.length
                    ? chargeLabel(Math.max(...selected.map(maxLoad)))
                    : "—",
                  "Charge maximale",
                ],
                [
                  selected.length ? round(mean(selected.map(reps))) : "—",
                  "Répétitions moyennes",
                ],
                [
                  selected.length > 1
                    ? changeLabel(reps(last) - reps(first))
                    : "—",
                  "Écart de répétitions",
                ],
              ])
            : evolution;
      const codes = [...new Set(rows.map((o) => o.code))];
      const bySession = codes.length
        ? `<details class="card"><summary>Dernières performances par séance</summary>
        ${codes
          .map((code) => {
            const history = rows
              .filter((o) => o.code === code)
              .sort((a, b) => a.finishedAt - b.finishedAt);
            const latest = history.at(-1);
            return `<p><b>${esc(label(code))}</b> · ${esc(series(latest))}</p>`;
          })
          .join("")}</details>`
        : "";
      return (
        `<div class="detail-hero detail-performance-hero perf-family-${h.family} ${h.titleClass}" style="--detail-image:url('${esc(pathUrl(src))}');--perf-position:${h.position}">
        <button type="button" class="backlink" data-do="${set("pd", "")}">${icon("arrowleft")} Progression</button>
        <h1>${esc(e.name)}</h1><div class="small">${esc(groupForId(e.id))}</div></div>` +
        (movementSheetButton?movementSheetButton(e.id):"") +
        tabs(subNames, "ps") +
        tabs(
          { 1: "1 mois", 3: "3 mois", 6: "6 mois", 12: "1 an", all: "Tous" },
          "pp",
          "filter-row",
        ) +
        (samples.length > 1
          ? `<div class="field"><label>Protocole<select data-insight-date="protocol"><option value="">Dernier protocole</option>${samples
              .map(
                (o) =>
                  `<option value="${esc(o.sessionId)}" ${o.sessionId === ui.protocol ? "selected" : ""}>${esc([unitFor(o), `${o.sets.length} × ${o.target}`, `${o.restSeconds} s`, o.conditions, o.equipmentName, barTypeLabel(o), formatDate(o.date)].filter(Boolean).join(" · "))}</option>`,
              )
              .join("")}</select></label></div>`
          : "") +
        (last
          ? `<p class="tiny muted">Unité pour ce protocole · ${esc(unitFor(last))}</p>`
          : "") +
        body +
        bySession
      );
    }
    function athleticProgress() {
      const byBlock = new Map(),
        byGuide = new Map();
      const planKey = (x) => JSON.stringify(x);
      for (const h of data()
        .logs.slice()
        .sort((a, b) => a.finishedAt - b.finishedAt)) {
        if (!h.cardio) continue;
        for (const row of h.cardio.results) {
          if (row.skipped) continue;
          const key = label(h.code) + " · Bloc " + (row.block + 1);
          const config = planKey(h.cardio.blocks[row.block]);
          byBlock.set(
            key,
            (byBlock.get(key) || []).concat({ row, date: h.date, config }),
          );
        }
        for (const [key, g] of Object.entries(h.guides)) {
          if (!g.index) continue;
          byGuide.set(
            key,
            (byGuide.get(key) || []).concat({
              g,
              date: h.date,
              config: planKey([g.steps, g.rest]),
            }),
          );
        }
      }
      const relevant = (rows) =>
        rows.filter((x) => x.config === rows.at(-1).config);
      const points = (rows, metric) =>
        relevant(rows).flatMap((x) =>
          Number.isFinite(metric(x)) ? [{ x: x.date, y: metric(x) }] : [],
        );
      return (
        `<section class="ath-progress-section${ui.athOpen ? " is-open" : ""}"><button type="button" class="ath-progress-toggle" id="ath-progress-toggle"
          data-do="${set("athOpen", ui.athOpen ? "no" : "yes")}" aria-expanded="${ui.athOpen}"><span><b>Performances athlétiques</b>
          <small>${byBlock.size} exercice${byBlock.size > 1 ? "s" : ""} suivi${byBlock.size > 1 ? "s" : ""}</small></span>${icon("chevron")}</button><div class="ath-progress-list">` +
        ([...byBlock]
          .map(
            ([
              key,
              rows,
            ]) => `<details class="card"><summary>${esc(key)} · ${relevant(rows).length} relevé(s) comparables</summary>
          ${chart(
            "Distance (km)",
            points(rows, (x) => x.row.distanceKm),
          )}${chart(
            "Durée réelle (s)",
            points(rows, (x) => x.row.actualSeconds),
          )}
          ${rows
            .slice()
            .reverse()
            .map(
              ({ row, date }) =>
                `<p>${formatDate(date)} · ${esc(row.difficulty)}</p>`,
            )
            .join("")}</details>`,
          )
          .join("") || '<p class="empty">Aucun relevé athlétique.</p>') +
        "<h2>Circuits abdominaux et mobilité</h2>" +
        ([...byGuide]
          .map(
            ([
              key,
              rows,
            ]) => `<details class="card"><summary>${key === "M" ? "Mobilité" : "Circuit " + esc(key)} · ${relevant(rows).length} relevé(s) comparables</summary>
          ${chart(
            "Mouvements validés",
            points(rows, (x) => x.g.index),
          )}${chart(
            "Durée (s)",
            points(rows, (x) => Math.round(x.g.elapsed)),
          )}</details>`,
          )
          .join("") ||
          '<p class="empty">Aucune séance guidée enregistrée.</p>') +
        "</div></section>"
      );
    }
    function analysis() {
      const anchor = ui.aa || today();
      const limits = ranges(ui.ap, anchor);
      const includes = (date) => limits.some((range) => inRange(date, range));
      const rows = progressRows();
      const inPeriod = FitnessUsage.analysisRows(rows,{checks:FITNESS_PROGRESSION_2027.contextChecks(data().checks,data().sleep),nutrition:nutrition(),settings:data().paceSettings}).filter(({row}) => includes(row.date));
      const from = inPeriod.at(-1)?.row;
      const latestByProtocol = new Map(inPeriod.map((entry) => [FitnessUsage.protocol(entry.row), entry]));
      const seen = new Set([...latestByProtocol.values()].map(({row}) => row.id));
      const unobserved=Object.values(FITNESS_ENGINE_2027.catalog).filter(e=>!seen.has(e.id));
      const trendNames=["Progression","Stabilité","Vigilance","Stagnation","Stagnation prolongée","En retrait","Régression","Plafond atteint","Calibration","Données insuffisantes"];
      const trends=trendNames.map(name=>({name,items:[...latestByProtocol.values()].filter(item=>item.trend===name)})).filter(t=>t.items.length);
      const measuredTrends=trends.filter(t=>!["Calibration","Données insuffisantes"].includes(t.name));
      const count=name=>trends.find(t=>t.name===name)?.items.length||0;
      const trendTotal=measuredTrends.reduce((n,t)=>n+t.items.length,0);
      const badges = new Map();
      for (const {row, badges: names} of inPeriod) {
        for (const name of names) {
          const unit = FitnessUsage.bar(row) && ["Record personnel", "Nouveau palier de charge"].includes(name)
            ? " · " + unitFor(row) : "";
          badges.set(JSON.stringify([row.sessionId, row.id, name]),
            {name, text: row.name + unit, date: row.date, code:row.code, sets:row.sets.length, group:JSON.stringify([row.sessionId,row.id])});
        }
      }
      const active = new Set([...data().visits, ...archiveRows().map((row) => row.date),
        ...data().logs.map((row) => row.date)]);
      const mondays = new Set([...active].map(Fit.monday));
      for (const monday of mondays) {
        const goal = weeklyGoal(monday);
        const dates = [...active].filter((date) => Fit.monday(date) === monday).sort();
        if (dates.length >= goal && includes(dates[goal - 1]))
          badges.set(monday, {name: "Assiduité", text: dates.length + " jours · semaine du " + formatDate(monday), date: dates[goal - 1]});
      }
      const end = limits.at(-1).end < shift(today(), 1) ? limits.at(-1).end : shift(today(), 1);
      const start = ui.ap === "week" ? shift(end, -28) : limits[0].start;
      const hasContext = start < end;
      const validDay = (date) => date >= start && date < end;
      const olderNights = new Map(data().checks.filter((entry) => Number.isFinite(entry.recovery.sleep_h))
        .map((entry) => [entry.date, {minutes: Math.round(entry.recovery.sleep_h * 60)}]));
      for (const [date, night] of Object.entries(data().sleep || {}))
        olderNights.set(date, {...olderNights.get(date), ...night});
      const sleep = [...olderNights].filter(([date]) => validDay(date));
      const food = nutrition().filter((r) => r.type === "nutrition" && !r.deleted &&
        r.data?.logged === true && validDay(r.date));
      const trackedNutrition = [...new Map(food.map((r) => [r.date, r.data])).values()];
      const nutritionRate = (key, target) => {
        const days = trackedNutrition.filter((day) => Number.isFinite(day[key]) && day[target] > 0);
        return days.length >= 3 ? `${Math.round(100 * mean(days.map((day) => day[key] / day[target])))} % (${days.length} jours)` : "Données comparables insuffisantes";
      };
      const sleepMinutes = sleep.map(([,row]) => row.minutes).filter(Number.isInteger);
      const qualities = sleep.filter(([,row]) => row.quality);
      const detail = from ? (() => {
        const next=currentGoal?.(from);
        const row=next?.row;
        const model=next?.goal;
        const goal=model?.objective;
        const same=row&&FitnessUsage.protocol(from)===FitnessUsage.protocol(row);
        const actual = from.sets.map((entry) => entry.reps ?? "—");
        const load = FitnessUsage.uniformLoad(from.sets.filter((entry) => entry.reps !== null));
        const remaining = same&&goal&&goal.load === FitnessUsage.uniformLoad(from.sets) && FitnessUsage.allRecorded(from)
          ? from.sets.map((entry) => Math.max(0, goal.reps - entry.reps)).join(" / ") + " rép."
          : "À mesurer à la charge cible";
        return '<section class="analysis-last"><h4>Dernière performance</h4><b>'+esc(from.name)+'</b><div class="tiny muted">'+formatDate(from.date)+' · '+esc(label(from.code))+'</div>'+
          '<p>'+esc(load===null?"Charges variées":loadLabel(load,from))+' · '+esc(actual.join(" / "))+' rép.</p>'+
          (row&&goal?'<p class="analysis-current-goal"><b>Objectif actuel</b> · '+esc(row.sets.length+" × "+goal.reps+(row.perSide?" / côté":"")+" · "+loadLabel(goal.load,row))+(model.awaitingLoad?" · Palier à configurer":"")+'</p>'+
          (!same?'<p class="tiny muted">Prescription actuelle : '+esc(row.sets.length+" × "+row.target+(row.perSide?" / côté":""))+'. Le dernier relevé relève d’une autre configuration ; aucun ancien palier n’est validé automatiquement.</p>':
            '<p class="tiny muted">Écart restant · '+esc(model.awaitingLoad?"À mesurer après choix du palier":remaining)+'</p>')+
          (model.indicative?'<p class="tiny muted">Repère indicatif, à confirmer en séance.</p>':"")+
          '<button class="btn ghost" data-do="sheet:" data-exercise-id="'+esc(from.id)+'" data-session-code="'+esc(from.code)+'">Ouvrir la fiche intelligente</button>':
          '<p class="tiny muted">Consulter le programme actuel pour définir le prochain objectif.</p>')+
          (isComplete(from)?'<details><summary>Repères d’analyse</summary><p class="tiny muted">'+esc(badgeText(analyze(from,rows,nutrition())))+'</p></details>':"")+'</section>';
      })() : "<p>Aucun relevé sur cette période.</p>";
      const guidance=FitnessRecommendations.global({state:data(),engine:FITNESS_ENGINE_2027,entries:inPeriod,
        range:{start:limits[0].start,end:limits.at(-1).end},today:today()});
      const sortedGuidance=guidance.out.slice().sort((a,b)=>(b.level==="review")-(a.level==="review"));
      const primary=sortedGuidance[0];
      const guideMarkup=card('<h3>Recommandations personnalisées</h3>'+
        (primary?'<div class="analysis-guidance"><h4>'+esc(primary.title)+'</h4><p>'+esc(primary.action)+'</p><details><summary>Pourquoi ?</summary><p>'+esc(primary.reason)+'</p></details></div>':'<p>Aucun conseil prioritaire actuellement.</p>')+
        sortedGuidance.slice(1).map(r=>'<details class="recommendation-item"><summary>'+esc(r.title)+'</summary><p>'+esc(r.reason)+'</p><p>'+esc(r.action)+'</p></details>').join("")+
        '<h4>Priorités musculaires</h4><div class="recommendation-priorities">'+(guidance.zones.length?guidance.zones.map(z=>
          '<div class="recommendation-zone"><b>'+esc(z.name)+'</b><span>'+z.actual+' / '+(guidance.hasPlan?z.planned:"—")+' séries directes'+(z.secondary?' · '+z.secondary+' indirectes':"")+'</span><small class="priority-equivalent">'+String(z.equivalent).replace(".",",")+' / '+(guidance.hasPlan?String(z.plannedEquivalent).replace(".",","):"—")+' équiv. séries · '+z.days+' jour(s)</small>'+
          (guidance.hasPlan&&z.planned>0?'<div class="analysis-priority-track" role="progressbar" aria-label="'+esc(z.name)+'" aria-valuemin="0" aria-valuemax="'+z.planned+'" aria-valuenow="'+Math.min(z.actual,z.planned)+'"><i style="width:'+Math.min(100,z.actual/z.planned*100)+'%"></i></div>':"")+'</div>').join(""):'<p>Aucune zone prioritaire sélectionnée.</p>')+'</div>'+
        '<p class="tiny muted">Prévisions limitées aux jours entièrement écoulés.</p>'+
        button("priorityMuscles","Modifier mes priorités")+
        (guidance.affected.length?'<details><summary>Fiches à examiner</summary>'+guidance.affected.map(id=>
          '<p>'+esc(FITNESS_ENGINE_2027.catalog[id]?.name||id)+' '+(movementSheetButton?movementSheetButton(id):"")+'</p>').join("")+'</details>':"")+
        '<p class="tiny muted">Conseils indicatifs : aucune modification automatique du programme.</p>');
      const cross=FitnessCross.build({records:nutrition(),observations:rows,range:{start:limits[0].start,end:limits.at(-1).end},today:today()});
      const signed=(n,unit)=>n===null?"—":(n>0?"+":"")+n.toLocaleString("fr-FR")+" "+unit;
      const measured=(m,unit)=>!m?"—":m.delta===null?m.last.toLocaleString("fr-FR")+" "+unit+" · relevé isolé":signed(m.delta,unit)+" · "+m.firstDate+" → "+m.lastDate;
      const phaseLabels={seche:"Sèche",entretien:"Entretien",construction:"Construction"};
      const crossMarkup=('<p class="tiny muted">Analyse croisée Fitness / Sculptex</p>'+
        '<p class="tiny muted">Lecture des données synchronisées, sans modification de Sculptex. Période commune : '+esc(cross.active?cross.start+" → "+shift(cross.end,-1):"aucun jour écoulé")+'</p>'+
        '<p>Phase Sculptex · '+esc(phaseLabels[cross.phase]||"Non renseignée")+'</p>'+
        '<div class="metrics movement-metrics"><div class="metric"><b>'+esc(signed(cross.weight.delta,"kg"))+'</b><span>Évolution du poids moyen</span></div>'+
        '<div class="metric"><b>'+esc(cross.waist?.delta==null?"—":signed(cross.waist.delta,"cm"))+'</b><span>Évolution de la taille</span></div>'+
        '</div>'+
        '<details class="recommendation-item"><summary>Repères corporels</summary>'+
        '<p>Pesées · '+cross.weight.count+(cross.weight.delta===null?"":' · moyennes '+esc(cross.weight.first.toLocaleString("fr-FR")+" → "+cross.weight.last.toLocaleString("fr-FR")+" kg"))+'</p>'+
        (cross.weight.delta===null?"":'<p class="tiny muted">Du '+esc(cross.weight.firstWindow.start)+' au '+esc(shift(cross.weight.firstWindow.end,-1))+' ('+cross.weight.firstCount+' pesées), puis du '+esc(cross.weight.lastWindow.start)+' au '+esc(shift(cross.weight.lastWindow.end,-1))+' ('+cross.weight.lastCount+' pesées).</p>')+
        (cross.weight.waterDays?'<p class="tiny muted">'+cross.weight.waterDays+' pesée(s) signalée(s) comme possiblement influencée(s) par l’eau.</p>':"")+
        '<p>Taille · '+esc(measured(cross.waist,"cm"))+'</p>'+
        cross.measures.map(m=>'<p>'+esc(m.name)+' · '+esc(measured(m,"cm"))+'</p>').join("")+
        '<p class="tiny muted">Même site et même côté, deux relevés espacés d’au moins sept jours pour calculer une évolution.</p></details>'+
        cross.messages.map(m=>'<p class="tiny muted">'+esc(m)+'</p>').join("")+
        '<p class="tiny muted">Dernier relevé Sculptex disponible : '+esc(cross.latest||"—")+'. La composition corporelle et les photos restent gérées dans Sculptex. Aucun pourcentage de masse grasse n’est estimé par Fitness.</p>');
      const strategy=FitnessStrategy.build({state:data(),engine:FITNESS_ENGINE_2027,records:nutrition(),observations:rows,today:today()});
      const fmt=n=>n===null?"—":n.toLocaleString("fr-FR");
      const reviewStats=r=>'<div class="metrics movement-metrics"><div class="metric"><b>'+r.sessions+'</b><span>Séances enregistrées</span></div>'+
        '<div class="metric"><b>'+r.days+'</b><span>Jours entraînés</span></div>'+
        '<div class="metric"><b>'+r.sets+(r.planned===null?"":" / "+r.planned)+'</b><span>Séries réalisées'+(r.planned===null?"":" / prévues")+'</span></div>'+
        '<div class="metric"><b>'+r.sport.up+' / '+r.comparable+'</b><span>Protocoles en progression</span></div></div>'+
        '<p>Poids moyen · '+esc(signed(r.weightDelta,"kg"))+' · Taille · '+esc(signed(r.waistDelta,"cm"))+'</p>'+
        r.zones.map(z=>'<p class="tiny muted">'+esc(z.name)+' · '+z.actual+(z.planned===null?"":" / "+z.planned)+' séries directes</p>').join("");
      const strategyMarkup=('<p class="tiny muted">Stratégie et bilans de cycle</p>'+
        '<p class="tiny muted">Objectifs personnels · horizon '+strategy.target.year+' · aucune projection automatique</p>'+
        '<div class="metrics movement-metrics"><div class="metric"><b>'+esc(fmt(strategy.target.weight))+(strategy.target.weight===null?"":" kg")+'</b><span>Poids cible</span></div>'+
        '<div class="metric"><b>'+esc(fmt(strategy.target.bodyFat))+(strategy.target.bodyFat===null?"":" %")+'</b><span>Masse grasse cible</span></div></div>'+
        (strategy.weight?'<p>Dernière pesée Sculptex · '+esc(fmt(strategy.weight.kg))+' kg · '+esc(strategy.weight.date)+'</p>'+
          (strategy.weight.delta===null?"":'<p class="tiny muted">Écart arithmétique cible − relevé : '+esc(signed(strategy.weight.delta,"kg"))+' (sans conclusion sur la composition corporelle).</p>'):"<p class=\"tiny muted\">Aucune pesée synchronisée.</p>")+
        '<p class="tiny muted">Masse grasse réelle non disponible via Sync V1.</p>'+button("longTermGoal","Modifier mes objectifs")+
        (strategy.active?'<details class="recommendation-item"><summary>Cycle initial · 12 semaines</summary>'+reviewStats(strategy.current)+
          '<p class="tiny muted">Prévisions jusqu’à aujourd’hui inclus ; les bilans S4, S8 et S12 portent sur les semaines terminées.</p></details>'+
          strategy.reviews.map(r=>'<details class="recommendation-item"><summary>S'+r.week+' · '+esc(r.date)+' · '+(r.status==="pending"?"À venir":r.status==="reference"?"Référence initiale":"Bilan disponible")+'</summary>'+
            (r.summary?reviewStats(r.summary):'<p class="tiny muted">'+(r.status==="pending"?"Aucun résultat anticipé.":"Point de départ du programme.")+'</p>')+'</details>').join("")+
          strategy.blocks.map(b=>'<details class="recommendation-item"><summary>Période '+b.number+' · '+esc(b.start)+' · '+(b.status==="complete"?"Terminée":"En cours")+'</summary>'+
            '<p class="tiny muted">Fenêtre de suivi de 12 semaines, sans nouveau programme présumé.</p>'+reviewStats(b.summary)+'</details>').join("")+
          '<p class="tiny muted">Bilans recalculés à partir des données conservées et des classifications actuelles ; les corrections restent répercutées.</p>':
          '<p class="tiny muted">Les bilans S0, S4, S8 et S12 seront disponibles après activation du cycle.</p>'));
      const fold=(title,body,cls="",hint="")=>'<details class="card analysis-fold '+cls+'"><summary><span>'+esc(title)+'</span>'+(hint?'<small>'+esc(hint)+'</small>':"")+'</summary><div class="analysis-fold-body">'+body+'</div></details>';
      const grouped=new Map(),stableGroups=[];
      for(const [id,badge] of [...badges].sort((a,b)=>b[1].date.localeCompare(a[1].date))){
        if(badge.name==="Stabilité"){stableGroups.push(badge);continue;}
        const key=badge.group||id;
        if(!grouped.has(key))grouped.set(key,{...badge,items:[]});
        grouped.get(key).items.push(badge.name);
      }
      const achievements=[...grouped.values()].map(b=>'<div class="analysis-achievement"><b>'+esc(b.text)+'</b><small>'+formatDate(b.date)+(b.code?" · "+esc(label(b.code))+" · "+b.sets+" séries":"")+'</small><p>'+esc(b.items.join(" · "))+'</p></div>').join("");
      const trendDetails=trends.map(t=>'<details class="analysis-trend"><summary>'+esc(t.name)+' · '+t.items.length+'</summary>'+t.items.map(({row,analysis})=>
        '<p>'+esc(row.name)+(row.code?' · '+esc(label(row.code)):"")+(row.target?' · '+esc(row.sets.length+" × "+row.target):"")+(analysis?.rhythm?' · '+analysis.rhythm.withoutGain+' séance(s) sans nouveau meilleur':"")+'</p>').join("")+'</details>').join("");
      const summary=card('<div class="movement-kicker">Synthèse sportive</div><h3>'+(trendTotal?"Tendances observées":"Analyse en apprentissage")+'</h3>'+
        (trendTotal?'<div class="analysis-summary-metrics">'+measuredTrends.map(t=>'<div><b>'+t.items.length+'</b><span>'+esc(t.name)+'</span></div>').join("")+'</div>':'<p>Aucun protocole avec tendance établie sur cette période.</p>')+
        '<p class="tiny muted">'+trendTotal+' protocole(s) avec tendance'+(count("Calibration")?' · '+count("Calibration")+' en calibration':"")+(count("Données insuffisantes")?' · '+count("Données insuffisantes")+' insuffisant(s)':"")+'</p>'+
        fold("Tendances sportives",trendDetails+(unobserved.length?'<details><summary>'+unobserved.length+' mouvement(s) sans relevé sur la période</summary>'+unobserved.map(e=>'<p>'+esc(e.name)+'</p>').join("")+'</details>':"")||'<p>Aucun relevé.</p>',"analysis-trend-fold"));
      const recovery='<p class="tiny muted">Contexte de récupération'+(hasContext?" · "+formatDate(start)+" au "+formatDate(shift(end,-1)):"")+'</p>'+
        '<p>'+sleep.length+' nuit(s) renseignée(s)'+(sleepMinutes.length>=2?' · Durée moyenne '+formatMinutes(mean(sleepMinutes)):"")+'</p>'+
        (qualities.length>=2?'<p>'+esc(FitnessUsage.qualities.map(q=>q+" "+qualities.filter(([,row])=>row.quality===q).length).join(" · "))+'</p>':"")+
        '<p>'+trackedNutrition.length+' jour(s) de nutrition renseignés dans Sculptex.</p>'+
        (trackedNutrition.length>=3?'<p>Énergie · '+nutritionRate("kcal","target_kcal")+' · Protéines · '+nutritionRate("protein_g","target_protein_g")+'</p>':'<p class="tiny muted">Données nutritionnelles encore insuffisantes pour une tendance.</p>')+
        button("check","Consulter ou modifier le sommeil")+
        '<p class="tiny muted">Une observation isolée ne permet pas de tirer une conclusion.</p>'+
        '<details class="recommendation-item"><summary>Lecture croisée · période sélectionnée</summary><p>'+cross.comparable+' protocole(s) comparable(s) dans la période commune'+
        ([["progression",cross.sport.up],["stabilité",cross.sport.stable],["en retrait",cross.sport.down],["mixtes",cross.sport.mixed]].filter(x=>x[1]).map(x=>" · "+x[1]+" "+x[0]).join(""))+'</p>'+
        (cross.sport.insufficient?'<p>'+cross.sport.insufficient+' protocole(s) avec données insuffisantes.</p>':"")+
        '<p>Énergie · '+esc(cross.nutrition.energy.percent===null?"—":cross.nutrition.energy.percent+" % de l’objectif")+' ('+cross.nutrition.energy.days+' jours)</p>'+
        '<p>Protéines · '+esc(cross.nutrition.protein.percent===null?"—":cross.nutrition.protein.percent+" % de l’objectif")+' ('+cross.nutrition.protein.days+' jours)</p>'+
        (cross.energy?'<p>Maintien estimé par Sculptex · '+esc(cross.energy.maintenance.toLocaleString("fr-FR"))+' kcal/j · '+esc(cross.energy.date)+(cross.energy.source?' · '+esc(cross.energy.source==="donnees"?"d’après les données":"d’après une formule"):"")+'</p>':"")+
        '</details>'+

        "";
      const performance=detail+'<h4>Réussites de la période</h4>'+(achievements||'<p>Aucune nouvelle réussite enregistrée.</p>')+
        (stableGroups.length?'<details><summary>Stabilités de la période · '+stableGroups.length+'</summary>'+stableGroups.map(b=>'<p>'+esc(b.text)+' · '+formatDate(b.date)+(b.code?' · '+esc(label(b.code))+" · "+b.sets+" séries":"")+'</p>').join("")+'</details>':"");
      return tabs({week:"Semaine",month:"Mois",year:"Année"},"ap","tabs overview-period-tabs")+
        '<div class="history-year"><button data-do="'+set("as",-1)+'" aria-label="Période précédente">‹</button><b>'+esc(periodTitle(ui.ap,anchor))+'</b><button data-do="'+set("as",1)+'" aria-label="Période suivante">›</button></div>'+
        '<div class="analysis-dashboard">'+summary+guideMarkup+
        fold("Performances & records",performance,"analysis-performances",grouped.size?grouped.size+" réussite(s) regroupée(s)":"")+
        fold("Récupération & nutrition",recovery,"analysis-recovery")+
        fold("Analyse corporelle · Sculptex",crossMarkup,"analysis-body")+
        fold("Stratégie & bilans de cycle",strategyMarkup,"analysis-strategy")+
        fold("Autocontrôle des données",'<p class="tiny muted">Cohérence des objectifs, saisies inhabituelles et matériel à configurer. Aucune correction automatique.</p>'+button("dataAudit","Vérifier mes données"),"analysis-audit")+'</div>';
    }
    function progress() {
      const e = FITNESS_ENGINE_2027.catalog[ui.pd];
      if (e) return detail(e);
      return `<div class="progress-home-tabs">${[
        ["overview", "Vue d’ensemble", "chart"], ["performance", "Performances", "trend"], ["analysis", "Analyse", "list"],
      ].map(([key, title, symbol]) => `<button data-do="${set("pview", key)}" class="${ui.pview === key ? "on" : ""}" aria-pressed="${ui.pview === key}">${icon(symbol)}<span>${title}</span></button>`).join("")}</div>` +
        (ui.pview === "overview" ? overview() : ui.pview === "analysis" ? analysis() : performanceList());
    }
    function overviewDonut(distribution, total) {
      const palette = [
        "#f2cf72",
        "#d7ad50",
        "#f0d596",
        "#9e8655",
        "#c9973d",
        "#b9934b",
      ];
      let cursor = 0,
        stops = [];
      const color = (i) => palette[i % palette.length];
      distribution.forEach((x, i) => {
        if (!x.pct) return;
        const from = cursor,
          to = cursor + x.pct;
        stops.push(`${color(i)} ${from}% ${to}%`);
        cursor = to;
      });
      if (cursor < 100) stops.push(`#2b2924 ${cursor}% 100%`);
      return `<div class="overview-donut-wrap"><div class="overview-donut" style="background:conic-gradient(${stops.join(",")})"><div><b>${total}</b><span>séries</span></div></div><div class="overview-legend">${distribution.map((x, i) => `<div><span><i style="background:${color(i)}"></i>${x.name}</span><b>${round(x.pct)}%</b></div>`).join("")}</div></div><p class="tiny muted volume-method">Séries réalisées · une série comptée une fois dans son groupe principal.</p>`;
    }

    function performanceHeroProfile(id, e) {
      const raw = String(e?.name || "");
      const name = raw
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      const group = String(groupForId(id) || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

      // Four display families keep the automatic banner reliable without altering
      // any source thumbnail. A small set of verified exercises gets a precise
      // focal point; every other exercise falls back to its family defaults.
      let family = "vertical";
      if (
        /hack squat|squat|fente|leg press|presse a cuisses|leg extension|leg curl|mollet|mollets|hip thrust|souleve de terre|deadlift/.test(
          name,
        ) ||
        group.includes("jamb")
      )
        family = "lower";
      else if (
        /elevation lateral|elevations lateral|tirage menton|ecarte|barre|developpe epaule|oiseau|reverse fly/.test(
          name,
        )
      )
        family = "wide";
      else if (
        /machine|assis|assise|pec deck|butterfly|presse|rowing assis|tirage horizontal/.test(
          name,
        )
      )
        family = "machine";

      const overrides = [
        [/developpe couche.*machine convergente/, "machine", "77% 43%"],
        [/tirage menton/, "wide", "76% 38%"],
        [/ecarte unilateral.*poulie basse/, "vertical", "72% 44%"],
        [/elevations? laterales?.*halteres/, "wide", "72% 40%"],
        [/hack squat/, "lower", "72% 48%"],
        [/developpe epaule.*assis.*haltere/, "machine", "75% 39%"],
      ];
      let position = null;
      for (const [rx, f, pos] of overrides) {
        if (rx.test(name)) {
          family = f;
          position = pos;
          break;
        }
      }
      const defaults = {
        machine: "76% 42%",
        vertical: "73% 43%",
        wide: "75% 40%",
        lower: "72% 48%",
      };
      const len = raw.length;
      const titleClass =
        len > 48
          ? "perf-title-very-long"
          : len > 31
            ? "perf-title-long"
            : "perf-title-normal";
      return { family, position: position || defaults[family], titleClass };
    }

    function performanceLineChart(nums, title) {
      const repLines = nums.map((n) => {
        const parts = String(n.r || "").split("/"),
          lines = [];
        for (let i = 0; i < parts.length; i += 4)
          lines.push(parts.slice(i, i + 4).join("/"));
        return lines;
      });
      const labelRows = Math.max(1, ...repLines.map((x) => x.length));
      const W = Math.max(320, 96 + (nums.length - 1) * 92),
        H = 205 + (labelRows - 1) * 12,
        left = 46,
        right = W - 46,
        top = 34,
        bottom = 155;
      const values = nums.map((n) => n.y),
        min = values.length ? Math.min(...values) : 0,
        max = values.length ? Math.max(...values) : 0;
      // The curve is an index starting at 100. A minimum 30-point span prevents
      // a small repetition gain from filling the chart's entire vertical range.
      const span = Math.max(30, (max - min) * 1.5),
        mid = (min + max) / 2,
        low = mid - span / 2;
      const pts = nums.map((n, i) => ({
        n,
        x:
          nums.length === 1
            ? W / 2
            : left + (i * (right - left)) / (nums.length - 1),
        y: bottom - ((n.y - low) / span) * (bottom - top),
        lines: repLines[i],
      }));
      const segments=[];
      for(const point of pts){
        if(!segments.length||point.n.gap)segments.push([]);
        segments.at(-1).push(point);
      }
      return `<svg class="performance-chart-svg" style="min-width:${W}px" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}"><g class="chart-grid">${[0, 1, 2, 3].map((i) => `<line x1="${left}" y1="${top + (i * (bottom - top)) / 3}" x2="${right}" y2="${top + (i * (bottom - top)) / 3}"/>`).join("")}</g>${segments.filter((seg)=>seg.length>1).map((seg)=>`<polyline class="chart-line" points="${seg.map((p)=>`${p.x},${p.y}`).join(" ")}"/>`).join("")}${pts.map((p) => `<g><title>${esc(formatDate(p.n.x))} : ${esc(p.n.labelText ?? p.n.label ?? p.n.y)}${p.n.r ? ", " + esc(p.n.r) : ""}${p.n.gap?" · Transition écartée":""}</title><circle class="chart-point" cx="${p.x}" cy="${p.y}" r="4"/><text class="chart-label" x="${p.x}" y="${p.y - 12}" text-anchor="middle">${esc(p.n.labelText ?? p.n.label ?? p.n.y)}</text>${p.lines.map((line, i) => (line ? `<text class="chart-rep-label" x="${p.x}" y="${p.y + 19 + i * 12}" text-anchor="middle">${esc(line)}</text>` : "")).join("")}<text class="chart-date-label" x="${p.x}" y="${H - 10}" text-anchor="middle">${esc(formatDate(p.n.x).slice(0, 5))}</text></g>`).join("")}</svg>`;
    }

    function historyVolumeBars(items, mode) {
      const vals = items.map((x) => x[mode] || 0),
        max = Math.max(1, ...vals);
      const fmt = (v) => (mode === "duration" ? formatMinutes(v) : String(v));
      return `<div class="history-volume-chart">${items
        .map((x, i) => {
          const v = vals[i],
            pct = v ? Math.max(7, Math.round((v / max) * 100)) : 0;
          return `<div class="history-volume-col"><span class="history-volume-value" style="bottom:calc(${pct}% + 4px)">${fmt(v)}</span><i style="height:${pct}%"></i><label>${esc(x.label)}</label></div>`;
        })
        .join("")}</div>`;
    }

    function archiveRows() {
      return data()
        .archive.history.filter((row) => Fit.date(row.date))
        .map((row) => ({
          date: row.date,
          code: row.session,
          archived: true,
          duration: row.duration,
          start: row.start,
          end: row.end,
        }));
    }
    function historyRow(row) {
      const mins = duration(row);
      const title = row.archived
        ? "Séance Fitness archivée"
        : row.freeName || label(row.code);
      if (row.archived)
        return `<div class="history-session-row"><span><b>${title}</b><span>${formatDate(row.date)}</span></span><b>${mins ? formatMinutes(mins) : "Durée non renseignée"}</b></div>`;
      return `<button class="history-session-row" data-do="${esc(set("record", row.sessionId))}"><span><b>${esc(title)}</b><span>${formatDate(row.date)}</span></span><span><b>${mins ? formatMinutes(mins) : "Durée non renseignée"}</b><span>${row.exercises.filter((e) => e.sets.some((s) => s.reps !== null)).length} exercices</span></span><i>›</i></button>`;
    }
    function calendar(rows, visits) {
      const anchor = ui.ca || ui.ha || today(),
        d = parse(anchor),
        y = d.getUTCFullYear(),
        m = d.getUTCMonth() + 1;
      const weekday = ["L", "M", "M", "J", "V", "S", "D"];
      const stats = (day) => {
        const n = rows.filter((h) => h.date === day).length;
        return { n, v: visits.includes(day) };
      };
      const cells = (month, annual) => {
        const first = monthStart(y, month),
          last = monthStart(y, month + 1);
        const offset = (parse(first).getUTCDay() + 6) % 7;
        const blankClass = annual ? "annual-blank" : "calendar-blank";
        let html =
          `<span class="${blankClass}" aria-hidden="true"></span>`.repeat(
            offset,
          );
        for (let day = first; day < last; day = shift(day, 1)) {
          const { n, v } = stats(day),
            number = +day.slice(-2);
          const title = `${number} · ${n} séance(s) Fitness${v ? " · visite Basic-Fit" : ""}`;
          const badge =
            n || v
              ? `<small aria-hidden="true">${n ? (n === 1 ? "✓" : n) : ""}${v ? " •" : ""}</small>`
              : "";
          if (annual)
            html += `<span class="annual-day ${n || v ? "trained" : ""}" aria-label="${title}"><b>${number}</b>${badge}</span>`;
          else
            html += `<button class="training-day ${n || v ? "trained" : ""} ${ui.day === day ? "selected" : ""}" data-do="${set("day", day)}" aria-label="${title}" aria-pressed="${ui.day === day}"><b>${number}</b>${badge}</button>`;
        }
        return html;
      };
      const annual = ui.cal === "year";
      const grid = annual
        ? `<div class="training-annual-grid">${Array.from(
            { length: 12 },
            (_, i) => {
              const month = monthStart(y, i + 1),
                name = parse(month).toLocaleDateString("fr-FR", {
                  month: "long",
                  timeZone: "UTC",
                });
              return `<button class="annual-month" data-calendar-month="${month}" aria-label="${name} ${y}"><span class="annual-month-name">${name}</span><span class="annual-month-grid">
        ${weekday.map((w) => `<span class="annual-weekday">${w}</span>`).join("")}${cells(i + 1, true)}</span></button>`;
            },
          ).join("")}</div>`
        : `<div class="training-calendar-grid">${weekday.map((w) => `<span class="calendar-weekday">${w}</span>`).join("")}${cells(m, false)}</div>
        <div class="calendar-day-details" aria-live="polite">${
          ui.day
            ? `<div class="calendar-detail-heading">Activité du ${formatDate(ui.day)}</div>${visits.includes(ui.day) ? "<p>Visite Basic-Fit</p>" : ""}${
                rows
                  .filter((h) => h.date === ui.day)
                  .map(historyRow)
                  .join("") || "<p>Aucune séance Fitness ce jour.</p>"
              }`
            : "Touchez une date pour consulter son activité."
        }</div>`;
      return `<section class="card training-calendar"><h2>Calendrier d’entraînement</h2>
        ${annual ? '<button type="button" class="calendar-back-to-month" data-do="' + set("cm", "") + '">‹ Retour au mois</button>' : ""}
        <div class="calendar-month-bar ${annual ? "calendar-year-bar" : ""}"><button data-do="${set("cs", -1)}" aria-label="Période précédente du calendrier">‹</button>
        ${annual ? `<h3>${y}</h3>` : `<button type="button" class="calendar-month-title" data-do="${set("cal", "year")}" aria-label="Afficher le calendrier annuel ${y}">${d.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" })}</button>`}
        <button data-do="${set("cs", 1)}" aria-label="Période suivante du calendrier">›</button></div>${grid}</section>`;
    }
    function annualComparison(first,second) {
      const rows=[...archiveRows(),...data().logs], visits=data().visits;
      const activity=[...new Set([...rows.map(h=>h.date),...visits])].sort();
      const years=annualYears(today(),activity);
      const current=years.at(-1), previous=years.at(-2);
      const a=years.includes(+first)?+first:(previous??current);
      const b=years.includes(+second)?+second:current;
      const selected=a===b?[a]:[a,b];
      const options=(chosen)=>years.map(y=>`<option value="${y}" ${y===chosen?"selected":""}>${y}</option>`).join("");
      const results=selected.map(year=>{
        const w=annualWeeklyResults(year,today(),activity);
        const inside=d=>d.startsWith(String(year)+"-")&&d<=today();
        const sessions=rows.filter(h=>inside(h.date));
        const minutes=sessions.map(duration).filter(n=>n!==null);
        return {...w,year,days:activity.filter(inside).length,sessions:sessions.length,
          minutes:minutes.length?formatMinutes(Fit.sum(minutes))+(minutes.length<sessions.length?"*":""):"—"};
      });
      const row=(name,values)=>`<tr><th scope="row">${esc(name)}</th>${values.map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`;
      return `<div class="modal annual-compare"><h3>Bilans annuels</h3>
        <p class="tiny muted">Objectif commun : 5 jours d’activité par semaine</p>
        <div class="annual-selectors">
          <label class="field">Première année<select id="annual-year-a">${options(a)}</select></label>
          ${years.length>1?`<label class="field">Deuxième année<select id="annual-year-b">${options(b)}</select></label>`:""}
        </div>
        ${years.length>1?'<button class="btn ghost block" data-do="annualRefresh">Afficher / comparer</button>':'<p class="tiny muted">Les années suivantes seront disponibles automatiquement.</p>'}
        <table class="annual-results-table"><thead><tr><th scope="col">Jours / semaine</th>${selected.map(y=>`<th scope="col">${y}</th>`).join("")}</tr></thead><tbody>
          ${Array.from({length:8},(_,i)=>row(i+"/5",results.map(r=>r.counts[i]))).join("")}
          ${row("Semaines terminées",results.map(r=>r.weeks))}
          ${row("Objectif atteint (≥ 5)",results.map(r=>r.reached))}
          ${row("Taux de réussite",results.map(r=>r.weeks?Math.round(100*r.reached/r.weeks)+" %":"—"))}
          ${row("Moyenne jours / semaine",results.map(r=>r.weeks?(r.totalDays/r.weeks).toFixed(1).replace(".",","):"—"))}
          ${row("Jours d’assiduité",results.map(r=>r.days))}
          ${row("Séances Fitness",results.map(r=>r.sessions))}
          ${row("Durée connue",results.map(r=>r.minutes))}
        </tbody></table>
        <p class="tiny muted">Répartition et moyennes : semaines terminées, attribuées à l’année de leur lundi. Les jours, séances et durées sont des totaux de l’année civile à date. Les visites Basic-Fit et les séances d’un même jour ne comptent qu’une fois pour l’assiduité. * Durées partiellement renseignées. Une année en cours n’est pas encore comparable sur ses totaux bruts à une année complète.</p>
        <div class="modal-actions"><button class="btn gold block" data-do="close">Fermer</button></div></div>`;
    }
    function history(recap) {
      const anchor = ui.ha || today(),
        rows = [...archiveRows(), ...data().logs],
        visits = data().visits;
      const years = [
        ...new Set(
          [...rows.map((h) => h.date), ...visits, today()].map(
            (d) => +d.slice(0, 4),
          ),
        ),
      ].sort((a, b) => a - b);
      const record = data().logs.find((r) => r.sessionId === ui.record);
      if (record)
        return (
          button(set("record", ""), "Retour à l’historique") +
          card(
            `<h2>${esc(record.freeName || label(record.code))}</h2><p>${formatDate(record.date)}</p>` +
              `<p>Durée d’entraînement · ${record.durations ? FitnessUsage.durationLabel(record.durations.effective) :
                duration(record) === null ? "—" : formatMinutes(duration(record))}</p>` +
              record.exercises.map((e, i) => {
                const state = exerciseStatus(e);
                const skipped = state === "Non réalisé";
                const status = state || (series(e) ? "Partiel" : "Non réalisé");
                return `<div class="history-row${skipped ? " history-skipped" : ""}">
                  <span class="gold">${String(i + 1).padStart(2, "0")}</span> <b>${esc(e.name)}</b>
                  <span class="history-exercise-status">${esc(status)}</span>
                  ${skipped || !series(e) ? "" :
                    `<p>${esc(series(e))}</p><small>${e.restSeconds} s${e.conditions ? " · " + esc(e.conditions) : ""}${e.equipmentName ? " · " + esc(e.equipmentName) : ""}${barTypeLabel(e)?" · "+esc(barTypeLabel(e)):""}</small>
                    ${referenceLabel(e) && state === "Objectif atteint" ? `<p>${esc(referenceLabel(e))}</p>` : ""}
                    ${nextObjective(e) ? `<p class="tiny muted">Prochain objectif · ${esc(nextObjective(e))}</p>` : ""}
`}
                  </div>`;
              }).join("") +
              (record.cardio ? recap(record) : ""),
          )
        );
      const buckets = ranges(ui.hp, anchor, years);
      const selected = rows.filter((h) =>
        buckets.some((r) => inRange(h.date, r)),
      );
      const selectedVisits = visits.filter((d) =>
        buckets.some((r) => inRange(d, r)),
      );
      const days = new Set([...selected.map((h) => h.date), ...selectedVisits]);
      const known = selected.map(duration).filter((n) => n !== null);
      const minutesByWeek = new Map();
      for (const row of selected)
        if (duration(row) !== null) {
          const week = Fit.monday(row.date);
          minutesByWeek.set(
            week,
            (minutesByWeek.get(week) || 0) + duration(row),
          );
        }
      const activity=[...new Set([...rows.map((h)=>h.date),...visits])].sort();
      const attendanceBuckets=ui.hp==="all" && activity.length
        ? [{start:activity[0],end:shift(today(),1)}] : buckets;
      const civilAttendance=attendancePercent(days,attendanceBuckets,today());
      const objective=weeklyObjective(days,attendanceBuckets,today());
      const completedGoals=objective.weeks.filter((w)=>w.elapsed===7&&w.achieved>=w.goal).length;
      const avg = mean(known);
      const totals = buckets.map((r) => {
        const sessions = selected.filter((h) => inRange(h.date, r));
        return {
          ...r,
          count: sessions.length,
          duration: Fit.sum(sessions.map((h) => duration(h) || 0)),
          visits: selectedVisits.filter((d) => inRange(d, r)).length,
        };
      });
      const year=+(ui.hp==="all"?today():anchor).slice(0,4);
      const {counts,goal,weeks}=annualWeeklyResults(year,today(),activity);
      const verdict=(n)=>n===goal?"Objectif atteint":n>goal?"Objectif dépassé !":"";
      const outcome=(n)=>[verdict(n),n===7?"Exceptionnel !":""].filter(Boolean).join(" · ");
      const weeklyResults=`<div class="tiny muted" style="margin:0 0 12px">Bilan annuel ${year} · Objectif : ${goal} jours par semaine · ${weeks} semaine${weeks===1?"":"s"} terminée${weeks===1?"":"s"}</div>
        <div class="weekly-results">${counts.map((n,i)=>`<div class="weekly-result ${i>goal?"over-goal":""}"><b>${i}/${goal}</b><span>${n} semaine${n>1?"s":""}</span>${outcome(i)?`<em>${outcome(i)}</em>`:""}</div>`).join("")}</div>`;
      return tabs(names,"hp","progress-home-tabs history-home-tabs")+
        periodNav("ha",ui.hp,anchor)+
        `<div class="history-grid">
          <div><b>${selected.length}</b><span>Séances Fitness</span></div>
          <div><b>${formatMinutes(Fit.sum(known))}</b><span>Durée d’entraînement</span></div>
          <div><b>${avg===null?"—":formatMinutes(avg)}</b><span>Durée moyenne / séance</span></div>
          <div data-weekly-objective><b>${objective.percent===null?"—":objective.percent+" %"}</b><span>Atteinte de l’objectif hebdomadaire</span></div>
          <div><b>${completedGoals}</b><span>Semaines avec objectif atteint</span></div>
          <div><b>${formatMinutes(Math.max(0,...minutesByWeek.values()))}</b><span>Meilleure semaine</span></div></div>`+
        `<p class="tiny muted">${selectedVisits.length} visites Basic-Fit · ${days.size} jours d’assiduité.${civilAttendance===null?"":" Jours civils actifs : "+civilAttendance+" %."}</p>`+
        calendar(rows, visits) +
        card(
          "<h2>Graphique d’activité</h2>" +
            tabs(
              { count: "Séances", duration: "Durée d’entraînement" },
              "hm",
              "filter-row",
            ) +
            historyVolumeBars(totals, ui.hm),
        ) +
        card(
          '<div class="section-title" style="margin:0 0 4px">Résultats hebdomadaires</div>'+weeklyResults+
          '<button class="btn ghost block annual-open" data-do="annualComparison">Bilans annuels · Comparer les années</button>'
        );
    }
    return {
      change,
      progress,
      history,
      periodPicker,
      annualComparison,
      groups,
      saveUI: () => ({ ...ui }),
      restoreUI: (state) => { Object.assign(ui,state); if (ui.hm !== "duration") ui.hm="count"; },
      resetRecord: () => {
        ui.record = "";
      },
    };
  }
  return {
    create,
    groupOf, prescribedGroupOf,
    ranges,
    comparableSeries,
    duration,
    progressionCurve,
    progressionChange,
    globalProgress,
    attendancePercent,
    weeklyObjective,
    annualWeeklyResults,
    annualYears,
    weeklyGoal,
    trendPresentation,
  };
})();
