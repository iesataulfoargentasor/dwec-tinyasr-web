# Guía paso a paso: dictado con TinyASR en el navegador

Esta guía explica cómo se ha construido la aplicación de este repositorio.
Está pensada para el módulo **DWEC (Desarrollo Web en Entorno Cliente)**.

La aplicación publicada está en
[GitHub Pages](https://iesataulfoargentasor.github.io/dwec-tinyasr-web/).
El manual, con itinerario, comprobaciones y ejercicios, está en
[GitHub Pages · manual](https://iesataulfoargentasor.github.io/dwec-tinyasr-web/docs/).

El objetivo no es entrenar un modelo. El objetivo es **integrar un modelo ya entrenado**
en una página web, usando solo APIs del navegador.

Al terminar tendrás una página que:

1. Carga un motor de reconocimiento de voz compilado a WebAssembly.
2. Descarga el modelo del idioma elegido.
3. Transcribe el micrófono o un archivo de audio.
4. Muestra el texto en el DOM, sin enviar el audio a ningún servidor.

---

## 0. Qué piezas intervienen

La aplicación tiene dos fases. En el arranque descarga el motor y el modelo.
En el uso, el audio se queda en el navegador: se convierte a 16 kHz, se
entrega al motor y el texto vuelve como JSON.

TinyASR no es un único archivo. En el cliente usamos cuatro tipos de pieza:

| Pieza | Archivo | Para qué sirve |
| --- | --- | --- |
| Motor | `vendor/tinyasr.wasm` | Ejecuta el reconocimiento |
| Detector de voz | `models/silero_vad.onnx.gz` | Distingue habla y silencio |
| Modelo de idioma | `models/*.tzf.gz` | Pesos del reconocedor |
| Página | HTML, CSS y JavaScript | Interfaz y APIs del navegador |

El flujo completo es este:

```
micrófono o archivo
        │
        ▼
  audio a 16 000 Hz, mono, float
        │
        ▼
  motor WebAssembly (TinyASR)
        │
        ▼
  JSON con palabras y tiempos
        │
        ▼
  texto en la página
```

El audio **no sale del equipo**. El navegador descarga el modelo una vez y luego
trabaja en local.

---

## 1. Crea la estructura del proyecto

Crea una carpeta y, dentro, esta organización:

```
dwec-tinyasr-web/
  index.html
  servidor.py
  css/estilos.css
  js/tinyasr.js
  js/audio.js
  js/app.js
  vendor/tinyasr.wasm
  models/silero_vad.onnx.gz
  models/en-es-it-pt.tzf.gz
  models/fr-de.tzf.gz
```

Separa las responsabilidades:

- `index.html`: estructura y controles
- `css/estilos.css`: presentación
- `js/audio.js`: micrófono, archivos y remuestreo
- `js/tinyasr.js`: carga del `.wasm` y llamadas al motor
- `js/app.js`: botones, estado y pintado del texto

Así puedes estudiar cada archivo por separado.

---

## 2. Descarga el motor y los modelos

El motor WebAssembly está publicado en el repositorio original de TinyASR:

```text
https://github.com/dkaraush/tinyasr/raw/main/web/tinyasr.wasm
```

Los modelos están en Hugging Face:

```text
https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/silero_vad.onnx.gz
https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/en-es-it-pt.tzf.gz
https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/fr-de.tzf.gz
```

En este repositorio ya vienen incluidos, para poder trabajar en clase sin
volver a descargarlos.

Dos detalles importantes:

- Los modelos llegan comprimidos en `.gz`. El JavaScript los descomprime.
- El francés **no** está en el mismo pack que el español. Por eso hay dos `.tzf.gz`.

| Idioma | Pack |
| --- | --- |
| Español, inglés, italiano, portugués | `en-es-it-pt.tzf.gz` |
| Francés | `fr-de.tzf.gz` |

---

## 3. Monta la página HTML

Empieza por una página estática con:

- un `<select>` de idioma
- un botón **Grabar**
- un `<input type="file">` para elegir un audio
- un botón **Limpiar**
- un párrafo de estado
- un bloque donde aparecerá la transcripción

Los controles empiezan desactivados. Solo se activan cuando el modelo está cargado.

Carga los scripts al final del `body`, en este orden:

```html
<script src="js/tinyasr.js"></script>
<script src="js/audio.js"></script>
<script src="js/app.js"></script>
```

`app.js` usa las funciones de los otros dos archivos, así que debe ir el último.

No abras `index.html` con doble clic. `fetch()` y el micrófono necesitan un
origen HTTP, por ejemplo `http://127.0.0.1:8080`.

---

## 4. Arranca un servidor local

`fetch()` no puede leer archivos locales con `file://`. Además,
`getUserMedia()` solo funciona en `localhost` o en HTTPS.

Este proyecto incluye un servidor mínimo en Python:

```bash
python servidor.py
```

Después abre [http://127.0.0.1:8080](http://127.0.0.1:8080).

También puedes usar la copia publicada en GitHub Pages, que ya sirve
la aplicación por HTTPS:
[https://iesataulfoargentasor.github.io/dwec-tinyasr-web/](https://iesataulfoargentasor.github.io/dwec-tinyasr-web/).

El servidor también declara el tipo MIME de `.wasm`. Algunos navegadores
exigen `application/wasm` para `WebAssembly.instantiateStreaming`.

---

## 5. Carga el motor WebAssembly

WebAssembly es un formato de código que el navegador puede ejecutar.
No es JavaScript: es un binario compacto, pensado para cálculo rápido.
TinyASR está escrito en Rust y se compiló a `tinyasr.wasm`.

El módulo WASM vive aislado. No puede tocar el DOM, ni llamar a `fetch`,
ni pedir el micrófono. JavaScript hace esas tareas y le pasa los datos.

El archivo `js/tinyasr.js` es el puente entre JavaScript y el motor.

Primero se instancia el módulo:

```javascript
const { instance } = await WebAssembly.instantiateStreaming(
  fetch("vendor/tinyasr.wasm"),
  {
    env: {
      now: () => performance.now() / 1000,
    },
  }
);
const wasm = instance.exports;
```

El motor pide una función `now` porque necesita un reloj. En el navegador
ese reloj es `performance.now()`.

Si `instantiateStreaming` falla, se puede descargar el `.wasm` como
`ArrayBuffer` y usar `WebAssembly.instantiate`.

A partir de aquí, JavaScript llama a funciones exportadas por el motor:

- `tinyasr_alloc` / `tinyasr_dealloc`
- `tinyasr_load`
- `tinyasr_session_new` / `tinyasr_session_push` / `tinyasr_session_finish`
- `tinyasr_file_new` / `tinyasr_file_push` / `tinyasr_file_next`

---

## 6. Pasa datos entre JavaScript y WebAssembly

El motor está escrito en Rust y exporta una API de C. No entiende arrays
ni textos de JavaScript.

Para enviarle bytes hay que:

1. Reservar memoria dentro del módulo con `tinyasr_alloc`.
2. Copiar los bytes a `wasm.memory`.
3. Llamar a la función del motor con el puntero y el tamaño.
4. Liberar la memoria con `tinyasr_dealloc`.

Ejemplo para un texto:

```javascript
function reservarTexto(texto) {
  const bytes = new TextEncoder().encode(texto + "\0");
  const puntero = wasm.tinyasr_alloc(bytes.length);
  new Uint8Array(wasm.memory.buffer).set(bytes, puntero);
  return [puntero, bytes.length];
}
```

El `"\0"` final es obligatorio: en C las cadenas terminan en cero.

Para leer una respuesta, el motor devuelve otro puntero. JavaScript recorre
la memoria hasta encontrar el byte `0` y decodifica el UTF-8. Esa respuesta
es un JSON.

---

## 7. Descarga y descomprime los modelos

Los modelos se piden con `fetch()`:

```javascript
const respuesta = await fetch("models/en-es-it-pt.tzf.gz");
const comprimido = await respuesta.arrayBuffer();
```

Como vienen en gzip, se descomprimen con una API del navegador:

```javascript
const flujo = new Blob([comprimido])
  .stream()
  .pipeThrough(new DecompressionStream("gzip"));
const plano = await new Response(flujo).arrayBuffer();
```

Después se cargan en el motor junto con el detector de voz:

```javascript
modelo = wasm.tinyasr_load(asrPtr, asrLen, vadPtr, vadLen, errorPtr, 256);
```

Si la carga falla, `tinyasr_load` devuelve `0` y el motivo queda en el
buffer de error.

En esta aplicación el pack de español se carga al arrancar. El de francés
se carga solo cuando eliges ese idioma, y se guarda en memoria para no
volver a descargarlo.

---

## 8. Prepara el audio a 16 kHz

TinyASR espera:

- un solo canal (mono)
- 16 000 muestras por segundo
- valores `float` entre `-1` y `1`

El micrófono y los archivos suelen venir a 44 100 o 48 000 Hz. Hay que
convertirlos. Eso ocurre en `js/audio.js`.

### Archivo de audio

1. `decodeAudioData()` lee el WAV, MP3 u otro formato del navegador.
2. `OfflineAudioContext` lo renderiza a 16 kHz y un solo canal.
3. `getChannelData(0)` entrega las muestras.

### Micrófono

1. `navigator.mediaDevices.getUserMedia({ audio: true })` pide permiso.
2. `AudioContext` abre el flujo de audio.
3. Un `AudioWorklet` remuestrea a 16 kHz y entrega bloques de 40 ms.

Se usa `AudioWorklet` porque el remuestreo ocurre en el hilo de audio, no
en el hilo de la interfaz.

El modelo se entrenó con audio relativamente limpio, así que en esta demo
se desactivan la cancelación de eco, la reducción de ruido y el control
automático de ganancia.

---

## 9. Transcribe en vivo

Para el dictado se crea una sesión con **un solo idioma**:

```javascript
sesion = wasm.tinyasr_session_new(modelo, langPtr, wasm.tinyasr_clock(), 1, 0, errorPtr, 512);
```

El `1` es el ancho del haz de búsqueda. `1` significa greedy: elige siempre
la opción más probable. Es más rápido en el navegador.

Cada bloque del micrófono se envía así:

```javascript
const json = wasm.tinyasr_session_push(sesion, pcmPtr, muestras.length);
```

La respuesta es un array de eventos:

```json
[
  {
    "type": "partial",
    "open": [{ "text": "Hola,", "start": 0.08, "end": 0.40 }],
    "tail": [{ "text": "esta", "start": 0.44, "end": 0.70 }]
  }
]
```

Los tipos que usa la página son:

| Evento | Significado |
| --- | --- |
| `partial` | Texto provisional; puede cambiar |
| `commit` | Palabras ya definitivas |
| `replace` | Sustituye el texto confirmado |
| `eou` | El motor cree que la frase ha terminado |

Al pulsar **Detener** se llama a `tinyasr_session_finish` y se cierra el micrófono.

---

## 10. Transcribe un archivo

Para un archivo no hace falta el modo streaming. Se usa la API de fichero:

1. `tinyasr_file_new`
2. `tinyasr_file_push` con trozos de 5 segundos
3. `tinyasr_file_next` para recoger las palabras ya listas
4. `tinyasr_file_finish`
5. `tinyasr_file_free`

Entre trozo y trozo el código hace `await` de un `setTimeout(0)`. Así el
navegador puede pintar la barra de progreso y la página no se queda congelada.

Puedes probarlo con los audios del repositorio:

- `muestra-es.wav`
- `muestra-fr.mp3`

---

## 11. Pinta el resultado en el DOM

`js/app.js` no habla con WebAssembly directamente. Solo:

- escucha los botones
- pide audio a `AudioCliente`
- pide transcripción a `TinyASR`
- actualiza el estado y el texto

La transcripción distingue dos partes:

- texto confirmado, en color normal
- texto provisional, en gris

Cuando llega un `commit`, las palabras pasan a la parte confirmada.
Cuando llega un `partial`, se sustituye solo la parte gris.

Usa `textContent` y `createTextNode` para el texto reconocido. Así el
contenido del audio no se interpreta como HTML.

---

## 12. Cambia de idioma

TinyASR **no adivina** el idioma. Hay que pasarle un código: `"es"`, `"fr"`, etc.

Además, cada pack solo reconoce sus idiomas. Si eliges francés, hay que
cargar `fr-de.tzf.gz` antes de crear la sesión.

En `js/tinyasr.js` eso se resuelve con un mapa:

```javascript
const PACKS = {
  es: { archivo: "models/en-es-it-pt.tzf.gz" },
  fr: { archivo: "models/fr-de.tzf.gz" },
};
```

`asegurarIdioma()` carga el pack si todavía no está en memoria.

---

## 13. Comprueba que todo funciona

1. Arranca `python servidor.py` o abre la aplicación en GitHub Pages.
2. Abre `http://127.0.0.1:8080` o
   [https://iesataulfoargentasor.github.io/dwec-tinyasr-web/](https://iesataulfoargentasor.github.io/dwec-tinyasr-web/).
3. Espera a que el estado diga que el modelo está listo.
4. Transcribe `muestra-es.wav` con idioma Español.
5. Cambia a Francés, espera a que cargue el segundo pack y transcribe `muestra-fr.mp3`.
6. Prueba el micrófono. El navegador pedirá permiso.

Si algo falla, mira primero:

- si la página se abrió con `file://`
- si el servidor está en marcha
- si el navegador bloqueó el micrófono
- la consola de DevTools (`F12`)

---

## 14. Qué APIs de DWEC aparecen aquí

| API | Uso en el proyecto |
| --- | --- |
| DOM y eventos | Botones, selector, pintado del texto |
| `fetch` | Descarga del `.wasm` y de los modelos |
| `DecompressionStream` | Descompresión gzip en el cliente |
| `WebAssembly` | Ejecución del motor |
| `getUserMedia` | Acceso al micrófono |
| `AudioContext` | Captura y decodificación de audio |
| `AudioWorklet` | Remuestreo en el hilo de audio |
| `OfflineAudioContext` | Conversión de un archivo a 16 kHz |
| Promesas y `async/await` | Carga, dictado y transcripción |

---

## 15. Ejercicios propuestos

1. Añade un botón para copiar la transcripción con `navigator.clipboard`.
2. Guarda las últimas transcripciones en `localStorage`.
3. Muestra debajo de cada palabra su tiempo de inicio (`start`).
4. Añade alemán. Ya viene dentro de `fr-de.tzf.gz`, con el código `"de"`.
5. Mueve el motor a un `Worker` para que la interfaz no se bloquee.
6. Descarga otro pack de Hugging Face y añade ese idioma al selector.

---

## Licencias y origen

- Motor y demo original: [dkaraush/tinyasr](https://github.com/dkaraush/tinyasr)
- Modelos: [TelegramMessenger/TinyASR](https://huggingface.co/TelegramMessenger/TinyASR)
- TinyASR: Apache 2.0 (`LICENSE-TinyASR.txt`)
- Silero VAD: MIT
