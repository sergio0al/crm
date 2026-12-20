import * as T from 'three'
import {Batch,Surface,flat,paint,meadow,scenery,covered,coveredFlat} from './geometry.js'
import {landmarks,groundColor,plantable} from './landmarks.js'
import {random,kerbProfile} from './race.js'
import {truck} from './vehicles.js'

const offset=(p,d,h)=>[p.x-p.dz*d,p.y+h,p.z+p.dx*d]
function circuit(group,track){
  const road=new Surface(), edge=new Surface(), wall=new Surface()
  const rail=[
    [8.19,-.07,0x646e8a],[8.22,.37,0x939fbc],[8.24,.95,0xc0c9df],
    [8.30,1.18,0xdbe0ef],[8.42,1.29,0xe9ebf6],[8.78,1.31,0xdfe4f2],
    [9.02,1.23,0xbcc5de],[9.12,1.04,0x939ab3],[9.14,-.15,0x66708d]
  ]
  for (const part of track.parts){
    const cuts=Math.ceil(part.len/(part.r ? .49 : 1.15))
    for(let i=0;i<cuts;i++){
      const p=track.point(part,part.len*i/cuts), q=track.point(part,part.len*(i+1)/cuts)
      const band=(s,l,r,lh,rh,lc,rc=lc)=>s.quad(offset(p,l,lh),offset(p,r,rh),offset(q,r,rh),offset(q,l,lh),lc,rc)
      const tunnel=track.tunnels.find(t=>Math.abs(p.s-t.s)<t.half)
      const asphalt=tunnel?(tunnel===track.tunnels[0]?0x31394c:0x493944):0x3f4048
      band(road,-5.85,5.85,0,0,asphalt)
      if(p.y>0||q.y>0){
        band(road,-9.12,9.12,-.78,-.78,0x435064)
        band(road,-8.25,8.25,-.14,-.14,0x485367)
        for(const side of [-1,1]) {
          band(road,9.12*side,9.12*side,-.78,-.14,0x38435a,0x738095)
          band(road,7.99*side,9.12*side,-.15,-.15,0x738095)
        }
      }
      for(const sign of [-1,1]){
        const stripe=(s,a,b,h,c)=>band(s,a*sign,b*sign,h,h,c)
        stripe(edge,5.85,6.25,0,0xabb3cb)
        for(const [list,surface] of [[kerbProfile,edge],[rail,wall]]){
          for(let k=1;k<list.length;k++){
            const [a,ha,ca]=list[k-1], [b,hb,cb]=list[k]
            band(surface,a*sign,b*sign,ha,hb,ca,cb)
          }
        }
        const repeats=Math.max(2,Math.round((part.len+(part.r?-part.sign*sign*7.8*part.sweep:0))/6.6)*2)
        for(let j=Math.floor(i*repeats/cuts);j<Math.ceil((i+1)*repeats/cuts);j++){
          const a=track.point(part,part.len*Math.max(i/cuts,j/repeats))
          const b=track.point(part,part.len*Math.min((i+1)/cuts,(j+1)/repeats))
          const c=j%2?0xdfdfeb:0xf29080
          edge.quad(offset(a,7.4*sign,.045),offset(a,8.28*sign,.045),offset(b,8.28*sign,.045),offset(b,7.4*sign,.045),c)
        }
        if(part.r){
          const d=2.95*Math.cos((part.s+i*part.len/cuts)*.085)
          const e=2.95*Math.cos((part.s+(i+1)*part.len/cuts)*.085)
          for(const k of [-.3,.3]){
            const u=sign*1.6+d+k, v=sign*1.6+e+k
            const c=new T.Color(0x3f4048).lerp(new T.Color(0x34363e),.27*Math.sin(Math.PI*i/cuts))
            road.quad(offset(p,u,.009),offset(p,u+.24,.009),offset(q,v+.24,.009),offset(q,v,.009),c)
          }
        }
      }
    }
  }
  road.mesh(group,covered,true)
  edge.mesh(group,coveredFlat,false)
  wall.mesh(group,coveredFlat)
  const grid=new Batch()
  for(let i=0;i<10;i++) for(let j=0;j<2;j++)
    grid.box(13.6+i*1.2,.018,-31.85+j*1.2,1.2,.015,1.2,(i+j)%2?0x32343c:0x23252e)
  for(let i=0;i<3;i++) {
    const x=i%2?21.7:16.3,z=-35-i*4.3
    grid.box(x,.018,z,3.8,.01,.27,0x51535e)
    for(const s of [-1,1])grid.box(x+1.79*s,.018,z-1,.21,.01,2,0x51535e)
  }
  grid.mesh(group,paint,false)
}

