/* The curved world (Hyperbolic): a space with more room in it than there should be, filled with cubes that meet five
   round every edge where ordinary cubes meet four.

   Such a space cannot be laid out in the app's ordinary coordinates, so it is drawn the other way about: the camera
   stays at the middle of a ball of radius 1 that holds the whole space (the Poincare ball: straight lines through the
   middle are straight in the space too, and angles are true everywhere), and the world is moved past it. Where the
   world is, is one matrix, G, which takes a place in the camera's ball to the same place among the cubes. Places are
   moved as four numbers (x, y, z, w with x*x + y*y + z*z - w*w = -1), for which every move, turn and mirror of the
   space is a matrix. A length in the app's units is half the usual length of such a space, so that near the camera
   one unit of the ball is one unit of length.

   Each frame the little way the camera has flown (hyStep) is taken into G and the camera put back at the middle; G
   is then mirrored back into the cube round the origin, which changes nothing that shows, since the cubes are each
   other's mirror images, and keeps its numbers small. The shader has the same G (uHy) and the same distance (the
   world's map in js/worlds.js; hyD here).

   Nothing here touches the page, so the test tools can run it. */
export const HY_SH=0.5558929703,HY_CH=1.1441228056; /* the sinh and cosh of how far a cube's wall is from its middle: sinh squared is the cosine of a fifth of a turn, which is what makes five meet at an edge */
export const HY_C=0.3090169944;                     /* that cosine */
export const HY_VX=0.8994537199,HY_VW=1.8512295868; /* a cube's corner, as four numbers (x, x, x, w) */
export const HY_FOLDS=10;   /* mirrorings tried to bring a place into the cube round the origin */
export const HY_EDGE=0.05,HY_BALL=0.15,HY_WALL=0.03; /* the bars' and corner balls' radius and the walls' half thickness, in the space's usual lengths (twice the app's) */
export const HY_FAR=0.5;    /* the furthest from the middle of its ball the camera may be found in one frame */
export const HY_RIM=0.996;  /* the square of how near the ball's edge a place may be: beyond it, it is taken to be there */
export const hy={G:new Float64Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1])}; /* row by row */

function asinh(x){return Math.log(x+Math.sqrt(x*x+1));}
/* the window's radius, by the morph */
export function hyWin(m){return 0.42+0.14*m;}
/* The distance, in the space's usual lengths, from a place v (four numbers, already inside the cube round the origin
   and made positive) to the shapes: a thin wall on each face with a round window, a bar along each edge, a ball at
   each corner. Also which was nearest (kind: 0 wall, 1 bar, 2 ball), for the tests. */
export function hyShape(v,m,out){
  var R=hyWin(m),x=v[0],y=v[1],z=v[2],w=v[3],sx=x*HY_CH-w*HY_SH,sy=y*HY_CH-w*HY_SH,sz=z*HY_CH-w*HY_SH,k=1/(1-HY_C*HY_C);
  var d=Math.max(asinh(Math.abs(sx))-HY_WALL,R-asinh(Math.sqrt(y*y+z*z))),kind=0,e;
  d=Math.min(d,Math.max(asinh(Math.abs(sy))-HY_WALL,R-asinh(Math.sqrt(x*x+z*z))),Math.max(asinh(Math.abs(sz))-HY_WALL,R-asinh(Math.sqrt(x*x+y*y))));
  e=asinh(Math.sqrt(Math.min(sx*sx+2*HY_C*sx*sy+sy*sy,sy*sy+2*HY_C*sy*sz+sz*sz,sz*sz+2*HY_C*sz*sx+sx*sx)*k))-HY_EDGE;
  if(e<d){d=e;kind=1;}
  e=w*HY_VW-HY_VX*(x+y+z);e=Math.log(e+Math.sqrt(Math.max(e*e-1,0)))-HY_BALL;
  if(e<d){d=e;kind=2;}
  if(out)out.kind=kind;
  return d;
}
/* Bring four numbers into the cube round the origin by mirroring, in place. Returns how many times round it went, or -1 if it did not get there. */
export function hyFold(v){
  var i,s,n=-1;
  for(i=0;i<HY_FOLDS;i++){
    v[0]=Math.abs(v[0]);v[1]=Math.abs(v[1]);v[2]=Math.abs(v[2]);
    if(Math.max(v[0],v[1],v[2])*HY_CH-v[3]*HY_SH<=0){n=i;break;}
    s=v[0]*HY_CH-v[3]*HY_SH;if(s>0){v[0]-=2*s*HY_CH;v[3]-=2*s*HY_SH;}
    s=v[1]*HY_CH-v[3]*HY_SH;if(s>0){v[1]-=2*s*HY_CH;v[3]-=2*s*HY_SH;}
    s=v[2]*HY_CH-v[3]*HY_SH;if(s>0){v[2]-=2*s*HY_CH;v[3]-=2*s*HY_SH;}
  }
  v[0]=Math.abs(v[0]);v[1]=Math.abs(v[1]);v[2]=Math.abs(v[2]);
  /* largest first: five cubes round an edge means the cubes' mirrors include the ones that swap two axes, so a place can come home with its numbers in any order, and only sorted is it one place */
  if(v[0]<v[1]){s=v[0];v[0]=v[1];v[1]=s;}
  if(v[1]<v[2]){s=v[1];v[1]=v[2];v[2]=s;}
  if(v[0]<v[1]){s=v[0];v[0]=v[1];v[1]=s;}
  v[3]=Math.sqrt(1+v[0]*v[0]+v[1]*v[1]+v[2]*v[2]); /* the sums leave it a hair off the sheet the four numbers live on */
  return n;
}
/* The world's distance at a place in the camera's ball, as the shader's map gives it: how far a straight step in the
   ball may safely go. G is the matrix to use (hy.G if not given). */
