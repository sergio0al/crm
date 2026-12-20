import {cars} from './cars.js'
export const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x))
export const wrap = a => Math.atan2(Math.sin(a),Math.cos(a))
// Horizontal distance from the racing line, height and colour of the kerb.
export const kerbProfile=[
  [6.25,.005,0x62595b],[6.47,.01,0x695555],[6.54,.065,0xe3aa6a],
  [6.62,.12,0xffdb83],[6.77,.16,0xffebaa],[7.20,.16,0xffe6a3],
  [7.36,.085,0xffcc79],[7.40,.045,0xffb779]
]
export function groundHeight(d){
  if(d<kerbProfile[0][0])return 0
  for(let i=1;i<kerbProfile.length;i++){
    const [end,h]=kerbProfile[i]
    if(d<=end){
      const [start,y]=kerbProfile[i-1]
      return y+(h-y)*(d-start)/(end-start)
    }
  }
  return .045
}
export function random(seed){
  return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}

// Tangent lines and exact circular arcs share the same distance coordinate
// for rendering, collision detection, timing gates and recovery.
export function makeTrack(seed=0) {
  const rand = random(seed)
  const vary=(value,spread=7)=>value+(seed?(2*rand()-1)*spread:0)
  const west=vary(-134),east=vary(164),lakeZ=vary(-57,4),viaductZ=vary(-132)
  const ridge=vary(-170),coast=vary(-73),peak=vary(-245)
  const path=[
    [19,2,10],[-19,2,10],[-19,lakeZ,11],[west,lakeZ,13],
    [west,ridge,17],[vary(-95),ridge-28,22],[vary(-46),ridge-18,18],
    [-67,viaductZ,15],[vary(100),viaductZ,18],[vary(104),coast,18],
    [east,coast,16],[east,peak+34,22]
  ]
  if(seed&&rand()<.5)path.push([east-50,peak+5,18],[83,peak+34,15],[47,peak+3,17],[19,peak+16,16])
  else path.push([vary(117),peak,23],[vary(74),peak+37,19],[19,peak+37,18])
  if(!seed||rand()<.6)path.push([19,-94,14],[46,-73,12],[19,-52,12])
  // Tangent points for arbitrary turn angles, including diagonal switchbacks.
  const corners=path.map(([x,z,r],i)=>{
    const prev=path[(i+path.length-1)%path.length],next=path[(i+1)%path.length]
    const a=Math.atan2(z-prev[1],x-prev[0]),out=Math.atan2(next[1]-z,next[0]-x)
    const delta=wrap(out-a),sign=Math.sign(delta),factor=Math.tan(Math.abs(delta)/2)
    const cut=Math.min(r*factor,.498*Math.hypot(x-prev[0],z-prev[1]),.498*Math.hypot(next[0]-x,next[1]-z))
    r=cut/factor
    const sx=x-Math.cos(a)*cut,sz=z-Math.sin(a)*cut
    return {x:sx,z:sz,cx:sx-sign*r*Math.sin(a),cz:sz+sign*r*Math.cos(a),
      endX:x+Math.cos(out)*cut,endZ:z+Math.sin(out)*cut,r,sign,a,sweep:Math.abs(delta)}
  })
  let length=0
  const parts=[]
  for(let i=0;i<corners.length;i++){
    const c=corners[i], n=corners[(i+1)%corners.length]
    const arc=c.r*c.sweep
    parts.push({...c,s:length,len:arc})
    length+=arc
    const len=Math.hypot(n.x-c.endX,n.z-c.endZ)
    parts.push({x:c.endX,z:c.endZ,a:n.a,s:length,len,dx:Math.cos(n.a),dz:Math.sin(n.a)})
    length+=len
  }
  const span=(part,x,z)=>part.s+(x-part.x)*part.dx+(z-part.z)*part.dz
  const bridges=[
    {x:-76,z:lakeZ,s:span(parts[5],-76,lakeZ),top:15,ramp:22,h:4.7,dir:-1},
    {x:19,z:viaductZ,s:span(parts[15],19,viaductZ),top:17,ramp:32,h:7.6,dir:1}
  ]
  const tunnels=[
    {x:west,z:(lakeZ+ridge)/2,s:span(parts[7],west,(lakeZ+ridge)/2),half:18},
    {x:east,z:(coast+peak+34)/2,s:span(parts[21],east,(coast+peak+34)/2),half:22}
  ]
  function height(s){
    for(const b of bridges){
      const t=clamp(1-(Math.abs(s-b.s)-b.top)/b.ramp,0,1)
      if(t>0)return b.h*t*t*(3-2*t)
    }
    return 0
  }
  function point(p,t) {
    const s=p.s+t,y=height(s)
    if(!p.r)return {x:p.x+t*p.dx,z:p.z+t*p.dz,dx:p.dx,dz:p.dz,s,y}
    const a=p.a+t*p.sign/p.r,dx=Math.cos(a),dz=Math.sin(a)
    return {x:p.cx+p.r*p.sign*dz,z:p.cz-p.r*p.sign*dx,dx,dz,s,y}
  }
  function at(s) {
    s=(s%length+length)%length
    const p=parts.find(p=>p.s+p.len>=s)
    return point(p,s-p.s)
  }
  function nearest(x,z,reference){
    let best=Infinity, hit
    for(const p of parts){
      // A local search keeps the current road level when driving through a crossing.
      if(reference!==undefined){
        const dist=Math.abs(p.s+p.len/2-reference)
        if(Math.min(dist,length-dist)>p.len/2+38)continue
      }
      let t
      if(p.r){
        const angle=Math.atan2((x-p.cx)*p.sign,(p.cz-z)*p.sign)
        t=wrap(angle-p.a)*p.sign*p.r
      } else t=(x-p.x)*p.dx+(z-p.z)*p.dz
      const pt=point(p,clamp(t,0,p.len)), d=(x-pt.x)**2+(z-pt.z)**2
      if(d<best){best=d;hit=pt}
    }
    hit.side=(z-hit.z)*hit.dx-(x-hit.x)*hit.dz
    hit.distance=Math.sqrt(best)
    hit.slope=(height(hit.s+.12)-height(hit.s-.12))/.24
    hit.tunnel=tunnels.some(t=>Math.abs(hit.s-t.s)<t.half)
    return hit
  }
  const finish=nearest(19,-32).s
  const lower=parts.find(p=>!p.r&&p.s>tunnels[1].s&&Math.abs(p.x-19)<.001&&p.z<viaductZ)
  const underpass=span(lower,19,viaductZ)
  return {seed,parts,point,at,length,nearest,finish,height,bridges,tunnels,underpass}
}

