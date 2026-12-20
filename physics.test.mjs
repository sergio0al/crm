import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {makeTrack,Race,clamp,wrap} from './race.js'
import {cars,paints} from './cars.js'
import {sprint} from './garage.js'
import {BotRace,Profile,levels} from './career.js'
import {Room,rank,validPose} from './network.js'
const dt=1/120
const gas={gas:true,turn:0,hand:false}
test('Launch slides into the first right-hander and recovers without hitting a wall',()=>{
  const car=new Race(makeTrack())
  let angle=0
  for(let i=0;i<305;i++){
    car.step(dt,{...gas,turn:i>=88&&i<157?1:0})
    assert.equal(car.impact,0)
    if(i>100)angle=Math.max(angle,Math.abs(wrap(car.angle-Math.atan2(car.vx,-car.vz))))
  }
  assert.ok(angle>Math.PI/6)
  assert.ok(car.slip<1)
})
test('Handbrake increases slip, countersteering restores grip',()=>{
  const cars=[new Race(makeTrack()),new Race(makeTrack())]
  for(const [i,c] of cars.entries()){
    c.recover()
    c.vx=-20
    for(let n=0;n<75;n++)c.step(dt,{...gas,turn:1,hand:!!i})
  }
  const drift=c=>Math.abs(wrap(c.angle-Math.atan2(c.vx,-c.vz)))
  assert.ok(drift(cars[1])>drift(cars[0])+.14)
  const before=drift(cars[1])
  for(let i=0;i<42;i++)cars[1].step(dt,{...gas,turn:-1})
  assert.ok(drift(cars[1])<before)
})
test('Going backwards and returning to the line does not count as a lap',()=>{
  const c=new Race(makeTrack())
  c.grid(0)
  for(let i=0;i<90;i++)c.step(dt,{turn:0,brake:true})
  for(let i=0;i<180;i++)c.step(dt,gas)
  assert.equal(c.lap,1)
  assert.ok(c.progress>0&&c.progress<.1)
})
test('Generated circuits stay continuous and match the timing gates',()=>{
  for(let i=0;i<60;i++){
    const t=makeTrack(i*819817)
    assert.ok(Math.abs(t.at(t.finish).x-19)<1e-8)
    assert.ok(Math.abs(t.at(t.finish).z+32)<1e-8)
    for(let s=0;s<t.length;s+=.9){
      const p=t.at(s), q=t.at(s+.9)
      assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.901)
      assert.ok(t.nearest(p.x,p.z).distance<.001)
    }
  }
})
function automaticLap(c){
  const first=c.lap
  for(let i=0;i<120*65&&c.lap===first;i++){
    const p=c.track.at(c.road.s+Math.max(7,c.speed*.55))
    const e=wrap(Math.atan2(p.x-c.x,c.z-p.z)-c.angle)
    c.step(dt,{turn:clamp(e*3.3,-1,1),gas:true,hand:Math.abs(e)>.51&&c.speed>19})
  }
  assert.equal(c.lap,first+1)
  return c.last
}
test('All grid positions can complete full laps on different tracks',()=>{
  for(const seed of [0,5,131,5402,22352153,80000000]){
    const t=makeTrack(seed)
    for(let i=0;i<4;i++){
      const c=new Race(t)
      c.grid(i)
      const a=automaticLap(c), b=automaticLap(c)
      assert.ok(Math.min(a,b)>12)
      assert.equal(c.best,Math.min(a,b))
    }
  }
})

test('Every garage model reaches its rated speed, has a distinct sprint and finishes a lap',()=>{
  const track=makeTrack()
  const times=new Set()
  for(const spec of cars){
    times.add(sprint(spec).toFixed(2))
    const c=new Race(track,false,spec)
    c.grid(0)
    for(let i=0;i<1800;i++){
      // Reuse a flat section as a straight test strip.
      c.z=-32
      c.road=track.nearest(c.x,c.z)
      c.step(dt,gas)
    }
    assert.ok(Math.abs(c.speed*3.6-spec.top)<.1)
    c.recover()
    assert.equal(c.engine.spec,spec)
    const lap=new Race(track,false,spec)
    lap.grid(0)
    automaticLap(lap)
  }
  assert.equal(times.size,cars.length)
})
test('Drift ratings predict measured lateral slip and engines have different voices',()=>{
  const track=makeTrack()
  let slip=0
  for(const spec of [...cars].sort((a,b)=>a.drift-b.drift)){
    const c=new Race(track,false,spec)
    c.grid(0)
    c.vz=19
    for(let i=0;i<55;i++)c.step(dt,{...gas,turn:1})
    assert.ok(c.slip>slip)
    slip=c.slip
  }
  assert.equal(new Set(cars.map(c=>c.pitch)).size,cars.length)
  assert.equal(new Set(cars.map(c=>c.wave.join(','))).size,cars.length)
})

