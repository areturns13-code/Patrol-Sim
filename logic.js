// Patrol Sim — pure game logic (original). Works in browser + Node tests.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PatrolLogic = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const WORLD = { w: 2400, h: 1800, roadEvery: 300, roadW: 92 };
  const CALL_TYPES = [
    { id:'speeding', title:'Speeding vehicle', code:'10-50', icon:'🚗', base:120, time:75, desc:'A driver is speeding through the area. Get there and make the stop.' },
    { id:'accident', title:'Traffic accident', code:'10-45', icon:'💥', base:180, time:90, desc:'Two cars collided. Secure the scene and help drivers.' },
    { id:'disturbance', title:'Disturbance', code:'10-10', icon:'📣', base:150, time:80, desc:'Loud disturbance reported. Calm things down.' },
    { id:'stolen', title:'Stolen vehicle report', code:'10-30', icon:'🔍', base:200, time:100, desc:'Owner reports a stolen vehicle. Take the report and search.' },
    { id:'alarm', title:'Store alarm', code:'10-90', icon:'🚨', base:170, time:70, desc:'Silent alarm at a store. Check the building.' },
    { id:'assist', title:'Motorist assist', code:'10-46', icon:'🛠️', base:100, time:110, desc:'A motorist is stranded. Help them get moving.' },
    { id:'suspicious', title:'Suspicious person', code:'10-37', icon:'👀', base:140, time:85, desc:'Suspicious person reported nearby. Investigate.' },
    { id:'traffic', title:'Broken traffic light', code:'10-47', icon:'🚦', base:110, time:95, desc:'Traffic light is out. Direct traffic at the intersection.' },
  ];
  const STREETS_X = ['Palm Ave','Main St','Oak St','Harbor Blvd','Sunset Dr','Bay St','Pine St','River Rd'];
  const STREETS_Y = ['1st St','2nd St','3rd St','4th St','5th St','6th St','7th St'];
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function seeded(seed){let s=seed>>>0||1;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
  function streetName(x,y){
    const xi=clamp(Math.round(x/WORLD.roadEvery),0,STREETS_X.length-1);
    const yi=clamp(Math.round(y/WORLD.roadEvery),0,STREETS_Y.length-1);
    return STREETS_X[xi]+' & '+STREETS_Y[yi];
  }
  // Snap a point to the nearest road centre so calls are reachable by car.
  function snapToRoad(x,y){
    const rx=Math.round(x/WORLD.roadEvery)*WORLD.roadEvery;
    const ry=Math.round(y/WORLD.roadEvery)*WORLD.roadEvery;
    if(Math.abs(x-rx)<Math.abs(y-ry)) return {x:clamp(rx,0,WORLD.w),y:clamp(y,60,WORLD.h-60)};
    return {x:clamp(x,60,WORLD.w-60),y:clamp(ry,0,WORLD.h)};
  }
  function makeCall(rng, player, id){
    const type=CALL_TYPES[Math.floor(rng()*CALL_TYPES.length)];
    let p,tries=0;
    do{ p=snapToRoad(120+rng()*(WORLD.w-240),120+rng()*(WORLD.h-240)); tries++; }
    while(player && dist(p,player)<420 && tries<20);
    return { id:id||1, type:type.id, title:type.title, code:type.code, icon:type.icon,
      desc:type.desc, x:p.x, y:p.y, street:streetName(p.x,p.y),
      reward:type.base, timeLeft:type.time, timeTotal:type.time, status:'active' };
  }
  function scoreCall(call, secondsLeft, damageTaken){
    const timeBonus=Math.max(0,Math.round(secondsLeft))*2;
    const damagePenalty=Math.max(0,Math.round(damageTaken||0))*3;
    return Math.max(25, call.reward + timeBonus - damagePenalty);
  }
  function rankFor(xp){
    const ranks=[[0,'Cadet'],[300,'Officer'],[800,'Senior Officer'],[1500,'Corporal'],[2500,'Sergeant'],[4000,'Lieutenant'],[6500,'Captain'],[10000,'Chief']];
    let r=ranks[0][1],next=null;
    for(let i=0;i<ranks.length;i++){ if(xp>=ranks[i][0]){r=ranks[i][1];next=ranks[i+1]?{name:ranks[i+1][1],at:ranks[i+1][0]}:null;} }
    return {name:r,next};
  }
  // Arcade car physics step. input: {throttle:-1..1, steer:-1..1, handbrake:bool}
  function stepCar(car, input, dt){
    const accel=260, maxF=430, maxR=-150, grip=2.6;
    if(input.throttle>0) car.speed+=accel*input.throttle*dt;
    else if(input.throttle<0) car.speed+= (car.speed>10? -420: -170)*Math.abs(input.throttle)*dt;
    car.speed-=car.speed*(input.handbrake?2.2:0.55)*dt; // drag
    if(Math.abs(car.speed)<2 && !input.throttle) car.speed=0;
    car.speed=clamp(car.speed,maxR,maxF);
    const steerAuthority=clamp(Math.abs(car.speed)/140,0,1)*(input.handbrake?1.7:1);
    car.angle+=input.steer*grip*steerAuthority*dt*Math.sign(car.speed||1);
    car.x+=Math.cos(car.angle)*car.speed*dt;
    car.y+=Math.sin(car.angle)*car.speed*dt;
    car.x=clamp(car.x,34,WORLD.w-34); car.y=clamp(car.y,34,WORLD.h-34);
    return car;
  }
  function isOnRoad(x,y){
    const mx=((x%WORLD.roadEvery)+WORLD.roadEvery)%WORLD.roadEvery;
    const my=((y%WORLD.roadEvery)+WORLD.roadEvery)%WORLD.roadEvery;
    const half=WORLD.roadW/2;
    return mx<half||mx>WORLD.roadEvery-half||my<half||my>WORLD.roadEvery-half;
  }
  function fmtTime(s){s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
  function mph(speed){return Math.round(Math.abs(speed)*0.22);}
  return {WORLD,CALL_TYPES,clamp,dist,seeded,streetName,snapToRoad,makeCall,scoreCall,rankFor,stepCar,isOnRoad,fmtTime,mph};
});
