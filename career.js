import {Race,clamp,wrap} from './race.js'
import {cars,paints,paintId} from './cars.js'
import {applyContact,collide} from './contacts.js'
import {rank} from './network.js'

export const levels=[
  {name:'Primer duelo',seed:0,laps:1,skill:0,bots:1,goal:2,prize:300},
  {name:'Reto del lago',seed:131,laps:1,skill:.22,bots:2,goal:2,prize:450},
  {name:'Copa de la sierra',seed:5402,laps:1,skill:.45,bots:3,goal:3,prize:600},
  {name:'Desafío del cañón',seed:22352153,laps:2,skill:.62,bots:3,goal:2,prize:900},
  {name:'Duelo de élite',seed:5,laps:1,skill:.81,bots:2,goal:1,prize:1050},
  {name:'Gran Premio Pine',seed:80000000,laps:2,skill:1,bots:3,goal:1,prize:1500}
]

export function payout(level,place){
  return Math.round(level.prize*[1,.6,.4,.25][place-1]/5)*5
}
export class Profile{
  constructor(data){
    this.cash=Number.isSafeInteger(data?.cash)&&data.cash>0?data.cash:0
    this.best=levels.map((level,i)=>{
      const place=data?.best?.[i]
      return Number.isInteger(place)&&place>=1&&place<=level.bots+1?place:0
    })
    this.owned=paints.map((_,i)=>!i||data?.owned?.[i]===true)
    this.colors=cars.map((_,i)=>{
      const id=paintId(data?.colors?.[i])
      return this.owned[id]?id:0
    })
  }
  get unlocked(){
    const first=levels.findIndex((l,i)=>!this.best[i]||this.best[i]>l.goal)
    return first===-1?levels.length:first
  }
  equip(model,id){
    if(!this.owned[id]){
      if(this.cash<paints[id].cost)return false
      this.cash-=paints[id].cost
      this.owned[id]=true
    }
    this.colors[model]=id
    return true
  }
}

const names=['Tú','Luna','Nico','Vera']
function snapshot(c,end=0){
  return {x:c.x,z:c.z,y:c.road.y,vx:c.vx,vz:c.vz,a:c.angle,
    progress:c.progress,time:end,gx:c.road.dx*c.road.slope,gz:c.road.dz*c.road.slope,
    safe:c.safe>0,ride:c.ride,roll:c.roll,pitch:c.pitch,steer:c.steer,hit:0,kick:0}
}

// Read the next apex, including the first bend beyond the end of the spline.
// A negative distance means the driver has already turned in.
function cornerAt(c){
  const {parts,length}=c.track,s=c.road.s
  for(let i=0;i<parts.length;i+=2){
    const arc=parts[i]
    if(s<arc.s+arc.len*.76)return {arc,d:arc.s-s}
  }
  return {arc:parts[0],d:length-s}
}

