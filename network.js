
import {Contacts} from './contacts.js'

import {carId,paintId} from './cars.js'
const prefix='pinedrift-v4-'
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),v=>alphabet[v%32]).join('')
const nick=s=>String(s??'').replace(/[\x00-\x1f<>]/g,'').trim().slice(0,14)||'Piloto'
export const colors=['#ffe085','#ff7967','#70c6ff','#bfa1ff']
export function validPose(p) {
  return p && ['x','z','vx','vz','a','progress','time'].every(k=>Number.isFinite(p[k])) &&
    Math.abs(p.x)<200 && Math.abs(p.z)<285 && Math.abs(p.a)<4 &&
    Math.hypot(p.vx,p.vz)<45 && p.progress>=-99 && p.progress<=5.01 &&
    (p.y===undefined || (Number.isFinite(p.y)&&p.y>=0&&p.y<=8&&
      Number.isFinite(p.gx)&&Number.isFinite(p.gz)&&Math.hypot(p.gx,p.gz)<.5)) &&
    p.time>=0 && p.time<86400
}
export function rank(players,poses) {
  return [...players].sort((a,b)=>{
    const l=poses[a.slot],r=poses[b.slot]
    if(l?.time||r?.time)return (l?.time||Infinity)-(r?.time||Infinity)
    return (r?.progress||0)-(l?.progress||0)
  })
}

