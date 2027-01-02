"use strict";
// Interactive schematic, not an anatomical diagnosis or a measured activation map.
const FitnessMuscleView=(()=>{
  const M=FitnessMuscles;
  const geometry={
    front:[
      ["frontDelt","M48 51 Q36 49 29 60 L27 82 43 84 54 68Z"],
      ["sideDelt","M29 60 Q18 66 16 83 L27 88 37 74Z"],
      ["chestUpper","M49 51 L65 53 73 66 52 71 42 65Z"],
      ["chest","M43 69 L73 68 73 91 Q53 98 43 83Z"],
      ["biceps","M28 86 L41 88 36 113 23 114Z"],
      ["brachialis","M23 116 L36 116 29 142 17 141Z"],
      ["obliques","M44 94 L60 94 58 128 46 145 38 123Z"],
      ["abs","M61 94 L73 94 73 143 59 133Z"],
      ["hipFlexors","M46 146 L60 135 73 146 61 162Z"],
      ["quads","M47 164 L72 162 71 208 62 237 47 229 41 194Z"],
      ["adductors","M61 163 L73 155 73 207 64 231 62 199Z"],
      ["gastro","M48 243 L64 240 65 270 58 290 47 282Z"],
      ["soleus","M48 285 L59 289 58 302 48 303Z"]
    ],
    back:[
      ["upperTrap","M58 44 L73 49 73 77 44 61Z"],
      ["rearDelt","M29 60 L44 58 55 74 42 85 26 81Z"],
      ["sideDelt","M28 61 Q18 66 16 82 L27 88 35 74Z"],
      ["cuff","M46 65 L58 69 60 81 48 83Z"],
      ["midBack","M58 77 L73 77 73 101 56 96Z"],
      ["lowTrap","M56 100 L73 102 73 128 65 119Z"],
      ["lats","M43 84 L54 89 65 126 55 140 43 121 37 100Z"],
      ["erectors","M66 128 L73 129 73 145 63 143Z"],
      ["triceps","M26 86 L42 88 36 115 22 114Z"],
      ["brachialis","M22 117 L35 116 28 142 17 141Z"],
      ["abductors","M44 145 L62 146 60 164 42 167Z"],
      ["glutes","M61 147 L73 147 73 177 Q53 181 43 167 L61 164Z"],
      ["hamstrings","M43 178 L70 179 69 209 61 237 46 230 41 200Z"],
      ["gastro","M48 241 L64 240 66 265 58 286 46 274Z"],
      ["soleus","M47 278 L59 287 58 303 48 303Z"]
    ]
  };
  const labels={equivalent:"Équiv. réalisées",plannedEquivalent:"Équiv. prévues",direct:"Directes réalisées",indirect:"Indirectes réalisées",plannedDirect:"Directes prévues",plannedIndirect:"Indirectes prévues"};
  const number=n=>String(n).replace(".",",");
  function diagram(side,counts,key,selected,esc,anatomy=false){
    const paths=geometry[side],max=Math.max(1,...Object.values(counts).map(x=>x[key]));
    const pieces=paths.map(([id,d])=>{
      const n=counts[id][key],alpha=n?0.25+0.75*n/max:0;
      const fill=anatomy?(n===2?"#f1cb75":n===1?"#96743b":"#252525"):(n?"rgba(230,185,99,"+alpha.toFixed(3)+")":"#252525");
      const title=anatomy?M.zones[id][0]+" · "+(n===2?"Principal":n===1?"Secondaire":"Non attribué"):M.zones[id][0]+" · "+number(n)+(key.toLowerCase().includes("equivalent")?" équiv. séries":" séries");
      return (anatomy?'<g data-muscle-anatomy="'+id+'" data-role="'+(n===2?"direct":n===1?"indirect":"none")+'">':'<g class="muscle-region" role="button" tabindex="0" aria-label="'+esc(title)+'" aria-pressed="'+(selected===id)+'" data-do="muscleZone:'+id+'">')+'<title>'+esc(title)+'</title>'+
        '<path d="'+d+'" fill="'+fill+'" stroke="'+(selected===id?"#fff0c1":"#141414")+'" stroke-width="'+(selected===id?2:1.2)+'"/>'+
        '<path d="'+d+'" transform="translate(146 0) scale(-1 1)" fill="'+fill+'" stroke="'+(selected===id?"#fff0c1":"#141414")+'" stroke-width="'+(selected===id?2:1.2)+'"/></g>';
    }).join("");
    return '<div class="muscle-figure"><span>'+ (side==="front"?"Face":"Dos")+'</span><svg viewBox="0 0 146 325" role="'+(anatomy?"img":"group")+'" aria-label="Vue '+(side==="front"?"antérieure":"postérieure")+'">'+
      '<g fill="#292929" stroke="#605039" stroke-width="1"><ellipse cx="73" cy="23" rx="18" ry="21"/>'+
      '<path d="M63 40 L61 49 43 52 Q24 54 18 73 L9 126 5 147 13 158 24 153 38 117 45 102 39 134 40 158 37 184 40 218 45 239 43 269 46 300 38 314 40 319 64 319 64 301 71 240 73 195 75 240 82 301 82 319 106 319 108 314 100 300 103 269 101 239 106 218 109 184 106 158 107 134 101 102 108 117 122 153 133 158 141 147 137 126 128 73 Q122 54 103 52 L85 49 83 40Z"/></g>'+
      pieces+'</svg></div>';
  }
  function movement(map,esc){
    const counts=Object.fromEntries(Object.keys(M.zones).map(id=>[id,{role:map.direct.includes(id)?2:map.indirect.includes(id)?1:0}]));
    return '<div class="muscle-figures movement-anatomy-figures">'+diagram("front",counts,"role",null,esc,true)+diagram("back",counts,"role",null,esc,true)+'</div>';
  }
  function render(model,view,range,esc,btn,hasPlan){
    const {zones}=model;
    const metric=(n,l)=>'<div class="metric"><b>'+n+'</b><span>'+esc(l)+'</span></div>';
    const periodLabels={week:"Semaine",month:"Mois",cycle:"Cycle",year:"Année"};
    const active=(action,key,items)=>'<div class="muscle-controls">'+Object.entries(items).map(([id,name])=>
      '<button class="btn '+(id===key?"gold":"ghost")+'" aria-pressed="'+(id===key)+'" data-do="'+action+':'+id+'">'+esc(name)+'</button>').join("")+'</div>';
    const z=zones[view.zone],name=M.zones[view.zone]?.[0];
    const movements=z?Object.values(z.exercises).sort((a,b)=>(b.direct+b.indirect+b.plannedDirect+b.plannedIndirect)-(a.direct+a.indirect+a.plannedDirect+a.plannedIndirect)):[];
    const ratio=(actual,planned)=>number(actual)+" / "+(hasPlan?number(planned):"—");
    const countCard=(label,actual,planned)=>'<div class="muscle-count"><span>'+label+'</span><b>'+ratio(actual,planned)+'</b>'+
      (hasPlan&&planned>0?'<div class="muscle-count-track" aria-hidden="true"><i style="width:'+Math.min(100,100*actual/planned)+'%"></i></div>':"")+'</div>';
    const roleList=(label,actual,planned)=>{
      const items=movements.filter(e=>e[actual]>0||e[planned]>0);
      return items.length?'<h4>'+label+'</h4>'+items.map(e=>'<button class="muscle-exercise" data-do="muscleMovement:'+esc(e.id)+'"><span>'+esc(e.name)+'</span><b>'+ratio(e[actual],e[planned])+'</b></button>').join(""):"";
    };
    const summary=z?'<section class="card muscle-detail" data-muscle-detail="'+esc(view.zone)+'"><h3>'+esc(name)+'</h3>'+
      '<div class="muscle-counts">'+countCard("Travail direct",z.direct,z.plannedDirect)+countCard("Travail indirect",z.indirect,z.plannedIndirect)+'</div><div class="muscle-equivalent">'+countCard("Équivalents de séries",z.equivalent,z.plannedEquivalent)+'</div>'+
      '<p class="tiny muted muscle-frequency">Fréquence : '+ratio(z.dates.size,z.plannedDates.size)+' jours · Séries réalisées / prévues</p>'+
      roleList("Travail direct","direct","plannedDirect")+roleList("Travail indirect","indirect","plannedIndirect")+
      (!movements.length?'<p class="tiny muted">Aucune série sur cette période.</p>':"")+'</section>':"";
    const groups=[...new Set(Object.values(M.zones).map(x=>x[1]))];
    const list=groups.map(group=>'<details class="muscle-group" '+(M.zones[view.zone]?.[1]===group?"open":"")+'><summary>'+esc(group)+'</summary>'+Object.entries(M.zones).filter(([,v])=>v[1]===group).map(([id,v])=>{
      const n=zones[id];
      return '<button class="muscle-list-row" aria-pressed="'+(view.zone===id)+'" data-do="muscleZone:'+id+'"><span>'+esc(v[0])+'</span><b>'+number(n[view.key])+'</b></button>';
    }).join("")+'</details>').join("");
    const fmt=d=>d.split("-").reverse().join("/");
    const period=range?fmt(range.start)+" – "+fmt(M.shift(range.end,-1)):"Cycle non activé";
    return '<div class="modal muscle-modal"><h3 tabindex="-1" autofocus>Cartographie musculaire</h3>'+
      '<p class="tiny muted">Séries de musculation · données du cycle 2027</p>'+active("musclePeriod",view.period,periodLabels)+
      '<div class="muscle-period-nav"><button class="btn ghost" data-do="muscleMove:-1" aria-label="Période précédente" '+(view.period==="cycle"?"disabled":"")+'>‹</button><b>'+esc(period)+'</b><button class="btn ghost" data-do="muscleMove:1" aria-label="Période suivante" '+(view.period==="cycle"?"disabled":"")+'>›</button></div>'+
      '<div class="metrics movement-metrics">'+metric(model.actual,"Séries réalisées")+metric(hasPlan?model.planned:"—","Séries prévues")+'</div>'+
      (!hasPlan?'<p class="tiny muted">Aucun cycle actif : pas de prévision calculée.</p>':"")+
      '<p class="tiny muted">Prévu sur toute la période sélectionnée. Les séances libres et supplémentaires figurent dans le réalisé. Circuits et cardio non comptés.</p>'+
      active("muscleMetric",view.key,labels)+
      '<div class="muscle-figures">'+diagram("front",zones,view.key,view.zone,esc)+diagram("back",zones,view.key,view.zone,esc)+'</div>'+
      '<p class="tiny muted">Or plus intense = davantage de séries ou d’équivalents selon la vue. Équivalents : 1 par série directe + 0,5 par série indirecte. Estimation indicative, pas une mesure de recrutement.</p>'+
      (summary||'<p class="tiny muscle-selection-hint">Sélectionnez un muscle sur le schéma ou dans la liste pour afficher son détail.</p>')+'<section class="card muscle-all-zones"><h4>Toutes les zones</h4>'+list+'</section>'+
      '<p class="tiny muted">Une série peut solliciter plusieurs zones ; les totaux musculaires ne s’additionnent pas. Une série unilatérale compte une fois selon la prescription.</p>'+
      ((model.unmappedActual||model.unmappedPlanned)?'<p class="tiny muted">'+model.unmappedActual+' série(s) réalisée(s) et '+model.unmappedPlanned+' prévue(s) sans attribution anatomique. Renseignez les muscles dans la fiche du mouvement.</p>':"")+
      '<div class="modal-actions">'+btn("close","Fermer")+'</div></div>';
  }
  return {render,labels,movement};
})();
