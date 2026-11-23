/* Journey: templates and sets, their storage, the clocks that say when to change something, and the autopilot. */
import { danceFit, danceStyle, setDanceStyle } from "./dance.js";
import { MV_STYLES } from "./moves.js";
import { cam, camSquare, norm } from "./camera.js";
import { requestWorld, scene, selJT, setLook, setMirrors, setMotion, setOverlay, setInside, setMix, setPacking, setPulse } from "./choose.js";
import { PACKINGS, packing, pkDeep, pkMix, pkWave } from "./packing.js";
import { clock, morphValue } from "./clock.js";
import { setSurface } from "./controls.js";
import { $, calm, toast } from "./dom.js";
import { deAt } from "./flight.js";
import { FB_ALT, FB_GAP, fbH } from "./fabric.js";
import { press, wakeHud } from "./input.js";
import { landH, landKind, landMode, lhead, lpos, setLand, setLandKind } from "./land.js";
import { LK } from "./landscapes.js";
import { liveAudio, soundChanged } from "./listen.js";
import { heard } from "./song.js";
import { form } from "./songform.js";
import { tgGuest } from "./together.js";
import { lapOn } from "./lap.js";
import { doorOpen, doorOwed, doorsOn } from "./doors.js";
import { packD } from "./pack-worlds.js";
import { PALETTES, palOpen, setPalette } from "./palettes.js";
import { LOOKS, MOTIONS, OVERLAYS, SURFACES, mirrors, sel } from "./state.js";
import { setStill } from "./still.js";
import { pickWeighted, saveTaste, taste, tasteClear, tasteCount, tasteNudge, tasteOf } from "./taste.js";
import { keepAwake, stereo } from "./vr.js";
import { tr, warpThen as warpLater } from "./warp.js";
import { WORLDS, inOut, inShell } from "./worlds.js";
export let jt; /* the template in use */
export let journey=false;   /* Journey is on */
let jWas="";                 /* the world in use at Journey's last step */
let jFrom="";                /* the world left most recently: Journey does not go straight back to it */
export let jLast="";         /* the category Journey changed most recently, for Less like this */
export let jMove="travel";  /* "travel" flies and steers for you; "drift" leaves the flying to you and only changes the scenery */
export function jtReset(){jt=BUILTIN_T[0];}
let HOLD_T;                  /* a template that changes nothing */
export const jMade={};       /* for each kind, the last name Journey itself chose, so that the composing screen can tell a change made by hand from one made by chance (js/studio.js) */
let jOver;                   /* a score's say in which template is in use (js/scoreplay.js): a template, null for none (nothing changes by chance), and undefined while no score has a say */
/* A score takes over the choice of template, or with undefined gives it back to the list. */
export function jOverNow(){return jOver;}
export function jUse(t){
  jOver=t;
  if(t===undefined){if(journey)selectJourney(store.sel);return;}
  jset=null;applyTemplate(t||HOLD_T);
}
export let CATS, BUILTIN_T, BUILTIN_S, jset;

export const MODE_LABEL={off:"off",keep:"as set",random:"random"};
export function catOf(k){for(var i=0;i<CATS.length;i++)if(CATS[i].k===k)return CATS[i];return null;}
export function normT(src,builtin){ /* fill in anything missing so every template is complete */
  var t={name:String(src.name||"Untitled").slice(0,28),builtin:!!builtin};
  CATS.forEach(function(c){
    var o=src[c.k]||{},mode=c.modes.indexOf(o.mode)>=0?o.mode:(c.k==="world"||c.k==="palette"?"random":"keep");
    var keys=c.opts.map(function(x){return x[0]});
    t[c.k]={mode:mode,every:Math.max(4,Math.min(600,+o.every||c.every)),
            set:Array.isArray(o.set)?o.set.map(String).filter(function(x){return keys.indexOf(x)>=0}):null};
  });
  t.world.trigger=(src.world&&src.world.trigger==="sound")?"sound":"timer";
  var nn=src.mirrors&&String(src.mirrors.none);t.mirrors.none=(nn==="50"||nn==="75")?nn:"even";
  return t;
}
export function normS(src,builtin){
  var items=(Array.isArray(src.items)?src.items:[]).map(function(it){return {tpl:String(it.tpl||""),min:Math.max(0.25,Math.min(120,+it.min||2))}});
  return {name:String(src.name||"Untitled set").slice(0,28),builtin:!!builtin,order:src.order==="random"?"random":"cycle",items:items};
}
export const store={tpls:[],sets:[],sel:"t:Classic"};
export function adopt(raw){ /* take templates and sets from saved or pasted data, skipping names the built-ins use */
  var bt=BUILTIN_T.map(function(t){return t.name}),bs=BUILTIN_S.map(function(x){return x.name}),seen={};
  var rt=Array.isArray(raw.templates)?raw.templates:raw.tpls; /* packs say "templates"; older backups say "tpls" */
  var tp=(Array.isArray(rt)?rt:[]).map(function(t){return normT(t,false)}).filter(function(t){if(bt.indexOf(t.name)>=0||seen["t"+t.name])return false;seen["t"+t.name]=1;return true});
  var st=(Array.isArray(raw.sets)?raw.sets:[]).map(function(x){return normS(x,false)}).filter(function(x){if(bs.indexOf(x.name)>=0||seen["s"+x.name])return false;seen["s"+x.name]=1;return true});
  return {tpls:tp,sets:st};
}
export function saveStore(){try{localStorage.setItem("mirrorfold-journeys",JSON.stringify(store))}catch(_){}}
export function allT(){return BUILTIN_T.concat(store.tpls)}
export function allS(){return BUILTIN_S.concat(store.sets)}
export function findT(n){var a=allT();for(var i=0;i<a.length;i++)if(a[i].name===n)return a[i];return null;}
export function findS(n){var a=allS();for(var i=0;i<a.length;i++)if(a[i].name===n)return a[i];return null;}

