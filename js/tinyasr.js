/**
 * Puente mínimo entre JavaScript y el motor TinyASR compilado a WebAssembly.
 *
 * El .wasm exporta funciones con la API de C (tinyasr_load, tinyasr_session_push…).
 * JavaScript no puede pasar arrays ni textos directamente: hay que reservar
 * memoria dentro del módulo, copiar los bytes y leer el JSON de vuelta.
 */
const TinyASR = (() => {
  const RUTA_WASM = "vendor/tinyasr.wasm";
  const RUTA_VAD = "models/silero_vad.onnx.gz";
  const BEAM = 1; // 1 = greedy (más rápido en el navegador)

  // TinyASR reparte los idiomas en packs distintos. El de francés es fr-de.
  const PACKS = {
    es: { archivo: "models/en-es-it-pt.tzf.gz", nombre: "español, inglés, italiano y portugués" },
    en: { archivo: "models/en-es-it-pt.tzf.gz", nombre: "español, inglés, italiano y portugués" },
    it: { archivo: "models/en-es-it-pt.tzf.gz", nombre: "español, inglés, italiano y portugués" },
    pt: { archivo: "models/en-es-it-pt.tzf.gz", nombre: "español, inglés, italiano y portugués" },
    fr: { archivo: "models/fr-de.tzf.gz", nombre: "francés" },
  };

  let wasm = null;
  let vadBytes = null;
  let modelo = 0;
  let packActual = "";
  let sesion = 0;
  const modelos = {};

  function memoria() {
    return new Uint8Array(wasm.memory.buffer);
  }

  function leerTexto(puntero) {
    if (!puntero) return null;
    const mem = memoria();
    let fin = puntero;
    while (mem[fin]) fin += 1;
    return new TextDecoder().decode(mem.slice(puntero, fin));
  }

  function reservar(bytes) {
    const puntero = wasm.tinyasr_alloc(bytes.length);
    memoria().set(bytes, puntero);
    return [puntero, bytes.length];
  }

  function liberar([puntero, tamano]) {
    wasm.tinyasr_dealloc(puntero, tamano);
  }

  function reservarTexto(texto) {
    return reservar(new TextEncoder().encode(texto + "\0"));
  }

  function conAudio(muestras, fn) {
    const bytes = muestras.length * 4;
    const puntero = wasm.tinyasr_alloc(bytes);
    new Float32Array(wasm.memory.buffer, puntero, muestras.length).set(muestras);
    try {
      return fn(puntero);
    } finally {
      wasm.tinyasr_dealloc(puntero, bytes);
    }
  }

  async function descargar(url, onProgreso) {
    const respuesta = await fetch(url);
    if (!respuesta.ok) {
      throw new Error("No se pudo descargar " + url + " (" + respuesta.status + ")");
    }

    const total = Number(respuesta.headers.get("content-length")) || 0;
    if (!respuesta.body || !onProgreso) {
      return respuesta.arrayBuffer();
    }

    const lector = respuesta.body.getReader();
    const trozos = [];
    let recibidos = 0;

    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      trozos.push(value);
      recibidos += value.length;
      onProgreso(recibidos, total);
    }

    return new Blob(trozos).arrayBuffer();
  }

  async function gunzip(buffer) {
    const cabecera = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
    if (cabecera[0] !== 0x1f || cabecera[1] !== 0x8b) {
      return buffer;
    }
    const flujo = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(flujo).arrayBuffer();
  }

  async function instanciar() {
    const imports = {
      env: {
        // El motor pide la hora al navegador (performance.now en segundos).
        now: () => performance.now() / 1000,
      },
    };

    try {
      const { instance } = await WebAssembly.instantiateStreaming(fetch(RUTA_WASM), imports);
      return instance.exports;
    } catch (error) {
      // Algunos servidores no envían el tipo MIME application/wasm.
      const bytes = await fetch(RUTA_WASM).then((r) => r.arrayBuffer());
      const { instance } = await WebAssembly.instantiate(bytes, imports);
      return instance.exports;
    }
  }

  async function cargarPack(idioma, onEstado) {
    const pack = PACKS[idioma];
    if (!pack) {
      throw new Error("Idioma no disponible: " + idioma);
    }
    if (modelos[pack.archivo]) {
      modelo = modelos[pack.archivo];
      packActual = pack.archivo;
      return;
    }

    onEstado("Descargando el modelo de " + pack.nombre + " (~32 MB)…");
    const modeloBytes = new Uint8Array(
      await gunzip(
        await descargar(pack.archivo, (hechos, total) => {
          if (total) {
            onEstado(
              "Descargando el modelo… " +
                (hechos / 1e6).toFixed(1) +
                " / " +
                (total / 1e6).toFixed(1) +
                " MB"
            );
          }
        })
      )
    );

    onEstado("Cargando el modelo en memoria…");
    const asr = reservar(modeloBytes);
    const vadPtr = reservar(vadBytes);
    const errorPtr = wasm.tinyasr_alloc(256);
    const cargado = wasm.tinyasr_load(asr[0], asr[1], vadPtr[0], vadPtr[1], errorPtr, 256);
    const error = leerTexto(errorPtr);
    liberar(asr);
    liberar(vadPtr);
    wasm.tinyasr_dealloc(errorPtr, 256);

    if (!cargado) {
      throw new Error(error || "No se pudo cargar el modelo");
    }

    modelos[pack.archivo] = cargado;
    modelo = cargado;
    packActual = pack.archivo;
  }

  async function iniciar(onEstado) {
    onEstado("Cargando el motor WebAssembly…");
    wasm = await instanciar();

    onEstado("Descargando el detector de voz…");
    vadBytes = new Uint8Array(await gunzip(await descargar(RUTA_VAD)));

    await cargarPack("es", onEstado);
  }

  async function asegurarIdioma(idioma, onEstado) {
    const pack = PACKS[idioma];
    if (!pack) {
      throw new Error("Idioma no disponible: " + idioma);
    }
    if (pack.archivo === packActual && modelo) {
      return;
    }
    await cargarPack(idioma, onEstado || function () {});
  }

  function crearSesion(idioma) {
    const lang = reservarTexto(idioma);
    const errorPtr = wasm.tinyasr_alloc(512);
    memoria()[errorPtr] = 0;
    sesion = wasm.tinyasr_session_new(modelo, lang[0], wasm.tinyasr_clock(), BEAM, 0, errorPtr, 512);
    const error = leerTexto(errorPtr);
    liberar(lang);
    wasm.tinyasr_dealloc(errorPtr, 512);
    if (!sesion) {
      throw new Error(error || "No se pudo iniciar el dictado");
    }
  }

  function enviarAudio(muestras) {
    if (!sesion) return [];
    const json = leerTexto(conAudio(muestras, (p) => wasm.tinyasr_session_push(sesion, p, muestras.length)));
    return json ? JSON.parse(json) : [];
  }

  function terminarSesion() {
    if (!sesion) return [];
    const json = leerTexto(wasm.tinyasr_session_finish(sesion));
    wasm.tinyasr_session_free(sesion);
    sesion = 0;
    return json ? JSON.parse(json) : [];
  }

  async function transcribirArchivo(muestras, idioma, onProgreso) {
    const lang = reservarTexto(idioma);
    const errorPtr = wasm.tinyasr_alloc(512);
    memoria()[errorPtr] = 0;
    const archivo = wasm.tinyasr_file_new(modelo, lang[0], BEAM, errorPtr, 512);
    const error = leerTexto(errorPtr);
    liberar(lang);
    wasm.tinyasr_dealloc(errorPtr, 512);
    if (!archivo) {
      throw new Error(error || "No se pudo transcribir el archivo");
    }

    const palabras = [];
    const recoger = () => {
      for (;;) {
        const ptr = wasm.tinyasr_file_next(archivo);
        if (!ptr) break;
        palabras.push(...JSON.parse(leerTexto(ptr)));
      }
    };

    const trozo = 80000; // 5 segundos a 16 kHz
    for (let i = 0; i < muestras.length; i += trozo) {
      const parte = muestras.subarray(i, Math.min(i + trozo, muestras.length));
      conAudio(parte, (p) => wasm.tinyasr_file_push(archivo, p, parte.length));
      recoger();
      if (onProgreso) onProgreso(Math.min(1, (i + parte.length) / muestras.length));
      await new Promise((resolver) => setTimeout(resolver, 0));
    }

    wasm.tinyasr_file_finish(archivo);
    recoger();
    wasm.tinyasr_file_free(archivo);
    return palabras;
  }

  return {
    iniciar,
    asegurarIdioma,
    crearSesion,
    enviarAudio,
    terminarSesion,
    transcribirArchivo,
  };
})();
