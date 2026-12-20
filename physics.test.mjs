import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {makeTrack,Race,clamp,wrap} from './race.js'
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
  for(let i=1;i<=3;i++)rooms.push(new Room('P'+i,host.code,hooks,FakePeer))
  await flush()
  assert.equal(host.players.length,4)
  host.laps=5;host.seed=5402;host.lobby();host.start()
  await flush()
  const finish=[137,132,142,146]
  for(const [slot,r] of rooms.entries()){
    assert.equal(r.laps,5)
    assert.equal(r.seed,5402)
    assert.equal(r.slot,slot)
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
import {Engine} from './sound.js'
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