export function jCur(k){return k==="world"?scene.world.id:k==="palette"?PALETTES[sel.pi].name:k==="mirrors"?String(mirrors[sel.mi]):k==="motion"?MOTIONS[sel.moi].name:k==="filter"?LOOKS[sel.lki].name:k==="surface"?SURFACES[sel.si].name:k==="packing"?PACKINGS[packing].name:k==="pulse"?(pkWave?"wave":"together"):k==="shapes"?(pkMix?"mixed":"one kind"):k==="inside"?(inOut?"on":"off"):k==="dance"?danceStyle:k==="land"?(landMode?LK[landKind].id+(landMode===2?" over":" alone"):"none"):OVERLAYS[sel.ovi].name;}
export function jNone(k){return k==="mirrors"?"0":k==="surface"?"plain":"none";}
function jIndex(k,key){var o=catOf(k).opts;for(var i=0;i<o.length;i++)if(o[i][0]===key)return i;return -1;}
export function jApply(k,key,now){ /* false means it could not start yet (a transition is running) and should be retried. With now, a change that would go behind a transition is made at once (a recorded flight setting up its start). */
  var i=jIndex(k,key),warpThen=now?function(fn){fn();return true;}:warpLater;
  if(i<0||key===jCur(k))return true;
  if(k==="world"){if(tr.warpDir!==0)return false;requestWorld(i);return true;}
  if(k==="mirrors")return warpThen(function(){setMirrors(i)});
  if(k==="surface")return warpThen(function(){setSurface(i)}); /* behind a transition, as mirrors are: the whole picture changes at once */
  if(k==="packing")return warpThen(function(){setPacking(i)}); /* every shape moves, so it is done out of sight, and the camera is put in open space */
  if(k==="pulse")return warpThen(function(){setPulse(i===1)}); /* the shapes change at once, so these two are done out of sight too */
  if(k==="shapes")return warpThen(function(){setMix(i===1)});
  if(k==="dance"){setDanceStyle(key);return true;} /* the kind of dancing the figures keep to (js/dance.js): they take it up at their next move */
  if(k==="inside")return warpThen(function(){setInside(i===1)}); /* open and solid swap at once, so this is done out of sight too */
  if(k==="land")return warpThen(function(){
    var sp=key.split(" "),kk;for(kk=0;kk<LK.length;kk++)if(LK[kk].id===sp[0])setLandKind(kk);
    setLand(key==="none"?0:sp[1]==="over"?2:1);
  });
  if(k==="palette")setPalette(i);else if(k==="motion")setMotion(i);else if(k==="filter")setLook(i);else setOverlay(i);
  return true;
}
export function jPool(k,cfg){
  var out=[],flat=[];
  catOf(k).opts.forEach(function(o,i){
    if(cfg.set&&cfg.set.indexOf(o[0])<0)return;
    if(k==="palette"&&!palOpen(i))return;
    /* VR viewer: a cloud world has no surfaces for two eyes to place, so it looks flat. Journey passes over them, unless they are all the template allows. */
    if(k==="world"&&stereo&&WORLDS[i]&&WORLDS[i].volume){flat.push(o[0]);return;}
    /* a world that is heavy work for the chip (Cortex) is chosen only by a template that names it: never by one that takes every world */
    if(k==="world"&&!cfg.set&&WORLDS[i]&&WORLDS[i].heavy)return;
    out.push(o[0]);
  });
  return out.length?out:flat;
}
/* What Journey chooses less often than the rest, by its own taste: the chance is multiplied by this. The chorus line
   is one figure four times over, and the other two overlays of dancers have more to watch. */
