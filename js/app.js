/**
 * Lógica de la página: botones, estado y pintado de la transcripción.
 * TinyASR y AudioCliente están en los otros dos scripts.
 */
(() => {
  const idioma = document.getElementById("idioma");
  const btnGrabar = document.getElementById("btn-grabar");
  const btnLimpiar = document.getElementById("btn-limpiar");
  const archivo = document.getElementById("archivo");
  const estado = document.getElementById("estado");
  const progreso = document.getElementById("progreso");
  const salida = document.getElementById("salida");

  let listo = false;
  let micro = null;
  let confirmadas = [];
  let abiertas = [];
  let cola = [];

  function setEstado(texto) {
    estado.textContent = texto;
  }

  function setOcupado(ocupado) {
    idioma.disabled = ocupado || Boolean(micro);
    btnGrabar.disabled = !listo || ocupado;
    btnLimpiar.disabled = !listo || ocupado;
    archivo.disabled = !listo || ocupado || Boolean(micro);
  }

  function textoDe(palabras) {
    return palabras.map((p) => p.text).join(" ");
  }

  function pintar() {
    const fijo = textoDe(confirmadas);
    const parcial = textoDe(abiertas.concat(cola));

    if (!fijo && !parcial) {
      salida.innerHTML = '<p class="vacio">Pulsa Grabar o elige un archivo de audio.</p>';
      return;
    }

    salida.replaceChildren();
    if (fijo) {
      salida.append(document.createTextNode(fijo));
    }
    if (parcial) {
      if (fijo) salida.append(document.createTextNode(" "));
      const span = document.createElement("span");
      span.className = "parcial";
      span.textContent = parcial;
      salida.append(span);
    }
  }

  function aplicarEventos(eventos) {
    for (const evento of eventos) {
      if (evento.type === "commit" || evento.type === "replace") {
        if (evento.type === "replace") confirmadas = [];
        confirmadas.push(...evento.words);
        abiertas = [];
        cola = [];
      } else if (evento.type === "partial") {
        abiertas = evento.open || [];
        cola = evento.tail || [];
      }
    }
    pintar();
  }

  function limpiar() {
    confirmadas = [];
    abiertas = [];
    cola = [];
    pintar();
  }

  async function arrancar() {
    try {
      await TinyASR.iniciar(setEstado);
      listo = true;
      setOcupado(false);
      setEstado("Listo. El modelo ya está en este navegador; el audio no sale del equipo.");
    } catch (error) {
      setEstado("Error al cargar: " + error.message);
    }
  }

  btnGrabar.addEventListener("click", async () => {
    if (micro) {
      AudioCliente.cerrarMicrofono(micro);
      micro = null;
      aplicarEventos(TinyASR.terminarSesion());
      btnGrabar.textContent = "Grabar";
      btnGrabar.classList.remove("grabando");
      setOcupado(false);
      setEstado("Dictado detenido.");
      return;
    }

    try {
      setOcupado(true);
      limpiar();
      await TinyASR.asegurarIdioma(idioma.value, setEstado);
      TinyASR.crearSesion(idioma.value);
      micro = await AudioCliente.abrirMicrofono((bloque) => {
        aplicarEventos(TinyASR.enviarAudio(bloque));
      });
      btnGrabar.disabled = false;
      btnGrabar.textContent = "Detener";
      btnGrabar.classList.add("grabando");
      setEstado("Escuchando… habla cerca del micrófono.");
    } catch (error) {
      AudioCliente.cerrarMicrofono(micro);
      micro = null;
      setOcupado(false);
      setEstado("Micrófono: " + error.message);
    }
  });

  archivo.addEventListener("change", async () => {
    const elegido = archivo.files[0];
    archivo.value = "";
    if (!elegido) return;

    try {
      setOcupado(true);
      limpiar();
      progreso.hidden = false;
      progreso.value = 0;
      setEstado("Leyendo " + elegido.name + "…");
      const muestras = await AudioCliente.archivoA16kHz(elegido);
      await TinyASR.asegurarIdioma(idioma.value, setEstado);
      setEstado("Transcribiendo…");
      const palabras = await TinyASR.transcribirArchivo(muestras, idioma.value, (avance) => {
        progreso.value = Math.round(avance * 100);
      });
      confirmadas = palabras;
      pintar();
      setEstado("Archivo transcrito.");
    } catch (error) {
      setEstado("No se pudo transcribir el archivo: " + error.message);
    } finally {
      progreso.hidden = true;
      setOcupado(false);
    }
  });

  idioma.addEventListener("change", async () => {
    try {
      setOcupado(true);
      await TinyASR.asegurarIdioma(idioma.value, setEstado);
      setEstado("Listo para dictar en " + idioma.options[idioma.selectedIndex].text + ".");
    } catch (error) {
      setEstado("Error al cargar el idioma: " + error.message);
    } finally {
      setOcupado(false);
    }
  });

  btnLimpiar.addEventListener("click", () => {
    limpiar();
    setEstado("Transcripción borrada.");
  });

  arrancar();
})();
