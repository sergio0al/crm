// Top speed in km/h on level asphalt. Drift is a 1–10 rating of rear slip.
export const cars=[
  {name:'Pino 4×4',type:'Pickup',paint:0xffe185,top:107,power:1,drift:6,
    motor:'V6 atmosférico',pitch:1,filter:1,air:1,flutter:6,
    wave:[0,.21,1,.26,.61,.12,.43,.09,.19,.075,.126,.055,.094,.049,.07,.02,.055]},
  {name:'Furia GT',type:'Gran turismo',paint:0xfa453f,top:128,power:.78,drift:4,
    motor:'V8 de competición',pitch:.8,filter:.82,air:.65,flutter:13,
    wave:[0,.8,.42,.71,1,.34,.23,.47,.45,.16,.12,.16,.21]},
  {name:'Rayo RS',type:'Rally',paint:0x2685ff,top:99,power:1.53,drift:2,
    motor:'4 cilindros turbo',pitch:1.16,filter:1.24,air:1.65,flutter:4,
    wave:[0,.16,.87,.13,.98,.12,.25,.08,.56,.05,.19,.02,.1]},
  {name:'Nébula S',type:'Drift',paint:0x9958ed,top:115,power:1.05,drift:10,
    motor:'Rotativo biturbo',pitch:1.43,filter:1.48,air:1.18,flutter:2,
    wave:[0,.24,1,.62,.11,.08,.66,.29,.04,.16,.09,.15]}
]
export const carId=id=>Number.isInteger(id)&&id>=0&&id<cars.length?id:0

export const paints=[
  {name:'Original',cost:0},
  {name:'Menta',cost:150,color:0x22edb0},
  {name:'Mandarina',cost:350,color:0xff791c},
  {name:'Fucsia',cost:600,color:0xff2788},
  {name:'Hielo',cost:850,color:0xe9f9ff},
  {name:'Grafito',cost:1200,color:0x35384d}
]
export const paintId=n=>Number.isInteger(n)&&paints[n]?n:0
