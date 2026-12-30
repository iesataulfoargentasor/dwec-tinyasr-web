# Dictado con TinyASR · ejemplo DWEC

Aplicación web muy básica para estudiar cómo integrar un modelo de IA
**en el cliente**. El reconocimiento de voz se ejecuta en el navegador con
WebAssembly. El audio no se envía a ningún servidor.

IES Ataúlfo Argenta · Desarrollo Web en Entorno Cliente

## Probarla en GitHub Pages

La aplicación está publicada aquí:

**https://iesataulfoargentasor.github.io/dwec-tinyasr-web/**

El manual está en:

**https://iesataulfoargentasor.github.io/dwec-tinyasr-web/docs/**

GitHub Pages usa HTTPS, así que el micrófono puede funcionar sin servidor local.
La primera carga descomprime el modelo (~32 MB).

## Cómo arrancarla en local

No abras `index.html` con doble clic: `fetch` y el micrófono necesitan un origen HTTP.

```bash
python servidor.py
```

Después abre [http://127.0.0.1:8080](http://127.0.0.1:8080).
El manual local queda en [http://127.0.0.1:8080/docs/](http://127.0.0.1:8080/docs/).

Si cambias a francés, se carga un segundo pack la primera vez.

## Manual para el alumnado

La versión breve en Markdown está en **[GUIA.md](GUIA.md)**:

1. Estructura del proyecto
2. Descarga del motor y de los modelos
3. Página HTML y servidor local
4. Carga de WebAssembly
5. Paso de datos entre JavaScript y el motor
6. Audio a 16 kHz
7. Dictado en vivo y transcripción de archivos
8. Cambio de idioma
9. Ejercicios

## Qué hace la página

1. Carga `vendor/tinyasr.wasm`.
2. Descarga y descomprime el detector de voz y el pack del idioma elegido.
3. Permite dictar con el micrófono o transcribir un archivo de audio.
4. Muestra el texto con puntuación. En gris aparece el texto provisional.

Idiomas disponibles:

- español, inglés, italiano y portugués → `models/en-es-it-pt.tzf.gz`
- francés → `models/fr-de.tzf.gz`

Audios de prueba: `muestra-es.wav` y `muestra-fr.mp3`.

## Archivos

| Archivo | Qué enseña |
| --- | --- |
| `docs/` | Manual publicado en GitHub Pages |
| `GUIA.md` | Construcción paso a paso |
| `index.html` | Estructura de la página y controles |
| `css/estilos.css` | Presentación |
| `js/app.js` | Eventos, DOM y estado de la interfaz |
| `js/audio.js` | `getUserMedia`, `AudioContext`, `AudioWorklet`, remuestreo a 16 kHz |
| `js/tinyasr.js` | `fetch`, `DecompressionStream`, `WebAssembly` y la API del motor |
| `vendor/tinyasr.wasm` | Motor de inferencia |
| `models/` | Pesos del modelo y detector de voz |

## Origen y licencia

- Motor y demo original: [github.com/dkaraush/tinyasr](https://github.com/dkaraush/tinyasr)
- Modelos: [huggingface.co/TelegramMessenger/TinyASR](https://huggingface.co/TelegramMessenger/TinyASR)
- Licencia de TinyASR: Apache 2.0 (`LICENSE-TinyASR.txt`)
- Silero VAD: MIT
