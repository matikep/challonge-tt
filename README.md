# Taca-Taca · Brackets

Doble eliminación para torneos de futbolito, pensado para operar en vivo durante
una transmisión, con los árbitros cargando goles desde el celular.

```bash
npm install
npm run dev      # desarrollo → http://localhost:5173
npm run check    # valida el motor de brackets
npm run build && npm start   # el día del torneo
```

## Pantallas

| Ruta                    | Para qué                                                                         | Dónde                |
| ----------------------- | -------------------------------------------------------------------------------- | -------------------- |
| `#/sorteo`              | Equipos, tamaño del cuadro, sorteo animado                                       | PC operador          |
| `#/bracket`             | Winners + losers + final en una pantalla, partidos actuales, próximos y medallas | PC operador          |
| `#/mesa/1` · `#/mesa/2` | **Panel del árbitro**: reloj, + y − de goles                                     | Un celular por mesa  |
| `#/proyeccion`          | **Cuadro solo, a pantalla completa**                                             | Proyector de la sede |

## Cómo se sincroniza

Un servidor sin dependencias (`server/sync.mjs`, sólo `node:http`):

- `GET /api/state` — SSE: empuja el estado a cada ventana y celular
- `POST /api/action` — recibe **acciones**, no el estado entero
- `GET /api/info` — URLs de la red local para los celulares

El servidor es el **único escritor**. Dos árbitros cargando goles al mismo tiempo
no se pisan, porque cada uno manda `{gol, mesa, equipo}` y el servidor los aplica
en orden. Verificado con 20 goles concurrentes desde dos mesas.

**Si se corta el Wi-Fi**, el celular avisa con un banner rojo, el árbitro sigue
cargando, y las acciones quedan en `localStorage`. Al reconectar se reenvían
solas. Cada acción lleva un id y el servidor descarta repetidas, así que un
reenvío no cuenta el gol dos veces.

El torneo se guarda en `.torneo.json`. Si el servidor se cae, al levantarlo de
nuevo recupera todo.

### Códigos de acceso

Mirar es libre: el proyector y cualquier espectador abren la URL pública sin
nada. Escribir pide código, y cada link lo trae incluido:

| Link                  | Puede                                                 |
| --------------------- | ----------------------------------------------------- |
| `https://torneo.example.com` | Solo mirar                                            |
| `…/#/mesa/1?k=XXXX`   | Cargar goles, reloj y resultado **solo en la mesa 1** |
| `…/#/sorteo?k=XXXX`   | Administrar todo                                      |

Los códigos son aleatorios y los controla el servidor. Los links de mesa se
copian desde la pantalla de Sorteo. Si un árbitro comparte el suyo, ↻ genera
otro y el anterior deja de funcionar. El código se borra de la barra de
direcciones apenas se abre el link, para que no quede a la vista.

**Primer ingreso:** recién desplegado, el torneo no tiene organizador y la
página ofrece **Crear torneo**. La app genera el código al azar y ese
navegador queda como organizador. Se puede reclamar una sola vez: apenas
alguien entra como organizador, sea por el botón o por el link de los logs,
el botón desaparece para todos.

El link de organizador también aparece en el **log del servidor** al
arrancar. Si alguien reclamara el torneo antes que el organizador, se entra
con ese link y se genera un código de organizador nuevo con ↻, que deja
afuera al otro. Con la variable `TORNEO_CLAVE_ADMIN` el código queda fijo y no
hay nada que reclamar.

Si el servidor llega vacío y un navegador tenía un torneo guardado, la app
guarda una copia antes de reemplazarla y le ofrece al organizador
restaurarla.

## Pantalla de proyección

El cuadro se escala solo para entrar, y la disposición cambia según la
**proporción** de la pantalla, no sólo el ancho:

| Pantalla                         | Disposición                            | Escala del cuadro (16 equipos) |
| -------------------------------- | -------------------------------------- | ------------------------------ |
| 16:9 · 1920×1080                 | Cuadro + panel al costado              | 1.00                           |
| 4:3 · 1280×960                   | Cuadro arriba, paneles en franja abajo | 0.54                           |
| 4:3 · 1280×960 en `#/proyeccion` | Cuadro solo                            | **0.82**                       |
| 4:3 · 1024×768 en `#/proyeccion` | Cuadro solo                            | **0.65**                       |

