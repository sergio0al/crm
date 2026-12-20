import * as T from 'three'
import {Peer} from 'peerjs'
import {Room,rank,colors} from './network.js'
import {Race,makeTrack,clamp,wrap} from './race.js'
import {dispose,carView,coverFocus} from './geometry.js'
import {truck,skidMarks,tyreSmoke} from './vehicles.js'
import {landscape} from './world.js'
import {applyContact} from './contacts.js'
import {createAudio} from './sound.js'
const $=q=>document.querySelector(q)
const renderer=new T.WebGLRenderer({canvas:$('canvas'),antialias:true,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate=false
const scene=new T.Scene()
scene.background=new T.Color(0x54b18f)
const camera=new T.PerspectiveCamera(38,1,.6,240)
const sun=new T.DirectionalLight(new T.Color(.61,.49,.32),Math.PI*1.52)
scene.add(new T.AmbientLight(new T.Color(.405,.528,.69),Math.PI),sun,sun.target)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-64,right:64,bottom:-62,top:62,near:1,far:222})
sun.shadow.mapSize.set(2048,2048)
sun.shadow.bias=-.00044
sun.shadow.normalBias=.065
function lightAt(x,z){
  sun.position.set(x+86,99,z-32)
  sun.target.position.set(x,0,z)
  renderer.shadowMap.needsUpdate=true
}
let player=truck()
player.traverse(o=>o.castShadow=false)
scene.add(player)
const smoke=tyreSmoke(scene),marks=skidMarks(scene),look=new T.Vector3(),offset=new T.Vector3()
const elevation=33*Math.PI/180
function resize(){
  const w=innerWidth,h=innerHeight
  const factor=Math.max(1,Math.min(1.7,1.22*h/w))
  const axis=44*Math.cos(elevation)*factor/Math.sqrt(2)
  offset.set(axis,44*Math.sin(elevation)*factor,axis)
  camera.aspect=w/h
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(2,devicePixelRatio,Math.sqrt(3300000/(w*h))))
  renderer.setSize(w,h,false)
  smoke.resize(renderer.domElement.height*1.45)
  dirty=true
}
let track,world,car,dirty=true,notification,room,finished=0,mode='home',driveTime=0
const rivals=new Map()
function say(text){
  clearTimeout(notification)
  $('#notice').textContent=text
  $('#notice').style.opacity=1
  notification=setTimeout(()=>$('#notice').style.opacity=0,1700)
}
function reset(seed){
  if(!world || seed!==track.seed){
    if(world)dispose(world)
    track=makeTrack(seed)
    world=landscape(track)
    scene.add(world)
    mapRoute()
    lightAt(0,-16)
  }
  car=new Race(track)
  sound()
  driveTime=finished=0
  if(!room)try{car.best=Number(localStorage.getItem('pine-valley-best-'+track.seed))||0}catch{}
  smoke.clear()
  marks.clear()
  look.set(0,0,0)
  dirty=true
  $('#notice').style.opacity=0
}
function format(time){
  const n=Math.floor(time*100+.000001)
  return Math.floor(n/6000)+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0')
}
function hud(){
  $('#clock').textContent=format(car.timer)
  $('#lap').textContent=room?Math.min(car.lap,room.laps)+' / '+room.laps:car.lap
  $('#last').textContent=car.last?format(car.last):'–:––.––'
  $('#best').textContent=car.best?format(car.best):'–:––.––'
}

