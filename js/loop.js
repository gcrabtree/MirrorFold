/* The frame loop: the steps of one frame, in order. */
import { scrubFollow } from "./audio.js";
import { keepAbove, move, steering, turn } from "./camera.js";
import { scene } from "./choose.js";
import { clock, morphValue, tickClock } from "./clock.js";
import { pkTick } from "./packing.js";
import { wTick } from "./worlds.js";
import { morph } from "./controls.js";
import { $, calm, canvas, errBox, toast } from "./dom.js";
import { fbSet } from "./fabric.js";
import { measure } from "./flight.js";
import { flightClock, flightFrame } from "./flightplay.js";
import { filming } from "./film.js";
import { xrOn } from "./xr.js";
import { stepFlits } from "./flits.js";
import { stepGarden } from "./garden.js";
import { scoreClock, scoreFrame, scoreMorph } from "./scoreplay.js";
import { studioFrame } from "./studio.js";
import { wakeHud } from "./input.js";
import { stepZoom } from "./zoom.js";
import { autopilot, jMove, journey, stepJourney } from "./journey.js";
import { landMode, moveLand, stepTide } from "./land.js";
import { lapClock, lapFrame, lapOn, lapShot } from "./lap.js";
import { stepRibbons } from "./ribbons.js";
import { stepDance } from "./dance.js";
import { stepEye } from "./eye.js";
import { stepLightWave } from "./lightwave.js";
import { photoFrame } from "./photo.js";
import { learnFrame, learnOpen, openLearn } from "./learn.js";
import { setMusic, soundFrame } from "./listen.js";
import { midiFrame } from "./midi.js";
import { musicFollowsSpeed } from "./music.js";
import { stepOrb } from "./orbs.js";
import { easePalette } from "./palettes.js";
import { pickFrame } from "./picker.js";
import { pictureFrame } from "./picture.js";
import { preloadBusy, preloadFrame } from "./preload.js";
import { chipWait } from "./probe.js";
import { drawBloom, drawFinal, drawScene, drawTrails } from "./render.js";
import { songAim } from "./song.js";
import { sparkFrame, stepSpark } from "./spark.js";
import { still, stillAim, stillBlend } from "./still.js";
import { statsBegin, statsEnd, statsOn } from "./stats.js";
import { autoDetail, detailLower, fellBack } from "./targets.js";
import { stepTogether, togetherClock } from "./together.js";
import { doorSteer, stepDoor } from "./doors.js";
import { videoFrame } from "./video.js";
import { stepWarp } from "./warp.js";
export let started=false; /* the start card has been left */
let last;

function begin(withMusic){
  started=true;$("start").classList.add("gone");
  if(withMusic)setMusic("built");
  wakeHud();
}
/* The frame's notes: what each step of a frame works out and the later steps need. One object, reused every frame,
   and called fr inside the steps. Every field is listed here, so a step never adds one. */
