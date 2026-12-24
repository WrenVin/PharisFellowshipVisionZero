// Shared state for the active edition, selections, layers and derived display values.
// sequential ramp: pale/recessive for low counts, deep red for the dangerous tail
// warm sequential ramp (low -> high). The low end is a clear orange, not a pale
// cream, so a 1-crash block is still easy to spot against the light basemap.
const REDS=['#eea25f','#eb7341','#d7412c','#90172b'];
const ZERO='#bbcbd1', HINCOLOR='#634484';
let mode='all', sev='ksi', year=null, month=null, district=null, sn=null, owner='all', view='streets', vz=null, geo=null, hinLayer=null, hinCasing=null, hinCore=null, traffic=null, blinkLayer=null, blinkTimer=null, selStreet=null, selSeg=null, selIds=new Set();
// temporal range filters (year/hour/day-of-week). yrLo..yrHi default to the full span (set once data loads);
// hour 0..23, day-of-week 0..6 (Mon=0 .. Sun=6). year is DERIVED from the year range below.
let yrLo=null, yrHi=null, hrLo=0, hrHi=23, dowLo=0, dowHi=6;
let ymLo=null, ymHi=null;   // exact month bounds used instead of calendar years
// Temporal facets (Option A): each is a Set of selected buckets, empty = all. These are the
// source of truth for filtering; the legacy year/month/yrLo/yrHi/hr/dow vars above are DERIVED
// from them by syncDerived() so the existing labels, KPIs, and report keep working unchanged.
let selY=new Set(), selM=new Set(), selD=new Set(), selH=new Set();   // years, months 1-12, days 0(Mon)-6(Sun), hours 0-23
let lightSel=0, ageSel=0, sexSel=0, facSel=0;   // lighting code (9 = any dark), age group 1-5, sex 1 male / 2 female, factor bit; 0 = all
const DARK=[2,4,5];   // lighting codes that are dark (street lights, none, not recorded)
const BLINK_MAX=800;    // manual "Blink" button works up to this many (not the huge citywide view)
let _shownCount=0;      // total crashes/KSI in the current view (sum of activeCounts), for the Blink button
let pts=[], activeCounts={}, _breaks=[], seg2dist={}, seg2tx={}, seg2sn={}, distLayer=null, distFeats=[], snLayer=null, snFeats=[];
let seg2corr={}, corrTotal=Object.create(null), perMile=false, streetPaint=Object.create(null), corridorBands=[];   // corridor view: seg -> (street name) key, key -> total count
let _segCap=2, _segMax=0;   // color-ramp cap (p97) + true max, for the legend
const fmt=n=>Number(n).toLocaleString();
// --- transition polish helpers -----------------------------------------------
const _reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
// re-fire a CSS animation on a persistent element (its content changed but the node didn't)
function reveal(el){ if(!el || _reduceMotion) return; el.style.animation='none'; void el.offsetWidth; el.style.animation=''; }
