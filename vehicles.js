import * as T from 'three'
import {Batch,shadow} from './geometry.js'

export function truck(parked=false,tint) {
  const group=new T.Group(), b=new Batch()
  const color=parked?0x2abe8d:(tint||0xffe185)
  const top=parked?0x50c69a:(tint?new T.Color(tint).lerp(new T.Color(0xffffff),.25):0xffeda1)
  const white=0xe6ecf8, metal=0x9ca7ba, glass=parked?0x465465:0x9eacc2
  b.box(0,.37,0,1.42,.37,2.77,0x272735,.05)
  b.box(0,.64,0,1.63,.53,2.91,color,.09)
  b.box(0,.94,-.98,1.57,.23,.96,top,.06)
  b.box(0,1.07,-.12,1.37,.7,1.07,glass,.08)
  b.box(0,1.47,-.1,1.56,.14,1.19,top,.05)
  b.box(0,.94,1.32,1.6,.24,.21,color,.03)
  b.box(0,.914,.88,1.27,.065,.84,0xc0c6d0)
  b.box(0,1.02,.47,1.29,.21,.068,color)
  b.box(0,.45,1.49,1.81,.27,.15,white,.04)
  b.box(0,.45,-1.49,1.81,.25,.19,white,.04)
  b.box(0,.76,-1.469,.74,.24,.04,0x434956)
  b.box(0,.69,1.482,.44,.17,.025,0xe9dab7)
  const wheels=[]
  for(const s of [-1,1]){
    b.box(s*.71,.97,.88,.18,.2,.97,white,.025)
    b.box(s*.74,1.15,.39,.11,.63,.11,white,.015)
    b.box(s*.71,1.15,-.58,.11,.62,.11,white,.015)
    b.box(s*.824,1.09,-.48,.21,.15,.19,white,.03)
    b.box(s*.56,.73,1.456,.275,.22,.07,0xed7045,.018)
    b.box(s*.55,.773,-1.46,.32,.28,.08,0xfffcde,.03)
    if(!parked) {
      b.cyl(s*.41,1.61,.36,.146,.146,.15,10,white,Math.PI/2)
      b.box(s*.41,1.53,.39,.15,.15,.13,metal)
    }
    for(const z of [-.96,.97]){
      const wheel=new Batch()
      wheel.cyl(0,0,0,.373,.373,.295,14,0x191b25,Math.PI/2)
      wheel.cyl(s*.157,0,0,.192,.192,.04,10,metal,Math.PI/2)
      wheel.cyl(s*.185,0,0,.093,.093,.035,8,0x525666,Math.PI/2)
      const w=wheel.mesh(group)
      w.position.set(s*.792,.386,z)
      wheels.push(w)
      b.box(s*.803,.779,z,.187,.134,.93,white,.035)
    }
    if(parked){
      b.box(s*.6,1.52,.46,.085,.16,1.87,white)
      b.box(s*.38,1.64,.42,.18,.12,2.19,0xf38b4e,.03)
      b.box(s*.62,1.26,1.19,.084,.73,.11,metal)
    }
  }
  const body=b.mesh(group)
  group.userData={body,wheels}
  if(!parked) {
    shadow(group,4.2,5,-.4,.15,.62)
    shadow(group,2.94,4.85,0,0,.84)
  }
  return group
}

export function skidMarks(scene) {
  const capacity=1100,g=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(capacity*18),3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',pos)
  const m=new T.Mesh(g,new T.MeshBasicMaterial({color:0x161620,side:T.DoubleSide,transparent:true,opacity:.46,depthWrite:false}))
  m.frustumCulled=false
  scene.add(m)
  let last=null,index=0,count=0
  return {
    clear(){last=null;index=count=0;g.setDrawRange(0,0)},
    update(car,active){
      if(!active || car.speed<4){last=null;return}
      if(last && Math.hypot(last.x-car.x,last.z-car.z)<.21)return
      const sn=Math.sin(car.angle),cs=Math.cos(car.angle)
      const pt=d=>{
        const x=car.x-sn*.97+cs*d,z=car.z+cs*.97+sn*d
        return [x,car.track.nearest(x,z,car.road.s).y+.038,z]
      }
      const now={x:car.x,z:car.z,tires:[pt(-.9),pt(-.68),pt(.68),pt(.9)]}
      if(last && Math.hypot(last.x-car.x,last.z-car.z)<1.9){
        for(const i of [0,2]){
          const a=last.tires[i],b=last.tires[i+1],c=now.tires[i],d=now.tires[i+1]
          pos.array.set([...a,...b,...c,...b,...d,...c],index*18)
          pos.addUpdateRange(index*18,18)
          index=(index+1)%capacity;count=Math.min(capacity,count+1)
        }
        g.setDrawRange(0,count*6);pos.needsUpdate=true
      }
      last=now
    }
  }
}

// Soft tyre smoke. Particles inherit a small amount of momentum and rise
// independently of the car so the trail follows the actual slide.
export function tyreSmoke(scene){
  const n=48,geometry=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array(n*3),3)
  const life=new T.BufferAttribute(new Float32Array(n),1)
  geometry.setAttribute('position',position)
  geometry.setAttribute('life',life)
  const density={value:1}
  const material=new T.ShaderMaterial({
    uniforms:{density},transparent:true,depthWrite:false,
    vertexShader:`attribute float life; varying float age; uniform float density;
      void main(){
        age=life;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=density*(.38+1.27*(1.-age))/gl_Position.w;
      }`,
    fragmentShader:`varying float age;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float d=max(0.,1.-dot(q,q));
        gl_FragColor=vec4(.9,.92,.99,.31*age*d*d);
      }`
  })
  const puffs=new T.Points(geometry,material)
  puffs.frustumCulled=false
  scene.add(puffs)
  const vx=[],vz=[]
  let index=0,wait=0
  return {
    clear(){life.array.fill(0);life.needsUpdate=true;puffs.visible=false},
    resize(px){density.value=px},
    update(c,dt){
      const slide=c.slip>5.2&&c.speed>7
      wait-=dt
      if(slide&&wait<=0){
        wait=.046
        const sn=Math.sin(c.angle),cs=Math.cos(c.angle)
        for(const side of [-.79,.79]){
          index=(index+1)%n
          position.setXYZ(index,c.x-sn+cs*side,c.road.y+.31,c.z+cs+sn*side)
          vx[index]=c.vx*.12+Math.random()-.5
          vz[index]=c.vz*.12+Math.random()-.5
          life.setX(index,Math.min(1,c.slip/11))
        }
      }
      let active=false
      for(let i=0;i<n;i++)if(life.getX(i)>0){
        active=true
        life.setX(i,Math.max(0,life.getX(i)-dt*1.6))
        position.setXYZ(i,position.getX(i)+vx[i]*dt,position.getY(i)+dt,position.getZ(i)+vz[i]*dt)
      }
      puffs.visible=active
      if(active)life.needsUpdate=position.needsUpdate=true
    }
  }
}