export const J_SELDOM={overlay:{"Chorus line":0.15}};
export function jPick(k,cfg,cur,pool,not){
  if(!pool.length)return cur;
  if(k==="mirrors"&&cfg.none!=="even"&&pool.indexOf("0")>=0){ /* weighted toward no mirrors */
    var rest=pool.filter(function(x){return x!=="0"});
    if(!rest.length||Math.random()<(cfg.none==="50"?0.5:0.75))return "0";
    return pickWeighted(rest,liked,Math.random());
  }
  var others=pool.filter(function(x){return x!==cur}),fresh;
  if(!others.length)return pool[0];
  if(not){fresh=others.filter(function(x){return x!==not});if(fresh.length)others=fresh;} /* not is passed over if there is anything else: the world just left */
  return pickWeighted(others,liked,Math.random()); /* an even chance each, unless More like this or Less like this has said otherwise, or the option is one Journey reaches for less (J_SELDOM) */
  function liked(x){return tasteOf(taste,k,x)*(J_SELDOM[k]&&J_SELDOM[k][x]||1)*(k==="dance"?danceFit(x):1)} /* and a kind of dancing by how well it suits the music now (js/dance.js) */
}
/* More like this: everything Journey is choosing that is showing now becomes more likely to be chosen again. */
export function jMore(){
  var n=0;
  CATS.forEach(function(c){if(jt[c.k].mode==="random"){tasteNudge(taste,c.k,jCur(c.k),1.4);n++;}});
  saveTaste();
  toast(n?"Journey will choose what is showing now more often.":"This journey chooses nothing, so there is nothing to like.");
}
/* Less like this: the last thing Journey changed becomes less likely, and is changed again now. */
export function jLess(){
  var k=jLast&&jt[jLast].mode==="random"?jLast:"",i,c;
  for(i=0;i<CATS.length&&!k;i++)if(jt[CATS[i].k].mode==="random")k=CATS[i].k;
  if(!k){toast("This journey chooses nothing, so there is nothing to change.");return;}
  var cur=jCur(k),o=catOf(k).opts,name=cur;
  for(i=0;i<o.length;i++)if(o[i][0]===cur)name=o[i][1];
  tasteNudge(taste,k,cur,0.6);saveTaste();
  c=jt[k];
  if(jApply(k,jPick(k,c,cur,jPool(k,c))))jReset(k);else J[k].t=J[k].next+1; /* a transition is running: change as soon as it ends */
  toast("Less of "+JNAME[k]+" "+name+".");
}
export const JNAME={world:"the world",palette:"the palette",mirrors:"mirrors",motion:"the motion",filter:"the filter",overlay:"the overlay",surface:"the surface",land:"the land",packing:"the packing",pulse:"the pulse",shapes:"the shapes",inside:"inside out",dance:"the dance style"};
export function applyTemplate(t,announce){
  jt=t;
  CATS.forEach(function(c){
    var cfg=t[c.k];J[c.k].base=cfg.every;jReset(c.k);
    if(!journey||cfg.mode!=="random")return;
    var pool=jPool(c.k,cfg);
    if(pool.length&&pool.indexOf(jCur(c.k))<0)J[c.k].t=J[c.k].next+1; /* what is showing is not in this template's options: change at once */
  });
  if(announce)toast("Journey: "+t.name);
}
export function advanceSet(){
  var items=jset.s.items.filter(function(it){return findT(it.tpl)});
  if(!items.length){jset=null;applyTemplate(BUILTIN_T[0]);return;}
  var n=items.length,i=jset.idx;
  if(jset.s.order==="random"&&n>1){var r;do{r=Math.floor(Math.random()*n)}while(r===i);i=r;}else i=(i+1)%n;
  jset.idx=i;jset.t=0;jset.len=items[i].min*60;
  applyTemplate(findT(items[i].tpl),true);
}
/* Why Journey is changing nothing just now, in words for the user, or "" if nothing is holding it. Journey can be on
   and still make no change: a score that is playing chooses in its place, a guest's changes come from the host, and
   a loop being flown must stay as it is. Said when Journey is turned on or a template chosen, so that it is not
   taken for broken. */