function pilot(bot,others,dt){
  const {car:c,skill}=bot,t=c.track,s=c.road.s,v=c.speed
  const {arc,d}=cornerAt(c)
  const sharp=clamp(16/arc.r,.62,1.35)*clamp(arc.sweep/1.1,.4,1)
  const apex=d+arc.len*.5
  const approach=clamp(1-Math.abs(apex-29)/21,0,1)
  const inside=clamp(1-Math.abs(apex)/18,0,1)
  // Start wide, cut towards the apex, then unwind the steering on exit.
  const loose=c.spec.drift/10
  let lane=bot.lane*.32+arc.sign*(inside*(1.55+loose)-approach*(2.15-loose))
  for(const other of others){
    if(other===bot||other.time||other.car.safe)continue
    const q=other.car.road,gap=(q.s-s+t.length)%t.length
    if(gap<Math.max(9,v*.65)&&Math.abs(q.side-lane)<2.4&&other.car.speed<v+2){
      const side=Math.abs(q.side)>2?-Math.sign(q.side):c.road.side>q.side?1:-1
      lane=clamp(q.side+side*3.1,-4.1,4.1)
    }
  }
  bot.offset+=(lane-bot.offset)*Math.min(1,dt*4)
  const ahead=t.at(s+Math.max(6,v*(.52+.09*loose)))
  const angle=wrap(Math.atan2(ahead.x-ahead.dz*bot.offset-c.x,
    c.z-ahead.z-ahead.dx*bot.offset)-c.angle)
  const slip=wrap(c.angle-Math.atan2(c.vx,-c.vz))
  const entry=23.5+skill*2.5-5*sharp-2.7*Math.max(0,loose-.55)
  const braking=Math.max(0,(v*v-entry*entry)/(48+skill*23))
  // A single short handbrake pull rotates the rear. Release before the apex
  // and steer against the slide when the current yaw would overshoot.
  if(arc!==bot.lastArc&&sharp>.66&&d<v*(.28+loose*.14)&&d>0&&v>12&&
      arc.sign*angle>-.08&&Math.abs(slip)<.48){
    bot.lastArc=arc
    bot.slide=.22+.06*sharp+bot.style-.085*loose
    bot.direction=arc.sign
  }
  bot.slide=Math.max(0,bot.slide-dt)
  bot.hand=bot.slide>0&&Math.abs(slip)<.62
  let turn=clamp(angle*3.35,-1,1)
  if(bot.hand)turn=bot.direction
  else if(Math.abs(slip)>.32&&v>10){
    turn=clamp(turn-c.yaw*.2-slip*.45,-1,1)
  }
  // Hold pedal inputs between decisions. Novices brake earlier and wait
  // longer to get back on the throttle, but still go flat out on straights.
  bot.reaction-=dt
  if(bot.reaction<=0||bot.hand){
    bot.reaction=.115-.045*skill
    const limit=entry-(1-skill)*1.25
    bot.brake=!bot.hand&&v>entry+1&&d>0&&d<braking+v*(.55-.26*skill)
    const lift=d<22-9*skill&&v>limit&&apex>-(1-skill)*8
    bot.gas=!bot.brake&&(bot.hand||!lift||Math.abs(slip)>.52)
  }
  c.step(dt,{turn,gas:bot.gas,brake:bot.brake,hand:bot.hand})
  if(c.progress>bot.mark+.002){bot.mark=c.progress;bot.stuck=0}
  else if((bot.stuck+=dt)>3){
    c.recover()
    bot.mark=c.progress
    bot.stuck=0
  }
}

export class BotRace{
  local=true
  slot=0
  elapsed=-3
  poses={}
  constructor(index,model){
    this.index=index
    this.level=levels[index]
    this.laps=this.level.laps
    this.seed=this.level.seed
    this.players=names.slice(0,1+this.level.bots).map((name,slot)=>({
      name,slot,model:(model+slot)%cars.length,lane:[0,-2.5,2.5,0][slot],
      skill:clamp(this.level.skill-(slot-1)*.09,0,1),
      style:[0,.015,-.03,.04][slot],reaction:0,slide:0,hand:false,stuck:0,mark:0,time:0
    }))
  }
  grid(player){
    for(const bot of this.players){
      const c=bot.car=bot.slot?new Race(player.track,false,cars[bot.model]):player
      c.grid(bot.slot)
      bot.offset=c.road.side
      this.poses[bot.slot]=snapshot(c)
    }
  }
  step(dt,control){
    if(this.players[0].time)return
    this.elapsed+=dt
    if(this.elapsed<0)return
    for(const bot of this.players){
      if(bot.time)continue
      if(!bot.slot)bot.car.step(dt,control)
      else if(this.elapsed>.06*bot.slot+.1*(1-bot.skill))pilot(bot,this.players,dt)
      if(bot.car.lap>this.laps)bot.time=this.elapsed
      this.poses[bot.slot]=snapshot(bot.car,bot.time)
    }
    // At 120 Hz the cars move less than half a metre per tick.
    const active=this.players.filter(p=>!p.time&&!p.car.safe)
    for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){
      const a=active[i],b=active[j],pa=this.poses[a.slot],pb=this.poses[b.slot]
      if(collide(pa,pb)){
        applyContact(a.car,pa,this.elapsed)
        applyContact(b.car,pb,this.elapsed)
        pa.kick=pb.kick=0
      }
    }
  }
  award(profile){
    if(!this.players[0].time||this.paid||this.index>profile.unlocked)return
    const order=rank(this.players,this.poses)
    const place=order.indexOf(this.players[0])+1
    const reward=payout(this.level,place)
    const passed=place<=this.level.goal
    const unlocked=passed&&profile.unlocked===this.index
    profile.best[this.index]=Math.min(profile.best[this.index]||Infinity,place)
    profile.cash+=reward
    this.paid=true
    return {place,reward,passed,unlocked,order}
  }
  close(){}
}