Para proyectar en 4:3 usá el botón **⛶ Proyección** de la barra superior: abre
una ventana con el cuadro solo, que en 16 equipos deja las llaves un 56% más
grandes. Ponela en pantalla completa con F11.

Con 8 equipos el cuadro es bastante más chico y entra cómodo incluso con el
panel al costado.

## Deploy en Coolify

1. **Build Pack:** `Dockerfile` (no "Static": como sitio estático no corre el
   servidor, y ni se sincroniza ni se guarda nada).
2. **Ports Exposes:** `3000`.
3. **Persistent Storage:** montar un volumen en `/data`. **Sin esto, cada
   redeploy borra el torneo.**
4. Variables opcionales:
   - `PUBLIC_URL=https://torneo.example.com` — para que el log muestre el link completo.
   - `TORNEO_CLAVE_ADMIN` — si querés fijar el código de administración.
5. Deploy. Entra a la URL y usa **Crear torneo**, o toma el link de
   organizador que aparece en los **Logs**.

Para comprobar que quedó bien, `https://torneo.example.com/api/acceso` tiene que
responder JSON con `"rol":"publico"`. Si devuelve la página HTML, sigue
desplegado como sitio estático.

El Dockerfile corre `npm run check` antes de compilar: si una prueba del
cuadro o de permisos falla, el deploy no sale.

## Colores

Cada color significa una cosa, en los dos temas:

| Token       | Significa                   |
| ----------- | --------------------------- |
| `--marca`   | Winners, acciones, campeón  |
| `--marca-2` | Gran final, foco            |
| `--alerta`  | Losers bracket, eliminación (rojo de la bandera `#d52b1e`) |
| `--vivo`    | Partido en curso            |

Los acentos **no son el mismo valor en los dos temas**: sobre blanco hay que
oscurecerlos y sobre el fondo oscuro hay que aclararlos. Tipografías: Anton y
Barlow Condensed.

## Temas claro y oscuro

Botón **☀ / ☾** en la barra superior (también en el celular del árbitro y en la
ventana de proyección). El tema es **por dispositivo**, no se sincroniza: el
proyector de la sede puede ir claro mientras el celular del árbitro sigue
oscuro. Arranca en oscuro.

El tema claro no es el oscuro invertido: los acentos se oscurecen porque tienen
que funcionar como texto sobre blanco _y_ como fondo con texto blanco encima.
Los dos temas están medidos: ningún texto de la interfaz baja de 4.5:1.

## El reloj del partido

El árbitro elige **2 o 3 minutos** y el reloj arranca. Cuando llega a 0:

- Si hay un ganador, el botón de finalizar se pone verde y el reloj marca
  "Tiempo cumplido".
- Si van empatados pasa a **gol de oro**: el reloj sigue contando hacia arriba
  (`+00:12`) hasta que alguien mete. El cuadro no admite empates.

Suena un pitido corto al cumplirse el tiempo (oscilador de Web Audio, sin
archivos de audio).

El estado guarda **cuándo arrancó** el partido, no los segundos que quedan. Por
eso no viaja una acción por segundo, y si el celular se bloquea o se recarga, al
volver muestra el tiempo correcto. Cada mesa tiene su reloj independiente y el
operador los ve en el bracket.

> No hay pausa: el reloj corre de corrido. El botón ↻ lo reinicia.

## Las mesas se cargan solas

Apenas termina un partido, la mesa toma el siguiente de la cola automáticamente.
Igual se puede intervenir:

- **M1 / M2** en "Próximos partidos" fuerza un partido a una mesa concreta.
- **✎** carga el resultado sin ocupar mesa, para cuando un equipo no aparece.
- Clic en cualquier llave del cuadro abre el mismo diálogo.

## Formato

8 o 16 equipos. Con menos inscritos, los cupos vacíos pasan como bye. Todo el
cuadro se **deriva** de `(tamaño, sorteo, resultados)`: deshacer es borrar una
clave, no hay estado duplicado que se desincronice.

Marcadores por equipo. Los 3 reconocimientos (Balón de Oro, Guante de Oro y
El Ave Fénix) salen de esos marcadores.

## Estructura

```
src/state/actions.js   reducer isomórfico (navegador + servidor) y auto-carga de mesas
src/state/bracket.js   motor de doble eliminación, puro
src/state/store.js     cliente SSE + cola offline
server/sync.mjs        sincronización, sin dependencias
```
