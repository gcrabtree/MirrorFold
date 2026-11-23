/* The song's form. This file listens for the passages a song is made of (a verse, a chorus, a break) and knows one
   when it comes round again: each passage is summed up as how loud each part of the spectrum is and how busy its
   rhythm, a new passage begins when the last few seconds stand well away from the passage's own average, and a
   passage that sounds like one heard before is given that one's number. Journey keeps what was showing for each
   number and brings it back (js/journey.js).
   Nothing is kept but those few averages, for as long as the song lasts: silence forgets them, and nothing here is
   written anywhere. Nothing here touches the page, so the test tools can run it. */
export const SF_EDGES=[1,2,3,5,8,13,20,33,54,89,147,243,400]; /* the first bin of each of twelve parts of the spectrum, each about two thirds wider than the last, and the end of the last */
export const SF_ON=3;       /* the four numbers of the rhythm (onsets, js/listen.js) count this many times over, to weigh with the spectrum's */
export const SF_FAST=2;     /* seconds over which "the last few seconds" is averaged */
export const SF_MIN=8;      /* a passage is at least this long: nothing is called a new one sooner */
export const SF_HOLD=0.8;   /* the sound must stand away from the passage's average this long, so that a drum fill is not a new passage */
export const SF_SETTLE=2.5; /* seconds of a new passage heard before it is compared with those remembered */
export const SF_EDGE=0.05;  /* how far away is a new passage: about 3.5 decibels over the whole spectrum */
export const SF_SAME=0.04;  /* how near a remembered passage must be to be the same kind */
export const SF_KINDS=8;    /* how many kinds of passage are remembered; the one heard longest ago makes way */
export const SF_QUIET=0.03; /* sound under this is silence */
export const SF_GAP=4;      /* this many seconds of silence and the song is over: everything is forgotten */
export const SF_N=16;       /* numbers in a passage's summary: twelve of the spectrum, four of the rhythm */
export const form={
  kind:-1,   /* the number of the kind of passage playing now, or -1 while it is not yet known; a number is never used twice */
  event:0,   /* for one frame: 1 a kind of passage not heard before has begun, 2 a kind heard before has come back */
  age:0      /* seconds since this passage began */
};
let track;

/* One look at the sound summed up: bins is the spectrum, on the four numbers of the rhythm, out the SF_N numbers. Returns how loud it is over all. */
export function sfLook(bins,on,out){
  var k,i,a,b,s,e=0;
  for(k=0;k<12;k++){
    a=SF_EDGES[k];b=Math.min(bins.length,SF_EDGES[k+1]);s=0;
    for(i=a;i<b;i++)s+=bins[i];
    out[k]=b>a?s/((b-a)*255):0;e+=out[k]/12;
  }
  for(k=0;k<4;k++)out[12+k]=Math.min(1,SF_ON*(on?on[k]:0));
  return e;
}
/* How far apart two summaries are: the root of the mean of the squares of their differences. */
export function sfDist(a,b){var s=0,i,d;for(i=0;i<SF_N;i++){d=a[i]-b[i];s+=d*d;}return Math.sqrt(s/SF_N);}

/* Follows one stream of sound. Each frame it is given the seconds passed, the spectrum, the rhythm's four numbers and
   whether there is sound at all, and gives back {kind, event, age} as form above. */
export function makeSongForm(){
  var v=new Float32Array(SF_N),F=new Float32Array(SF_N),M=new Float32Array(SF_N);
  var kinds=[],next=0,tick=0,cur=-1,last=-1,age=0,off=0,quiet=0,going=false,settled=false,out={kind:-1,event:0,age:0};
  function begin(){age=0;off=0;settled=false;cur=-1;M.set(v);}
  function find(id){for(var i=0;i<kinds.length;i++)if(kinds[i].id===id)return kinds[i];return null;}
  function close(){ /* the passage is over: what its kind sounds like is brought half way to it */
    var k=find(cur),i;
    if(k){for(i=0;i<SF_N;i++)k.c[i]+=(M[i]-k.c[i])*0.5;k.t=++tick;}
    if(cur>=0)last=cur;
  }
  function name(){ /* the passage has been heard for long enough: which kind is it? */
    var best=null,bd=1e9,i,d,old;
    for(i=0;i<kinds.length;i++){d=sfDist(M,kinds[i].c);if(d<bd){bd=d;best=kinds[i];}}
    if(best&&bd<SF_SAME){cur=best.id;best.t=++tick;if(cur!==last)out.event=2;return;}
    if(kinds.length>=SF_KINDS){old=0;for(i=1;i<kinds.length;i++)if(kinds[i].t<kinds[old].t)old=i;kinds.splice(old,1);}
    cur=next++;kinds.push({id:cur,c:new Float32Array(M),t:++tick});
    if(last>=0)out.event=1; /* the first passage of a song is new, but there is nothing for it to differ from */
  }
  return function(dt,bins,on,live){
    var e,i,a;
    out.event=0;
    e=live?sfLook(bins,on,v):0;
    if(e<SF_QUIET){ /* silence: nothing is heard, and after long enough the song is taken to be over */
      quiet+=dt;
      if(quiet>SF_GAP&&going){kinds=[];cur=last=-1;going=false;}
      out.kind=going?cur:-1;out.age=age;return out;
    }
    quiet=0;
    if(!going){going=true;F.set(v);begin();}
    age+=dt;
    a=Math.min(1,dt/SF_FAST);for(i=0;i<SF_N;i++)F[i]+=(v[i]-F[i])*a;
    a=Math.min(1,dt/Math.max(age,dt));for(i=0;i<SF_N;i++)M[i]+=(v[i]-M[i])*a; /* the passage's own average, every moment of it counting alike */
    if(!settled&&age>=SF_SETTLE){settled=true;name();}
    if(age>=SF_MIN){
      off=sfDist(F,M)>SF_EDGE?off+dt:0;
      if(off>=SF_HOLD){close();begin();}
    }
    out.kind=cur;out.age=age;
    return out;
  };
}
/* One frame of listening for the app's own sound. */
export function formStep(dt,bins,on,live){
  var o=track(dt,bins,on,live);
  form.kind=o.kind;form.event=o.event;form.age=o.age;
}

/* What this file does when the app starts. main.js calls each file's init in turn. */
export function init(){
track=makeSongForm();
}

/* for the test tools and the browser console: every name in this file; the ones that can change have a getter and a setter */
export const __dbg={SF_EDGES, SF_ON, SF_FAST, SF_MIN, SF_HOLD, SF_SETTLE, SF_EDGE, SF_SAME, SF_KINDS, SF_QUIET, SF_GAP, SF_N, form, sfLook, sfDist, makeSongForm, formStep,
  get formTrack(){return track},set formTrack(v){track=v}};
