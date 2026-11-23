/* The garden: flowers of light that the user plants in a world, which grow over real days and are there at the next
   visit. A plant is five things: the world's id, a place in it (as parts of the world's repeat, so it stands in every
   copy of the world as everything there does), a size, a whole number that decides what kind of flower it is, and
   when it was planted. They are kept in localStorage["mirrorfold-garden"], and one can be sent as a link, which
   gives whoever opens it the same flower in the same place, planted afresh.
   The scene shader draws the nearest few as flat pictures that face the camera (plant in js/shaders.js), behind
   whatever is in front of them, as sprites are.
   What is read from storage or a link is a stranger's text: it goes through gdClean or gdRead and nowhere else. */
import { cam } from "./camera.js";
import { requestWorld, scene } from "./choose.js";
import { morphValue } from "./clock.js";
import { $, toast } from "./dom.js";
import { filming } from "./film.js";
import { wakeHud } from "./input.js";
import { lapOn } from "./lap.js";
import { still } from "./still.js";
import { WORLDS } from "./worlds.js";
export const GD_MAX=24;        /* plants kept, in all the worlds together */
export const GD_SHOW=3;        /* drawn at once: the nearest in the world in use (the shader has room for this many) */
export const GD_SPROUT=40;     /* seconds in which a seed comes up to a quarter of its growth, so that planting shows at once */
export const GD_DAYS=5;        /* days to full growth */
export const GD_SEEDS=1048576; /* kinds of flower: a seed's number is under this */
export const GD_RMIN=0.002,GD_RMAX=0.1; /* a plant's size, as a part of the world's shortest repeat */
export const GD_T0=1577836800; /* no plant is older than the year 2020 */
export let garden=[];          /* the plants: {w, p:[x,y,z], r, s, t} */
export let gdU, gdS;           /* for the shader: each shown plant's place and size (0 for none); and its growth, petals, colour and turn */
let nowS=0;                    /* the time growth is reckoned to, in seconds; it stands still while the picture must not change */
let lastText="";

/* Where a world can be planted in: one with places that keep (not a zoom, a pack world, the Fabric whose cloth moves,
   the curved world, or a world whose copies the packing moves about). */
export function gdMay(w){return !!w&&!w.flat&&!w.pack&&!w.packs&&!w.sheet&&!w.curved;}
/* How grown a plant is, 0 to 1, at an age in seconds: up to a quarter in the first GD_SPROUT seconds, the rest evenly over GD_DAYS days. */
export function gdGrow(age){
  if(!(age>0))return 0;
  return Math.min(1,0.25*(1-Math.exp(-3*age/GD_SPROUT))+0.75*Math.min(1,age/(GD_DAYS*86400)));
}
/* One plant from anything at all, or null: every number in its range, and the world one of the ids given. now is the time in seconds. */
export function gdOne(o,ids,now){
  var p,i,q=[],r,s,t;
  if(!o||typeof o!=="object"||typeof o.w!=="string"||ids.indexOf(o.w)<0)return null;
  p=o.p;if(!Array.isArray(p)||p.length!==3)return null;
  for(i=0;i<3;i++){if(typeof p[i]!=="number"||!isFinite(p[i])||Math.abs(p[i])>0.5)return null;q.push(Math.round(p[i]*1e5)/1e5);}
  r=o.r;s=o.s;t=o.t;
  if(typeof r!=="number"||!(r>=GD_RMIN&&r<=GD_RMAX))return null;
  if(typeof s!=="number"||s!==Math.floor(s)||s<0||s>=GD_SEEDS)return null;
  if(typeof t!=="number"||!isFinite(t)||t<GD_T0||t>now+86400)return null;
  return {w:o.w,p:q,r:Math.round(r*1e5)/1e5,s:s,t:Math.floor(t)};
}
/* The plants from stored text: what is whole of it, GD_MAX at most. */
export function gdClean(raw,ids,now){
  var out=[],i,o;
  if(!Array.isArray(raw))return out;
  for(i=0;i<raw.length&&i<4*GD_MAX&&out.length<GD_MAX;i++){o=gdOne(raw[i],ids,now);if(o)out.push(o);}
  return out;
}
/* A plant as the text of a link, and back: the world's id, the seed's number in base 36, the place and the size as whole hundred-thousandths. A plant read from a link is planted at the time now. */
export function gdText(pl){
  return pl.w+"."+pl.s.toString(36)+"."+Math.round(pl.p[0]*1e5)+"."+Math.round(pl.p[1]*1e5)+"."+Math.round(pl.p[2]*1e5)+"."+Math.round(pl.r*1e5);
}
export function gdRead(text,ids,now){
  var m=/^([a-z]{1,24})\.([0-9a-z]{1,4})\.(-?[0-9]{1,5})\.(-?[0-9]{1,5})\.(-?[0-9]{1,5})\.([0-9]{1,5})$/.exec(typeof text==="string"?text:"");
  if(!m)return null;
  return gdOne({w:m[1],s:parseInt(m[2],36),p:[+m[3]/1e5,+m[4]/1e5,+m[5]/1e5],r:+m[6]/1e5,t:Math.floor(now)},ids,now);
}
/* How far a plant is from a place, both as parts of the repeat, by the nearest copy; per is the repeat. */
export function gdFar(pl,q,per){
  var s=0,i,d;
  for(i=0;i<3;i++){d=pl.p[i]-q[i];d-=Math.round(d);s+=d*per[i]*d*per[i];}
  return Math.sqrt(s);
}
/* Which plants of a list are in the world id, nearest first to the place q (parts of the repeat). */
export function gdNear(list,id,q,per){
  return list.filter(function(pl){return pl.w===id;}).sort(function(a,b){return gdFar(a,q,per)-gdFar(b,q,per);});
}
/* What a seed's number makes of a flower: how many petals (5 to 13), its colour (a part of the palette) and how it is turned. */
export function gdLook(s){return {n:5+s%9,hue:(Math.floor(s/9)%32)/32,turn:(Math.floor(s/288)%64)/64*6.2831853};}