export function jHeld(){
  if(jOver!==undefined)return "A score is playing, and it makes Journey's changes. Your choice is kept for when it ends. To stop the score, open Compose.";
  if(tgGuest())return "You are flying as a guest: the host's Journey makes the changes.";
  if(lapOn())return "Journey waits while a loop is flown.";
  return "";
}
export function selectJourney(sel){
  var kind=sel.charAt(0),name=sel.slice(2),S=kind==="s"?findS(name):null,T=kind==="t"?findT(name):null;
  if(S){store.sel=sel;jset={s:S,idx:-1,t:0,len:0};advanceSet();}
  else{if(!T){T=BUILTIN_T[0];sel="t:"+T.name;}store.sel=sel;jset=null;applyTemplate(T);}
  if(jOver!==undefined){jset=null;applyTemplate(jOver||HOLD_T);} /* a score is in use: the choice is kept for afterwards, and the score's template stays */
  fillJT();saveStore();
}
export function fillJT(){
  selJT.textContent="";
  var g1=document.createElement("optgroup");g1.label="Templates";
  allT().forEach(function(t){var o=document.createElement("option");o.value="t:"+t.name;o.textContent="Journey: "+t.name;g1.appendChild(o)});
  var g2=document.createElement("optgroup");g2.label="Sets";
  allS().forEach(function(x){var o=document.createElement("option");o.value="s:"+x.name;o.textContent="Set: "+x.name;g2.appendChild(o)});
  selJT.appendChild(g1);selJT.appendChild(g2);
  selJT.value=store.sel;if(selJT.value!==store.sel){store.sel="t:Classic";selJT.value=store.sel;}
}
function setJMove(mv){
  jMove=mv==="drift"?"drift":"travel";$("bJMove").textContent="Movement "+jMove;
  try{localStorage.setItem("mirrorfold-move",jMove)}catch(_){}
}
export function setJourney(on){
  journey=on;press($("bJourney"),on);$("rowJourney").hidden=!on;
  if(on){selectJourney(store.sel);setStill(false);if(jHeld())toast(jHeld());} /* Journey cannot fly while held still, so turning it on lets go */
  keepAwake();
}

/* Travel: steer toward open space. Over land that means toward whichever side is lower, keeping to the valleys with the view a little below level; in a world it means comparing the distance to the right, left, up and down. */
export function autopilot(fr){
  if(fr.w.flat)return; /* a zoom world has no space to steer through: its own tour moves the picture, and a turn here would slide it off its target */
  var dt=fr.dt,hands=fr.hands*(stereo?0.5:1),dist=fr.dist,pk=fr.pk,m=fr.m; /* VR viewer: the autopilot turns at half speed, which is easier on the stomach */
  if(landMode){ /* over land the autopilot turns toward whichever side is lower, so it keeps to the valleys, and holds the view a little below level */
    var lrx=lhead[1],lrz=-lhead[0],lc=Math.cos(0.55)*1.3,ls=Math.sin(0.55)*1.3;
    var hL=landH(lpos[0]+lhead[0]*lc-lrx*ls,lpos[2]+lhead[1]*lc-lrz*ls,4),hR=landH(lpos[0]+lhead[0]*lc+lrx*ls,lpos[2]+lhead[1]*lc+lrz*ls,4);
    cam.lookX+=(Math.max(-0.5,Math.min(0.5,(hL-hR)*1.6))+0.08*Math.sin(clock.time*0.13))*dt*hands;
    cam.lookY+=(cam.F[1]+0.10)*0.6*dt*hands;
  }else if(fr.w.sheet){ /* over the Fabric there is nothing to steer between: wander from side to side, hold the view a little below level so that the cloth fills most of it, and keep a height above the cloth as its waves pass under */
    var alt=cam.pos[1]-fbH(cam.pos[0],cam.pos[2]);
    cam.lookX+=(0.25*Math.sin(clock.time*0.13)+0.12*Math.sin(clock.time*0.37+1.3))*dt*hands;
    cam.lookY+=(cam.F[1]+0.3)*0.9*(cam.Up[1]<0?-1:1)*dt*hands; /* the other way while the camera is still upside down, before the horizon has been eased level */
    cam.pos[1]+=((alt>=0?FB_ALT:FB_GAP*Math.round((alt-0.5*FB_GAP)/FB_GAP)+0.5*FB_GAP)-alt)*(1-Math.exp(-dt*1.5))*hands; /* above the cloth, a set height over it; flown down under it, half way between the two cloths it is between, where nothing is in the way */
  }else{
    var pr=Math.min(1,Math.max(0.06,dist*5)),shell=inShell(fr.w);
    if(shell>0)pr=Math.max(0.3*shell,dist*2); /* inside out, the open space is a layer about as thick as the shell, and the autopilot must feel its way within that */
    var pd=function(sx,sy){
      var d=norm([cam.F[0]+0.7*(cam.R[0]*sx+cam.Up[0]*sy),cam.F[1]+0.7*(cam.R[1]*sx+cam.Up[1]*sy),cam.F[2]+0.7*(cam.R[2]*sx+cam.Up[2]*sy)]);
      return Math.abs(deAt(cam.pos[0]+d[0]*pr,cam.pos[1]+d[1]*pr,cam.pos[2]+d[2]*pr,m));
    };
    var dR=pk?packD[1]:pd(1,0),dL=pk?packD[2]:pd(-1,0),dU=pk?packD[3]:pd(0,1),dD=pk?packD[4]:pd(0,-1);
    cam.lookX+=((dR-dL)/(dR+dL+1e-6)*1.1+0.22*Math.sin(clock.time*0.13)+0.12*Math.sin(clock.time*0.37+1.3))*dt*hands;
    cam.lookY+=((dD-dU)/(dD+dU+1e-6)*1.1+0.16*Math.sin(clock.time*0.11+2.0)+0.10*Math.sin(clock.time*0.29))*dt*hands;
    if(pkDeep(fr.w)){ /* the descent: lean toward the centre, so that the flight goes in */
      var cr=Math.hypot(cam.pos[0],cam.pos[1],cam.pos[2])||1,cx=-(cam.pos[0]*cam.R[0]+cam.pos[1]*cam.R[1]+cam.pos[2]*cam.R[2])/cr,cy=-(cam.pos[0]*cam.Up[0]+cam.pos[1]*cam.Up[1]+cam.pos[2]*cam.Up[2])/cr,cn;
      if(cam.pos[0]*cam.F[0]+cam.pos[1]*cam.F[1]+cam.pos[2]*cam.F[2]>0){cn=Math.hypot(cx,cy)||1;cx/=cn;cy/=cn;} /* facing away from it: turn round */
      cam.lookX+=0.9*cx*dt*hands;cam.lookY-=0.9*cy*dt*hands;
    }
  }
}

