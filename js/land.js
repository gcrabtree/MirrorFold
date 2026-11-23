/* The land at run time: its noise table, height, programs, drawing and controls. */
import { cam } from "./camera.js";
import { clock } from "./clock.js";
import { $, canvas, gl, toast } from "./dom.js";
import { LAND_PRE_MAIN, LFREQ, LPERIOD } from "./land-shader.js";
import { LK, landSrc } from "./landscapes.js";
import { setPal } from "./palettes.js";
import { bindTex, link, linkEnd, linkEndStep, linkReady, linkStart, passTo } from "./programs.js";
import { camArr } from "./render.js";
import { mirrors, sel } from "./state.js";
import { freeT, landQ, tA, target } from "./targets.js";
import { stereo, vrLens } from "./vr.js";
export let tL=null,tC=null,tLP=null; /* the land's own picture when it is over a world, that picture laid over the world, and the coarse first pass */
export let landEye=0.002;             /* VR viewer: half the distance between the eyes, in the land's units. It follows the height above the ground, as the worlds' follows the distance to the nearest surface */
export let landClear=0.11;           /* how high above the ground the camera flies */
export function landClimb(d){landClear=Math.max(0.035,Math.min(1.5,landClear+d));}
export function landFreeTargets(){freeT(tL);freeT(tC);freeT(tLP);tL=tC=tLP=null;}
/* the land's own picture. It may be smaller than the whole picture (landQ, set by Detail), because the land is the costliest thing drawn */
export function landLayer(){
  var w=Math.max(2,Math.round(tA.w*landQ)),h=Math.max(2,Math.round(tA.h*landQ));
  if(!tL||tL.w!==w||tL.h!==h){freeT(tL);tL=target(w,h);}
  return tL;
}
export function landMixed(){if(!tC)tC=target(tA.w,tA.h);return tC;}
export let landMode=0, landKind=0, landTint=0, landFx=0, pLand=null, pMix=null;
/* The tide. The water of a landscape stands higher the fuller the low end of the sound is: tide is how far up it is
   (0 the landscape's own level, 1 its highest, which is LK's "tide" above that), and tideLevel() that in the land's
   units, which the shader is handed as uTide and landFloor adds, so that the two agree and the camera stays above
   it. It rises and falls slowly: by a third of what is left each second, and never the whole way in under
   TIDE_SECS. With no sound it goes back down. */
export const TIDE_LO=0.25,TIDE_HI=0.75; /* the level of the low end (fr.lv) at which the water begins to rise, and at which it is highest */
export const TIDE_SECS=6;
export let tide=0, tideOn=true;
let tideFix=-1; /* for the test tools: a height (0 to 1) to hold the water at, or -1 */
export function tideLevel(){return tide*(LK[landKind].tide||0);}
export function stepTide(fr){
  var want=tideFix>=0?tideFix:tideOn?Math.max(0,Math.min(1,(fr.lv-TIDE_LO)/(TIDE_HI-TIDE_LO))):0,d=(want-tide)*Math.min(1,fr.dt/3),top=fr.dt/TIDE_SECS;
  if(tideFix>=0){tide=want;return;}
  tide=Math.max(0,Math.min(1,tide+Math.max(-top,Math.min(top,d))));
}
export function setTide(on){
  tideOn=!!on;$("bLandTide").textContent=tideOn?"Tide rises with the bass":"No tide";$("bLandTide").setAttribute("aria-pressed",tideOn?"true":"false");
  try{localStorage.setItem("mirrorfold-tide",tideOn?"1":"0");}catch(e){}
}
let pLandPre=null, landTex=null;

/* the land laid over the world. In the VR viewer the land's fourth number is 0 for no land and, from a half up, land with
   its depth in the upper half; the picture that leaves here carries the depth of whichever is seen, as the world's does. */
const FS_MIX="precision highp float;varying vec2 v;uniform sampler2D uT,uL;uniform float uVr;void main(){vec4 L=texture2D(uL,v),T=texture2D(uT,v);"+
  "if(uVr>0.5){float k=smoothstep(0.2,0.3,L.a);gl_FragColor=vec4(mix(T.rgb,L.rgb,k),mix(T.a,max(L.a-0.5,0.0)*2.0,k));}else gl_FragColor=vec4(mix(T.rgb,L.rgb,L.a),1.0);}";