const ratios=[537,328,236,192],shiftPoints=[10,16.5,23,Infinity]
export class Engine {
  constructor(manual=false,spec=cars[0]){
    this.spec=spec
    this.gearing=cars[0].top/spec.top
    this.manual=manual
    this.gear=0
    this.reverse=false
    this.rpm=960
    this.cut=0
    this.limiting=false
    this.shifts=0
  }
  get indicator(){return this.reverse?'R':String(this.gear+1)}
  change(next){
    if(next===this.gear||next<0||next>=ratios.length)return
    this.gear=next
    this.cut=.105
    this.shifts++
    this.limiting=false
  }
  shift(direction){
    if(this.manual&&!this.reverse)this.change(this.gear+direction)
  }
  update(speed,slip,gas,reverse,dt){
    if(!reverse)speed*=this.gearing
    this.cut=Math.max(0,this.cut-dt)
    this.reverse=reverse
    if(reverse)this.gear=0
    else if(!this.manual&&!this.cut){
      // Separate upshift and downshift points prevent hunting during a drift.
      if(speed>shiftPoints[this.gear])this.change(this.gear+1)
      else if(this.gear&&speed<shiftPoints[this.gear-1]-2.7)this.change(this.gear-1)
    }
    const ratio=reverse?374:ratios[this.gear]
    const wheelRPM=speed*ratio
    this.limiting=gas&&!reverse&&!this.cut&&wheelRPM>(this.limiting?5600:5850)
    const target=clamp(960+wheelRPM+(gas&&!this.cut?525+slip*64:0),960,this.limiting?6750:7200)
    this.rpm+=(target-this.rpm)*(1-Math.exp(-dt*(this.cut?21:10)))
    return this.rpm
  }
  thrust(speed){
    const revs=speed*this.gearing*ratios[this.gear]
    if(revs>6000)return -Math.min(14,(revs-6000)*.012)
    if(this.limiting)return 0
    const torque=this.gear===0?1:clamp(.26+revs/3350,.26,1)
    return [18.2,17.8,17.4,17][this.gear]*this.spec.power*torque*(this.cut?.50:1)
  }
}

