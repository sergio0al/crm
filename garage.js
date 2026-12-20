import * as T from 'three'
import {vehicle} from './vehicles.js'
import {cars} from './cars.js'
import {Race,makeTrack} from './race.js'

// Run a timed launch from rest on the start straight, without the opening drift.
export function sprint(spec){
  const c=new Race(makeTrack(0),false,spec)
  c.grid(0)
  while(c.speed*3.6<80&&c.timer<5)c.step(1/120,{turn:0,gas:true})
  return c.timer
}

export function showroom(canvas){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,2,-2,.1,80)
  camera.position.set(0,4.2,-9)
  camera.lookAt(0,.69,0)
  const key=new T.DirectionalLight(0xfff0d7,2.4)
  key.position.set(-5,8,-3)
  const rim=new T.DirectionalLight(0xc1dbff,2.1)
  rim.position.set(5,3,2)
  scene.add(key,rim,new T.HemisphereLight(0xf4faff,0xccc6df,1.66))
  const models=new Map()
  let model,drag,angle=0
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    drag=e.clientX
  }
  canvas.onpointermove=e=>{
    if(drag===undefined)return
    angle+=(e.clientX-drag)*.016
    drag=e.clientX
  }
  canvas.onlostpointercapture=()=>{drag=undefined}
  return {
    load(id,tint){
      if(model)scene.remove(model)
      const key=id+':'+tint
      if(!models.has(key))models.set(key,vehicle(id,tint))
      model=models.get(key)
      scene.add(model)
      angle=-.78
    },
    draw(dt){
      const w=canvas.clientWidth,h=canvas.clientHeight
      if(!w||!h)return
      const scale=renderer.getPixelRatio()
      if(canvas.width!==Math.floor(w*scale)||canvas.height!==Math.floor(h*scale)){
        renderer.setSize(w,h,false)
        const half=Math.max(2.38*w/Math.max(120,w-72),1.68*w/h)
        camera.left=-half;camera.right=half
        camera.top=half*h/w;camera.bottom=-camera.top
        camera.updateProjectionMatrix()
      }
      if(drag===undefined&&!reduced.matches)angle-=Math.min(dt,.05)*.36
      model.rotation.y=angle
      renderer.render(scene,camera)
    }
  }
}
