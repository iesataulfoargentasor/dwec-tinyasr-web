/**
 * Captura de audio en el cliente.
 *
 * TinyASR espera PCM mono a 16 000 Hz, con muestras float entre -1 y 1.
 * El micrófono y los archivos suelen venir a 44 100 o 48 000 Hz, así que
 * hay que remuestrear antes de enviarlos al motor.
 */
const AudioCliente = (() => {
  const FRECUENCIA = 16000;

  // AudioWorklet: se ejecuta en el hilo de audio y entrega bloques de 40 ms.
  const WORKLET = `
    class Remuestreador extends AudioWorkletProcessor {
      constructor() {
        super();
        this.ratio = sampleRate / 16000;
        this.t = 0;
        this.prev = 0;
        this.prevFiltrado = 0;
        this.salida = [];
      }
      process(inputs) {
        const canal = inputs[0][0];
        if (!canal) return true;
        const n = canal.length;
        const filtrado = new Float32Array(n);
        for (let j = 0; j < n; j++) {
          const a = j > 0 ? canal[j - 1] : this.prev;
          const b = canal[j];
          const c = j + 1 < n ? canal[j + 1] : canal[j];
          filtrado[j] = this.ratio >= 2 ? (a + b + c) / 3 : b;
        }
        let t = this.t;
        while (t < n - 1) {
          const k = Math.floor(t);
          const f = t - k;
          const a = k < 0 ? this.prevFiltrado : filtrado[k];
          this.salida.push(a + (filtrado[k + 1] - a) * f);
          t += this.ratio;
        }
        this.t = t - n;
        this.prev = canal[n - 1];
        this.prevFiltrado = filtrado[n - 1];
        if (this.salida.length >= 640) {
          const bloque = Float32Array.from(this.salida);
          this.salida = [];
          this.port.postMessage(bloque, [bloque.buffer]);
        }
        return true;
      }
    }
    registerProcessor("remuestreador", Remuestreador);
  `;

  async function abrirMicrofono(onBloque) {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    const contexto = new AudioContext();
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    await contexto.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);

    const fuente = contexto.createMediaStreamSource(stream);
    const nodo = new AudioWorkletNode(contexto, "remuestreador");
    nodo.port.onmessage = (evento) => onBloque(evento.data);
    fuente.connect(nodo);

    if (contexto.state === "suspended") {
      await contexto.resume();
    }

    return { stream, contexto };
  }

  function cerrarMicrofono(micro) {
    if (!micro) return;
    micro.stream.getTracks().forEach((pista) => pista.stop());
    micro.contexto.close();
  }

  async function archivoA16kHz(archivo) {
    const contexto = new AudioContext();
    const original = await contexto.decodeAudioData(await archivo.arrayBuffer());
    await contexto.close();

    const offline = new OfflineAudioContext(1, Math.ceil(original.duration * FRECUENCIA), FRECUENCIA);
    const fuente = offline.createBufferSource();
    fuente.buffer = original;
    fuente.connect(offline.destination);
    fuente.start();
    const render = await offline.startRendering();
    return render.getChannelData(0).slice();
  }

  return {
    abrirMicrofono,
    cerrarMicrofono,
    archivoA16kHz,
  };
})();