export class Race {
  constructor(track,manual=false,spec=cars[0]) {
    this.engine=new Engine(manual,spec)
    this.spec=spec
    const top=spec.top/3.6
    this.dragFactor=(17*spec.power/top-.10)/top
    this.track=track
    this.x=3.82; this.z=7.1; this.angle=-.735
    this.vx=this.vz=this.yaw=this.steer=this.slip=this.impact=0
    this.started=false; this.lap=1; this.timer=0; this.last=0; this.best=0
    this.road=track.nearest(this.x,this.z)
    this.previous=this.road.s
    this.remaining=track.finish-this.previous
    this.tyres=[0,0,0,0]
    this.kerb=this.outer=this.roll=this.pitch=this.ride=this.rumble=0
    this.bump=this.scrape=this.crash=this.strike=this.safe=0
    this.travel=0
  }
  grid(slot){
    this.x=19+[-1.55,1.55,-4.65,4.65][slot]
    this.z=-32
    this.angle=Math.PI
    this.road=this.track.nearest(this.x,this.z,this.road.s)
    this.previous=this.road.s
    this.remaining=this.track.length
    this.started=true
  }
  get progress(){
    return this.lap-this.remaining/this.track.length
  }
  recover(){
    this.engine=new Engine(this.engine.manual,this.spec)
    const pt=this.road
    this.x=pt.x; this.z=pt.z; this.angle=Math.atan2(pt.dx,-pt.dz)
    this.vx=this.vz=this.yaw=this.steer=this.slip=0
    this.road=this.track.nearest(this.x,this.z,this.road.s)
    this.safe=1.2
    this.impact=this.crash=this.bump=this.scrape=this.strike=0
    this.ride=this.roll=this.pitch=this.rumble=this.kerb=this.outer=0
    this.tyres.fill(0)
    if(this.started) this.timer+=1
  }
  sampleRoad(dt){
    const speed=this.speed, sn=Math.sin(this.angle),cs=Math.cos(this.angle)
    this.travel+=speed*dt
    let kerb=0,outer=0
    // Same axle positions and order as the four wheel meshes.
    for(let i=0;i<4;i++){
      const side=i<2?-.792:.792, fwd=i%2?-.97:.96
      const d=this.road.distance<4.5?0:this.track.nearest(
        this.x+side*cs+fwd*sn,this.z+side*sn-fwd*cs,this.road.s).distance
      kerb+=clamp((d-6.24)/.28,0,1)*.25
      outer+=clamp((d-7.32)/.14,0,1)*.25
      this.tyres[i]=groundHeight(d)
    }
    this.bump=Math.max(0,this.bump-7*dt,
      (Math.abs(kerb-this.kerb)*3+Math.abs(outer-this.outer)*2)*Math.min(speed/10,1))
    this.kerb=kerb
    this.outer=outer
    const [lf,lr,rf,rr]=this.tyres
    const k=1-Math.exp(-dt*24)
    this.roll+=((rf+rr-lf-lr)*.32-this.roll)*k
    this.pitch+=((lf+rf-lr-rr)*.26-this.pitch)*k
    this.ride+=((lf+rf+lr+rr)*.25-this.ride)*k
    this.rumble=(kerb*.058+outer*.09)*Math.min(1,speed/10)*Math.sin(this.travel*4.8)
  }
  confine(){
    const road=this.road=this.track.nearest(this.x,this.z,this.road.s)
    const side=Math.sign(road.side), nx=-road.dz*side,nz=road.dx*side
    const radius=.83+.6*Math.abs(nx*Math.sin(this.angle)-nz*Math.cos(this.angle))
    const depth=road.distance+radius-8.2
    if(depth>0){
      this.x-=depth*nx; this.z-=depth*nz
      const into=this.vx*nx+this.vz*nz
      if(into>0) {
        this.impact=Math.max(this.impact,into)
        this.strike=Math.max(this.strike,into)
        this.scrape=Math.max(this.scrape,Math.min(1,this.speed/14))
        const loss=1-Math.min(.25,into*.018)
        this.vx=(this.vx-1.24*into*nx)*loss
        this.vz=(this.vz-1.24*into*nz)*loss
      }
      this.road=this.track.nearest(this.x,this.z,this.road.s)
    }
  }
  get speed(){ return Math.hypot(this.vx,this.vz) }
  step(dt,control) {
    const {turn,gas,brake,hand}=control
    if(!this.started && !gas && !brake) return
    // The opening pose catches the truck sliding out of the bend.
    if(!this.started && gas && this.z>6) {
      this.vx=-10; this.vz=-1; this.yaw=-3.8; this.steer=-.87
    }
    this.started=true
    this.timer+=dt
    this.safe=Math.max(0,this.safe-dt)
    this.crash=Math.max(0,this.crash-55*dt)
    this.impact=Math.max(0,this.impact-50*dt)
    this.scrape=Math.max(0,this.scrape-6*dt)
    this.sampleRoad(dt)
    const speed=this.speed
    const forward=this.vx*Math.sin(this.angle)-this.vz*Math.cos(this.angle)
    this.steer+=(turn-this.steer)*(1-Math.exp(-dt*(turn ? 13:18)))
    const reverse=forward<-.4
    const limit=3.05-.046*Math.min(30,speed)
    const target=this.steer*limit*Math.min(1,speed/4)*(reverse?-1:1)*(hand?1.32:1)
    this.yaw+=(target-this.yaw)*(1-Math.exp(-dt*(hand?6:11)))
    this.angle=wrap(this.angle+this.yaw*dt)
    const sn=Math.sin(this.angle),cs=Math.cos(this.angle)
    const lateral=this.vx*cs+this.vz*sn
    const backing=reverse||(brake&&!gas&&forward<=0)
    this.engine.update(speed,Math.abs(lateral),gas||brake&&backing,backing,dt)
    const drive=gas ? (reverse?28:this.engine.thrust(speed)) : brake ? (forward>0?30:8) * -1 : 0
    const drift=clamp((speed-4)/9,0,1)
    // The rear loses grip in a sustained turn. Countersteer brings it back.
    const counter=lateral*this.steer>0
    const rear=6-this.spec.drift
    const grip=hand ? .48+rear*.055 : 10-(counter?5.4:6.85+1.85*Math.abs(this.steer))*drift+
      rear*(counter?.15:.31)*drift*(.35+.65*Math.abs(this.steer))
    const drag=.10+this.dragFactor*speed+(gas||brake?0:.46)+(hand ? .76 : 0)+this.kerb*.4+this.outer*.85
    const traction=1-.32*this.kerb-.20*this.outer
    const pull=lateral*(1-Math.exp(-grip*traction*dt))
    const grade=speed>.3||gas||brake ? 9.81*this.road.slope/(1+this.road.slope**2) : 0
    this.vx+=(drive*sn-this.vx*drag-grade*this.road.dx)*dt-pull*cs
    this.vz+=(-drive*cs-this.vz*drag-grade*this.road.dz)*dt-pull*sn
    if(this.speed<.25 && !gas && !brake) this.vx=this.vz=0
    this.slip=Math.abs(lateral)
    this.x+=this.vx*dt; this.z+=this.vz*dt
    this.confine()
    const road=this.road
    const length=this.track.length
    let ds=road.s-this.previous
    if(ds>length/2) ds-=length
    if(ds<-length/2) ds+=length
    this.previous=road.s
    this.remaining-=ds
    if(this.remaining<=0){
      this.remaining+=length
      this.last=this.timer
      this.best=Math.min(this.best||Infinity,this.timer)
      this.lap++; this.timer=0
      return true
    }
    return false
  }
}