const LAND_U=["uX","uRes","uTime","uPos","uCam","uFov","uSeg","uSpin","uSky","uSkyT","uSun","uSunCol","uCi","uCf","uLi","uLf","uDa","uDb","uPa","uPb","uPc","uPd","uHue","uTint","uN","uPre","uPreRes","uK","uVr","uLn","uTide"];
/* the table of random numbers, made the same way every time */
const LTAB=new Uint8Array(65536);
export function landHash(ix,iy){return LTAB[(ix&255)+256*(iy&255)]/255;}
/* the land's height in JavaScript: the same sum as terrL (N=4) and terrM (N=6) in the shader */
export function landH(x,z,N){
  if(LK[landKind].h)return LK[landKind].h(x,z);
  var px=x*LFREQ,pz=z*LFREQ,a=0,b=1,dx=0,dz=0,i,t;
  for(i=0;i<N;i++){
    var ix=Math.floor(px),iz=Math.floor(pz),fx=px-ix,fz=pz-iz,ux=fx*fx*fx*(fx*(fx*6-15)+10),uz=fz*fz*fz*(fz*(fz*6-15)+10);
    var A=landHash(ix,iz),B=landHash(ix+1,iz),C=landHash(ix,iz+1),D=landHash(ix+1,iz+1),k=A-B-C+D;
    var v=A+(B-A)*ux+(C-A)*uz+k*ux*uz;
    dx+=30*fx*fx*(fx*(fx-2)+1)*(B-A+k*uz);dz+=30*fz*fz*(fz*(fz-2)+1)*(C-A+k*ux);
    a+=b*(i<3?v:v-0.5)/(1+dx*dx+dz*dz);b*=0.5;
    t=2*px-pz;pz=px+2*pz;px=t;px-=256*Math.floor(px/256);pz-=256*Math.floor(pz/256);
  }
  return LK[landKind].shape(a);
}
export function landFloor(x,z){return LK[landKind].h?tideLevel():Math.max(landH(x,z,6),LK[landKind].water+tideLevel());} /* the ground, or the water where that is higher */
const LAYERS=[[240,0],[100,1],[160,1],[30,1],[230,0],[320,1]];
const pLandK=[];
const pLandJ=[]; /* landscapes started ahead of need and not yet finished */
export const lpos=[412,1,300];
export const lvel=[0,0];
export const lhead=[0.56,0.83];
/* For a landscape with free-standing shapes: a table, one entry to each square of the coarsest grid, of whether a shape
   stands there and the height of the ground under it. The shader reads it as a texture (height in two bytes), JavaScript as xh. */
function landXTab(K){
  if(!K.xcell||K.xh)return;
  var px=new Uint8Array(262144),ix,iz,o,v,q;K.xh=new Float32Array(65536);
  for(iz=0;iz<256;iz++)for(ix=0;ix<256;ix++){
    o=ix+256*iz;v=K.xcell(ix,iz);
    if(v===null){K.xh[o]=NaN;continue;}
    q=Math.round(Math.max(0,Math.min(65535,(v+0.5)*13107)));K.xh[o]=q/13107-0.5;
    px[4*o]=q>>8;px[4*o+1]=q&255;px[4*o+2]=255;px[4*o+3]=255;
  }
  K.xtex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,K.xtex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,px);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
}
/* a landscape's two programs, started but not waited for: the land itself and, where it has one, its coarse first pass */
function landJobs(k){
  var src;
  if(LK[k].src)return [linkStart(LK[k].src()),null];
  src=landSrc(k);return [linkStart(src),linkStart(src.slice(0,src.indexOf("/*sky*/"))+LAND_PRE_MAIN)];
}
/* start on a landscape ahead of need; false if there is nothing to start */
export function landStart(k){if(pLandK[k]||pLandJ[k])return false;pLandJ[k]=landJobs(k);return true;}
export function landReady(k){var j=pLandJ[k];return !j||(linkReady(j[0])&&(!j[1]||linkReady(j[1])));}
/* Finish a landscape started ahead of need a little at a time, asking the chip after up to n names a call, so that no
   frame waits long; true once landFinish has only its tables left to make, which it then does. */