/* Song memory. The song's passages are told apart and known again by js/songform.js. While a passage plays, what
   is showing is kept under its kind's number: the kinds in REC_KINDS, and where the camera is. When a kind of
   passage comes back, what was showing the last time is brought back, so the chorus is the same place each time;
   when a kind not heard before begins, the world's change falls due, so each part of a song has a place of its own.
   Only what the template in use chooses by chance is brought back, and only from what that template allows. It is
   kept for as long as the song is remembered and written nowhere. */
export const REC_KINDS=["world","palette","mirrors","motion","filter","overlay","surface"];
export const REC_WAIT=8;   /* a world is not changed for a passage sooner than this after it last changed (20 with reduced motion) */
export const REC_TRY=6;    /* seconds for which a change that could not begin (a transition was running) is tried again */
export let recallOn=true;  /* Song memory is on */
const rec={seen:{},n:0,want:-1,left:0};
export function setRecall(on){
  recallOn=!!on;press($("bRecall"),recallOn);$("bRecall").textContent="Song memory "+(recallOn?"on":"off");
  rec.seen={};rec.n=0;rec.want=-1;
  try{localStorage.setItem("mirrorfold-recall",recallOn?"1":"0")}catch(_){}
}
/* What is showing now, to be brought back later. */
export function recKeep(){
  var s={},i;
  for(i=0;i<REC_KINDS.length;i++)s[REC_KINDS[i]]=jCur(REC_KINDS[i]);
  s.pk=jCur("packing")+jCur("pulse")+jCur("shapes")+jCur("inside")+jCur("land");
  s.pos=cam.pos.slice();s.F=cam.F.slice();s.Up=cam.Up.slice();s.hand=cam.hand;
  return s;
}
/* Put the camera where it was, if that place is in the open now: the same world set out the same way, and (where
   the world can say) no wall where the camera would be. Otherwise it stays where the change of world put it. */
function recPlace(s){
  var w=scene.world;
  if(w.id!==s.world||w.pack||w.flat||w.sheet||w.curved||pkDeep(w)||s.pk!==jCur("packing")+jCur("pulse")+jCur("shapes")+jCur("inside")+jCur("land"))return;
  if(!w.volume&&!(w.de(s.pos[0],s.pos[1],s.pos[2],morphValue())>0.05))return;
  cam.pos=s.pos.slice();cam.F=s.F.slice();cam.Up=s.Up.slice();cam.hand=s.hand;cam.vel=[0,0,0];camSquare();
}
/* Bring back what was showing. False means a transition is running and it should be tried again. */
export function recBring(s){
  var todo=[],hid=false,i,k,now;
  for(i=0;i<REC_KINDS.length;i++){
    k=REC_KINDS[i];
    if(jt[k].mode!=="random"||jPool(k,jt[k]).indexOf(s[k])<0)continue;
    if(k==="world"&&s[k]!==jCur(k)&&J.world.t<(calm?20:REC_WAIT))continue;
    if(s[k]===jCur(k)){jReset(k);continue;} /* it is showing already: it is left to show for a while */
    todo.push(k);if(k==="mirrors"||k==="surface")hid=true;
  }
  if(!todo.length)return true;
  now=function(){todo.forEach(function(k){if(k!=="world")jApply(k,s[k],true);jMade[k]=s[k];jReset(k);});};
  if(todo[0]==="world"){
    if(tr.warpDir!==0||doorOwed())return false;
    requestWorld(jIndex("world",s.world),false,function(){now();recPlace(s);});jLast="world";
    return true;
  }
  if(hid)return warpLater(now); /* mirrors and surfaces change the whole picture at once, so behind a transition */
  now();return true;
}
/* A step of Journey: keep what is showing for the passage that is playing, and act when a passage begins. */
function recStep(dt){
  if(!recallOn||jOver!==undefined||tgGuest()||!liveAudio()){rec.want=-1;return;}
  if(form.event===2&&rec.seen[form.kind]){rec.want=form.kind;rec.left=REC_TRY;}
  if(form.event===1&&jt.world.mode==="random"&&J.world.t>Math.max(10,jt.world.every*0.25))J.world.t=J.world.next+1; /* a new kind of passage: a new place, by Journey's own choice */
  if(rec.want>=0){
    rec.left-=dt;
    if(recBring(rec.seen[rec.want])||rec.left<=0)rec.want=-1;
    return;
  }
  if(form.kind>=0&&tr.warpDir===0&&form.age>1){ /* not while the picture is between two things, nor in a passage's first moment, when what shows may still be the last passage's */
    if(!rec.seen[form.kind]&&++rec.n>24){rec.seen={};rec.n=1;} /* numbers are never used twice, so old ones are let go in the end */
    rec.seen[form.kind]=recKeep();
  }
}

