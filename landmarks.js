import * as T from 'three'
import {Batch,Surface,flat,paint,scenery,covered,coveredFlat} from './geometry.js'
import {clamp,random} from './race.js'

const pine=new T.Color(0x50ac88),gold=new T.Color(0xa6b869),clay=new T.Color(0xdc985e)
const alpine=new T.Color(0x84a8a2)
export function groundColor(x,z){
  const c=pine.clone().lerp(alpine,clamp((-z-120)/60,0,1))
  c.lerp(gold,clamp((x-30)/60,0,1))
  return c.lerp(clay,clamp((x-101)/40,0,1)*clamp((-z-74)/45,0,1))
}
export function plantable(x,z,track){
  const lake=track.bridges[0]
  if(((x-lake.x)/25)**2+((z-lake.z)/51)**2<1)return false
  if(x>85&&z<-68)return false
  return !track.tunnels.some(t=>Math.abs(t.x-x)<23&&Math.abs(t.z-z)<t.half+3)
}
function rock(b,x,y,z,w,h,d,c,rot=0){
  const g=new T.DodecahedronGeometry(1,0)
  g.scale(w,h,d)
  b.add(g,c,x,y,z,.16,rot,.16)
}
function beam(batch,x,y,z,u,v,w,size,c){
  const dir=new T.Vector3(u-x,v-y,w-z)
  const g=new T.BoxGeometry(size,dir.length()+.04,size)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()))
  batch.add(g,c,(x+u)/2,(y+v)/2,(z+w)/2)
}

function reservoir(group,b,rand){
  const {x,z}=b,water=new Surface(),stone=new Batch(),spark=new Batch()
  const coast=[]
  for(let i=0;i<48;i++){
    const a=2*Math.PI*i/48,scale=.94+rand()*.1
    coast.push([x+20*Math.cos(a)*scale,-.07,z+44*Math.sin(a)*scale])
  }
  for(let i=0;i<48;i++){
    const p=coast[i],q=coast[(i+1)%48]
    const sand=([px,,pz])=>[x+(px-x)*1.13,-.11,z+(pz-z)*1.08]
    water.tri([x,-.07,z],p,q,0x1385b4,0x45dcd4,0x5fdad2)
    water.quad(p,q,sand(q),sand(p),0xb2f1e2,0xa1eee5,0xf6d88c,0xe3c78c)
    if(i%2&&Math.abs(p[2]-z)>11)
      rock(stone,p[0],.07,p[2],.9+rand()*1.7,.6+rand()*1.3,1+rand()*2,0x839da3,rand())
  }
  for(let i=0;i<160;i++){
    const a=rand()*6.28,r=rand()**.5
    spark.box(x+17*r*Math.cos(a),-.035,z+38*r*Math.sin(a),.38+rand()*1.35,.014,.055+rand()*.084,i%3?0x8ce3e4:0xd9ffff)
  }
  for(const [side,dist] of [[1,24],[-1,20],[-1,33]]){
    const px=x+(rand()-.5)*16,pz=z+side*dist
    stone.box(px,.23,pz,3.8,.59,1.33,0xf8f5de,.23,.3)
    stone.box(px,.54,pz,2.4,.15,.86,0x84624a,.04,.3)
    stone.cyl(px,2.15,pz,.055,.075,4,7,0x655059)
    water.tri([px,4.14,pz],[px,.8,pz],[px+1.6,.8,pz-.48],side===1?0xffbd53:0xf97354)
    water.tri([px-.17,3.47,pz],[px-.17,.8,pz],[px-1.42,.8,pz+.42],0xfff9df)
  }
  water.mesh(group,flat,false)
  stone.mesh(group)
  spark.mesh(group,flat,false)
}