// Replace only PeerJS transport, exercising the same message handlers as WebRTC.
const peers=new Map()
class Channel extends EventEmitter{
  open=true
  bufferSize=0
  send(msg){const copy=structuredClone(msg);queueMicrotask(()=>this.other.emit('data',copy))}
  close(){this.open=false;this.emit('close');this.other.emit('close')}
}
class FakePeer extends EventEmitter{
  constructor(id){
    super()
    this.id=id
    peers.set(id,this)
    queueMicrotask(()=>this.emit('open',id))
  }
  connect(id){
    const c=new Channel(),d=new Channel()
    c.other=d;d.other=c
    peers.get(id).emit('connection',d)
    queueMicrotask(()=>c.emit('open'))
    return c
  }
  destroy(){peers.delete(this.id)}
}
const flush=()=>new Promise(resolve=>setImmediate(resolve))
test('4 peers share the course, results, timeout and rematch',async t=>{
  const hooks={lobby(){},start(){},left(){},results(){},error:assert.fail}
  const host=new Room('Host','',hooks,FakePeer)
  const rooms=[host]
  t.after(()=>rooms.forEach(r=>r.close()))
  await flush()
  for(let i=1;i<=3;i++)rooms.push(new Room('P'+i,host.code,hooks,FakePeer,i,i+1))
  await flush()
  assert.equal(host.players.length,4)
  host.laps=5;host.seed=5402;host.lobby();host.start()
  await flush()
  const finish=[137,132,142,146]
  for(const [slot,r] of rooms.entries()){
    assert.equal(r.laps,5)
    assert.equal(r.seed,5402)
    assert.equal(r.slot,slot)
    assert.deepEqual(r.players.map(p=>p.model),[0,1,2,3])
    assert.deepEqual(r.players.map(p=>p.paint),[0,2,3,4])
    assert.equal(r.phase,'race')
    r.update(90,{x:19,z:-32,vx:0,vz:0,a:3.14,progress:5,time:finish[slot]})
  }
  await flush()
  for(const r of rooms){
    assert.equal(r.phase,'results')
    assert.deepEqual(rank(r.players,r.poses).map(p=>p.slot),[1,0,2,3])
  }
  host.rematch()
  await flush()
  assert.ok(rooms.every(r=>r.phase==='lobby'))
  host.start()
  await flush()
  assert.ok(rooms.every(r=>r.round===2 && !Object.keys(r.poses).length))
  host.update(150,{x:18,z:-32,vx:0,vz:0,a:3.1,progress:5,time:138})
  host.startAt-=31000
  host.checkFinish()
  await flush()
  assert.ok(rooms.every(r=>r.phase==='results'))
  assert.ok(!validPose({x:NaN}))
})

import {collide,Contacts} from './contacts.js'
import {Engine} from './race.js'
test('Manual transmission holds first at the limiter, then accelerates in second',()=>{
  const c=new Race(makeTrack(),true)
  c.grid(0)
  c.engine.shift(-1)
  for(let i=0;i<180;i++)c.step(dt,gas)
  assert.equal(c.engine.indicator,'1')
  assert.ok(c.speed>10 && c.speed<11.1)
  const rpm=c.engine.rpm
  c.engine.shift(1)
  assert.ok(c.engine.cut>0)
  for(let i=0;i<18;i++)c.step(dt,gas)
  assert.equal(c.engine.indicator,'2')
  assert.ok(c.engine.rpm<rpm-800)
  for(let i=0;i<38;i++)c.step(dt,gas)
  assert.ok(c.speed>14)
  c.engine.shift(-1)
  assert.equal(c.engine.indicator,'1')
  assert.ok(c.engine.thrust(c.speed)<0)
})
test('Manual gears, reverse, recovery and switching modes share the same engine state',()=>{
  const c=new Race(makeTrack(),true)
  c.grid(0)
  for(let i=0;i<6;i++)c.engine.shift(1)
  for(let i=0;i<60;i++)c.step(dt,gas)
  assert.equal(c.engine.indicator,'4')
  c.recover()
  assert.equal(c.engine.indicator,'1')
  assert.equal(c.engine.manual,true)
  for(let i=0;i<50;i++)c.step(dt,{brake:true,turn:0})
  assert.equal(c.engine.indicator,'R')
  c.engine.shift(1)
  assert.equal(c.engine.gear,0)
  c.engine.manual=false
  for(let i=0;i<150;i++)c.step(dt,gas)
  assert.ok(c.engine.gear>0)
  const auto=c.engine.gear
  c.engine.shift(-1)
  assert.equal(c.engine.gear,auto)
})
const pose=(x,z,vx=0,vz=0,a=0)=>({x,z,vx,vz,a,progress:0,time:0})