const hv=[0,0,0,0];
export function hyD(x,y,z,m,G){
  var r2=x*x+y*y+z*z,k,d,T,r,ok;
  G=G||hy.G;
  if(r2>HY_RIM){k=Math.sqrt(HY_RIM/r2);x*=k;y*=k;z*=k;r2=HY_RIM;}
  k=1/(1-r2);x*=2*k;y*=2*k;z*=2*k;T=(1+r2)*k;
  hv[0]=G[0]*x+G[1]*y+G[2]*z+G[3]*T;hv[1]=G[4]*x+G[5]*y+G[6]*z+G[7]*T;hv[2]=G[8]*x+G[9]*y+G[10]*z+G[11]*T;hv[3]=G[12]*x+G[13]*y+G[14]*z+G[15]*T;
  ok=hyFold(hv);
  d=hyShape(hv,m);
  if(ok<0)d=Math.min(d,0.15); /* too far off to be brought home: go carefully (it is in the fog) */
  T=1-2/(Math.exp(d)+1);r=Math.sqrt(r2);
  return 0.9*T*(1-r2)/(1+r*T);
}
/* The matrix that carries the middle of the ball to the place p in it, keeping directions as they are (into B, 16 numbers row by row). */
export function hyBoost(p,B){
  var r=Math.hypot(p[0],p[1],p[2]),i,j,ux,uy,uz,ch,sh,u;
  for(i=0;i<16;i++)B[i]=i%5===0?1:0;
  if(r<1e-12)return B;
  u=[p[0]/r,p[1]/r,p[2]/r];ch=(1+r*r)/(1-r*r);sh=2*r/(1-r*r);
  for(i=0;i<3;i++){for(j=0;j<3;j++)B[4*i+j]+=(ch-1)*u[i]*u[j];B[4*i+3]=sh*u[i];B[12+i]=sh*u[i];}
  B[15]=ch;
  return B;
}
function mul(A,B,O){
  var i,j,t=new Float64Array(16);
  for(i=0;i<4;i++)for(j=0;j<4;j++)t[4*i+j]=A[4*i]*B[j]+A[4*i+1]*B[4+j]+A[4*i+2]*B[8+j]+A[4*i+3]*B[12+j];
  for(i=0;i<16;i++)O[i]=t[i];
}
/* Make G a true matrix of the space again after many small sums: its columns at right angles and of length one, by the space's own measure. */
export function hyTrue(G){
  var c,b,i,s,q=function(a,b2){return G[a]*G[b2]+G[4+a]*G[4+b2]+G[8+a]*G[8+b2]-G[12+a]*G[12+b2];};
  s=Math.sqrt(-q(3,3));for(i=0;i<4;i++)G[4*i+3]/=s;
  for(c=0;c<3;c++){
    s=q(c,3);for(i=0;i<4;i++)G[4*i+c]+=s*G[4*i+3];
    for(b=0;b<c;b++){s=q(c,b);for(i=0;i<4;i++)G[4*i+c]-=s*G[4*i+b];}
    s=Math.sqrt(q(c,c));for(i=0;i<4;i++)G[4*i+c]/=s;
  }
}
/* Mirror G back until the camera is in the cube round the origin. Nothing that shows changes. Returns how many mirrorings it took. */
export function hyHome(G){
  var n=0,k,i,j,sg,s,r=[0,0,0,0];
  for(k=0;k<12;k++){
    for(i=0;i<3;i++){
      sg=G[4*i+3]<0?-1:1;s=sg*G[4*i+3]*HY_CH-G[15]*HY_SH;
      if(s>1e-9){
        for(j=0;j<4;j++)r[j]=sg*HY_CH*G[4*i+j]-HY_SH*G[12+j];
        for(j=0;j<4;j++){G[4*i+j]-=2*sg*HY_CH*r[j];G[12+j]-=2*HY_SH*r[j];}
        n++;break;
      }
    }
    if(i===3)break;
  }
  return n;
}
/* A step of the frame, in move: the camera has flown to pos in its ball. Take that into G, put the camera back at the
   middle, and return the way it went (three numbers, for whatever else has a place in the ball), or null if it has not moved. */
