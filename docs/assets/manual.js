(() => {
  const CLAVE = "dwec-tinyasr-manual";
  const capitulos = [...document.querySelectorAll(".capitulo")];
  const marcas = [...document.querySelectorAll(".completo input")];
  const enlaces = [...document.querySelectorAll("aside nav a")];
  const barra = document.getElementById("barra-progreso");
  const texto = document.getElementById("estado-progreso");
  const menu = document.getElementById("menu");
  const velo = document.getElementById("velo");

  function leer() {
    try {
      return JSON.parse(localStorage.getItem(CLAVE)) || {};
    } catch {
      return {};
    }
  }

  function guardar(datos) {
    localStorage.setItem(CLAVE, JSON.stringify(datos));
  }

  function pintarProgreso() {
    const datos = leer();
    const hechos = marcas.filter((caja) => datos[caja.dataset.capitulo]).length;
    barra.value = hechos;
    barra.max = marcas.length;
    texto.textContent = hechos + " de " + marcas.length + " capítulos marcados";
    enlaces.forEach((enlace) => {
      const id = enlace.getAttribute("href").slice(1);
      enlace.classList.toggle("hecho", Boolean(datos[id]));
    });
    document.querySelectorAll(".completo input").forEach((caja) => {
      caja.checked = Boolean(datos[caja.dataset.capitulo]);
    });
  }

  document.querySelectorAll(".completo input").forEach((caja) => {
    caja.addEventListener("change", () => {
      const datos = leer();
      datos[caja.dataset.capitulo] = caja.checked;
      guardar(datos);
      pintarProgreso();
    });
  });

  document.getElementById("reiniciar").addEventListener("click", () => {
    localStorage.removeItem(CLAVE);
    pintarProgreso();
  });

  document.querySelectorAll(".codigo button").forEach((boton) => {
    boton.addEventListener("click", async () => {
      const codigo = boton.closest(".codigo").querySelector("code").textContent;
      try {
        await navigator.clipboard.writeText(codigo);
        boton.textContent = "Copiado";
        setTimeout(() => {
          boton.textContent = "Copiar";
        }, 1400);
      } catch {
        boton.textContent = "No se pudo copiar";
      }
    });
  });

  document.querySelectorAll(".quiz").forEach((quiz) => {
    const correcta = quiz.dataset.respuesta;
    const solucion = quiz.querySelector(".solucion");
    quiz.querySelectorAll("button").forEach((boton) => {
      boton.addEventListener("click", () => {
        quiz.querySelectorAll("button").forEach((otro) => {
          otro.classList.remove("bien", "mal");
        });
        const acierto = boton.dataset.opcion === correcta;
        boton.classList.add(acierto ? "bien" : "mal");
        solucion.classList.add("visible");
      });
    });
  });

  function marcarCapituloActual() {
    let actual = capitulos[0];
    for (const capitulo of capitulos) {
      if (capitulo.getBoundingClientRect().top <= 110) {
        actual = capitulo;
      }
    }
    enlaces.forEach((enlace) => {
      if (enlace.getAttribute("href") === "#" + actual.id) {
        enlace.setAttribute("aria-current", "true");
      } else {
        enlace.removeAttribute("aria-current");
      }
    });
  }

  window.addEventListener("scroll", marcarCapituloActual, { passive: true });
  window.addEventListener("hashchange", marcarCapituloActual);
  marcarCapituloActual();

  function cerrarMenu() {
    document.body.classList.remove("menu");
    menu.setAttribute("aria-expanded", "false");
  }

  menu.addEventListener("click", () => {
    const abierto = document.body.classList.toggle("menu");
    menu.setAttribute("aria-expanded", abierto ? "true" : "false");
  });

  velo.addEventListener("click", cerrarMenu);
  enlaces.forEach((enlace) => enlace.addEventListener("click", cerrarMenu));

  pintarProgreso();
})();