/* Run Journey's clocks: move on through a set, and change whatever the template says is due. */
export function stepJourney(dt){
  for(var jk in J)J[jk].t+=dt;
  recStep(dt);
  /* The world has changed, however it came about: its clock starts again from the arrival. A doorway is asked for long
     before it is gone through, and without this the next one could open a few seconds into the new world. */
  if(scene.world.id!==jWas){if(jWas){jFrom=jWas;jReset("world");}jWas=scene.world.id;}
  if(jset){jset.t+=dt;if(jset.t>jset.len)advanceSet();}
  for(var ci=0;ci<CATS.length;ci++){
    var ck=CATS[ci].k,cf=jt[ck];
    if(tgGuest())continue; /* flying together as a guest: the host's Journey makes the changes, and they arrive from the host */
    if(cf.mode==="off"){if(jCur(ck)!==jNone(ck)){jMade[ck]=jNone(ck);jApply(ck,jNone(ck));}continue;}
    if(cf.mode!=="random")continue;
    var due=J[ck].t>J[ck].next;
    if(ck==="world"&&cf.trigger==="sound"&&liveAudio()){ /* wait for the music to shift, but never forever */
      due=((soundChanged||heard.drop)&&J.world.t>Math.max(10,cf.every*0.25))||J.world.t>cf.every*2.5;
    }
    if(!due)continue;
    if(ck==="world"&&(doorOwed()||tr.warpDir!==0))continue; /* a change of world is already on its way */
    var pick=jPick(ck,cf,jCur(ck),jPool(ck,cf),ck==="world"?jFrom:"");
    /* a new world while Journey is flying: through a doorway where there can be one (js/doors.js), which changes the world the old way itself if it is not gone through */
    if(ck==="world"&&doorsOn&&jMove==="travel"&&pick!==jCur(ck)&&doorOpen(jIndex(ck,pick),true)){jMade[ck]=pick;jReset(ck);jLast=ck;continue;}
    if(jApply(ck,pick)){jMade[ck]=pick;jReset(ck);jLast=ck;}
  }
}
/* journey clocks: each change has a target interval and fires within a fifth either side of it */
export const J={world:{base:55},palette:{base:21},mirrors:{base:20},motion:{base:24},filter:{base:27},overlay:{base:22},surface:{base:45},land:{base:80},packing:{base:90},pulse:{base:120},shapes:{base:150},inside:{base:140},dance:{base:60}};
export function jReset(k){J[k].t=0;J[k].next=J[k].base*(0.8+0.4*Math.random());}
function jResetAll(){for(var k in J)jReset(k);}