test('Angled hitboxes separate bumpers and spin off-centre cars',()=>{
  const front=pose(0,0),rear=pose(.63,3,0,-18)
  assert.ok(collide(rear,front))
  assert.ok(front.vz<rear.vz && Math.abs(rear.kick)>0)
  assert.ok(Math.abs(front.vz+rear.vz+18)<1e-8)
  assert.ok(!collide(rear,front))
  assert.ok(!collide(pose(0,0),pose(2,0)))
  assert.ok(collide(pose(0,0),pose(2,0,-9,0,Math.PI/2)))
})
test('Sweep catches fast head-on crossings and excludes recovered and finished trucks',()=>{
  const world=new Contacts()
  const start=[pose(0,-4,0,30),pose(0,4,0,-30)]
  assert.equal(world.step(start,1),null)
  const end=[pose(0,2,0,30),pose(0,-2,0,-30)]
  const hit=world.step(end,1.2)
  assert.ok(hit[0].vz<0 && hit[1].vz>0 && hit[0].z<hit[1].z)
  assert.equal(world.step([pose(0,0),{...pose(0,0),safe:true}],1.3),null)
  assert.equal(world.step([pose(0,0),{...pose(0,0),time:35}],1.4),null)
})
test('Road contact follows individual tyres and slows a truck straddling a kerb',()=>{
  const track=makeTrack()
  const run=x=>{
    const c=new Race(track)
    c.grid(0)
    c.x=x;c.vz=19;c.road=track.nearest(x,c.z)
    for(let i=0;i<32;i++)c.step(dt,gas)
    return c
  }
  const road=run(19),edge=run(25.2),outer=run(25.95)
  assert.equal(road.kerb,0)
  assert.equal(edge.kerb,.5)
  assert.ok(edge.tyres[0]>.1 && edge.tyres[2]===0 && edge.roll<-.05)
  assert.ok(outer.outer>0 && outer.speed<edge.speed && edge.speed<road.speed)
})
test('Engine shifts with hysteresis and drops in pitch on upshift',()=>{
  const e=new Engine()
  for(let i=0;i<90;i++)e.update(9.9,0,true,false,dt)
  const high=e.rpm
  for(let i=0;i<20;i++)e.update(10.2,0,true,false,dt)
  assert.equal(e.gear,1)
  assert.ok(e.rpm<high-900)
  e.update(9.8,0,true,false,dt)
  assert.equal(e.gear,1)
})
test('PeerJS host commits a collision once and discards a late pre-impact update',async t=>{
  const hits=[[],[]]
  const hooks=i=>({lobby(){},start(){},left(){},results(){},error:assert.fail,contact:p=>hits[i].push(p)})
  const host=new Room('A','',hooks(0),FakePeer)
  await flush()
  const guest=new Room('B',host.code,hooks(1),FakePeer)
  t.after(()=>{guest.close();host.close()})
  await flush()
  host.start()
  await flush()
  host.startAt=guest.startAt=Date.now()-1000
  guest.update(100,pose(0,2.95,0,-14))
  await flush()
  host.update(100,pose(0,0))
  guest.update(160,pose(0,2.5,0,-14))
  await flush()
  assert.equal(hits[0].length,1)
  assert.equal(hits[1].length,1)
  assert.equal(guest.ack,1)
  assert.ok(host.poses[1].vz>-10)
  guest.contact(host.poses)
  assert.equal(hits[1].length,1)
})

test('Both levels of the viaduct remain separate, even after recovery',()=>{
  for(let i=0;i<45;i++){
    const t=makeTrack(i*751237)
    const b=t.bridges[1],upper=t.at(b.s),lower=t.at(t.underpass)
    assert.ok(Math.hypot(upper.x-lower.x,upper.z-lower.z)<1e-6)
    assert.equal(lower.y,0)
    assert.equal(upper.y,b.h)
    const a={...pose(upper.x,upper.z,20,0),y:upper.y}
    const other={...pose(lower.x,lower.z,0,20),y:lower.y}
    assert.equal(collide(a,other),false)
    for(const level of [upper,lower]){
      const car=new Race(t)
      car.road=t.nearest(level.x+2,level.z-2,level.s)
      car.recover()
      assert.equal(car.road.y,level.y)
      for(let d=-15;d<=15;d+=.25){
        const p=t.at(level.s+d)
        const onRoad=t.nearest(p.x+p.dz*6,p.z-p.dx*6,level.s)
        assert.ok(Math.abs(onRoad.s-p.s)<.001)
      }
    }
  }
})
test('All new tracks have two continuous ramps, two accessible tunnels and valid network poses',()=>{
  for(const seed of [0,5,131,5402,22352153,80000000]){
    const t=makeTrack(seed)
    assert.ok(t.length>1050)
    for(const b of t.bridges){
      assert.ok(t.at(b.s-b.ramp-b.top-.01).y<.001)
      assert.ok(t.at(b.s+b.ramp+b.top+.01).y<.001)
      assert.equal(t.at(b.s).y,b.h)
    }
    for(const bore of t.tunnels){
      const road=t.nearest(bore.x,bore.z,bore.s)
      assert.ok(road.tunnel&&road.distance<1e-6)
    }
    for(let s=0;s<t.length;s+=.7){
      const p=t.at(s),r=t.nearest(p.x,p.z,s)
      assert.ok(validPose({...pose(p.x,p.z),y:p.y,gx:r.slope*r.dx,gz:r.slope*r.dz}))
    }
  }
})


