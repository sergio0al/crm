import {clamp} from './race.js'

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
  const waveform=partials=>ctx.createPeriodicWave(new Float32Array(partials.length),Float32Array.from(partials))
  function oscillator(out,freq,partials){
    const o=ctx.createOscillator()
    if(partials)o.setPeriodicWave(waveform(partials))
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
  const exhaust=oscillator(pipe,18)
  let voice
  const growl=oscillator(intake,36,[0,.45,.65,.36,.25,.13,.12,.1,.07,.08,.04,.05])
  const vibrato=gain(exhaust.detune,6),flutter=oscillator(vibrato,12)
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
  // Keep the player's engine in front of nearby opponents in the mix.
  const rivals=gain(master)
  const tyres=gain(rivals),skidding=noise(tyres,'bandpass',1260,4)
  const engines=[]
  function nearby(car,drivers){
    set(rivals.gain,drivers?1:0)
    if(!drivers)return
    let loudest=0
    for(let i=1;i<=3;i++){
      const bot=drivers[i]
      if(!bot||bot.time||bot.car.safe>0){
        if(engines[i])set(engines[i].level.gain,0)
        continue
      }
      if(!engines[i]){
        const level=gain(rivals)
        engines[i]={level,rev:oscillator(level,60,[0,.2,1,.28,.52,.1,.23])}
      }
      const c=bot.car,{level,rev}=engines[i]
      const distance=Math.hypot(car.x-c.x,car.z-c.z,car.road.y-c.road.y)
      const proximity=clamp((24-distance)/22,0,1)**2
      set(rev.frequency,c.engine.rpm/60*c.spec.pitch)
      set(level.gain,proximity*(bot.gas?.038:.017))
      loudest=Math.max(loudest,proximity*clamp((c.slip-3)/7,0,1))
    }
    set(tyres.gain,.10*loudest)
    set(skidding.frequency,1080+360*loudest)
  }
  const echo=gain(master),delay=ctx.createDelay(.3)
  delay.delayTime.value=.095
  motor.connect(delay);slide.connect(delay)
  delay.connect(filter(echo,'lowpass',1600,.7))
  delay.connect(gain(delay,.29))
  let engineRef,shifts=0,priorKerb=0,lastImpact=-1,lastBump=-1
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
  function motorSound(spec,rpm,load,limiting){
    if(voice!==spec){
      voice=spec
      exhaust.setPeriodicWave(waveform(spec.wave))
      vibrato.gain.value=spec.flutter
    }
    const rev=rpm/7000
    set(exhaust.frequency,rpm/60*spec.pitch,.022)
    set(growl.frequency,rpm/30*.993*spec.pitch,.028)
    set(flutter.frequency,(8+rev*9)*spec.pitch)
    set(pipe.frequency,(330+rev*650+load*485)*spec.filter)
    set(motor.gain,(.087+load*.082+rev*.048)*(limiting?.54:1),.012)
    set(intake.gain,.018+load*.068)
    set(rush.gain,(.02+rev*load*.126)*spec.air)
    set(air.frequency,(215+rev*540)*spec.pitch)
  }
  function preview(spec,seconds,volume){
    if(!spec){set(master.gain,0,.014);return}
    for(const n of [asphalt,edge,slide,echo,scrape,rivals])set(n.gain,0,.01)
    const accelerating=seconds<1
    const rpm=960+5350*(accelerating?seconds:Math.exp(-(seconds-1)*3))
    motorSound(spec,rpm,accelerating?.96:.11,false)
    set(master.gain,volume*.72*clamp((2.2-seconds)*3,0,1),.02)
  }
  function update(car,input,silent,volume=.18,drivers=null){
    const now=ctx.currentTime,engine=car.engine
    if(engineRef!==engine){
      engineRef=engine;shifts=engine.shifts;priorKerb=0
    }
    const shifted=shifts!==engine.shifts
    shifts=engine.shifts
    set(master.gain,silent?0:.78*volume,.014)
    set(echo.gain,car.road.tunnel ? .21 : 0,.09)
    const hit=car.strike
    car.strike=0
    if(silent)return
    nearby(car,drivers)
    const speed=car.speed,travel=clamp(speed/27,0,1)
    if(shifted)thud(.085,false)
    const gas=input.gas||input.brake&&engine.reverse
    const rpm=engine.rpm
    const load=(gas?1:.14)*(engine.cut>0||engine.limiting?.12:1)
    motorSound(engine.spec,rpm,load,engine.limiting)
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
  return {update,preview,resume(){if(ctx.state==='suspended')ctx.resume().catch(()=>{})}}
}