export const notes={
  dt:0,                        /* seconds since the last frame, at most 0.05 */
  raw:0,                       /* seconds since the last frame as they really were, at most 1: for what must keep time with the music however slow the frames (the dancers' count of beats) */
  bt:0,lv:0,                   /* the sound: the beat's pulse and the low end's level */
  mp:0,mv:0,hp:0,hv:0,         /* the mids' pulse and level, the treble's pulse and level */
  on:null,                     /* how much sound has just begun in each of four parts of the spectrum (listen.js's onsets), for the dancers */
  m:0,                         /* the morph, about -1.2 to 1.2 */
  w:null,wSpeed:0,pk:false,    /* the world, its top speed, and whether it came from a pack */
  dist:0,                      /* distance from the camera to the nearest surface */
  travel:false,hands:1,ease:1, /* Journey is flying; how much of the steering and of the forward motion the autopilot keeps while the user steers */
  idle:true,                   /* no movement keys or stick in use */
  mx:0,my:0,mz:0,vf:0,         /* this frame's movement input from the user (right, up, forward) and how quickly velocity follows it */
  uz:0,                        /* the forward part of it before any drift or autopilot is added */
  lx:0,ly:0,gr:0,              /* how far the view turned this frame, across and up and down, and how far two fingers twisted it */
  per:null,spN:0,              /* the world's period, and speed as a part of the most the world allows */
  hyp:null,                    /* the curved world: the way the camera went this frame before it was put back at the middle (three numbers), or null (js/hyper.js) */
  jump:1,                      /* the descent: what the camera's place was multiplied by this frame, 1 for no move (js/packing.js) */
  orbU:[0,0,0,0],              /* where to draw the orb, and its size (0 for none) */
  sparkU:[0,0,0,0],            /* the same for the thrown light */
  fx:null,wHue:0,              /* the FX setting and the world's hue shift */
  landOn:false,landOver:false, /* the land is drawn; it is drawn over a world */
  src:null,                    /* the picture the effects work on */
  lk:null,ov:null,op:null,     /* the filter and overlay in use, and the overlay's own program if it has one */
  tint:[0,0,0],tc:null,        /* the palette's colour now, and the picture the trails were drawn into */
  landLit:1,bloom:0,           /* how much glow and fringing the land allows, and the glow's strength */
  vrLn:[0.34,0.55,0],          /* the lens's two numbers, and how far above the middle the eye looks straight ahead, in pixels: the viewer's lens, or nothing for a headset */
  vrOff:0,vrTan:0              /* VR viewer: each lens centre's distance from the middle of the picture in pixels, and the tangent of the angle one pixel covers */
};
/* The browser's call for a picture. While a score is filmed the film asks for the pictures itself, one for each of its own moments, and this stands by. */
function tick(now){
  requestAnimationFrame(tick);
  if(filming()||xrOn()){last=now;return;} /* and a headset asks for its own, at its own rate (js/xr.js) */
  frame(now);
}
export function frame(now){
  if(document.hidden&&!filming()&&!xrOn()){last=now;return;}
  if(learnOpen){learnFrame(now);last=now;return;} /* the lessons cover the page: draw the lesson, and leave the world as it is */
  var rawDt=(now-last)/1000,dt=notes.dt=Math.min(0.05,rawDt);last=now;notes.raw=Math.max(0,Math.min(1,rawDt));
  /* wait for the graphics chip (Stats' probe and a pack world's probe do the same job, so not twice) */
  /* Not before the start card is left, and not while a program is being made ahead of need: the chip answers no
     question until it has made it, so the wait would be for that (up to a fifth of a second for a heavy world, on a
     fast computer), with the page deaf to every press meanwhile. The pictures may hitch then; the buttons do not. */
  if(started&&!xrOn()&&!preloadBusy()&&!(statsOn&&!scene.world.volume)&&!scene.world.pack)chipWait();
  statsBegin();
  autoDetail(now,dt);
  preloadFrame(rawDt,started); /* make the next program ahead of need, a little each frame */

  /* what time it is, what the music is doing */
  soundFrame(notes);
  var drawn=scoreMorph(); /* a score's drawn line for the world's shape, which comes before the song's say and the Morph setting (js/scoreplay.js) */
  if(!still&&!lapOn())tickClock(notes,drawn!==null?2:morph,drawn!==null?drawn:morph===2?songAim(scene.world,clock.time):null); /* Hold still stops the clocks, and with them the morph, the colour drift and the turning mirrors */
  flightClock(notes); /* a recorded flight being played makes its changes and sets the morph (js/flightplay.js) */
  scoreClock(notes); /* a score in use makes the changes that have come due in the music (js/scoreplay.js) */
  togetherClock(notes); /* flying together: a guest takes the host's world and morph (js/together.js) */
  lapClock(notes); /* a loop being flown sets every clock from how far round the lap is, and stands in for the sound (js/lap.js) */
  stepWarp(dt);
  notes.m=morphValue();
  wTick(clock.turnT,clock.morphT); /* what some worlds take from the clocks besides the morph: the gears' turn, Cortex's sways (js/worlds.js) */
  pkTick(clock.morphT); /* the packing's wave needs the morph's clock, to work out the morph some seconds ago (js/packing.js) */

  if(!still)fbSet(clock.time,notes.lv,notes.mv,notes.hv,notes.bt,calm); /* the Fabric's waves, from the clock and the sound; Hold still leaves them where they are (js/fabric.js) */

  /* flying */
  measure(notes);
  scrubFollow();
  midiFrame(notes);
  steering(notes,journey&&jMove==="travel"&&!still&&!lapOn());
  if(journey&&started&&!still&&!lapOn()){ /* Journey waits while a loop is flown */
    if(notes.travel&&!doorSteer(notes))autopilot(notes); /* a doorway ahead with a clear way to it is steered into, and the autopilot left out (js/doors.js) */
    stepJourney(dt);
  }
  turn(notes);
  move(notes);
  stepZoom(notes);
  flightFrame(notes); /* a recorded flight being played puts the camera on its path; one being recorded notes it */
  scoreFrame(notes); /* a score's camera take puts the camera on its path (js/scoreplay.js) */
  lapFrame(notes); /* a loop being flown puts the camera on its path (js/lap.js) */
  keepAbove(notes); /* over the Fabric the camera is kept above the cloth, which rises under it as a wave passes */
  stepDoor(notes); /* a doorway: opened, closed, and gone through (js/doors.js) */
  if(landMode){
    if(!still&&!lapOn())stepTide(notes); /* the land's water rises and falls with the low end of the sound; it stands where it is while the picture is held or a loop is flown */
    moveLand(notes);
  }
  stepOrb(notes);
  sparkFrame(notes);stepSpark(notes);
  stepFlits(notes);
  stepGarden(notes); /* which of the garden's plants are near, and how grown */
  stepTogether(notes); /* flying together: say where this camera is, and place the others */
  stepLightWave(notes); /* the bands of light that run outward on the beat (js/lightwave.js) */
  stepRibbons(notes); /* the lines of light left behind the camera and behind friends (js/ribbons.js) */
  stepDance(notes); /* the stick figures of the dancing overlays keep time and take up their poses (js/dance.js) */
  stepEye(notes); /* the eye blinks, looks the way the view turns, and its pupil opens with the sound (js/eye.js) */
  musicFollowsSpeed(notes.spN);

  /* drawing */
  easePalette(dt);
  videoFrame(notes);
  stillAim(notes);
  drawScene(notes);
  stillBlend();
  drawTrails(notes);
  drawBloom(notes);
  drawFinal(notes);
  pickFrame(); /* the list buttons say what is chosen */
  pictureFrame(); /* Save picture takes the frame now, while it is still on the canvas */
  lapShot(); /* a loop being recorded is handed the frame */
  photoFrame(); /* photo mode: a large picture is saved once it has settled (js/photo.js) */
  studioFrame(); /* the composing screen writes down what was changed by hand, and draws its timeline (js/studio.js) */
  statsEnd(rawDt);
}

/* What this file does when the app starts. main.js calls each file's init in turn. */
export function init(){
$("enter").addEventListener("click",function(){begin(true)});
$("enterQuiet").addEventListener("click",function(){begin(false)});
$("enterLearn").addEventListener("click",function(){begin(false);openLearn();});

/* a press on the start card before the app had loaded was kept by the page (index.html): answer it now */
var early=window.mfEarly,eb=early?$(early):null;
if(eb){window.mfEarly="";if(eb.getAttribute("data-was"))eb.textContent=eb.getAttribute("data-was");setTimeout(function(){eb.click()},0);}
last=performance.now();
canvas.addEventListener("webglcontextlost",function(e){e.preventDefault();detailLower();errBox.textContent="The graphics context was lost. Reload the page to continue. It will start less sharp.";});
if(fellBack)toast("The last visit stopped while starting, so the picture starts less sharp.");
requestAnimationFrame(tick);
}

/* for the test tools and the browser console: every name in this file; the ones that can change have a getter and a setter */
export const __dbg={begin, notes, frame, loopTick:tick, get started(){return started},set started(v){started=v}, get last(){return last},set last(v){last=v}};