export function landStep(k,n){
  var j=pLandJ[k],i;
  if(pLandK[k]||!j)return true;
  try{
    for(i=0;i<2;i++)if(j[i]&&!j[i].done){if(linkEndStep(j[i],LAND_U,n))j[i].done=true;return false;}
  }catch(e){pLandJ[k]=null;return true;}
  return true;
}
/* have a landscape's programs and tables there, finishing one started ahead of need and waiting only for what is left of it; false if this device cannot */
export function landFinish(k){
  var j=pLandJ[k],c;
  if(pLandK[k])return true;
  pLandJ[k]=null;
  try{if(!j)j=landJobs(k);c=[linkEnd(j[0],LAND_U),j[1]?linkEnd(j[1],LAND_U):null];if(!pMix)pMix=link(FS_MIX,["uT","uL","uVr"]);}catch(e){return false;}
  pLandK[k]=c;
  landXTab(LK[k]);
  if(landTex)return true;
  /* each texel holds its own number and those of the three neighbours to its right, above, and above right */
  var px=new Uint8Array(262144),x,y,o;
  for(y=0;y<256;y++)for(x=0;x<256;x++){o=4*(x+256*y);px[o]=LTAB[x+256*y];px[o+1]=LTAB[((x+1)&255)+256*y];px[o+2]=LTAB[x+256*((y+1)&255)];px[o+3]=LTAB[((x+1)&255)+256*((y+1)&255)];}
  landTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,landTex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,px);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  return true;
}
function landBuild(){ /* the landscape in use: made the first time the land is turned on, unless it was made ahead of need; false if this device cannot */
  if(!landFinish(landKind))return false;
  pLand=pLandK[landKind][0];pLandPre=pLandK[landKind][1];return true;
}
/* draw the land into dst. "over" leaves the sky clear (alpha 0) and lets lakes mirror the world in tA. */
const LP_CI=new Float32Array(26),LP_CF=new Float32Array(26),LP_LI=new Float32Array(12),LP_LF=new Float32Array(12);
export function landPass(dst,over,fov,hue){
  var pw=Math.ceil(dst.w/8),ph=Math.ceil(dst.h/8),L=vrLens(dst.w,dst.h),k,tt,wrap=function(v){return v-256*Math.floor(v/256)};
  if(!tLP||tLP.w!==pw||tLP.h!==ph){freeT(tLP);tLP=target(pw,ph);}
  /* the camera's place in each noise layer and each grid of things, split into a whole number and a remainder so the shader loses nothing */
  var ci=LP_CI,cf=LP_CF,li=LP_LI,lf=LP_LF,px=lpos[0]*LFREQ,pz=lpos[2]*LFREQ; /* kept between frames, so nothing is left for the browser to clear up */
  for(k=0;k<13;k++){px=wrap(px);pz=wrap(pz);ci[2*k]=Math.floor(px);ci[2*k+1]=Math.floor(pz);cf[2*k]=px-Math.floor(px);cf[2*k+1]=pz-Math.floor(pz);tt=2*px-pz;pz=px+2*pz;px=tt;}
  LAYERS.forEach(function(L,j){var ax=lpos[0]*LFREQ*L[0],az=lpos[2]*LFREQ*L[0],bx=wrap(L[1]?2*ax-az:ax),bz=wrap(L[1]?ax+2*az:az);
    li[2*j]=Math.floor(bx);li[2*j+1]=Math.floor(bz);lf[2*j]=bx-Math.floor(bx);lf[2*j+1]=bz-Math.floor(bz);});
  var da=[wrap(lpos[0]*LFREQ*429),wrap(lpos[2]*LFREQ*429)],db=[wrap(lpos[0]*LFREQ*2571),wrap(lpos[2]*LFREQ*2571)];
  var set=function(U){
    gl.uniform2f(U.uRes,dst.w,dst.h);gl.uniform1f(U.uTime,clock.time);
    gl.uniform3f(U.uPos,lpos[0],lpos[1],lpos[2]);gl.uniformMatrix3fv(U.uCam,false,camArr);
    gl.uniform1f(U.uFov,fov);gl.uniform1f(U.uSeg,mirrors[sel.mi]);gl.uniform1f(U.uSpin,clock.spin);gl.uniform1f(U.uSky,over?1:0);
    gl.uniform2fv(U.uCi,ci);gl.uniform2fv(U.uCf,cf);gl.uniform2fv(U.uLi,li);gl.uniform2fv(U.uLf,lf);
    gl.uniform4f(U.uDa,Math.floor(da[0]),Math.floor(da[1]),da[0]%1,da[1]%1);gl.uniform4f(U.uDb,Math.floor(db[0]),Math.floor(db[1]),db[0]%1,db[1]%1);
    setPal(U);
    gl.uniform1f(U.uHue,hue);gl.uniform1f(U.uTint,landTint);gl.uniform1f(U.uTide,tideLevel());
    gl.uniform3fv(U.uSun,LK[landKind].sun);gl.uniform3fv(U.uSunCol,LK[landKind].sunCol);
    gl.uniform4f(U.uVr,stereo?1:0,L.off,L.tan,landEye);gl.uniform3f(U.uLn,L.k1,L.k2,L.cy); /* VR viewer: the same lens numbers as the worlds get (see drawScene), for this picture's size, and half the eye spacing */
    gl.uniform1i(U.uX,7);gl.uniform1i(U.uN,4);gl.uniform1i(U.uPre,5);gl.uniform1i(U.uSkyT,6);gl.uniform2f(U.uPreRes,pw,ph);gl.uniform1f(U.uK,8);
  };
  camArr[0]=cam.R[0];camArr[1]=cam.R[1];camArr[2]=cam.R[2];camArr[3]=cam.Up[0];camArr[4]=cam.Up[1];camArr[5]=cam.Up[2];camArr[6]=cam.F[0];camArr[7]=cam.F[1];camArr[8]=cam.F[2];
  bindTex(5,landTex);bindTex(6,landTex);bindTex(7,LK[landKind].xtex||landTex);bindTex(4,landTex);
  if(pLandPre){passTo(tLP,pLandPre);set(pLandPre.U);gl.drawArrays(gl.TRIANGLES,0,3);}
  bindTex(5,tLP.t);bindTex(6,over?tA.t:landTex);
  passTo(dst,pLand);set(pLand.U);gl.drawArrays(gl.TRIANGLES,0,3);
}
export function setLand(mode){
  if(mode&&!landBuild()){toast("The land does not work on this device.");mode=0;if(!pLandK[landKind])pLand=null;}
  landMode=mode;
  if(mode)lpos[1]=Math.max(lpos[1],landFloor(lpos[0],lpos[2])+landClear);
  $("bLand").textContent=["Land off","Land alone","Land over world"][mode];
  $("bLandKind").hidden=$("bLandTint").hidden=!mode;$("bLandFx").hidden=mode!==2;$("bLandTide").hidden=!mode||!LK[landKind].tide;
}
export function setLandKind(k){ /* each landscape's shader is compiled the first time it is chosen */
  var was=landKind;landKind=k;
  if(landMode&&!landBuild()){landKind=was;landBuild();toast("That landscape does not work on this device.");}
  if(landMode)lpos[1]=Math.max(lpos[1],landFloor(lpos[0],lpos[2])+landClear);
  $("bLandKind").textContent=LK[landKind].name;$("bLandTide").hidden=!landMode||!LK[landKind].tide;
}
export function setLandTint(k){landTint=k;$("bLandTint").textContent=["Land colours natural","Palette on sky and light","Palette on everything"][k];}
export function setLandFx(k){landFx=k;$("bLandFx").textContent=["Effects on everything","Effects on the sky","Effects on the land"][k];}

