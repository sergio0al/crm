import {clamp} from './race.js'

// Gear hysteresis keeps the engine from hunting between gears mid-drift.
export class Engine {
  gear=0
  cut=0
  rpm=980
  update(speed,slip,gas,reverse,dt){
    const shift=[10,16.5,23,Infinity]
    const before=this.gear
    this.cut=Math.max(0,this.cut-dt)
    if(reverse)this.gear=0
    else if(!this.cut){
      if(speed>shift[this.gear])this.gear++
      else if(this.gear&&speed<shift[this.gear-1]-2.7)this.gear--
    }
    if(this.gear!==before)this.cut=.115
    const ratio=reverse?374:[537,328,236,192][this.gear]
    const target=clamp(960+speed*ratio+(gas?525+slip*64:0),960,7050)
    this.rpm+=(target-this.rpm)*(1-Math.exp(-dt*(this.cut?21:10)))
    return this.rpm
  }
}

export function createAudio(){
  const ctx=new AudioContext()
  function gain(out,level=0){
    const n=ctx.createGain()
    n.gain.value=level;n.connect(out)
    return n
  }
  function filter(out,type,freq,q){
    const n=ctx.createBiquadFilter()
    n.type=type;n.frequency.value=freq;n.Q.value=q;n.connect(out)
    return n
  }
  function oscillator(out,freq,partials){
    const o=ctx.createOscillator()
    if(partials)o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(partials.length),Float32Array.from(partials)))
    o.frequency.value=freq;o.connect(out);o.start()
    return o
  }
  const limiter=ctx.createDynamicsCompressor()
  limiter.threshold.value=-14;limiter.knee.value=9;limiter.ratio.value=5
  limiter.attack.value=.004;limiter.release.value=.14
  limiter.connect(ctx.destination)
  const master=gain(limiter)
  const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
  const data=buffer.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  function noise(out,type,freq,q){
    const n=ctx.createBufferSource(),f=filter(out,type,freq,q)
    n.buffer=buffer;n.loop=true;n.connect(f);n.start(0,Math.random())
    return f
  }
  const motor=gain(master),intake=gain(master)
  const pipe=filter(motor,'lowpass',800,.9)
  const exhaust=oscillator(pipe,18,[0,.21,1,.26,.61,.12,.43,.09,.19,.075,.126,.055,.094,.049,.07,.02,.055])
  const growl=oscillator(intake,36,[0,.45,.65,.36,.25,.13,.12,.1,.07,.08,.04,.05])
  const flutter=oscillator(gain(exhaust.detune,6),12)
  const rush=gain(master),air=noise(rush,'bandpass',400,1.3)
  const asphalt=gain(master),rubber=noise(asphalt,'bandpass',600,.7)
  const slide=gain(master),squeal=noise(slide,'bandpass',1100,4)
  const whine=oscillator(gain(slide,.10),780)
  oscillator(gain(whine.frequency,36),17)
  const edge=gain(master),pulse=gain(edge,.58)
  const teeth=oscillator(gain(pulse.gain,.54),12,[0,1,.49,.35,.17,.1])
  noise(pulse,'lowpass',440,2)
  const buzz=oscillator(gain(pulse,.24),78,[0,1,.55,.29,.12,.22])
  const scrape=gain(master)
  noise(scrape,'bandpass',1930,1.2)
  const engine=new Engine()
  let prior=ctx.currentTime,carRef,priorKerb=0,lastImpact=-1,lastBump=-1
  function thud(power,metal){
    const t=ctx.currentTime,level=gain(master)
    const duration=metal ? .24 : .135
    level.gain.setValueAtTime(.001,t)
    level.gain.exponentialRampToValueAtTime(power,t+.004)
    level.gain.exponentialRampToValueAtTime(.0001,t+duration)
    const thump=ctx.createOscillator()
    thump.frequency.setValueAtTime(metal?156:109,t)
    thump.frequency.exponentialRampToValueAtTime(41,t+duration*.8)
    thump.connect(level);thump.start(t);thump.stop(t+duration)
    const burst=ctx.createBufferSource()
    burst.buffer=buffer
    burst.connect(filter(level,'lowpass',metal?3800:870,1.3))
    burst.start(t,Math.random());burst.stop(t+duration)
    burst.onended=()=>level.disconnect()
  }
  function set(param,value,smoothing=.04){
    param.setTargetAtTime(value,ctx.currentTime,smoothing)
  }
  function update(car,input,silent,volume=.18){
    const now=ctx.currentTime,dt=Math.min(.12,now-prior)
    prior=now
    if(carRef!==car){
      carRef=car;engine.gear=0;engine.rpm=960;engine.cut=0;priorKerb=0
    }
    set(master.gain,silent?0:.78*volume,.014)
    const hit=car.strike
    car.strike=0
    if(silent)return
    const speed=car.speed,travel=clamp(speed/27,0,1)
    const forward=car.vx*Math.sin(car.angle)-car.vz*Math.cos(car.angle)
    const gas=input.gas||input.brake&&forward<0
    const rpm=engine.update(speed,car.slip,gas,forward<-.4,dt)
    const load=(gas?1:.14)*(engine.cut>0?.25:1)
    const rev=rpm/7000
    set(exhaust.frequency,rpm/60,.022)
    set(growl.frequency,rpm/30*.993,.028)
    set(flutter.frequency,8+rev*9)
    set(pipe.frequency,330+rev*650+load*485)
    set(motor.gain,.087+load*.082+rev*.048,.02)
    set(intake.gain,.018+load*.068)
    set(rush.gain,.02+rev*load*.126)
    set(air.frequency,215+rev*540)
    set(asphalt.gain,Math.sqrt(travel)*(.075+.042*travel)*(1-.5*car.kerb))
    set(rubber.frequency,270+travel*570)
    const skid=clamp((car.slip-2.6)/9+(input.hand ? .42 : 0),0,1)*clamp(speed/6,0,1)
    set(slide.gain,skid*.26)
    set(squeal.frequency,990+car.slip*23+travel*230)
    set(whine.frequency,705+car.slip*16+travel*145)
    set(teeth.frequency,Math.max(3,speed*.765),.015)
    set(buzz.frequency,56+speed*2.7)
    set(edge.gain,(.58*car.kerb+.27*car.outer)*clamp(speed/12,0,1),.012)
    set(scrape.gain,car.scrape*.18,.018)
    if(hit>1.65 && now-lastImpact>.105){
      thud(clamp(hit*.029,.11,.52),true)
      lastImpact=now
    }
    if((car.bump>.22||Math.abs(priorKerb-car.kerb)>.16)&&speed>3&&now-lastBump>.11){
      thud(.065+.12*travel,false)
      lastBump=now
    }
    priorKerb=car.kerb
  }
  return {update,resume(){if(ctx.state==='suspended')ctx.resume().catch(()=>{})}}
}
