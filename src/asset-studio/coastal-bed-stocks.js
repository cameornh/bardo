// Small, mostly sedentary animals share the existing 48 m food patches.
// Mass is in the marine ledger's nutrient equivalents. Rates are provisional
// ecological-hour rates, not estimates of wild abundance or turnover.
export const smallBed=[
 {id:'benthic-microalgae',pool:'bedDiatoms',name:'Benthic microalgae',scientific:'Microphytobenthos',form:'Diatom film on sand',span:.068,half:.068,bed:true,aggregate:true},
 {id:'sand-amphipod',pool:'sandAmphipods',name:'Burrowing sand amphipod',scientific:'Haustoriidae',form:'Filtering in wet sand',span:.009,half:.045,bed:true,animal:true},
 {id:'grass-cerith',pool:'grassCeriths',name:'Grass cerith',scientific:'Bittiolum varium',form:'Grazing blade algae',span:.0065,half:.036,bed:true,animal:true},
 {id:'dwarf-brittle-star',pool:'brittleStars',name:'Dwarf brittle star',scientific:'Amphipholis squamata',form:'Collecting organic particles',span:.028,half:.04,bed:true,animal:true},
 {id:'ribbon-worm',pool:'ribbonWorms',name:'Hunting ribbon worm',scientific:'Hoplonemertea',form:'Probing for small crustaceans',span:.033,half:.018,bed:true,animal:true}
];
export const bedPools=smallBed.map(s=>s.pool);

// Partition previously pooled biomass when opening an older live beach.
// The five new inedible reserve floors are booked separately.
export function splitBenthos(r,previous,budget){
 for(const [to,from,share] of [
  ['bedDiatoms','marineNutrients',.14],['sandAmphipods','plankton',.09],
  ['grassCeriths','epiphytes',.12],['brittleStars','sedimentFood',.085],['ribbonWorms','bedWorms',.046]
 ]){
  if(previous?.[to]!==undefined)continue;
  const split=share*Math.max(0,r[from]-.02);
  r[from]-=split;
  r[to]=.02+split;
  if(budget)budget.opening+=.02;
 }
}

// Called before the plankton step credits production. Pass only the
// remaining uncommitted food so simultaneous demands cannot double-spend.
export function feedBenthos(row,h,temp,light,air,lift,share,b,n,p,s,coat){
 const d=row[12]-.02,a=row[13]-.02,c=row[14]-.02,t=row[15]-.02,w=row[16]-.02;
 const active=h*temp*air;
 const eat=(stock,food,rate,half)=>Math.min(food,active*rate*stock*food/(half+food));
 const loss=x=>Math.min(x,h*x*(.004+.091*x+.021*(1-air)));
 const fix=Math.min(n,h*temp*.64*d*light/(.18+light)*n/(.4+n)/(1+3*d));
 const scour=Math.min(d,h*(.018+.075*lift+.045*d)*d);
 const filter=eat(a,p,.143,.25);
 const scrape=eat(c,coat,.094,.075);
 const collect=eat(t,s,.052,.35);
 const graze=eat(t,d-scour,.056,.16);
 const deadA=loss(a),deadC=loss(c),deadT=loss(t),deadW=loss(w);
 const hunt=eat(w,a-deadA,.079,.085);
 row[12]+=fix-scour-graze;
 row[13]+=.40*filter-deadA-hunt;
 row[14]+=.43*scrape-deadC;
 row[15]+=.34*(collect+graze)-deadT;
 row[16]+=.48*hunt-deadW;
 row[0]-=fix;
 row[1]-=filter;
 row[6]-=scrape;
 row[4]+=scour+deadA+deadC+deadT+deadW+.60*filter+.57*scrape-.34*collect+.66*graze+.52*hunt;
 b.diatomGrowth+=share*fix;
 b.amphipodFeeding+=share*filter;
 b.cerithGrazing+=share*scrape;
 b.starGathering+=share*(collect+graze);
 b.wormPredation+=share*hunt;
 return {use:.085*(filter+scrape+collect+graze+hunt),gain:.38*fix};
}
export const bedFluxes={diatomGrowth:0,amphipodFeeding:0,cerithGrazing:0,starGathering:0,wormPredation:0};
