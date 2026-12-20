import {clamp,wrap} from './race.js'

// Car-local half extents including the bumpers, excluding mirrors.
const width=.90, length=1.56
function extent(c,s,x,z){
  return width*Math.abs(c*x+s*z)+length*Math.abs(s*x-c*z)
}

// Separating axis test for two oriented boxes on the road plane.
// Normal points from A towards B. Both cars have the same mass.
export function collide(a,b){
  const dx=b.x-a.x,dz=b.z-a.z
  if(Math.abs((a.y??0)-(b.y??0))>1.9||dx*dx+dz*dz>13.1)return false
  const ca=Math.cos(a.a),sa=Math.sin(a.a),cb=Math.cos(b.a),sb=Math.sin(b.a)
  let depth=Infinity,nx=0,nz=0
  for(const [x,z] of [[ca,sa],[sa,-ca],[cb,sb],[sb,-cb]]){
    const d=x*dx+z*dz
    const overlap=extent(ca,sa,x,z)+extent(cb,sb,x,z)-Math.abs(d)
    if(overlap<=0)return false
    if(overlap<depth){
      depth=overlap
      const sign=d<0?-1:1
      nx=x*sign;nz=z*sign
    }
  }
  const closing=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz
  const push=(depth+.012)*.5
  a.x-=push*nx; a.z-=push*nz
  b.x+=push*nx; b.z+=push*nz
  if(closing<=0)return true

  // Find the contact's lateral offset on each car. A clipping bumper
  // rotates the body more than a centred shunt.
  const tx=-nz,tz=nx
  const offset=dx*tx+dz*tz
  const ra=extent(ca,sa,tx,tz),rb=extent(cb,sb,tx,tz)
  const arm=(Math.max(-ra,offset-rb)+Math.min(ra,offset+rb))*.5
  const j=closing*(closing<1.6 ? .5 : .66)
  const friction=clamp(((a.vx-b.vx)*tx+(a.vz-b.vz)*tz)*.18,-.21*j,.21*j)
  const ix=j*nx+friction*tx,iz=j*nz+friction*tz
  a.vx-=ix; a.vz-=iz
  b.vx+=ix; b.vz+=iz
  a.kick=clamp((a.kick||0)+arm*j*.36,-3.3,3.3)
  b.kick=clamp((b.kick||0)-(arm-offset)*j*.36,-3.3,3.3)
  for(const p of [a,b]){
    p.hit=Math.max(p.hit||0,closing*.7)
    const limit=Math.max(1,Math.hypot(p.vx,p.vz)/36)
    p.vx/=limit;p.vz/=limit
  }
  return true
}

function predicted(p,seconds){
  const dt=Number.isFinite(p.stamp)?clamp(seconds-p.stamp,0,.105):0
  return {...p,x:p.x+p.vx*dt,z:p.z+p.vz*dt,hit:0,kick:0}
}

// Sweep between successive samples in short increments. This catches
// head-on impacts even if an entire car travelled between WebRTC packets.
export class Contacts {
  previous={}
  revisions={}
  last=0
  step(poses,seconds){
    const active=[],changed=new Set()
    let steps=1
    for(const [slot,p] of Object.entries(poses)){
      if(p.time||p.safe){
        delete this.previous[slot]
        continue
      }
      const end=predicted(p,seconds)
      const from=this.previous[slot]||end
      const dx=end.x-from.x,dz=end.z-from.z
      steps=Math.max(steps,Math.min(32,Math.ceil(Math.hypot(dx,dz)/.38)))
      active.push({slot,p:{...end,x:from.x,z:from.z,a:from.a},dx,dz,da:wrap(end.a-from.a)})
    }
    const dt=clamp(seconds-this.last,0,.12)/steps
    this.last=seconds
    for(let k=0;k<steps;k++){
      for(const {slot,p,dx,dz,da} of active){
        p.x+=changed.has(slot)?p.vx*dt:dx/steps
        p.z+=changed.has(slot)?p.vz*dt:dz/steps
        p.a=wrap(p.a+da/steps)
      }
      for(let pass=0;pass<3;pass++){
        let touched=false
        for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){
          const a=active[i],b=active[j]
          if(collide(a.p,b.p)){
            touched=true
            changed.add(a.slot);changed.add(b.slot)
          }
        }
        if(!touched)break
      }
    }
    const corrections={}
    this.previous={}
    for(const {slot,p} of active){
      this.previous[slot]=p
      if(!changed.has(slot))continue
      p.stamp=seconds
      p.ack=this.revisions[slot]=(this.revisions[slot]||0)+1
      corrections[slot]=p
    }
    return changed.size?corrections:null
  }
}

export function applyContact(car,pose,seconds){
  const next=predicted(pose,seconds)
  car.x=next.x;car.z=next.z
  car.vx=pose.vx;car.vz=pose.vz
  car.yaw=clamp(car.yaw+pose.kick,-5,5)
  car.crash=Math.max(car.crash,pose.hit)
  car.strike=Math.max(car.strike,pose.hit)
  car.confine()
}