test('Even the first rival races at speed, drifts, countersteers and finishes with each car',()=>{
  for(let model=0;model<cars.length;model++){
    const r=new BotRace(0,model)
    r.grid(new Race(makeTrack(r.seed),false,cars[model]))
    const bot=r.players[1],c=bot.car
    let peak=0,sliding=0,hand=false,counter=false,firstBend=false,braked=false
    for(let i=0;i<120*85&&!bot.time;i++){
      r.step(dt,{turn:0})
      peak=Math.max(peak,c.speed)
      hand||=bot.hand
      braked||=bot.brake
      if(c.slip>5.2&&c.speed>7){
        sliding+=dt
        if(r.elapsed<4)firstBend=true
        if(!bot.hand&&c.steer*(c.vx*Math.cos(c.angle)+c.vz*Math.sin(c.angle))>0)counter=true
      }
      assert.equal(c.safe,0)
    }
    assert.ok(bot.time>0&&bot.time<80)
    assert.ok(peak*3.6>95)
    assert.ok(sliding>3&&hand&&braked&&firstBend&&counter,c.spec.name)
  }
})

test('Starting, abandoning and restarting never pay. All six levels pay once on finishing',()=>{
  let profile=new Profile()
  for(let i=0;i<levels.length;i++){
    assert.equal(profile.unlocked,i)
    // The test driver needs the rally car's quick exits to beat the final grid.
    const race=new BotRace(i,2)
    const c=new Race(makeTrack(race.seed),false,cars[2])
    race.grid(c)
    const balance=profile.cash
    for(let n=0;n<240;n++)race.step(dt,gas)
    assert.equal(c.speed,0)
    assert.equal(race.award(profile),undefined)
    assert.equal(profile.cash,balance)
    for(let tick=0;tick<120*180&&!race.players[0].time;tick++){
      const p=c.track.at(c.road.s+Math.max(7,c.speed*.55))
      const e=wrap(Math.atan2(p.x-c.x,c.z-p.z)-c.angle)
      race.step(dt,{turn:clamp(e*3.3,-1,1),gas:true,hand:Math.abs(e)>.51&&c.speed>19})
    }
    const result=race.award(profile)
    assert.ok(result.passed&&result.unlocked)
    assert.ok(race.players.slice(1).every(bot=>bot.car.progress>.3))
    assert.equal(race.award(profile),undefined)
    profile=new Profile(JSON.parse(JSON.stringify(profile)))
    assert.equal(profile.cash,balance+result.reward)
    assert.equal(profile.best[i],result.place)
  }
  assert.equal(profile.unlocked,levels.length)
})
test('Finishing behind the bots earns a smaller prize and does not skip a locked round',()=>{
  const profile=new Profile({best:[2]})
  const r=new BotRace(1,2)
  r.grid(new Race(makeTrack(r.seed),false,cars[2]))
  for(let n=0;n<120*180&&!r.players.slice(1).every(p=>p.time);n++)r.step(dt,{turn:0})
  assert.ok(r.players.slice(1).every(p=>p.time))
  assert.equal(r.award(profile),undefined)
  r.poses[0].time=r.players[0].time=r.elapsed+5
  const result=r.award(profile)
  assert.equal(result.place,3)
  assert.ok(result.reward>0&&result.reward<r.level.prize)
  assert.equal(profile.unlocked,1)
  assert.equal(profile.cash,result.reward)
})
test('Garage remembers purchases and paint per model, and refuses overspending',()=>{
  const p=new Profile({cash:paints[1].cost})
  assert.equal(p.equip(1,5),false)
  assert.equal(p.colors[1],0)
  assert.ok(p.equip(2,1))
  assert.equal(p.cash,0)
  const restored=new Profile(JSON.parse(JSON.stringify(p)))
  assert.ok(restored.equip(3,1))
  assert.equal(restored.cash,0)
  assert.deepEqual(restored.colors,[0,0,1,1])
})