function bridge(group,b,lake){
  const work=new Batch(),light=new Batch()
  const color=lake?0xdc4b36:0x326396,trim=lake?0xff9a5c:0x7ad4ee
  const {x,z,h,top,ramp}=b
  for(const sign of [-1,1]){
    for(const dir of [-1,1]){
      const px=x+dir*top,pz=z+sign*9.68
      if(sign===1){
        work.box(px,h*.5-.24,z,1.96,h+.2,17.4,0x71809c)
        work.box(px,h-.96,z,2.45,.76,19.5,0x4a5870)
      }
      work.box(px,.3,pz,2.6,.9,2.6,0x546476)
      const tall=lake?12:5.7
      work.box(px,(h+tall)*.5,pz,1.36,h+tall,1.28,color,.09)
      work.box(px,h+tall,pz,1.56,.38,1.5,0xffefe0,.06)
      light.box(px,h+tall+.29,pz,.56,.27,.54,0xffce6c)
      for(const m of [.15,.45,.72]){
        const y=h*(1-m)**2*(1+2*m)
        const u=x+dir*(top+ramp*m)
        work.box(u,y*.5-.3,z+sign*6.4,1.5,Math.max(.18,y-.35),2.3,0x75849b)
        work.box(u,y-.98,z+sign*6.4,2.25,.58,4.6,0x566a82)
      }
      for(const d of [8,13]){
        const u=x+dir*(top+d),m=d/ramp,y=h*(1-m)**2*(1+2*m)
        const anchor=z+sign*9.3
        work.box(u,y+.12,anchor,.82,1.28,1.18,color)
        beam(work,px,h+tall-.3,pz,u,y+.37,anchor,.19,0xf7eed4)
      }
    }
    const pz=z+sign*9.68
    if(lake){
      const cable=u=>h+4+7.82*u*u
      for(let i=-8;i<8;i++){
        const a=i/8,c=(i+1)/8
        beam(work,x+top*a,cable(a),pz,x+top*c,cable(c),pz,.39,color)
        if(i>-8)beam(work,x+top*a,cable(a),pz,x+top*a,h+.35,pz,.145,0xfff5dc)
      }
    }else{
      for(let i=-4;i<4;i++){
        const px=x+top*i/4
        beam(work,px,h+(i%2?1:4.7),pz,px+top/4,h+(i%2?4.7:1),pz,.4,color)
      }
      work.box(x,h+4.7,pz,top*2,.46,.54,color)
      light.box(x,h+4.97,pz,top*2,.1,.38,trim)
    }
    work.box(x,h+.22,pz,top*2,.72,.76,color)
    light.box(x,h+.7,pz,top*2,.22,.52,trim)
    work.box(x,h-.63,z+sign*9.14,top*2,.82,.39,color)
    for(let i=-6;i<=6;i++){
      light.box(x+top*i/7,h+1.36,z+sign*8.6,.85,.14,.33,0xfff1b1)
    }
    if(lake){
      const px=x+sign*top
      work.box(px,h+10.98,z,1.22,1.24,19.35,color)
      work.box(px,h+7.91,z,1.1,.7,19,color)
      for(let i=-2;i<2;i++)
        beam(work,px,h+(i%2?10.7:8),z+i*4.8,px,h+(i%2?8:10.7),z+(i+1)*4.8,.42,color)
    }
  }
  work.mesh(group,lake?scenery:covered)
  light.mesh(group,coveredFlat,false)
}

function tunnel(group,t,desert,rand){
  const shell=new Surface(),trim=new Batch(),lamps=new Batch(),hill=new Batch()
  const {x,z,half}=t
  const rockColors=desert?[0xb35636,0xcb7440,0xe59957,0xffbe6e]:[0x566987,0x647b93,0x96a6b0,0x859e9e]
  const accent=desert?0xffad43:0x66e8f0,concrete=desert?0xeabc8c:0xbbc5d3
  const arch=(i,d,r)=>{
    const a=i*Math.PI/14
    return [x-r*Math.cos(a),-1.55+r*.83*Math.sin(a),z+d]
  }
  for(let i=0;i<14;i++){
    for(const r of [9.58,10.75]){
      shell.quad(arch(i,-half,r),arch(i+1,-half,r),arch(i+1,half,r),arch(i,half,r),r>10?0x485569:0x29354a)
    }
    for(const side of [-1,1]){
      const d=side*(half+.3)
      shell.quad(arch(i,d,9.45),arch(i+1,d,9.45),arch(i+1,d,11.2),arch(i,d,11.2),i%2?concrete:0xf6ede5)
      shell.quad(arch(i,d,11.2),arch(i+1,d,11.2),arch(i+1,d-side*1.6,11.2),arch(i,d-side*1.6,11.2),concrete)
      shell.quad(arch(i,d,9.45),arch(i+1,d,9.45),arch(i+1,d-side*1.6,9.45),arch(i,d-side*1.6,9.45),0x526074)
      shell.quad(arch(i,d+side*.04,9.67),arch(i+1,d+side*.04,9.67),arch(i+1,d+side*.04,9.94),arch(i,d+side*.04,9.94),accent)
    }
  }
  for(const side of [-1,1]){
    // Recessed lane lighting stays visible beneath the cutaway.
    lamps.box(x+side*8.06,1.35,z,.25,.13,2*half,accent)
    for(let d=-half+1;d<half;d+=3.2){
      lamps.box(x+side*7.95,.58,z+d,.2,.48,.28,0xfff6d4)
      trim.box(x+side*9.12,1.52,z+d,.7,3.25,.36,0x455572)
      lamps.box(x+side*5.61,.014,z+d,.115,.016,1.82,accent)
    }
    for(const end of [-1,1]){
      const pz=z+end*(half+.77)
      trim.box(x+side*9.45,1.57,pz,1.37,3.3,1.5,0x364358,.1)
      for(let i=0;i<3;i++)lamps.box(x+side*9.45,.6+i*.88,pz,1.44,.36,1.56,0xffb94f)
      trim.box(x+side*4.96,5.98,pz,2.17,1.12,.28,0x202c3b,.08)
      for(const k of [-1,1])
        lamps.box(x+side*4.96+.29*k,5.93,pz+end*.18,.83,.2,.1,0x68ffbd,0,0,k*.61)
    }
    for(let dz=-half+4;dz<=half-3;dz+=4.5){
      const h=7+rand()*5
      rock(hill,x+side*15,h*.32,z+dz,6.6,h*.88,5.2,rockColors[Math.floor(rand()*3)],rand()*.3)
      rock(hill,x+side*19,1,z+dz,5.8,5+rand()*4,5.3,rockColors[2],rand())
    }
  }
  for(let d=-half+5;d<=half-4;d+=5){
    for(let i=-1;i<=1;i++){
      const high=4+rand()*3.5
      rock(hill,x+i*7,9.6,z+d,7,high,5.15,rockColors[Math.floor(rand()*4)],rand()*.25)
      if(!desert&&high>5.5)rock(hill,x+i*7,9.6+high*.62,z+d,4.6,high*.46,3.84,0xe9f3ff,rand()*.25)
    }
  }
  hill.mesh(group,covered)
  shell.mesh(group,covered)
  trim.mesh(group,covered)
  lamps.mesh(group,coveredFlat,false)
}

