/* «Pulso»: cortes secos en el pulso, cada palabra del titular golpea en su pulso (escala 1,6 → 1, expo), la cinta del
 * rótulo entra girada, una mancha de tinta se abre en el corte y la palabra resaltada late cada dos pulsos. */
(function (E) {
  var TEMAS = {
    negro: { fondo: "#151410", tinta: "#f3eddf", acento: "#f0ff00", chip: "#f0ff00", "chip-tinta": "#151410", sombra: "#f3eddf", "acento-chip": "#ff473e", mancha: "#ff473e", oscuro: true },
    papel: { fondo: "#f3eddf", tinta: "#151410", acento: "#ff473e", chip: "#151410", "chip-tinta": "#f3eddf", sombra: "#ff473e", "acento-chip": "#f0ff00", mancha: "#ff473e" },
    rojo: { fondo: "#ff473e", tinta: "#151410", acento: "#f3eddf", chip: "#151410", "chip-tinta": "#f3eddf", sombra: "#f3eddf", "acento-chip": "#f0ff00", mancha: "#f3eddf" },
    amarillo: { fondo: "#f0ff00", tinta: "#151410", acento: "#ff473e", chip: "#151410", "chip-tinta": "#f3eddf", sombra: "#ff473e", "acento-chip": "#f0ff00", mancha: "#ff473e" },
  };
  var CICLO = ["papel", "negro", "rojo", "papel", "negro", "amarillo"];
  var W = E.W, H = E.H, U = E.U;
  var N = E.d.tarjetas.length;

  function mancha(rng, cx, cy, r) { // borde orgánico con curvas: una salpicadura dibujada en código
    var n = 11, pts = [];
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2, rr = r * (0.62 + rng() * 0.5) * (i % 2 ? 0.82 : 1.08);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    var d = "";
    for (var j = 0; j < n; j++) {
      var p = pts[j], q = pts[(j + 1) % n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      d += (j ? "" : "M" + ((pts[n - 1][0] + p[0]) / 2).toFixed(1) + " " + ((pts[n - 1][1] + p[1]) / 2).toFixed(1)) + "Q" + p[0].toFixed(1) + " " + p[1].toFixed(1) + " " + m[0].toFixed(1) + " " + m[1].toFixed(1);
    }
    return d + "Z";
  }
  function golpe(tl, el, t, desde, giro) {
    tl.fromTo(el, { opacity: 0, scale: desde || 1.6, rotation: giro || 0 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.16, ease: "expo.out" }, t);
  }

  E.usar(function (tl, c, sec) {
    var nombre = c.rol === "apertura" ? "negro" : c.rol === "cierre" ? "amarillo" : CICLO[(c.n - 1) % CICLO.length];
    var tema = TEMAS[nombre];
    for (var k in tema) if (k !== "oscuro") sec.style.setProperty("--" + k, tema[k]);
    if (tema.oscuro) sec.classList.add("oscuro");
    var deco = E.$(".b-deco", sec), cuerpo = E.$(".b-cuerpo", sec), rng = E.azar(c.semilla * 31 + c.n);
    E.el("div", "trama", deco);
    var sv = E.svg("svg", { viewBox: "0 0 " + W + " " + H }, deco);
    var esquina = rng() < 0.5;
    // En una esquina de abajo: el titular va arriba del centro y la mancha nunca lo tapa.
    var cx = esquina ? W * (0.86 + rng() * 0.08) : W * (0.06 + rng() * 0.08), cy = H * (0.93 + rng() * 0.04);
    var gota = E.svg("path", { d: mancha(rng, cx, cy, Math.min(W, H) * (0.24 + rng() * 0.06)), fill: tema.mancha, opacity: tema.oscuro ? 0.85 : 0.9 }, sv);
    gota.style.transformOrigin = cx + "px " + cy + "px";
    E.el("div", "grano", deco);
    if (c.rol !== "apertura") E.el("div", "cnt", deco, String(c.n + 1).padStart(2, "0") + " / " + String(N).padStart(2, "0"));

    var ancho = W - U * (E.horizontal ? 24 : 16.6), dur = c.fin - c.ini;
    tl.fromTo(gota, { scale: 0.3 }, { scale: 1, duration: 0.22, ease: "expo.out" }, c.ini);
    tl.fromTo(cuerpo, { scale: 1.04 }, { scale: 1, duration: 0.22, ease: "expo.out" }, c.ini);

    var kicker = E.$(".b-kicker", cuerpo), titulo = E.$(".b-titulo", cuerpo), texto = E.$(".b-texto", cuerpo);
    var lista = E.$(".b-lista", cuerpo), logo = E.$(".b-logo", cuerpo), cifra = E.$(".b-cifra", cuerpo), cuenta = E.$(".b-cuenta", cuerpo);
    if (!titulo && texto && texto.textContent.length <= 60 && !lista && !E.$(".b-dialogo", cuerpo)) {
      titulo = E.el("h2", "b-titulo");
      E.$$(".w", texto).forEach(function (w, j) { if (j) titulo.appendChild(document.createTextNode(" ")); titulo.appendChild(w); });
      texto.replaceWith(titulo);
      texto = null;
    }
    var t = c.ini;
    if (logo) { golpe(tl, logo, t, 1.3, -4); t += E.B; }
    if (kicker) { tl.fromTo(kicker, { scale: 1.25, rotation: -6, opacity: 0 }, { scale: 1, rotation: -1.5, opacity: 1, duration: 0.18, ease: "expo.out" }, t); }
    if (titulo) {
      var resto = (lista ? 0.4 : 0.55) * H;
      E.ajustar(titulo, ancho, resto, U * (E.vertical ? 23 : 15), U * 5.2);
      var ws = E.$$(".w", titulo);
      var desde = c.revela ? c.ini + c.revela : t;
      var ts = E.repartir(ws.length, desde, Math.min(c.fin - 0.5, desde + dur * 0.6));
      ws.forEach(function (w, j) { golpe(tl, w, ts[j]); });
      t = (ts[ts.length - 1] || t) + E.B;
      var acentos = E.$$(".acento", titulo);
      if (acentos.length) E.pulsos(t, c.fin - 0.3).forEach(function (p, j) {
        if (j % 2) return;
        tl.fromTo(acentos, { scale: 1.08 }, { scale: 1, duration: 0.3, ease: "power3.out", immediateRender: false }, p);
      });
    } else if (kicker) t += E.B;
    if (texto) {
      var largo = texto.textContent.length > 90;
      if (!titulo) texto.classList.add("relato");
      E.ajustar(texto, ancho, H * (titulo ? 0.24 : 0.6), parseFloat(getComputedStyle(texto).fontSize), U * 3);
      if (largo) {
        var pal = E.$$(".w", texto), ps = E.pulsos(t, c.fin - 0.5);
        if (!ps.length) ps = [t];
        pal.forEach(function (w, j) { tl.fromTo(w, { opacity: 0 }, { opacity: 1, duration: 0.01 }, ps[Math.min(ps.length - 1, Math.floor(j * ps.length / pal.length))]); });
      } else {
        tl.fromTo(texto, { opacity: 0, y: U * 3 }, { opacity: 1, y: 0, duration: 0.25, ease: "power3.out" }, t);
      }
      t += E.B;
    }
    if (lista) {
      var lis = E.$$("li", lista);
      if (lis.length > 5) lista.style.fontSize = "0.8em";
      var tl2 = E.repartir(lis.length, t, c.fin - 0.6);
      lis.forEach(function (li, j) { golpe(tl, li, tl2[j], 1.3, -3); });
      t = (tl2[tl2.length - 1] || t) + E.B;
      if (c.correcta !== null && lista.classList.contains("opciones")) {
        var revela = c.ini + (c.cuenta || 4) + 0.6;
        lis.forEach(function (li, j) {
          if (j === c.correcta) tl.to(li, { backgroundColor: "#f0ff00", color: "#151410", scale: 1.06, duration: 0.16, ease: "expo.out" }, revela);
          else tl.to(li, { opacity: 0.3, duration: 0.12 }, revela);
        });
      }
    }
    if (cifra) { E.ajustar(cifra, ancho, null, U * 30, U * 9); golpe(tl, cifra, t, 1.5); E.contador(cifra, t, Math.min(1.2, dur * 0.4)); t += E.B; }
    if (cuenta) { golpe(tl, cuenta, t, 1.5); E.cuenta(cuenta, t, c.cuenta); }
    var partes = E.$$(".b-contacto > *", cuerpo), tc = E.repartir(partes.length, t, c.fin - 0.5);
    partes.forEach(function (n, j) { golpe(tl, n, tc[j], 1.3, -2); });

    var lineas = E.$$(".b-linea", cuerpo);
    if (lineas.length) {
      var caja = E.$(".b-dialogo", cuerpo), alto = 0;
      caja.style.position = "relative";
      lineas.forEach(function (ln) { E.ajustar(E.$(".b-dicho", ln), ancho, H * 0.34, U * 6, U * 3.2); alto = Math.max(alto, ln.offsetHeight); });
      caja.style.height = alto + "px";
      lineas.forEach(function (ln, j) {
        ln.style.position = "absolute"; ln.style.left = 0; ln.style.right = 0; ln.style.top = 0;
        var ini = c.ini + parseFloat(ln.getAttribute("data-ini") || 0.3);
        golpe(tl, ln, Math.max(c.ini + 0.05, ini - 0.1), 1.2, -2);
        var sig = lineas[j + 1];
        if (sig) tl.to(ln, { opacity: 0, duration: 0.01 }, c.ini + parseFloat(sig.getAttribute("data-ini") || 0) - 0.12);
      });
    }
  }, ["400 80px 'BL Anton'", "700 30px 'BL Barlow Condensed'", "600 30px 'BL Barlow'"]);
})(window.ESTILO);
