import * as T from 'three'
import {Peer} from 'peerjs'
import {Room,rank,colors} from './network.js'
import {Race,makeTrack,clamp,wrap} from './race.js'
import {dispose,carView,coverFocus} from './geometry.js'
import {vehicle,skidMarks,tyreSmoke} from './vehicles.js'
import {cars,carId,paints} from './cars.js'
import {BotRace,Profile,levels} from './career.js'
import {showroom,sprint} from './garage.js'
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
let selected=0
try{selected=carId(Number(localStorage.getItem('pine-model')))}catch{}
let profile=new Profile()
try{profile=new Profile(JSON.parse(localStorage.getItem('pine-career')))}catch{}
function balance(){
  for(const node of document.querySelectorAll('.cash'))node.textContent=profile.cash+' CR'
}
function save(){
  balance()
  try{localStorage.setItem('pine-career',JSON.stringify(profile))}
  catch{$('#saveFail').hidden=false}
}
balance()
const paintFor=id=>paints[profile.colors[id]].color
let player=vehicle(selected,paintFor(selected))
player.traverse(o=>o.castShadow=false)
scene.add(player)
const smoke=tyreSmoke(scene),marks=skidMarks(scene),look=new T.Vector3(),offset=new T.Vector3()
const trails=new Map()
function botTrails(slot){
  if(!trails.has(slot)){
    const smoke=tyreSmoke(scene)
    smoke.resize(renderer.domElement.height*1.45)
    trails.set(slot,{smoke,marks:skidMarks(scene)})
  }
  return trails.get(slot)
}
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
  for(const trail of trails.values())trail.smoke.resize(renderer.domElement.height*1.45)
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
function recordKey(){
  return 'pine-valley-best-'+track.seed+(selected?'-'+selected:'')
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
  car=new Race(track,manual,cars[selected])
  sound()
  driveTime=finished=0
  if(!room)try{car.best=Number(localStorage.getItem(recordKey()))||0}catch{}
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
  const engine=car.engine
  $('#gear').textContent=engine.indicator
  $('#speed').textContent=Math.round(car.speed*3.6)
  $('#rpm').textContent=Math.round(engine.rpm/10)*10+' RPM'
  $('#band').style.setProperty('--empty',(100-engine.rpm/72).toFixed(1)+'%')
  $('#dial').classList.toggle('hot',engine.rpm>=6500||engine.limiting)
  $('#clock').textContent=format(car.timer)
  $('#lap').textContent=room?Math.min(car.lap,room.laps)+' / '+room.laps:car.lap
  $('#last').textContent=car.last?format(car.last):'–:––.––'
  $('#best').textContent=car.best?format(car.best):'–:––.––'
}