function landscapeDetails(group,track,rand){
  const alpine=new Batch(),desert=new Batch(),orchard=new Batch()
  const colors=[0xfbc458,0xf09243,0xf96942,0xc65839,0xd7b934]
  for(let i=0;i<420;i++){
    const x=45+rand()*177,z=-38-rand()*265
    const dist=track.nearest(x,z).distance
    if(dist<12||dist>64)continue
    if(z>-91||x<110){
      if(z>-54&&x<70)continue
      const h=3+rand()*3.5,c=colors[Math.floor(rand()*5)]
      orchard.cyl(x,h*.36,z,.16,.41,h*.78,7,0x875441)
      rock(orchard,x,h*.91,z,h*.42,h*.58,h*.43,c,rand()*3)
      rock(orchard,x+1,h*.83,z+1.1,h*.29,h*.32,h*.3,c,rand()*2)
    }else if(dist>23&&rand()<.43){
      const size=3.6+rand()*5.4,h=5+rand()*12
      desert.cyl(x,h*.31,z,size*.84,size,h*.67,8,0xaa543b)
      desert.cyl(x,h*.74,z,size*.78,size*.86,h*.27,8,0xdd8249)
      desert.cyl(x,h*.93,z,size*.81,size*.81,h*.13,8,0xf1ad68)
    }else{
      const h=2+rand()*2
      desert.cyl(x,h*.5-.1,z,.31,.4,h,7,0x32996d)
      for(const s of [-1,1]){
        const py=h*(s>0?.36:.62)
        beam(desert,x,py,z,x+s*.84,py+.2,z,.36,0x237956)
        desert.cyl(x+s*.84,py+.56,z,.17,.23,.96,7,0x39a779)
      }
      rock(desert,x+1,.12,z+.5,1.22,.71,.83,0xc16e3d,rand())
    }
  }
  for(let i=0;i<90;i++){
    const x=-198+rand()*201,z=-129-rand()*155
    if(track.nearest(x,z).distance<23)continue
    const h=8+rand()*18,r=h*.69
    alpine.cyl(x,h*.34-.22,z,.32*r,r,h*.7,7,0x698298)
    alpine.cyl(x,h*.83-.22,z,.03*r,.32*r,h*.31,7,0xf1f6ff)
  }
  orchard.mesh(group,scenery)
  desert.mesh(group,scenery)
  alpine.mesh(group,scenery)
}

function signs(group,track){
  const poles=new Batch(),arrows=new Batch()
  for(const p of track.parts){
    if(!p.r||p.s<80||p.s>track.length-78)continue
    const steps=Math.max(2,Math.ceil(p.len/6))
    for(let i=0;i<steps;i++){
      const pt=track.point(p,p.len*(i+.5)/steps)
      const x=pt.x+pt.dz*10*p.sign,z=pt.z-pt.dx*10*p.sign
      const angle=Math.atan2(-pt.dz,pt.dx)
      poles.cyl(x,1.23,z,.09,.13,2.54,6,0x596275)
      poles.box(x,2.38,z,2.55,1.83,.24,0x253345,.05,angle)
      for(const side of [-1,1])for(const face of [-1,1]){
        arrows.box(x+face*pt.dz*.148,2.38+side*.35,z-face*pt.dx*.148,1.33,.36,.078,0xffcb49,0,angle,-side*.61)
      }
    }
  }
  poles.mesh(group,scenery)
  arrows.mesh(group,flat,false)
}
export function landmarks(group,track){
  const rand=random(54831+track.seed)
  reservoir(group,track.bridges[0],rand)
  track.bridges.forEach((b,i)=>bridge(group,b,i===0))
  track.tunnels.forEach((t,i)=>tunnel(group,t,i===1,rand))
  landscapeDetails(group,track,rand)
  signs(group,track)
}