/* The land has its own position: it goes the way the camera faces, level, and keeps clear of the ground here and ahead. */
export function moveLand(fr){
  var dt=fr.dt,mx=fr.mx,my=fr.my,mz=fr.mz,vf=fr.vf;
  var fh=Math.hypot(cam.F[0],cam.F[2]);if(fh>0.05){lhead[0]=cam.F[0]/fh;lhead[1]=cam.F[2]/fh;}
  var lsp=0.4*cam.baseSpeed*(1+3*cam.boost),lwant,lk,ld;
  lvel[0]+=((lhead[1]*mx+lhead[0]*mz)*lsp-lvel[0])*vf;lvel[1]+=((-lhead[0]*mx+lhead[1]*mz)*lsp-lvel[1])*vf;
  lpos[0]+=lvel[0]*dt;lpos[2]+=lvel[1]*dt;
  lpos[0]-=LPERIOD*Math.floor(lpos[0]/LPERIOD);lpos[2]-=LPERIOD*Math.floor(lpos[2]/LPERIOD);
  landClimb(my*dt*0.25);
  lwant=landFloor(lpos[0],lpos[2]);
  for(lk=1;lk<=4;lk++){ld=0.22*lk;lwant=Math.max(lwant,landFloor(lpos[0]+lhead[0]*ld,lpos[2]+lhead[1]*ld)-0.10*lk);}
  lwant+=landClear;
  lpos[1]+=(lwant-lpos[1])*Math.min(1,dt*(lwant>lpos[1]?3:0.5));
  lpos[1]=Math.max(lpos[1],landFloor(lpos[0],lpos[2])+0.035);
  landEye+=(0.021*Math.max(0.035,lpos[1]-landFloor(lpos[0],lpos[2]))-landEye)*(1-Math.exp(-dt*1.5));
  var xf=LK[landKind].extra; /* keep out of arches and other free-standing shapes: step back along the way out */
  if(xf){
    var xd=xf(lpos[0],lpos[1],lpos[2]);
    if(xd<0.035){
      var xgx=xf(lpos[0]+0.01,lpos[1],lpos[2])-xd,xgy=xf(lpos[0],lpos[1]+0.01,lpos[2])-xd,xgz=xf(lpos[0],lpos[1],lpos[2]+0.01)-xd,xgl=Math.hypot(xgx,xgy,xgz)||1;
      lpos[0]+=xgx/xgl*(0.035-xd);lpos[1]+=xgy/xgl*(0.035-xd);lpos[2]+=xgz/xgl*(0.035-xd);
    }
  }
}