function ids(){return WORLDS.filter(gdMay).map(function(w){return w.id;});}
function save(){try{localStorage.setItem("mirrorfold-garden",JSON.stringify(garden))}catch(_){}}
function here(per){return [cam.pos[0]/per[0],cam.pos[1]/per[1],cam.pos[2]/per[2]];}
function plantHere(){
  var w=scene.world,m=morphValue(),per,d,a,R,i,p=[],q;
  if(!gdMay(w)){toast("Nothing can be planted in this world: its places do not keep. Choose a world that is not a zoom, a pack world, the Fabric, Hyperbolic, or one of the eight that take a packing.");return;}
  if(garden.length>=GD_MAX){toast("The garden is full: "+GD_MAX+" plants. Pull one up first.");return;}
  per=w.period(m);d=w.volume?0.4:Math.abs(w.de(cam.pos[0],cam.pos[1],cam.pos[2],m));
  if(d<0.02){toast("Too near a wall to plant. Fly into the open first.");return;}
  a=0.8*d;R=Math.max(0.03,Math.min(0.25,0.3*d));
  for(i=0;i<3;i++){q=(cam.pos[i]+cam.F[i]*a)/per[i];p.push(q-Math.round(q));}
  q=gdOne({w:w.id,p:p,r:Math.max(GD_RMIN,Math.min(GD_RMAX,R/Math.min(per[0],per[1],per[2]))),s:Math.floor(Math.random()*GD_SEEDS),t:Math.floor(Date.now()/1000)},ids(),Date.now()/1000);
  if(!q)return;
  garden.push(q);save();
  toast("A seed is planted just ahead. It comes up within a minute and grows for "+GD_DAYS+" days. It will be here when you come back.");
}
function nearest(){
  var w=scene.world,per;
  if(!w||!gdMay(w))return null;
  per=w.period(morphValue());
  return gdNear(garden,w.id,here(per),per)[0]||null;
}
function uproot(){
  var pl=nearest();
  if(!pl){toast("There is no plant in this world.");return;}
  garden.splice(garden.indexOf(pl),1);save();
  toast("The nearest plant is pulled up.");
}
function sendSeed(){
  var pl=nearest(),url,fail;
  if(!pl){toast("There is no plant in this world to take a seed from.");return;}
  url=location.href.split("#")[0]+"#seed="+gdText(pl);
  fail=function(){lastText=gdText(pl);try{location.hash="seed="+gdText(pl)}catch(_){}toast("The seed is in this page's address. Copy it from the address bar.");};
  try{navigator.clipboard.writeText(url).then(function(){toast("Link to the nearest plant's seed copied. Whoever opens it gets the same flower in the same place, planted afresh.");},fail);}catch(_){fail();}
}
/* A seed in the page's address: plant it, and go to its world. */
function fromAddress(){
  var h=(location.hash||"").replace("#",""),t,pl,i,name="";
  if(h.indexOf("seed=")!==0)return;
  t=h.slice(5);
  if(t===lastText)return;
  lastText=t;
  pl=gdRead(t,ids(),Date.now()/1000);
  if(!pl){toast("That link is not a seed this page can read.");return;}
  for(i=0;i<WORLDS.length;i++)if(WORLDS[i].id===pl.w){name=WORLDS[i].name;break;}
  if(garden.some(function(o){return o.w===pl.w&&o.s===pl.s&&gdFar(o,pl.p,[1,1,1])<1e-4;})){toast("That seed is already growing in "+name+".");}
  else if(garden.length>=GD_MAX){toast("The garden is full: "+GD_MAX+" plants. Pull one up, then open the link again.");lastText="";return;}
  else{garden.push(pl);save();toast("A seed is planted in "+name+". Look for its light.");}
  requestWorld(i,true);
}
/* A step of the frame: say which plants the shader is to draw, where, and how grown. Growth is reckoned to the real
   time, which stands still while the picture is held, a loop is flown or a film is made, since the picture must not
   change by itself then. */