// One reliable WebRTC data channel per guest. Only the host changes the
// roster, starts a round and distributes the shared standings.
export class Room {
  constructor(name,joinCode,hooks,Peer,model=0,paint=0){
    this.paint=paintId(paint)
    this.model=carId(model)
    this.host=!joinCode
    this.code=joinCode||code()
    this.hooks=hooks
    this.name=nick(name)
    this.slot=this.host?0:-1
    this.players=[]
    this.links=new Map()
    this.poses={}
    this.round=0
    this.laps=3
    this.phase='connecting'
    this.skew=0
    this.latency=Infinity
    this.lastSend=0
    this.deadline=setTimeout(()=>this.fail('No se pudo conectar. Comprueba la red y el código.'),16000)
    const peer=this.peer=new Peer(prefix+(this.host?this.code:'guest-'+code()+code()))
    peer.on('error',e=>{
      if(this.closed)return
      if(e.type==='peer-unavailable')return this.fail('No se encuentra la sala. Revisa el código.')
      if(e.type==='unavailable-id')return this.fail('Código ocupado. Vuelve a crear la sala.')
      if(this.phase==='connecting')this.fail('No hay conexión con PeerJS. Comprueba tu red.')
      else if(this.host && this.phase==='lobby' && peer.disconnected)this.fail('Se perdió la conexión con PeerJS.')
    })
    peer.on('connection',conn=>{
      if(!this.host||this.closed){conn.close();return}
      this.accept(conn)
    })
    peer.on('open',()=>{
      if(this.closed)return
      if(this.host){
        clearTimeout(this.deadline)
        this.phase='lobby'
        this.players=[{slot:0,name:this.name,model:this.model,paint:this.paint}]
        this.lobby()
      }else this.connect(peer.connect(prefix+this.code,{reliable:true,serialization:'json'}))
    })
    peer.on('disconnected',()=>{
      if(this.closed||peer.destroyed)return
      try{peer.reconnect()}catch{}
    })
  }
  fail(message){
    if(this.closed)return
    this.close()
    this.hooks.error(message)
  }
  send(conn,message){
    if(!this.closed && conn?.open && (message.type!=='frame'||conn.bufferSize<3))conn.send(message)
  }
  broadcast(message){
    for(const conn of this.links.values())this.send(conn,message)
  }
  lobby(){
    this.broadcast({type:'lobby',players:this.players,laps:this.laps,seed:this.seed||0})
    this.hooks.lobby()
  }
  accept(conn){
    let slot=-1
    const leave=()=>{
      if(this.closed||this.links.get(slot)!==conn)return
      this.links.delete(slot)
      this.players=this.players.filter(p=>p.slot!==slot)
      delete this.poses[slot]
      if(this.phase==='lobby')this.lobby()
      else {
        this.broadcast({type:'left',slot})
        this.hooks.left(slot)
        this.checkFinish()
      }
    }
    conn.on('close',leave)
    conn.on('error',leave)
    conn.on('data',msg=>{
      if(this.closed||!msg)return
      if(slot===-1){
        if(msg.type!=='hello')return
        if(this.phase!=='lobby'||this.players.length>=4){
          this.send(conn,{type:'reject',reason:this.phase!=='lobby'?'La carrera ya ha empezado.':'La sala está llena.'})
          setTimeout(()=>conn.close(),500)
          return
        }
        slot=[1,2,3].find(i=>!this.links.has(i))
        this.links.set(slot,conn)
        this.players.push({slot,name:nick(msg.name),model:carId(msg.model),paint:paintId(msg.paint)})
        this.send(conn,{type:'welcome',slot})
        this.lobby()
      }else if(this.links.get(slot)===conn){
        if(msg.type==='ping')this.send(conn,{type:'pong',t:msg.t,host:Date.now()})
        if(msg.type==='pose'&&msg.round===this.round&&this.phase==='race'&&validPose(msg.p)&&!this.poses[slot]?.time){
          // A packet already in transit before contact must not undo the impulse.
          if(!msg.p.time && msg.p.ack!==(this.contacts.revisions[slot]||0))return
          this.poses[slot]=msg.p
          if(msg.p.time)this.checkFinish()
        }
      }
    })
  }
  connect(conn){
    this.uplink=conn
    conn.on('open',()=>{
      this.send(conn,{type:'hello',name:this.name,model:this.model,paint:this.paint})
      const ping=()=>this.send(conn,{type:'ping',t:Date.now()})
      ping()
      this.pings=setInterval(ping,1500)
    })
    const lost=()=>this.fail('El anfitrión ha cerrado la sala o se ha perdido la conexión.')
    conn.on('close',lost)
    conn.on('error',lost)
    conn.on('data',m=>{
      if(this.closed||!m)return
      if(m.type==='reject')return this.fail(String(m.reason).slice(0,100))
      if(m.type==='welcome'&&[1,2,3].includes(m.slot))this.slot=m.slot
      if(m.type==='pong'){
        const rtt=Date.now()-m.t
        if(rtt<this.latency){
          this.latency=rtt
          this.skew=m.host-m.t-rtt/2
        }
      }
      if(m.type==='lobby' && this.slot>0 && Array.isArray(m.players)){
        clearTimeout(this.deadline)
        this.players=m.players.slice(0,4).filter(p=>Number.isInteger(p.slot)&&colors[p.slot]).map(p=>({slot:p.slot,name:nick(p.name),model:carId(p.model),paint:paintId(p.paint)}))
        this.laps=m.laps;this.seed=m.seed
        this.phase='lobby'
        this.hooks.lobby()
      }
      if(m.type==='start' && this.phase==='lobby' && Number.isFinite(m.start) && Number.isInteger(m.seed) && [1,2,3,4,5].includes(m.laps)){
        this.begin(m)
      }
      if(m.type==='left'){
        this.players=this.players.filter(p=>p.slot!==m.slot)
        delete this.poses[m.slot]
        this.hooks.left(m.slot)
      }
      if(m.type==='contact'&&this.phase==='race'&&m.round===this.round){
        this.contact(m.poses)
      }
      if((m.type==='frame'||m.type==='results')&&this.phase==='race'&&m.round===this.round){
        if(Number.isFinite(m.finishBy))this.finishBy=m.finishBy
        for(const {slot} of this.players){
          const p=m.poses?.[slot]
          if((slot!==this.slot||m.type==='results')&&validPose(p))this.poses[slot]=p
        }
        if(m.type==='results'){
          this.phase='results'
          this.hooks.results()
        }
      }
    })
  }
  start(){
    if(!this.host||this.phase!=='lobby'||this.players.length<2)return
    const m={type:'start',seed:this.seed||0,laps:this.laps,start:Date.now()+3600,round:this.round+1}
    this.broadcast(m)
    this.begin(m)
  }
  begin(m){
    this.phase='race'
    this.round=m.round
    this.poses={}
    this.ack=0
    this.contacts=new Contacts()
    this.finishBy=0
    this.startAt=m.start-this.skew
    this.laps=m.laps
    this.seed=m.seed
    this.hooks.start()
  }
  get elapsed(){return (Date.now()-this.startAt)/1000}
  contact(changes){
    for(const {slot} of this.players){
      const p=changes?.[slot]
      if(!validPose(p)||!Number.isInteger(p.ack)||!Number.isFinite(p.kick)||!Number.isFinite(p.hit))continue
      if(slot===this.slot){
        if(p.ack<=this.ack)continue
        this.ack=p.ack
        this.hooks.contact?.(p)
      }
      this.poses[slot]=p
    }
  }
  update(t,pose){
    if(this.phase!=='race')return
    const justFinished=pose.time&&!this.poses[this.slot]?.time
    const seconds=this.elapsed
    this.poses[this.slot]={...pose,ack:this.ack,stamp:seconds}
    if(this.host&&seconds>=0){
      const changes=this.contacts.step(this.poses,seconds)
      if(changes){
        this.contact(changes)
        this.broadcast({type:'contact',round:this.round,poses:changes})
      }
    }
    if(!justFinished&&t-this.lastSend<30)return
    this.lastSend=t
    if(this.host){
      this.broadcast({type:'frame',round:this.round,poses:this.poses,finishBy:this.finishBy})
      if(justFinished)this.checkFinish()
    }else this.send(this.uplink,{type:'pose',round:this.round,p:this.poses[this.slot]})
  }
  checkFinish(){
    if(this.phase!=='race'||!this.players.some(p=>this.poses[p.slot]?.time))return
    if(!this.finishBy){
      this.finishBy=this.elapsed+30
      this.finishTimer=setTimeout(()=>this.checkFinish(),30100)
    }
    if(this.elapsed<this.finishBy&&this.players.some(p=>!this.poses[p.slot]?.time))return
    clearTimeout(this.finishTimer)
    this.phase='results'
    this.broadcast({type:'results',round:this.round,poses:this.poses})
    this.hooks.results()
  }
  rematch(){
    if(!this.host||this.phase!=='results')return
    this.phase='lobby'
    this.poses={}
    this.lobby()
  }
  close(){
    if(this.closed)return
    this.closed=true
    clearTimeout(this.deadline)
    clearInterval(this.pings)
    clearTimeout(this.finishTimer)
    this.peer?.destroy()
  }
}