function startArch(group){
  const arch=new Surface()
  const point=(i,z,r)=>[19-Math.cos(i)*r,Math.sin(i)*r,z]
  for(let i=0;i<16;i++){
    const a=i*Math.PI/16,b=(i+1)*Math.PI/16
    const red=Math.floor((i+1)/3)%2===0
    const tint=red?0xf05e3d:0xfffdf1
    for(const z of [-36.5,-32.3])
      arch.quad(point(a,z,10.1),point(b,z,10.1),point(b,z,13.32),point(a,z,13.32),tint)
    for(const r of [10.1,13.32])
      arch.quad(point(a,-36.5,r),point(b,-36.5,r),point(b,-32.3,r),point(a,-32.3,r),tint)
  }
  arch.mesh(group,scenery)
}

function pits(group) {
  const b=new Batch(), roof=new Surface()
  b.box(-.08,-.03,-18.34,19.94,.17,22.58,0xb2b9cb)
  for(let i=0;i<2;i++){
    const x=i?3.15:-4.73,z=i?-21.65:-13.03
    const c=i?0xffca5e:0x637bd7
    for(const side of [-1,1]){
      b.box(x+2.55,.14,z+side*1.18,10,.18,1.07,0x8c98b3,.075)
      b.box(x+2.65,.24,z+side*1.18,9.6,.035,.92,0x79849e)
      for(const end of [-1,1]){
        const px=x+end*3.83,pz=z+side*(i?3.83:3.58)
        b.box(px,.82,pz,.47,1.65,.46,0xa9b8cb,.04)
        b.cyl(px,.84,pz,.44,.47,1.13,10,c)
        b.cyl(px,1.84,pz,.26,.29,.94,10,0xabb7cb)
        b.box(px,2.38,pz,.87,.27,.87,0xe6e9f1,.08)
      }
    }
    const shades=i?[0xbc8127,0xd19332,0xf5d36e,0xf3e09a,0xf6e9a9]:[0x344294,0x4357b2,0x6a80d0,0x89a6df,0x9ec0e7]
    const profile=[[-4,2.45],[-3.97,3.19],[-3.68,3.58],[-1.42,5.21],[-.52,5.5],[.52,5.5],[1.42,5.21],[3.68,3.58],[3.97,3.19],[4,2.45]]
    for(let j=1;j<profile.length;j++){
      const pt=(k,s,h=0)=>[x+s*4.01,profile[k][1]+h,z+profile[k][0]*(i?1:.9)]
      const tint=k=>shades[Math.min(k,9-k)]
      roof.quad(pt(j-1,-1),pt(j,-1),pt(j,1),pt(j-1,1),tint(j-1),tint(j))
      for(const s of [-1,1]){
        roof.quad(pt(j-1,s),pt(j,s),pt(j,s,-.28),pt(j-1,s,-.28),tint(j-1),tint(j))
        roof.tri(pt(j-1,s,-.28),pt(j,s,-.28),[x+s*3.78,2.25,z],0x31313b,0x383843,0x45454e)
      }
      roof.quad(pt(j-1,-1,-.28),pt(j,-1,-.28),pt(j,1,-.28),pt(j-1,1,-.28),0x363541)
    }
  }
  for(const [x,z] of [[1.32,-7.95],[6.68,-24.0],[-8,-19.8],[-6.3,-20.3]]){
    for(let j=0;j<3;j++)
      b.cyl(x,.3+j*.39,z,.69,.69,.36,12,0x282938)
    b.cyl(x,1.27,z,.31,.31,.06,10,0x9097ac)
  }
  b.mesh(group)
  roof.mesh(group,flat)
  const pickup=truck(true)
  pickup.rotation.y=1.57
  pickup.scale.setScalar(1.16)
  pickup.position.set(-.06,.24,-13.49)
  group.add(pickup)
}

