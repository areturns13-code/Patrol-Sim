import assert from 'node:assert';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../logic.js');
let n=0; const ok=(name,fn)=>{fn();n++;console.log('✓',name);};

ok('8 call types with codes',()=>{assert.equal(L.CALL_TYPES.length,8);
  assert.ok(L.CALL_TYPES.every(c=>c.code.startsWith('10-')&&c.base>0&&c.time>0));});
ok('calls spawn on roads, away from player, named street',()=>{
  const rng=L.seeded(42), player={x:300,y:300};
  for(let i=0;i<60;i++){const c=L.makeCall(rng,player,i);
    assert.ok(L.isOnRoad(c.x,c.y),`off road ${c.x},${c.y}`);
    assert.ok(c.street.includes('&')); assert.equal(c.status,'active');}});
ok('seeded rng deterministic',()=>{const a=L.seeded(7),b=L.seeded(7);
  assert.equal(a(),b());assert.equal(a(),b());});
ok('snapToRoad lands on road',()=>{for(const [x,y] of [[10,10],[500,700],[2399,1799],[123,456]]){
  const p=L.snapToRoad(x,y); assert.ok(L.isOnRoad(p.x,p.y));}});
ok('score: faster = more, damage = less, floor 25',()=>{
  const c={reward:150};
  assert.ok(L.scoreCall(c,60,0)>L.scoreCall(c,5,0));
  assert.ok(L.scoreCall(c,60,20)<L.scoreCall(c,60,0));
  assert.equal(L.scoreCall({reward:10},0,999),25);});
ok('ranks progress',()=>{assert.equal(L.rankFor(0).name,'Cadet');
  assert.equal(L.rankFor(900).name,'Senior Officer');
  assert.equal(L.rankFor(99999).name,'Chief');
  assert.equal(L.rankFor(0).next.name,'Officer');});
ok('car accelerates, steers, reverses, stays in world',()=>{
  const car={x:600,y:600,angle:0,speed:0};
  for(let i=0;i<120;i++) L.stepCar(car,{throttle:1,steer:0},1/60);
  assert.ok(car.speed>200&&car.x>700);
  const a0=car.angle;
  for(let i=0;i<60;i++) L.stepCar(car,{throttle:1,steer:1},1/60);
  assert.ok(car.angle>a0);
  const car2={x:600,y:600,angle:0,speed:0};
  for(let i=0;i<120;i++) L.stepCar(car2,{throttle:-1,steer:0},1/60);
  assert.ok(car2.speed<0&&car2.x<600);
  const car3={x:30,y:30,angle:Math.PI,speed:400};
  for(let i=0;i<300;i++) L.stepCar(car3,{throttle:1,steer:0},1/60);
  assert.ok(car3.x>=34&&car3.y>=34);});
ok('handbrake slows faster than drag',()=>{
  const a={x:600,y:600,angle:0,speed:300},b={...a};
  for(let i=0;i<60;i++){L.stepCar(a,{throttle:0,steer:0},1/60);
    L.stepCar(b,{throttle:0,steer:0,handbrake:true},1/60);}
  assert.ok(b.speed<a.speed);});
ok('fmtTime + mph',()=>{assert.equal(L.fmtTime(65),'1:05');
  assert.equal(L.fmtTime(0),'0:00');assert.ok(L.mph(430)>90);});
import fs from 'node:fs';
ok('3D Babylon scene: city, car, traffic, marker, cameras, touch',()=>{
  const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  for(const s of ['BABYLON.Engine','ShadowGenerator','makeCar','lightbar','traffic','peds','marker','camMode','toggleLights','tryHandle','drawMinimap','demo'])
    assert.ok(app.includes(s),s);
  assert.ok(html.includes('vendor/babylon.js'));
  assert.ok(html.includes('PATROL SIM 3D'));
  assert.ok(!/placeholder|TODO/i.test(app));
});
ok('vehicle database: Sheriff green/white Caprice+Explorer, Police black/white, Motor Pool',()=>{
  const db=JSON.parse(fs.readFileSync(new URL('../vehicles.json',import.meta.url),'utf8'));
  assert.equal(db.vehicles.length,12);
  assert.deepEqual(db.departments.map(d=>d.id),['sheriff','police','motorpool']);
  assert.deepEqual(db.categories.map(c=>c.id),['sedan','suv','truck','van']);
  const byId=Object.fromEntries(db.vehicles.map(v=>[v.id,v]));
  for(const id of ['sheriff-caprice','sheriff-explorer']){
    assert.equal(byId[id].dept,'sheriff');
    assert.ok(byId[id].primary[1]>0.35&&byId[id].primary[0]<0.1,'green');
    assert.ok(byId[id].secondary.every(c=>c>0.9),'white doors');}
  for(const id of ['police-caprice','police-explorer']){
    assert.equal(byId[id].dept,'police');
    assert.ok(byId[id].primary.every(c=>c<0.1),'black');
    assert.ok(byId[id].secondary.every(c=>c>0.9),'white doors');}
  assert.equal(db.vehicles.filter(v=>v.dept==='motorpool').length,4);
  for(const v of db.vehicles) assert.ok(v.speed&&v.handling&&v.durability&&v.body);
  const js=fs.readFileSync(new URL('../vehicles.js',import.meta.url),'utf8');
  assert.ok(js.includes('sheriff-explorer')&&js.includes('police-caprice'));
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  for(const s of ['Motor Pool','deptTabs','catTabs','vehGrid','Sheriff','Police'])
    assert.ok(html.includes(s),s);
});
ok('backend TS/Python/Rust/Go/Lua same vehicle API',()=>{
  const files={'typescript/server.ts':'typescript','python/server.py':'python',
    'rust/main.rs':'rust','go/main.go':'go','lua/server.lua':'lua'};
  for(const [f,lang] of Object.entries(files)){
    const s=fs.readFileSync(new URL('../backend/'+f,import.meta.url),'utf8');
    for(const r of ['/health','/vehicles','/categories','/departments','patrol-vehicles',lang])
      assert.ok(s.includes(r),f+' '+r);
  }
  for(const f of ['go/vehicles.go','rust/vehicles.rs','lua/vehicles.lua']){
    const s=fs.readFileSync(new URL('../backend/'+f,import.meta.url),'utf8');
    assert.ok(s.includes('sheriff-caprice')&&s.includes('police-explorer'),f);
  }
});
console.log(`\n${n}/${n} tests pass`);