/* What this file does when the app starts. main.js calls each file's init in turn. */
export function init(){
(function(){var sd=20261113,i;for(i=0;i<65536;i++){sd=(Math.imul(sd,1664525)+1013904223)>>>0;LTAB[i]=sd>>>24;}})(); /* the grids things are scattered on: trees, trees, bushes, boulders, rocks, scree */
 /* which landscape (an entry in LK); 0 off, 1 alone, 2 over the world; palette on nothing, sky and light, everything; effects on everything, sky, land */
var t=null;try{t=localStorage.getItem("mirrorfold-tide");}catch(e){}
setTide(t!=="0");
$("bLandTide").addEventListener("click",function(){setTide(!tideOn);});

}

/* for the test tools and the browser console: every name in this file; the ones that can change have a getter and a setter */
export const __dbg={TIDE_LO, TIDE_HI, TIDE_SECS, tideLevel, stepTide, setTide, get tide(){return tide},set tide(v){tide=v}, get tideOn(){return tideOn},set tideOn(v){tideOn=v}, get tideFix(){return tideFix},set tideFix(v){tideFix=v}, landStep, landClimb, landFreeTargets, landLayer, landMixed, FS_MIX, LAND_U, LTAB, landHash, landH, landFloor,
  LAYERS, pLandK, pLandJ, landJobs, landStart, landReady, landFinish, lpos, lvel, lhead, landXTab, landBuild, LP_CI, LP_CF, LP_LI,
  LP_LF, landPass, setLand, setLandKind, setLandTint, setLandFx, moveLand, get tL(){return tL},set tL(v){tL=v}, get tC(){return tC},set tC(v){tC=v}, get tLP(){return tLP},set tLP(v){tLP=v},
  get landEye(){return landEye},set landEye(v){landEye=v}, get landClear(){return landClear},set landClear(v){landClear=v}, get landMode(){return landMode},set landMode(v){landMode=v}, get landKind(){return landKind},set landKind(v){landKind=v}, get landTint(){return landTint},set landTint(v){landTint=v}, get landFx(){return landFx},set landFx(v){landFx=v}, get pLand(){return pLand},set pLand(v){pLand=v}, get pMix(){return pMix},set pMix(v){pMix=v}, get pLandPre(){return pLandPre},set pLandPre(v){pLandPre=v}, get landTex(){return landTex},set landTex(v){landTex=v}};
