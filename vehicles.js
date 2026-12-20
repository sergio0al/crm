import * as T from 'three'
import {Batch,shadow} from './geometry.js'
import {cars} from './cars.js'

// All chassis share the same bumper footprint and tyre contact points.
export function vehicle(id,tint){
  if(id===0)return truck(false,tint)
  const group=new T.Group(),b=new Batch(),wheels=[]
  const gt=id===1,rally=id===2,drifter=id===3
  const paint=tint??cars[id].paint,dark=0x1b2232,glass=0x31445b,white=0xf5f6ff
  const accent=gt?white:rally?0xffce46:0x5effcd
  const h=rally?.94:gt?.81:.76
  const box=(...args)=>b.box(...args)
  const tilted=(x,y,z,w,ht,d,color,angle)=>b.add(new T.BoxGeometry(w,ht,d),color,x,y,z,angle)
  box(0,.37,0,1.56,.31,3.04,dark,.08)
  box(0,(h+.32)/2,0,1.7,h-.32,3.04,paint,.105)
  box(0,.323,-1.47,1.77,.095,.21,dark,.03)
  box(0,.47,-1.516,1.37,.19,.04,dark,.02)
  box(0,.47,1.514,1.56,.18,.04,dark,.02)
  box(0,.47,1.54,.4,.12,.02,white)
  // Sloped glass, rear deck and a contrasting roof.
  const roof=rally?1.49:gt?1.26:1.22
  const back=rally?1.19:gt?.53:.66
  box(0,(h+roof)/2-.015,(back-.3)/2,1.38,roof-h,back+.3,glass,.08)
  tilted(0,(h+roof)/2-.05,-.38,1.35,.20,.71,glass,-.79)
  tilted(0,(h+roof)/2-.05,back+.105,1.32,.19,rally?.5:.66,glass,rally?1.2:.81)
  box(0,roof,(back-.22)/2,1.44,.105,back+.26,rally?white:paint,.05)
  box(0,h,-1.06,1.54,.085,.79,paint,.04)
  box(0,h,1.29,1.59,.094,.38,paint,.035)
  for(const s of [-1,1]){
    box(s*.707,(roof+h)/2,back-.08,.078,roof-h,.17,paint)
    tilted(s*.687,(h+roof)/2,-.435,.085,.08,.72,paint,-.79)
    box(s*.86,h+.082,-.39,.23,.095,.16,paint,.036)
    box(s*.84,.338,0,.112,.13,1.37,drifter?accent:dark,.02)
    box(s*.575,h-.135,-1.502,.405,rally?.18:.122,.067,white,.025)
    box(s*.558,h-.117,1.502,.48,.13,.06,0xff3535,.02)
    b.add(new T.CylinderGeometry(.076,.076,.16,10),0x6a7287,s*.56,.315,1.49,Math.PI/2)
    for(const z of [-.96,.97]){
      box(s*.796,.746,z,.223,.142,.91,paint,.044)
      const wheel=new Batch()
      wheel.cyl(0,0,0,.373,.373,.301,16,0x151925,Math.PI/2)
      wheel.cyl(s*.15,0,0,.24,.24,.034,14,rally?accent:0xb8c5d5,Math.PI/2)
      wheel.cyl(s*.17,0,0,.206,.206,.03,14,dark,Math.PI/2)
      for(let i=0;i<3;i++)wheel.add(new T.BoxGeometry(.036,.419,.049),rally?accent:gt?0x94a2bb:white,s*.185,0,0,i*Math.PI/3)
      wheel.cyl(s*.21,0,0,.075,.075,.027,10,paint,Math.PI/2)
      const w=wheel.mesh(group)
      w.position.set(s*.792,.386,z)
      wheels.push(w)
    }
    if(gt){
      for(const [y,z,d] of [[h+.048,-1.06,.77],[roof+.056,.155,.71],[h+.052,1.29,.34]])
        box(s*.155,y,z,.182,.014,d,white)
      box(s*.53,h+.05,-.86,.195,.015,.29,dark)
      box(s*.849,.555,.38,.034,.188,.29,dark,.015)
    }else if(rally){
      box(s*.855,.608,0,.024,.397,.51,white)
      box(s*.869,.607,0,.018,.28,.075,dark,0,0,.0)
      box(s*.71,1.18,.407,.066,.49,.09,paint)
      for(const x of [.13,.397]){
        b.add(new T.CylinderGeometry(.132,.132,.115,12),dark,s*x,.9,-1.49,Math.PI/2)
        b.add(new T.CylinderGeometry(.104,.104,.116,12),0xfff0a2,s*x,.9,-1.499,Math.PI/2)
      }
    }else{
      box(s*.58,.99,1.31,.064,.412,.12,dark)
      box(s*.856,1.216,1.32,.062,.196,.358,accent,.022)
      for(let j=0;j<3;j++)box(s*.4,h+.05,-.85-j*.134,.35,.013,.067,dark)
      box(s*.851,.547,0,.023,.076,1.15,white)
    }
  }
  if(gt)box(0,.909,1.393,1.65,.066,.178,dark,.02)
  if(rally){
    box(0,1.585,.162,.52,.11,.41,paint,.033)
    box(0,1.582,-.044,.389,.072,.022,dark)
    box(0,1.496,1.24,1.62,.085,.29,dark,.03)
    box(0,.989,-.839,.56,.11,.279,dark,.036)
  }
  if(drifter){
    box(0,1.2,1.32,1.72,.079,.26,dark,.032)
    box(0,1.244,1.4,1.63,.016,.06,accent)
    for(let i=0;i<3;i++)box(0,.983+i*.071,.935-i*.07,1.29,.047,.093,dark)
  }
  const body=b.mesh(group)
  group.userData={body,wheels}
  shadow(group,4.2,5,-.4,.15,.62)
  shadow(group,2.94,4.85,0,0,.84)
  return group
}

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
    update(c,dt,activeCar=true){
      const slide=activeCar&&c.slip>5.2&&c.speed>7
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
