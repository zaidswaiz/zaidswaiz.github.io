// The same search gives the hand-written pilot a fair chance: its gains are tuned on the hard course too.
import {Course,dice} from '../course.js'; import {autopilot,exam,gains} from '../autopilot.js'
const hard={gap:1.1,step:3,gust:1.2}, c=new Course(hard), r=dice(5), T=Array.from({length:60},(_,i)=>1000+i)

let best=gains,B=exam(c,autopilot(best),T.slice(0,30)); console.log('start',JSON.stringify(B))
const t0=Date.now()
while (Date.now()-t0<400000){const s=.1+.3*r();const g=Object.fromEntries(Object.entries(best).map(([k,v])=>[k,r()<.35?v+(Math.abs(v)*s+.02)*r.normal():v])); const e=exam(c,autopilot(g),T.slice(0,30)); if(e.points>B.points){best=g;B=e;console.log(((Date.now()-t0)/1000)|0,JSON.stringify(B))}}
console.log(JSON.stringify(best)); console.log('fresh',JSON.stringify(exam(c,autopilot(best),Array.from({length:60},(_,i)=>9000+i))))