/* What this file does when the app starts. main.js calls each file's init in turn. */
export function init(){
jResetAll();
/* ---------- journey templates ----------
   A template sets, for each of eleven categories, whether a journey leaves it alone, forces it off, or changes it at random,
   how often, and from which options. A set plays several templates in turn. */
CATS=[
 {k:"world",label:"Worlds",every:55,modes:["keep","random"],opts:WORLDS.map(function(w){return [w.id,w.name]})},
 {k:"palette",label:"Palettes",every:21,modes:["keep","random"],opts:PALETTES.map(function(q){return [q.name,q.name]})},
 {k:"mirrors",label:"Mirrors",every:20,modes:["off","keep","random"],opts:mirrors.map(function(n){return [String(n),n?String(n):"none"]})},
 {k:"motion",label:"Motions",every:24,modes:["off","keep","random"],opts:MOTIONS.map(function(o){return [o.name,o.name]})},
 {k:"filter",label:"Filters",every:27,modes:["off","keep","random"],opts:LOOKS.map(function(o){return [o.name,o.name]})},
 {k:"overlay",label:"Overlays",every:22,modes:["off","keep","random"],opts:OVERLAYS.map(function(o){return [o.name,o.name]})},
 {k:"surface",label:"Surfaces",every:45,modes:["off","keep","random"],opts:SURFACES.map(function(o){return [o.name,o.name]})},
 /* the land: "none", or a landscape's id followed by " alone" or " over" (over the world) */
 {k:"land",label:"Land",every:80,modes:["off","keep","random"],opts:[].concat.apply([["none","none"]],LK.map(function(K){var n=K.name.replace("Land is ","");return [[K.id+" alone",n+", alone"],[K.id+" over",n+", over the world"]]}))},
 /* how the worlds made of one shape repeated set their copies out; it shows only in those worlds */
 {k:"packing",label:"Packing",every:90,modes:["keep","random"],opts:PACKINGS.map(function(o){return [o.name,o.name]})},
 /* in those worlds: whether the copies change shape together or in a wave, and whether they are all one kind */
 {k:"pulse",label:"Pulse",every:120,modes:["keep","random"],opts:[["together","together"],["wave","wave"]]},
 {k:"shapes",label:"Shapes",every:150,modes:["keep","random"],opts:[["one kind","one kind"],["mixed","mixed"]]},
 /* open space and solid swapped; it shows in the worlds with surfaces, in every packing but the descent */
 {k:"inside",label:"Inside out",every:140,modes:["keep","random"],opts:[["off","off"],["on","on"]]},
 /* the kind of dancing the stick figures of the dancing overlays keep to; any is every kind */
 {k:"dance",label:"Dance style",every:60,modes:["keep","random"],opts:[["any","any"]].concat(Object.keys(MV_STYLES).map(function(n){return [n,n]}))}
];
BUILTIN_T=[
 {name:"Classic",mirrors:{mode:"off"}},
 {name:"Everything",mirrors:{mode:"random",none:"50"},motion:{mode:"random"},filter:{mode:"random"},overlay:{mode:"random"},surface:{mode:"random"}},
 {name:"Clean flight",mirrors:{mode:"off"},motion:{mode:"off"},filter:{mode:"off"},overlay:{mode:"off"},surface:{mode:"off"}},
 {name:"MilkDrop",mirrors:{mode:"off"},motion:{mode:"random",set:["Melt","Vortex","Tunnel","Implode","Ripple","Drift"]},
  filter:{mode:"random",set:["none","Echo","Neon","Solar","Liquid","Prism","Thermal","Contour"]},overlay:{mode:"random"},surface:{mode:"random"}},
 /* a party: MilkDrop's motions and filters behind one of the three overlays of dancing figures */
 {name:"Dance party",mirrors:{mode:"off"},motion:{mode:"random",set:["none","Melt","Vortex","Tunnel","Ripple","Drift"]},
  filter:{mode:"random",set:["none","Neon","Prism","Liquid","Thermal"]},overlay:{mode:"random",every:40,set:["Dancer","Chorus line","Dance floor","Disco"]},surface:{mode:"random"},dance:{mode:"random",every:60}},
 /* the disco and nothing else: the overlay is the Disco for as long as the journey runs (a set of one never changes), over the same motions and filters */
 {name:"Disco",mirrors:{mode:"off"},motion:{mode:"random",set:["none","Melt","Vortex","Tunnel","Ripple","Drift"]},
  filter:{mode:"random",set:["none","Neon","Prism","Liquid","Thermal"]},overlay:{mode:"random",set:["Disco"]},surface:{mode:"random"},dance:{mode:"random",every:60}},
 {name:"Kaleidoscope",mirrors:{mode:"random",set:["3","4","6","8","12"]},motion:{mode:"off"},filter:{mode:"random",set:["none","Quad","Tiles","Twirl","Prism"]},overlay:{mode:"off"}},
 {name:"Calm",world:{every:90,set:["coral","julia","aurora","nebula","gates","halls","temple"]},palette:{every:40},mirrors:{mode:"off"},
  motion:{mode:"random",every:50,set:["none","Melt","Drift"]},filter:{mode:"random",every:60,set:["none","Liquid"]},overlay:{mode:"off"}},
 /* the Biomech world and what goes with it: near-grey palettes, the ribbed and chrome surfaces, the Airbrush filter */
 {name:"Biomech",world:{every:80,set:["biomech","web","thicket","tangle"]},palette:{every:35,set:["Gunmetal","Tallow","Verdigris","Bone"]},mirrors:{mode:"off"},
  motion:{mode:"off"},filter:{mode:"random",every:60,set:["Airbrush","none","Noir"]},overlay:{mode:"off"},surface:{mode:"random",every:50,set:["ribbed","plain","chrome","pearl"]}},
 /* the Seer and Net worlds and others of rings, wires and halls, in their two palettes and bright ones, often through mirrors */
 {name:"Visions",world:{every:80,set:["seer","net","lattice","web","gates","temple","tangle"]},palette:{every:35,set:["Vision","Cobalt","Spectrum","Sunset","Orchid"]},
  mirrors:{mode:"random",every:60,none:"50",set:["6","8","12"]},motion:{mode:"off"},filter:{mode:"off"},overlay:{mode:"off"},surface:{mode:"off"}},
 /* the worlds that are things and places, not fractals: gears, a library, stairs, columns, cages, spikes, crystals, galaxies */
 {name:"Curiosities",world:{every:70,set:["clockwork","library","stairs","causeway","dyson","ferro","bismuth","galaxies"]},mirrors:{mode:"off"},
  motion:{mode:"off"},filter:{mode:"off"},overlay:{mode:"off"}},
 /* the two painters' filters, changing slowly, with nothing else over the picture */
 {name:"Painted",mirrors:{mode:"off"},motion:{mode:"off"},filter:{mode:"random",every:70,set:["Van Gogh","Monet"]},overlay:{mode:"off"},surface:{mode:"off"}},
 {name:"Landscapes",world:{every:70},mirrors:{mode:"off"},land:{mode:"random",every:80}},
 {name:"Follow the music",world:{trigger:"sound",every:45},mirrors:{mode:"random",none:"75"},motion:{mode:"random"},overlay:{mode:"random",set:["Ring","Scope","Spectrum","Spokes"]},surface:{mode:"random"}}
].map(function(t){return normT(t,true)});
HOLD_T=normT({name:"none",world:{mode:"keep"},palette:{mode:"keep"}},true);
BUILTIN_S=[normS({name:"Grand tour",order:"cycle",items:[{tpl:"Clean flight",min:2},{tpl:"MilkDrop",min:2},{tpl:"Kaleidoscope",min:2},{tpl:"Everything",min:3}]},true)];
try{
  var rawJ=JSON.parse(localStorage.getItem("mirrorfold-journeys")||"{}"),got=adopt(rawJ);
  store.tpls=got.tpls;store.sets=got.sets;if(typeof rawJ.sel==="string")store.sel=rawJ.sel;
}catch(_){}
jt=BUILTIN_T[0],jset=null;
fillJT();
selJT.addEventListener("change",function(){selectJourney(this.value);wakeHud();if(journey&&jHeld())toast(jHeld())});
try{if(localStorage.getItem("mirrorfold-move")==="drift")jMove="drift"}catch(_){}
try{setRecall(localStorage.getItem("mirrorfold-recall")!=="0")}catch(_){setRecall(true)}
$("bRecall").addEventListener("click",function(){
  setRecall(!recallOn);
  toast(recallOn?"Journey brings back what was showing when a part of the song comes round again":"Journey takes no notice of the song's parts");wakeHud();
});
$("bJMove").textContent="Movement "+jMove;
$("bJMove").addEventListener("click",function(){
  setJMove(jMove==="travel"?"drift":"travel");
  toast(jMove==="travel"?"Journey flies for you":"Journey leaves the flying to you");wakeHud();
});
$("bMore").addEventListener("click",function(){jMore();wakeHud()});
$("bLess").addEventListener("click",function(){jLess();wakeHud()});
$("advForget").addEventListener("click",function(){var n=tasteCount();tasteClear();toast(n?"Forgotten. Journey chooses evenly again.":"There was nothing to forget.")});
}