function treeModel(tone){
  const b=new Batch()
  b.cyl(0,1.38,0,.2,.61,2.81,7,(x,y)=>y<0?0xe68b55:0x9b5432)
  const colors=[0x178958,0x269d70,0x68c499].map(c=>new T.Color(c).multiplyScalar(tone))
  for (const [bottom,h,r,tip] of [[2.14,2.75,1.70,.57],[4.12,2.92,1.49,.37],[6.12,2.36,1.15,.135]]){
    b.cyl(0,bottom+.16,0,r,r*.98,.33,8,(_,y)=>y<0?colors[0]:colors[1])
    b.cyl(0,bottom+.31+h/2,0,tip,r,h,8,(_,y)=>y<0?colors[1]:colors[2])
  }
  for(let i=0;i<3;i++) {
    b.cyl(i*.43-.24,.34,.86,.27,.15,.78,6,0x2cab75,(i-1)*.58)
  }
  return b.mesh(null).geometry
}
function forest(group,track){
  const rand=random(117+track.seed)
  const grass=new Surface()
  const noise=(x,z)=>new T.Color(groundColor(x,z)).multiplyScalar(.92+rand()*.21)
  for(let i=-47;i<42;i++) for(let j=-60;j<19;j++){
    const x=i*7,z=j*7
    grass.quad([x,-.15,z],[x,-.15,z+7],[x+7,-.15,z+7],[x+7,-.15,z],noise(x,z),noise(x,z+7),noise(x+7,z+7),noise(x+7,z))
  }
  grass.mesh(group,meadow,false)
  const trees=[[-36,15.2,.95],[-32,11,.83],[-28.5,13.8,.98],[-25,15,.9],[-45.6,4,1.19],[-42.5,6.5],[ -53.6,-3],[-28.1,2.8,.87],[-35.4,-3,.94],[-43,-12.3,.77],[-35.5,-21.9,.8],[-64,-13,.82],[-55,-22],[-36,-41],[-9.88,-26.26,.83],[-8.7,-33.2,1.03],[-10.8,-39,.85],[-6,-49.6],[2,-40,.95],[-9.4,-52.7],[-6,-69],[-16.46,15.6,1.03],[-15,12,.94],[-23.65,7.64,1.2],[-5.86,15.09,.93],[2.71,15.97,.91],[7.18,14.22,1.1],[1.07,23.49,1.04],[-18.36,22.91],[-46,14.9],[-61,5],[13.7,16.3,1.02],[21.6,11.1,.96],[25.8,7.15,1.09]]
  for(let i=0;i<5700;i++){
    const x=-230+rand()*475,z=-344+rand()*401
    if(z>-28&&z<11&&x>-12&&x<11)continue
    if(x>-66&&z>-56&&x<42&&z<25)continue
    if(!plantable(x,z,track)||track.nearest(x,z).distance<10.8)continue
    trees.push([x,z,.69+rand()*.57])
  }
  const obj=new T.Object3D()
  for(let i=0;i<3;i++) {
    const tiles=new Map()
    for(let j=i;j<trees.length;j+=3){
      const [x,z,s=1]=trees[j]
      if(track.nearest(x,z).distance<9.01 || (Math.abs(z+34)<4 && x>4 && x<34))continue
      obj.position.set(x,-.13,z);obj.rotation.y=rand()*6.28
      obj.scale.set(s,s*(.93+.12*rand()),s)
      obj.updateMatrix()
      const key=Math.floor(x/36)+','+Math.floor(z/36)
      if(!tiles.has(key))tiles.set(key,[])
      tiles.get(key).push(obj.matrix.clone())
    }
    const geo=treeModel(.88+i*.08)
    for(const instances of tiles.values()){
      const mesh=new T.InstancedMesh(geo,scenery,instances.length)
      instances.forEach((m,j)=>mesh.setMatrixAt(j,m))
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
    }
  }
}
export function landscape(track){
  const group=new T.Group()
  circuit(group,track)
  pits(group)
  startArch(group)
  forest(group,track)
  landmarks(group,track)
  return group
}
