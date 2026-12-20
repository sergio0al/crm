# Pine Drift

Abre **index.html** con un navegador moderno compatible con WebGL 2. El archivo incluye Three.js, PeerJS, todos los modelos y los sonidos sintetizados. La contrarreloj funciona sin conexión.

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
| R | Volver al centro de la pista |
| Esc / P | Menú y pausa en contrarreloj |
| Enter | Reiniciar contrarreloj |
| M | Sonido |

En la salida de contrarreloj, acelera y gira a la derecha al llegar a la primera curva. Da un toque de freno de mano antes del vértice, suéltalo y corrige con contravolante. El giro es relativo al coche.

En multijugador, los coches pueden empujarse, rebotar y desviarse. El anfitrión calcula los choques. Al pulsar R, el coche parpadea durante 1,2 segundos y los demás pueden atravesarlo mientras vuelve a la pista. Los pilotos que ya han terminado dejan libre la meta.

El coche pierde agarre y velocidad al pisar los pianos. La suspensión se inclina según las ruedas que suban al borde, y el traqueteo se acelera con la velocidad. Los roces contra la barrera y los golpes secos suenan de forma distinta.

## Desarrollo

- `npm ci` instala las versiones del archivo de bloqueo.
- `npm run build` regenera el archivo autónomo index.html desde shell.html, menu.html y los módulos JavaScript.
- `npm start` sirve el juego en http://127.0.0.1:5173/.
- `npm test` comprueba física, trazados, cronometraje y mensajes de sala con un transporte simulado.