const hB=new Float64Array(16);
export function hyStep(pos){
  var d=[+pos[0]||0,+pos[1]||0,+pos[2]||0],r=Math.hypot(d[0],d[1],d[2]),i;
  pos[0]=pos[1]=pos[2]=0;
  if(!(r>=1e-12))return null;
  if(r>HY_FAR){d[0]*=HY_FAR/r;d[1]*=HY_FAR/r;d[2]*=HY_FAR/r;} /* whatever put the camera so far off in one frame (a friend's place, a link's): it goes that way, but no further than this */
  mul(hy.G,hyBoost(d,hB),hy.G);hyHome(hy.G);hyTrue(hy.G);
  for(i=0;i<16;i++)if(!isFinite(hy.G[i])){hyReset();break;}
  return d;
}
/* Something else with a place in the ball, q, after the camera has gone the way d and been put back at the middle: where it is now. In place. */
export function hyCarry(q,d){
  var r2=q[0]*q[0]+q[1]*q[1]+q[2]*q[2],k,x,y,z,T,B,a,b,c,w;
  if(r2>HY_RIM){k=Math.sqrt(HY_RIM/r2);q[0]*=k;q[1]*=k;q[2]*=k;r2=HY_RIM;}
  k=1/(1-r2);x=2*k*q[0];y=2*k*q[1];z=2*k*q[2];T=(1+r2)*k;
  B=hyBoost([-d[0],-d[1],-d[2]],new Float64Array(16));
  a=B[0]*x+B[1]*y+B[2]*z+B[3]*T;b=B[4]*x+B[5]*y+B[6]*z+B[7]*T;c=B[8]*x+B[9]*y+B[10]*z+B[11]*T;w=B[12]*x+B[13]*y+B[14]*z+B[15]*T;
  q[0]=a/(1+w);q[1]=b/(1+w);q[2]=c/(1+w);
  return q;
}
/* Begin again: the camera at the middle of a cube, a little off its centre so that no two ways look alike. */
export function hyReset(){
  var i;for(i=0;i<16;i++)hy.G[i]=i%5===0?1:0;
  mul(hy.G,hyBoost([0.03,0.02,0.045],hB),hy.G);
}
/* G for the shader: sixteen numbers, column by column. */
const hU=new Float32Array(16);
export function hyUniform(){
  var i,j;for(i=0;i<4;i++)for(j=0;j<4;j++)hU[4*j+i]=hy.G[4*i+j];
  return hU;
}

/* for the test tools and the browser console: every name in this file; the ones that can change have a getter and a setter */
export const __dbg={HY_FAR, HY_SH, HY_CH, HY_C, HY_VX, HY_VW, HY_FOLDS, HY_EDGE, HY_BALL, HY_WALL, HY_RIM, hy, hyWin, hyShape, hyFold, hyD, hyBoost, hyTrue, hyHome, hyStep, hyCarry, hyReset, hyUniform};