/* for the test tools and the browser console: every name in this file; the ones that can change have a getter and a setter */
export const __dbg={REC_KINDS, REC_WAIT, REC_TRY, recall:rec, setRecall, recKeep, recPlace, recBring, recStep, get recallOn(){return recallOn}, J_SELDOM, jHeld, jUse, jMade, jOverNow, get HOLD_T(){return HOLD_T}, get jOver(){return jOver},set jOver(v){jOver=v}, jMore, jLess, JNAME, get jLast(){return jLast},set jLast(v){jLast=v}, get jWas(){return jWas},set jWas(v){jWas=v}, get jFrom(){return jFrom},set jFrom(v){jFrom=v}, jtReset, MODE_LABEL, catOf, normT, normS, store, adopt, saveStore, allT, allS,
  findT, findS, jCur, jNone, jIndex, jApply, jPool, jPick, applyTemplate, advanceSet,
  selectJourney, fillJT, setJMove, setJourney, autopilot, stepJourney, J, jReset, jResetAll, get jt(){return jt},set jt(v){jt=v},
  get journey(){return journey},set journey(v){journey=v}, get jMove(){return jMove},set jMove(v){jMove=v}, get CATS(){return CATS},set CATS(v){CATS=v}, get BUILTIN_T(){return BUILTIN_T},set BUILTIN_T(v){BUILTIN_T=v}, get BUILTIN_S(){return BUILTIN_S},set BUILTIN_S(v){BUILTIN_S=v}, get jset(){return jset},set jset(v){jset=v}};