export function stepGarden(fr){
  var w=fr.w,per=fr.per,k,i,q,pl,L,list,sc;
  for(k=0;k<4*GD_SHOW;k++)gdU[k]=gdS[k]=0;
  if(!garden.length||!w||!per||!gdMay(w))return;
  if(!nowS||!(still||lapOn()||filming()))nowS=Date.now()/1000;
  list=gdNear(garden,w.id,here(per),per);sc=Math.min(per[0],per[1],per[2]);
  for(k=0;k<list.length&&k<GD_SHOW;k++){
    pl=list[k];L=gdLook(pl.s);
    for(i=0;i<3;i++){q=pl.p[i]*per[i]-cam.pos[i];q-=per[i]*Math.floor(q/per[i]+.5);gdU[4*k+i]=cam.pos[i]+q;} /* drawn at its nearest copy */
    gdU[4*k+3]=pl.r*sc*(1+0.1*(still?0:fr.bt)); /* it swells a little on the beat, but not while the picture is held */
    gdS[4*k]=gdGrow(nowS-pl.t);gdS[4*k+1]=L.n;gdS[4*k+2]=L.hue;gdS[4*k+3]=L.turn;
  }
}

/* What this file does when the app starts. main.js calls each file's init in turn. */
export function init(){
gdU=new Float32Array(4*GD_SHOW);gdS=new Float32Array(4*GD_SHOW);
try{garden=gdClean(JSON.parse(localStorage.getItem("mirrorfold-garden")||"[]"),ids(),Date.now()/1000);}catch(_){garden=[];}
$("bPlant").addEventListener("click",function(){plantHere();wakeHud();});
$("bUproot").addEventListener("click",function(){uproot();wakeHud();});
$("bSeed").addEventListener("click",function(){sendSeed();wakeHud();});
fromAddress();
window.addEventListener("hashchange",fromAddress);
}

/* for the test tools and the browser console: every name in this file; the ones that can change have a getter and a setter */
export const __dbg={GD_MAX, GD_SHOW, GD_SPROUT, GD_DAYS, GD_SEEDS, GD_RMIN, GD_RMAX, GD_T0, gdMay, gdGrow, gdOne, gdClean, gdText, gdRead, gdFar, gdNear, gdLook, plantHere, uproot, sendSeed, gdFromAddress:fromAddress, stepGarden,
  get garden(){return garden},set garden(v){garden=v}, get gdU(){return gdU},set gdU(v){gdU=v}, get gdS(){return gdS},set gdS(v){gdS=v}, get gdNow(){return nowS},set gdNow(v){nowS=v}};
