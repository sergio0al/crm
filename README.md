# Pine Drift

Abre **index.html** con un navegador moderno compatible con WebGL 2. El archivo incluye Three.js, PeerJS, todos los modelos y los sonidos sintetizados. La contrarreloj funciona sin conexión.

El circuito principal mide 1,22 km. En **Ver circuito**, usa ← y → para recorrer diez vistas del trazado y pulsa **Menú principal** para volver. En carrera, el minimapa indica tu posición. En el cruce del viaducto puedes pasar por debajo de otro piloto sin chocar con él.

## Carrera

Elige **Carrera** y pulsa **Primer duelo**. Hay seis niveles con uno a tres bots, objetivos diferentes y carreras de una o dos vueltas. El primer nivel se supera con terminar. Puedes pausar y reintentar con P.

Al terminar recibes créditos del juego según tu posición, incluso si no cumples el objetivo. Puedes repetir carreras para ganar más. Reiniciar o abandonar antes de la meta no da créditos. El navegador guarda tu saldo, las mejores posiciones y las pinturas compradas en este dispositivo.

En el garaje, selecciona un color para previsualizarlo. **Comprar y equipar** descuenta los créditos indicados y desbloquea esa pintura para todos los coches. Cada modelo conserva su color por separado.

## Garaje

En **Garaje**, usa las flechas para comparar los cuatro coches. Arrastra la vista 3D para girar el modelo y pulsa **Escuchar** para oír el motor. Confirma la elección antes de entrar en una sala o iniciar la contrarreloj. El navegador guarda tu coche y los récords de cada modelo por separado.

El Pino 4×4 conserva el manejo original. El Furia GT tiene la mayor velocidad punta, el Rayo RS destaca en aceleración y agarre, y el Nébula S permite los derrapes más largos. La aceleración se mide en la recta de salida con cambio automático.

## Jugar con amigos

1. Cada piloto abre su propia copia de **index.html**. Todos deben usar la misma versión. La dirección del servidor de desarrollo solo funciona en el ordenador donde se ejecuta.
2. En **Multijugador**, escribe tu nombre y pulsa **Crear sala**. Comparte las seis letras o números del código con tus amigos.
3. Los invitados introducen el código en **Multijugador** y pulsan **Unirse a la carrera**.
4. El anfitrión elige de una a cinco vueltas y circuito original o aleatorio. Pulsa **Iniciar carrera** cuando haya entre dos y cuatro pilotos.

PeerJS requiere internet para conectar a los participantes. La señalización usa PeerJS Cloud y los datos de la partida circulan por canales WebRTC. Algunas redes bloquean estas conexiones. Usa la sala con personas de confianza. Si el anfitrión se va, la sala se cierra. La carrera sigue mientras el menú está abierto. Al cruzar la meta el primer piloto, los demás tienen 30 segundos para terminar. El anfitrión puede volver a la sala para una revancha.

## Controles

| Teclas | Acción |
| --- | --- |
| W / ↑ | Acelerar |
| S / ↓ | Frenar o dar marcha atrás |
| A D / ← → | Girar |
| Espacio | Freno de mano |
| E / Q | Subir o bajar una marcha en modo manual |
| R | Volver al centro de la pista |
| Esc / P | Menú y pausa en contrarreloj |
| Enter | Reiniciar contrarreloj |
| M | Sonido |

En **Ajustes** o durante la pausa puedes elegir cambio **Automático** o **Manual**. El navegador recuerda tu elección. En manual hay cuatro marchas. Cuando el número se ilumine en rojo, pulsa E para subir de marcha. Reduce con Q al salir de una curva lenta. En pantallas táctiles usa + y − junto al velocímetro. En ambos modos, mantén el freno cuando el coche se detenga para dar marcha atrás.

En la salida de contrarreloj, acelera y gira a la derecha al llegar a la primera curva. Da un toque de freno de mano antes del vértice, suéltalo y corrige con contravolante. El giro es relativo al coche.

En multijugador, los coches pueden empujarse, rebotar y desviarse. El anfitrión calcula los choques. Al pulsar R, el coche parpadea durante 1,2 segundos y los demás pueden atravesarlo mientras vuelve a la pista. Los pilotos que ya han terminado dejan libre la meta.

El coche pierde agarre y velocidad al pisar los pianos. La suspensión se inclina según las ruedas que suban al borde, y el traqueteo se acelera con la velocidad. Los roces contra la barrera y los golpes secos suenan de forma distinta.

## Desarrollo

- `npm ci` instala las versiones del archivo de bloqueo.
- `npm run build` regenera el archivo autónomo index.html desde shell.html, menu.html y los módulos JavaScript.
- `npm start` sirve el juego en http://127.0.0.1:5173/.
- `npm test` comprueba física, trazados, cronometraje y mensajes de sala con un transporte simulado.