const keys=new Set(),dialog=$('dialog')
let audio,muted=false,manual=false
const volume=$('#volume')
try{
  manual=localStorage.getItem('pine-transmission')==='manual'
  const saved=localStorage.getItem('pine-volume')
  if(saved!==null&&Number.isFinite(Number(saved)))volume.value=saved
}catch{}
function transmission(value){
  manual=value
  if(car)car.engine.manual=value
  $('#automatic').setAttribute('aria-pressed',String(!value))
  $('#manual').setAttribute('aria-pressed',String(value))
  $('#transLabel').textContent=value?'MAN':'AUTO'
  $('#dash').classList.toggle('manual',value)
  $('#shiftInfo').textContent=value?
    'E o + para subir, Q o − para bajar. Cambia cuando la marcha se ilumine en rojo.':
    'El coche cambia de marcha según tu velocidad. Mantén el freno al parar para dar marcha atrás.'
  dirty=true
}
transmission(manual)
for(const id of ['automatic','manual']){
  $('#'+id).onclick=()=>{
    transmission(id==='manual')
    try{localStorage.setItem('pine-transmission',id)}catch{}
  }
}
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
  const silent=muted || finished || mode!=='race' || dialog.open || !car.started || room?.elapsed<0 || !document.hasFocus()
  audio?.update(car,control,silent,volume.valueAsNumber/100,room?.local?room.players:null)
}
function release(){
  keys.clear()
  document.querySelectorAll('.down').forEach(b=>b.classList.remove('down'))
  sound()
}
function pause(){
  const home=mode==='home'
  $('#back').textContent=home?'Listo':'Continuar'
  $('dialog details').open=false
  $('#restart').hidden=$('#original').hidden=!!room
  $('#paused').textContent=home?'Ajustes':room?.local?'Pausa · Nivel '+(room.index+1):room?'La carrera sigue en curso':'Pausa'
  $('#quit').textContent=room?.local?'Volver a niveles':room?(room.host?'Cerrar sala':'Abandonar carrera'):'Menú principal'
  $('#retryLevel').hidden=!room?.local
  if(dialog.open)dialog.close()
  else dialog.showModal()
  release()
}
function press(code){
  if(dialog.open||mode!=='race')return
  if(code==='KeyE'||code==='KeyQ'){
    if(manual&&!finished){
      car.engine.shift(code==='KeyE'?1:-1)
      dirty=true
    }
  }
  else if(code==='KeyR'){if(!room||(!finished&&room.elapsed>=0)){car.recover();dirty=true}}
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
const controls=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyS','KeyA','KeyD','KeyR','Space','Enter','Escape','KeyP','KeyM','KeyQ','KeyE']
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
$('#options').onclick=$('#pause').onclick=e=>{e.currentTarget.blur();pause()}
$('#back').onclick=pause
$('#original').onclick=()=>{reset(0);pause()}
dialog.onclose=()=>{release();document.activeElement?.blur()}
const control={gas:false,brake:false,turn:0,hand:false}
function drive(dt){
  control.gas=keys.has('ArrowUp')||keys.has('KeyW')
  control.brake=keys.has('ArrowDown')||keys.has('KeyS')
  control.turn=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'))
  control.hand=keys.has('Space')
  const before=car.lap
  if(room?.local){
    room.step(dt,control)
    for(const bot of room.players){
      if(!bot.slot)continue
      const trail=botTrails(bot.slot),c=bot.car
      const active=!bot.time&&!c.safe
      trail.marks.update(c,active&&(c.slip>3.7||bot.hand))
      trail.smoke.update(c,dt,active)
    }
  }
  else car.step(dt,control)
  if(car.lap>before){
    if(room && car.lap>room.laps){
      finished=room.elapsed
      car.timer=car.last
      smoke.clear()
      car.vx=car.vz=0
      if(room.local)return
      say('¡Meta!  '+format(finished))
      release()
      $('#quit').textContent='Salir de la carrera'
      return
    }
    if(!room)try{localStorage.setItem(recordKey(),car.best)}catch{}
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
  const mapVisible=mode==='tour'||(mode==='race'&&car.started)
  $('#route').toggleAttribute('hidden',!mapVisible)
  if(mapVisible)mapDrivers()
  renderer.render(scene,camera)
}
let then=performance.now(),bank=0
function frame(t){
  const elapsed=Math.max(0,(t-then)/1000)
  then=t
  if(mode==='race'){
    const running=room&&!room.local?room.elapsed>=0:!dialog.open&&document.hasFocus()
    if(running&&!finished){
      bank+=Math.min(.15,elapsed)
      while(bank>=1/120&&!finished){drive(1/120);bank-=1/120}
    }
    if(room?.local&&finished)finishLevel()
    else if(room)syncRace(t,elapsed)
    if(car.started)sound()
  }
  if(dirty)draw()
  if(mode==='garage'){
    display.draw(elapsed)
    if(listening){
      const time=(performance.now()-listening)/1000
      if(time>=2.2||!document.hasFocus())stopMotor()
      else audio.preview(cars[browsing],time,volume.valueAsNumber/100)
    }
  }
  requestAnimationFrame(frame)
}


function show(page){
  if(mode==='garage')stopMotor()
  mode=page
  document.body.classList.toggle('garage',page==='garage')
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
  for(const trail of trails.values()){
    trail.smoke.clear()
    trail.marks.clear()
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
    row.textContent=p.name+(room.slot===p.slot&&!room.local?' · Tú':'')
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
  renderDrivers('#roster',room.players,p=>cars[p.model].name)
}
function onlineStart(){
  reset(room.seed)
  clearGrid()
  if(room.local)room.grid(car)
  else car.grid(room.slot)
  look.set(car.x,0,car.z+4)
  for(const p of room.players){
    if(p.slot===room.slot)continue
    const obj=vehicle(p.model,paints[p.paint]?.color)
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
    },Peer,selected,profile.colors[selected])
  }catch{error('Este navegador no ha podido iniciar PeerJS.')}
}
let lastBoard=0
const projected=new T.Vector3()
function syncRace(t,delta){
  const seconds=room.elapsed
  const count=$('#count')
  count.hidden=seconds>.85&&!finished
  if(!count.hidden)count.textContent=seconds>=0?'¡YA!':Math.min(3,Math.ceil(-seconds))
  if(!room.local)room.update(t,{x:car.x,z:car.z,vx:car.vx,vz:car.vz,a:car.angle,progress:finished?room.laps:car.progress,time:finished,
    y:car.road.y,gx:car.road.dx*car.road.slope,gz:car.road.dz*car.road.slope,
    safe:car.safe>0,ride:car.ride,roll:car.roll,pitch:car.pitch,steer:car.steer})
  if(mode!=='race')return
  for(const [slot,rival] of rivals){
    const {obj,tag}=rival
    const pose=room.poses[slot]
    if(pose){
      const corrected=pose.ack!==rival.ack
      rival.ack=pose.ack
      const blend=room.local||corrected?1:1-Math.exp(-delta*32)
      const lead=room.local?0:clamp(seconds-pose.stamp,0,.1)+(corrected?0:.023)
      obj.position.x+=(pose.x+pose.vx*lead-obj.position.x)*blend
      obj.position.z+=(pose.z+pose.vz*lead-obj.position.z)*blend
      obj.position.y+=(pose.y+(pose.gx*pose.vx+pose.gz*pose.vz)*lead-obj.position.y)*blend
      rival.angle+=wrap(pose.a-rival.angle)*blend
      alignTruck(obj,rival.angle,pose.gx,pose.gz)
      const driver=room.local?room.players[slot].car:null
      const lean=driver?clamp(driver.yaw*driver.speed*.002,-.09,.09):0
      suspension(obj,pose.ride,pose.roll+lean,pose.pitch,driver?.rumble||0,0,pose.steer,driver?.tyres)
      obj.visible=!pose.time&&(!pose.safe||Math.floor(seconds*12)%2===0)
    }
    projected.copy(obj.position)
    projected.y+=2.3
    projected.project(camera)
    tag.hidden=!obj.visible||Math.abs(projected.z)>1||Math.abs(projected.x)>1||Math.abs(projected.y)>1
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
function updateProgress(){
  $('#completed').textContent=profile.unlocked===levels.length?'Completada':'Nivel '+(profile.unlocked+1)+' / '+levels.length
}
updateProgress()
function openLevels(){
  leave('career')
  const list=$('#levels')
  list.replaceChildren()
  levels.forEach((level,i)=>{
    const b=document.createElement('button')
    b.disabled=i>profile.unlocked
    b.className=i===profile.unlocked?'current':b.disabled?'':'win'
    const goal=level.goal===level.bots+1?'Termina':level.goal===1?'Gana':'Top '+level.goal
    const details=level.bots+(level.bots===1?' bot':' bots')+' · '+level.laps+(level.laps===1?' vuelta':' vueltas')+' · '+goal
    const badge=b.disabled?'<svg viewBox="0 0 24 24" aria-label="Bloqueado"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg>':i+1
    b.innerHTML='<span class="num">'+badge+'</span><span>'+level.name+'<small>'+details+'</small></span><b>'+level.prize+' CR'+(profile.best[i]?'<small>Mejor · '+profile.best[i]+'.º</small>':'')+'</b>'
    b.onclick=()=>beginLevel(i)
    list.append(b)
  })
}
function beginLevel(i){
  if(i>profile.unlocked||!levels[i])return
  room=new BotRace(i,selected)
  onlineStart()
}
function finishLevel(){
  const {place,reward,passed,unlocked,order}=room.award(profile)
  save()
  updateProgress()
  show('payout')
  $('#placement').textContent=place===1?'¡Victoria!':place+'.º puesto'
  $('#raceTime').textContent=room.level.name+' · '+format(finished)
  $('#earnings').textContent='+ '+reward+' CR'
  renderDrivers('#standing',order,p=>p.time?format(p.time):'En pista')
  const next=levels[room.index+1]
  $('#advancement').textContent=!passed?'Has cobrado por terminar. Repite el nivel para cumplir el objetivo.':
    !next?'¡Has completado las seis carreras!':unlocked?'Nivel desbloqueado · '+next.name:'Nivel superado'
  $('#nextLevel').hidden=!next||!passed
  $('#repeatLevel').classList.toggle('primary',!passed)
}
$('#careerOpen').onclick=$('#allLevels').onclick=openLevels
$('#repeatLevel').onclick=$('#retryLevel').onclick=()=>beginLevel(room.index)
$('#nextLevel').onclick=()=>beginLevel(room.index+1)
$('#goGarage').onclick=()=>{leave();$('#garageOpen').click()}
let display,browsing,swatch,listening=0
function stopMotor(){
  if(listening)audio.preview(null)
  listening=0
  $('#listen').classList.remove('playing')
  $('#listen span').textContent='Escuchar'
}
function carLabel(){
  const spec=cars[selected]
  $('#chosen').textContent=spec.name
  $('#chosen').style.setProperty('--paint','#'+(paintFor(selected)??spec.paint).toString(16).padStart(6,'0'))
}
function previewPaint(id){
  swatch=id
  const paint=paints[id],owned=profile.owned[id],spec=cars[browsing]
  display.load(browsing,paint.color)
  const price=owned?'':' · '+paint.cost+' CR'
  $('#paintName').textContent=paint.name+price
  const same=selected===browsing&&profile.colors[browsing]===id
  $('#pick').disabled=!owned&&profile.cash<paint.cost
  $('#pick').textContent=$('#pick').disabled?'Te faltan '+(paint.cost-profile.cash)+' CR':
    !owned?'Comprar y equipar'+price:same?'Mantener este coche':'Elegir '+spec.name
  for(const [i,b] of [...$('#swatches').children].entries()){
    b.style.setProperty('--swatch','#'+(paints[i].color??spec.paint).toString(16).padStart(6,'0'))
    b.setAttribute('aria-pressed',String(i===id))
    b.title=paints[i].name+(profile.owned[i]?'':' · '+paints[i].cost+' CR')
    b.setAttribute('aria-label',b.title)
  }
}
paints.forEach((paint,i)=>{
  const b=document.createElement('button')
  b.onclick=()=>previewPaint(i)
  $('#swatches').append(b)
})
function browse(step){
  stopMotor()
  browsing=(browsing+step+cars.length)%cars.length
  const spec=cars[browsing],time=sprint(spec)
  previewPaint(profile.colors[browsing])
  $('#position').textContent='0'+(browsing+1)+' / 0'+cars.length
  $('#carName').textContent=spec.name
  $('#motorName').textContent=spec.type+' · '+spec.motor
  $('#maxSpeed').textContent=spec.top+' km/h'
  $('#acceleration').textContent=time.toFixed(2).replace('.',',')+' s'
  $('#drift').textContent=spec.drift+' / 10'
  const scores=[spec.top/128,1.44/time,spec.drift/10]
  document.querySelectorAll('#garage .bar i').forEach((bar,i)=>bar.style.width=100*scores[i]+'%')
  $('#listen').disabled=muted||!window.AudioContext||!volume.valueAsNumber
  if($('#listen').disabled)$('#listen span').textContent='Silenciado'
}
carLabel()
$('#garageOpen').onclick=()=>{
  display??=showroom($('#model'))
  browsing=selected
  show('garage')
  browse(0)
}
$('#carPrev').onclick=()=>browse(-1)
$('#carNext').onclick=()=>browse(1)
$('#cancelPick').onclick=()=>show('home')
$('#listen').onclick=()=>{
  if(listening)return stopMotor()
  enableAudio()
  listening=performance.now()
  $('#listen').classList.add('playing')
  $('#listen span').textContent='Parar'
}
window.addEventListener('keydown',e=>{
  if(mode!=='garage'||e.ctrlKey||e.altKey||e.metaKey)return
  if(e.key==='Escape')show('home')
  if(e.key==='ArrowRight')browse(1)
  if(e.key==='ArrowLeft')browse(-1)
})
$('#pick').onclick=()=>{
  if(selected!==browsing||profile.colors[browsing]!==swatch){
    if(!profile.equip(browsing,swatch))return
    save()
    selected=browsing
    try{localStorage.setItem('pine-model',selected)}catch{}
    removeCar(player)
    player=vehicle(selected,paintFor(selected))
    player.traverse(o=>o.castShadow=false)
    scene.add(player)
    carLabel()
    reset(0)
  }
  show('home')
}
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
$('#quit').onclick=()=>room?.local?openLevels():leave()
for(const button of document.querySelectorAll('.leave'))button.onclick=()=>leave()
window.addEventListener('pagehide',()=>room?.close())
resize()
reset(0)
show('home')
frame(performance.now())