const keys=new Set(),dialog=$('dialog')
let audio,muted=false
const volume=$('#volume')
try{
  const saved=localStorage.getItem('pine-volume')
  if(saved!==null&&Number.isFinite(Number(saved)))volume.value=saved
}catch{}
$('#level').textContent=volume.value+' %'
volume.oninput=()=>{
  muted=false
  $('#level').textContent=volume.value+' %'
  try{localStorage.setItem('pine-volume',volume.value)}catch{}
  enableAudio()
  sound()
}
function enableAudio(){
  if(muted||!window.AudioContext)return
  audio??=createAudio()
  audio.resume()
}
function sound(){
  const silent=muted || finished || mode!=='race' || dialog.open || !car.started || !document.hasFocus()
  audio?.update(car,control,silent,volume.valueAsNumber/100)
}
function release(){
  keys.clear()
  document.querySelectorAll('.down').forEach(b=>b.classList.remove('down'))
  sound()
}
function pause(){
  $('#restart').hidden=$('#original').hidden=!!room
  $('#paused').textContent=room?'La carrera sigue en curso':'Pausa'
  $('#quit').textContent=room?(room.host?'Cerrar sala':'Abandonar carrera'):'Menú principal'
  if(dialog.open)dialog.close()
  else dialog.showModal()
  release()
}
function press(code){
  if(dialog.open||mode!=='race')return
  if(code==='KeyR'){if(!room||(!finished&&room.elapsed>=0)){car.recover();dirty=true}}
  else if(code==='Enter'){if(!room)reset(track.seed)}
  else if(code==='KeyM'){
    muted=!muted
    enableAudio()
    say(muted?'Sonido desactivado':'Sonido activado')
    sound()
  }
  else if(code==='Escape'||code==='KeyP')pause()
  else{keys.add(code);enableAudio()}
}
const controls=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyS','KeyA','KeyD','KeyR','Space','Enter','Escape','KeyP','KeyM']
window.addEventListener('keydown',e=>{
  if(mode!=='race')return
  if(e.ctrlKey||e.altKey||e.metaKey||!controls.includes(e.code))return
  if(dialog.open){
    if(e.code==='KeyP')pause()
    return
  }
  if(e.target.tagName==='BUTTON' && e.code==='Enter')return
  e.preventDefault()
  if(!e.repeat)press(e.code)
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',release)
window.addEventListener('resize',resize)
for(const button of document.querySelectorAll('[data-code]')){
  button.addEventListener('pointerdown',e=>{
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    button.classList.add('down')
    press(button.dataset.code)
  })
  button.addEventListener('lostpointercapture',()=>{
    keys.delete(button.dataset.code);button.classList.remove('down')
  })
}
$('#new').onclick=e=>{e.currentTarget.blur();release();reset(Math.floor(Math.random()*1e8)+1)}
$('#pause').onclick=e=>{e.currentTarget.blur();pause()}
$('#back').onclick=pause
$('#original').onclick=()=>{reset(0);pause()}
dialog.onclose=()=>{release();document.activeElement?.blur()}
const control={gas:false,brake:false,turn:0,hand:false}
function drive(dt){
  control.gas=keys.has('ArrowUp')||keys.has('KeyW')
  control.brake=keys.has('ArrowDown')||keys.has('KeyS')
  control.turn=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'))
  control.hand=keys.has('Space')
  if(car.step(dt,control)){
    if(room && car.lap>room.laps){
      finished=room.elapsed
      car.timer=car.last
      smoke.clear()
      car.vx=car.vz=0
      say('¡Meta!  '+format(finished))
      release()
      $('#quit').textContent='Salir de la carrera'
      return
    }
    if(!room)try{localStorage.setItem('pine-valley-best-'+track.seed,car.best)}catch{}
    say((car.last===car.best?'Récord  ':'Vuelta  ')+format(car.last))
  }
  if(!car.started)return
  marks.update(car,car.slip>3.7||control.hand)
  smoke.update(car,dt)
  driveTime+=dt
  const lead=room?1:Math.min(1,driveTime*.78)
  const ahead=track.at(car.road.s+6)
  const x=car.x+T.MathUtils.lerp(-3.82,clamp(car.vx*.17+(ahead.x-car.x)*.22,-7,7),lead)
  const z=car.z+T.MathUtils.lerp(-7.1,clamp(car.vz*.17+(ahead.z-car.z)*.22,-7,7),lead)
  const k=1-Math.exp(-dt*8)
  look.x+=(x-look.x)*k;look.z+=(z-look.z)*k
  look.y+=(car.road.y-look.y)*k
  dirty=true
}
function suspension(obj,ride,roll,pitch,rumble,kick,steer,tyres){
  const {body,wheels}=obj.userData
  body.position.y=ride+rumble+kick*.035
  body.rotation.z=roll+rumble*.43+kick*.027
  body.rotation.x=pitch+kick*.057
  for(let i=0;i<4;i++){
    const w=wheels[i]
    w.position.y=.386+(tyres?tyres[i]:ride)
    if(w.position.z<0)w.rotation.y=-steer*.46
  }
}
const up=new T.Vector3(0,1,0),groundNormal=new T.Vector3(),tilt=new T.Quaternion()
function alignTruck(obj,a,gx,gz){
  groundNormal.set(-gx,1,-gz).normalize()
  tilt.setFromUnitVectors(up,groundNormal)
  obj.quaternion.setFromAxisAngle(up,-a).premultiply(tilt)
}
function draw(){
  dirty=false
  player.position.set(car.x,car.road.y,car.z)
  // Open the roof only over a tunnel or the lower road of the viaduct.
  const below=track.tunnels.some(t=>Math.abs(car.road.s-t.s)<t.half+32) ||
    Math.abs(car.road.s-track.underpass)<35
  if(below)coverFocus.copy(player.position)
  else coverFocus.set(0,100,0)
  alignTruck(player,car.angle,car.road.dx*car.road.slope,car.road.dz*car.road.slope)
  const kick=clamp(Math.max(car.impact,car.crash)/13,0,1)*Math.sin(driveTime*74)
  suspension(player,car.ride,car.roll+clamp(car.yaw*car.speed*.002,-.09,.09),
    car.pitch,car.rumble,kick,car.steer,car.tyres)
  player.visible=car.safe<=0||Math.floor(car.safe*12)%2===0
  camera.position.copy(offset).multiplyScalar(mode==='tour'?1.46:1).add(look)
  const shake=kick*.16+car.rumble*.85+Math.min(1,car.bump)*.052
  camera.lookAt(look.x+kick*.083,look.y+shake,look.z-kick*.083)
  camera.updateMatrixWorld()
  carView.copy(player.position).applyMatrix4(camera.matrixWorldInverse)
  if(Math.abs(look.x-sun.target.position.x)>21 || Math.abs(look.z-16-sun.target.position.z)>21)lightAt(look.x,look.z-16)
  hud()
  $('#route').hidden=mode!=='tour'&&(!car.started||mode!=='race')
  if(!$('#route').hidden)mapDrivers()
  renderer.render(scene,camera)
}
let then=performance.now(),bank=0
function frame(t){
  const elapsed=Math.max(0,(t-then)/1000)
  then=t
  if(mode==='race'){
    const running=room?room.elapsed>=0:!dialog.open&&document.hasFocus()
    if(running&&!finished){
      bank+=Math.min(.15,elapsed)
      while(bank>=1/120&&!finished){drive(1/120);bank-=1/120}
    }
    if(room)syncRace(t,elapsed)
    if(car.started)sound()
  }
  if(dirty)draw()
  requestAnimationFrame(frame)
}


function show(page){
  mode=page
  const playing=page==='race'
  document.body.classList.toggle('menu',!playing&&page!=='tour')
  document.body.classList.toggle('touring',page==='tour')
  $('#tour').hidden=page!=='tour'
  document.body.classList.toggle('online',!!room)
  $('#menu').hidden=playing||page==='tour'
  dirty=true
  for(const panel of document.querySelectorAll('#menu section>div:not(#logo)'))panel.hidden=panel.id!==page
  if(dialog.open)dialog.close()
  document.activeElement?.blur()
  $('#board').hidden=!playing||!room
  $('#count').hidden=true
  $('#notice').style.opacity=0
  $('#menu').scrollTop=0
  bank=0
  release()
}
function removeCar(obj){
  obj.traverse(child=>{if(child.material?.isShaderMaterial)child.material.dispose()})
  dispose(obj)
}
function removeRival(slot){
  const rival=rivals.get(slot)
  if(!rival)return
  removeCar(rival.obj)
  rival.tag.remove()
  rivals.delete(slot)
}
function clearGrid(){
  for(const slot of rivals.keys())removeRival(slot)
  if(player.userData.tinted){
    removeCar(player)
    player=truck()
    player.traverse(o=>o.castShadow=false)
    scene.add(player)
  }
}
function leave(page='home'){
  room?.close()
  room=null
  clearGrid()
  reset(0)
  show(page)
}
function renderDrivers(selector,list,detail){
  const container=$(selector)
  container.replaceChildren()
  list.forEach((p,i)=>{
    const row=document.createElement('div')
    row.style.setProperty('--car',colors[p.slot])
    row.className='driver'
    row.textContent=p.name+(room.slot===p.slot?' · Tú':'')
    const info=document.createElement('small')
    info.textContent=detail(p,i)
    row.append(info)
    container.append(row)
  })
}
function lobby(){
  if(mode!=='lobby'){
    clearGrid()
    reset(0)
    show('lobby')
  }
  $('#copy').textContent=room.code
  $('#copy').dataset.caption='Copiar'
  $('#start').hidden=$('#settings').hidden=!room.host
  $('#start').disabled=room.players.length<2
  $('#laps').value=room.laps
  $('#course').value=room.seed?'1':'0'
  $('#lobbyStatus').textContent=room.host?(room.players.length<2?'Esperando a otro piloto…':room.players.length+' de 4 pilotos en la sala'):
    (room.seed?'Circuito aleatorio':'Circuito original')+' · '+room.laps+(room.laps===1?' vuelta':' vueltas')+'. Esperando la salida…'
  renderDrivers('#roster',room.players,p=>p.slot===0?'Anfitrión':'Listo')
}
function onlineStart(){
  reset(room.seed)
  clearGrid()
  car.grid(room.slot)
  if(room.slot!==0){
    removeCar(player)
    player=truck(false,colors[room.slot])
    player.userData.tinted=true
    player.traverse(o=>o.castShadow=false)
    scene.add(player)
  }
  look.set(car.x,0,car.z+4)
  for(const p of room.players){
    if(p.slot===room.slot)continue
    const obj=truck(false,colors[p.slot])
    obj.traverse(o=>o.castShadow=false)
    obj.position.set(19+[-1.55,1.55,-4.65,4.65][p.slot],0,-32)
    obj.rotation.y=-Math.PI
    scene.add(obj)
    const tag=document.createElement('span')
    tag.textContent=p.name
    tag.style.setProperty('--car',colors[p.slot])
    $('#tags').append(tag)
    rivals.set(p.slot,{obj,tag,ack:0,angle:Math.PI})
  }
  lastBoard=-Infinity
  show('race')
}
function results(){
  show('results')
  const order=rank(room.players,room.poses)
  $('#outcome').textContent=order[0].slot===room.slot?'¡Has ganado!':'Clasificación'
  renderDrivers('#ranking',order,p=>room.poses[p.slot]?.time?format(room.poses[p.slot].time):'Sin terminar')
  $('#again').hidden=!room.host
  $('#resultStatus').textContent=room.host?'Puedes iniciar otra carrera con los mismos pilotos.':'Esperando al anfitrión para la revancha.'
}
function openRoom(joinCode){
  $('#error').textContent=''
  show('waiting')
  const error=text=>{
    leave('connect')
    $('#error').textContent=text
  }
  try{
    room=new Room($('#name').value,joinCode,{
      lobby,start:onlineStart,results,error,
      contact(pose){
        if(finished||car.safe>0)return
        applyContact(car,pose,room.elapsed)
        dirty=true
      },
      left(slot){
        removeRival(slot)
        if(mode==='race')say('Un piloto ha salido de la sala')
      }
    },Peer)
  }catch{error('Este navegador no ha podido iniciar PeerJS.')}
}
let lastBoard=0
const projected=new T.Vector3()
function syncRace(t,delta){
  const seconds=room.elapsed
  const count=$('#count')
  count.hidden=seconds>.85&&!finished
  if(!count.hidden)count.textContent=seconds>=0?'¡YA!':Math.min(3,Math.ceil(-seconds))
  room.update(t,{x:car.x,z:car.z,vx:car.vx,vz:car.vz,a:car.angle,progress:finished?room.laps:car.progress,time:finished,
    y:car.road.y,gx:car.road.dx*car.road.slope,gz:car.road.dz*car.road.slope,
    safe:car.safe>0,ride:car.ride,roll:car.roll,pitch:car.pitch,steer:car.steer})
  if(mode!=='race')return
  for(const [slot,rival] of rivals){
    const {obj,tag}=rival
    const pose=room.poses[slot]
    if(pose){
      const corrected=pose.ack!==rival.ack
      rival.ack=pose.ack
      const blend=corrected?1:1-Math.exp(-delta*32)
      const lead=clamp(seconds-pose.stamp,0,.1)+(corrected?0:.023)
      obj.position.x+=(pose.x+pose.vx*lead-obj.position.x)*blend
      obj.position.z+=(pose.z+pose.vz*lead-obj.position.z)*blend
      obj.position.y+=(pose.y+(pose.gx*pose.vx+pose.gz*pose.vz)*lead-obj.position.y)*blend
      rival.angle+=wrap(pose.a-rival.angle)*blend
      alignTruck(obj,rival.angle,pose.gx,pose.gz)
      suspension(obj,pose.ride,pose.roll,pose.pitch,0,0,pose.steer)
      obj.visible=!pose.time&&(!pose.safe||Math.floor(seconds*12)%2===0)
    }
    projected.copy(obj.position)
    projected.y+=2.3
    projected.project(camera)
    tag.hidden=!obj.visible||Math.abs(projected.z)>1
    tag.style.left=((projected.x+1)*50)+'%'
    tag.style.top=((1-projected.y)*50)+'%'
  }
  if(t-lastBoard>=120){
    lastBoard=t
    renderDrivers('#board',rank(room.players,room.poses),p=>{
      const state=room.poses[p.slot]
      return state?.time?'✓':Math.max(1,Math.floor(state?.progress||0)+1)+'/'+room.laps
    })
    let place=0
    for(const row of $('#board').children){
      row.className=''
      row.firstChild.textContent=(++place)+'. '+row.firstChild.textContent
    }
    if(room.finishBy){
      const cutoff=document.createElement('div')
      cutoff.textContent='Cierre en '+Math.max(0,Math.ceil(room.finishBy-seconds))+' s'
      $('#board').append(cutoff)
    }
    if(finished) {
      count.hidden=false
      count.style.fontSize='clamp(20px,3vw,34px)'
      count.textContent='Meta · '+format(finished)
    }else count.style.fontSize=''
  }
  dirty=true
}
function mapPoint(p){
  return [Math.round((p.x-p.z-132)*.72),Math.round((p.x+p.z+107)*.72)]
}
function mapRoute(){
  const nodes=[]
  for(let s=0;s<track.length;s+=2)nodes.push(mapPoint(track.at(s)).join(','))
  const path='M'+nodes.join('L')+'Z'
  $('#routeLine').setAttribute('d',path)
  $('#routeTop').setAttribute('d',path)
  const dots=$('#dots')
  dots.replaceChildren()
  for(let i=0;i<4;i++){
    const c=document.createElementNS('http://www.w3.org/2000/svg','circle')
    c.setAttribute('fill',colors[i])
    c.setAttribute('stroke','#10292e')
    c.setAttribute('stroke-width',6)
    dots.append(c)
  }
}
function mapDrivers(){
  const dots=$('#dots').children
  for(let i=0;i<4;i++){
    const me=i===(room?.slot??0),p=me?car:room?.poses[i],el=dots[i]
    el.style.display=p?'':'none'
    if(!p)continue
    const [x,y]=mapPoint(p)
    el.setAttribute('cx',x);el.setAttribute('cy',y);el.setAttribute('r',me?19:14)
  }
}
let stop=0
function tour(step){
  const [lake,cross]=track.bridges,[pass,canyon]=track.tunnels
  const views=[
    ['Puente del lago',lake.s],['Paso de montaña',pass.s-29],
    ['Túnel de la sierra',pass.s],['Curvas alpinas',track.parts[10].s+7],
    ['Viaducto azul',cross.s],['Bosque de otoño',track.parts[18].s+10],
    ['Cañón rojo',canyon.s-36],['Túnel del cañón',canyon.s],
    ['Paso inferior',track.underpass],['Última chicane',track.length-97]
  ]
  stop=(stop+step+views.length)%views.length
  const [name,s]=views[stop],p=track.at(s)
  car.x=p.x;car.z=p.z;car.angle=Math.atan2(p.dx,-p.dz)
  car.road=track.nearest(p.x,p.z,s)
  look.set(p.x,p.y,p.z)
  $('#landmark').textContent=name
  $('#distance').textContent=(stop+1)+' / '+views.length+'  ·  '+(track.length/1000).toFixed(2).replace('.',',')+' KM'
  lightAt(p.x,p.z-10)
  dirty=true
}
$('#explore').onclick=()=>{show('tour');stop=0;tour(0)}
$('#prev').onclick=()=>tour(-1)
$('#next').onclick=()=>tour(1)
$('#return').onclick=()=>leave()
window.addEventListener('keydown',e=>{
  if(mode!=='tour')return
  if(e.code==='Escape')leave()
  if(e.code==='ArrowRight')tour(1)
  if(e.code==='ArrowLeft')tour(-1)
})
$('#solo').onclick=()=>{reset(0);show('race')}
$('#multi').onclick=()=>{$('#error').textContent='';show('connect')}
$('#create').onclick=()=>openRoom('')
$('#join').onsubmit=e=>{e.preventDefault();openRoom($('#code').value.trim().toUpperCase())}
$('#copy').onclick=async()=>{
  try{
    await navigator.clipboard.writeText(room.code)
    $('#copy').dataset.caption='Copiado'
  }catch{
    const range=document.createRange()
    range.selectNodeContents($('#copy'))
    getSelection().removeAllRanges()
    getSelection().addRange(range)
    $('#copy').dataset.caption='Ctrl + C'
  }
}
$('#course').onchange=()=>{
  room.seed=$('#course').value==='0'?0:Math.floor(Math.random()*1e8)+1
  room.lobby()
}
$('#laps').onchange=()=>{room.laps=Number($('#laps').value);room.lobby()}
$('#start').onclick=()=>room.start()
$('#again').onclick=()=>room.rematch()
$('#quit').onclick=()=>leave()
for(const button of document.querySelectorAll('.leave'))button.onclick=()=>leave()
window.addEventListener('pagehide',()=>room?.close())
resize()
reset(0)
show('home')
frame(performance.now())
