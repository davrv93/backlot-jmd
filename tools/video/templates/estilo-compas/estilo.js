/* «Al compás» (formato sna): cada escena entra con un triángulo que se abre desde el centro y se traga la anterior
 * justo en el pulso; adentro, un triángulo del color contrario respira con la música y lleva sus medidas reales.
 * Las palabras golpean de a un renglón por pulso. Nada depende del reloj del navegador: todo cuelga de la línea de tiempo. */
(function (E) {
  var FONDOS = [["#ffffff", "blanco"], ["#000000", "negro"], ["#e10600", "rojo"]];
  var W = E.W, H = E.H, CX = W / 2, CY = H / 2, U = E.U, LADO = Math.min(W, H);
  var RMAX = Math.hypot(W, H) * 0.62 * 2;
  var ANCHO = W - U * (E.horizontal ? 32 : 14);
  var MAXPX = U * (E.vertical ? 21 : E.horizontal ? 17 : 15);

  function golpe(tl, el, t, desde) {
    tl.fromTo(el, { opacity: 0, scale: desde || 2.2 }, { opacity: 1, scale: 1, duration: 0.18, ease: "power4.out" }, t);
  }
  function aparece(tl, el, t) { tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.01 }, t); }

  function lineasGrandes(cont, maxLetras, maxPx, minPx) {
    var lns = E.renglones(cont, maxLetras);
    lns.forEach(function (ln) { E.ajustar(ln, ANCHO, null, maxPx, minPx); });
    return lns;
  }

  E.usar(function (tl, c, sec) {
    var i = c.rol === "cierre" ? 1 : c.rol === "apertura" ? 1 : c.n % 3;
    var f = FONDOS[i];
    sec.classList.add(f[1]);
    sec.style.setProperty("--fondo", f[0]);
    var capa = E.$(".b-capa", sec), deco = E.$(".b-deco", sec), cuerpo = E.$(".b-cuerpo", sec);
    var dur = c.fin - c.ini, rot0 = c.n % 2 ? 180 : 0;
    var rojo = i === 2;

    // ── Triángulo de adentro, con sus medidas ───────────────────────────────
    var sv = E.svg("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none" }, deco);
    var adentro = E.svg("polygon", rojo ? { fill: "none", stroke: "#000", "stroke-width": (U * 0.7).toFixed(1) }
      : { fill: i === 0 ? "#000" : "#fff" }, sv);
    var sm = E.svg("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none" }, deco);
    sm.style.mixBlendMode = rojo ? "normal" : "difference";
    var med = E.svg("g", { fill: rojo ? "#000" : "#fff", "font-family": "BL Mono, monospace", "font-weight": "700",
      "font-size": (U * 2.1).toFixed(1) }, sm);
    var regla = E.svg("line", { stroke: rojo ? "#000" : "#fff", "stroke-width": (U * 0.3).toFixed(1) }, sm);
    var reglaTxt = E.svg("text", { x: U * 4, y: H - U * 7.5 }, med);
    var marcas = [0, 1, 2].map(function (k) {
      return { r: E.svg("rect", { width: U * 1.7, height: U * 1.7 }, med), t: E.svg("text", {}, med), k: "ABC"[k] };
    });
    var ad = { r: 0, rot: rot0 + 180, k: 0 };
    var pintar = function () {
      var r = ad.r * (1 + ad.k), p = E.tri(CX, CY, r, ad.rot);
      adentro.setAttribute("points", E.puntos(p));
      p.forEach(function (q, j) {
        var m = marcas[j], fuera = q[0] < U * 2 || q[0] > W - U * 2 || q[1] < U * 2 || q[1] > H - U * 2;
        m.r.setAttribute("x", (q[0] - U * 0.85).toFixed(1));
        m.r.setAttribute("y", (q[1] - U * 0.85).toFixed(1));
        m.r.style.display = m.t.style.display = fuera ? "none" : "";
        var izq = q[0] > W * 0.62;
        m.t.setAttribute("x", (q[0] + (izq ? -U * 1.6 : U * 1.6)).toFixed(1));
        m.t.setAttribute("y", (q[1] - U * 1.3).toFixed(1));
        m.t.setAttribute("text-anchor", izq ? "end" : "start");
        m.t.textContent = m.k + "(" + Math.round(q[0]) + "," + Math.round(q[1]) + ") 60.0°";
      });
      var L = r * Math.sqrt(3);
      regla.setAttribute("x1", U * 4); regla.setAttribute("y1", H - U * 5);
      regla.setAttribute("x2", (U * 4 + Math.min(W - U * 8, L / 3)).toFixed(1)); regla.setAttribute("y2", H - U * 5);
      reglaTxt.textContent = "[" + String(c.n + 1).padStart(2, "0") + "] r = " + Math.round(r) + "  L = " + Math.round(L) + " px";
    };
    if (c.n % 2 === 0) { // respira: se cierra y se vuelve a abrir
      ad.r = LADO * 1.05;
      tl.fromTo(ad, { r: LADO * 1.05, rot: rot0 + 180 }, { r: LADO * 0.16, rot: rot0 + 220, duration: dur * 0.45, ease: "power3.in", onUpdate: pintar, immediateRender: false }, c.ini);
      tl.fromTo(ad, { r: LADO * 0.16, rot: rot0 + 220 }, { r: LADO * 1.15, rot: rot0 + 260, duration: dur * 0.55, ease: "power3.out", onUpdate: pintar, immediateRender: false }, c.ini + dur * 0.45);
    } else { // crece despacio
      ad.r = LADO * 0.22;
      tl.fromTo(ad, { r: LADO * 0.22, rot: rot0 + 180 }, { r: LADO * 1.02, rot: rot0 + 210, duration: dur, ease: "power1.inOut", onUpdate: pintar, immediateRender: false }, c.ini);
    }
    pintar();
    E.pulsos(c.ini + E.B * 3.5, c.fin - 0.2).forEach(function (t, k) { // un golpe por compás
      if (k % 4) return;
      tl.fromTo(ad, { k: 0.07 }, { k: 0, duration: 0.3, ease: "power2.out", onUpdate: pintar, immediateRender: false }, t);
    });

    // ── Entrada: el triángulo que se traga la escena anterior ───────────────
    if (c.entrada > 0) {
      var borde = E.svg("svg", { class: "b-borde", viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none" }, sec);
      var linea = E.svg("polygon", { fill: "none", stroke: f[0], "stroke-width": (U * 1.1).toFixed(1) }, borde);
      var ent = { r: 0, rot: rot0 };
      var abrir = function () {
        var p = E.tri(CX, CY, ent.r, ent.rot);
        var fin = ent.r >= RMAX - 1;
        capa.style.clipPath = fin ? "none" : "polygon(" + p.map(function (q) { return q[0].toFixed(1) + "px " + q[1].toFixed(1) + "px"; }).join(",") + ")";
        linea.setAttribute("points", E.puntos(p));
        borde.style.opacity = fin ? 0 : 1;
      };
      abrir();
      tl.fromTo(ent, { r: 0, rot: rot0 }, { r: RMAX, rot: rot0 + 24, duration: c.entrada, ease: "power3.in", onUpdate: abrir, immediateRender: false }, c.start);
    }

    // ── Texto ───────────────────────────────────────────────────────────────
    var t0 = E.siguiente(c.ini + 0.05);
    var kicker = E.$(".b-kicker", cuerpo), titulo = E.$(".b-titulo", cuerpo), texto = E.$(".b-texto", cuerpo);
    var lista = E.$(".b-lista", cuerpo), logo = E.$(".b-logo", cuerpo);
    if (!titulo && texto && texto.textContent.length <= 70 && !lista && !E.$(".b-dialogo", cuerpo)) {
      titulo = E.el("h2", "b-titulo");
      E.$$(".w", texto).forEach(function (w, j) { if (j) titulo.appendChild(document.createTextNode(" ")); titulo.appendChild(w); });
      texto.replaceWith(titulo);
      texto = null;
    }
    var cola = [];
    if (logo) cola.push(logo);
    if (kicker) cola.push(kicker);
    if (titulo) {
      var largo = titulo.textContent.length;
      var lns = lineasGrandes(titulo, E.vertical ? (largo > 40 ? 14 : 11) : 18, largo > 50 ? MAXPX * 0.7 : MAXPX, U * 5);
      // Si los renglones no entran a lo alto, se achican todos por igual.
      var alto = titulo.scrollHeight, cabe = H * (E.vertical ? 0.5 : 0.56);
      if (alto > cabe) lns.forEach(function (ln) { ln.style.fontSize = Math.floor(parseFloat(ln.style.fontSize) * cabe / alto) + "px"; });
      if (c.revela) t0 = Math.max(t0, c.ini + c.revela);
      lns.forEach(function (ln) { cola.push(ln); });
    }
    if (lista && !lista.classList.contains("opciones")) {
      lista.classList.add("grande");
      E.$$("li", lista).forEach(function (li) {
        li.className = "ln";
        E.ajustar(li, ANCHO, null, MAXPX * (E.$$("li", lista).length > 4 ? 0.45 : 0.62), U * 4);
        cola.push(li);
      });
    } else if (lista) {
      E.$$("li", lista).forEach(function (li) { cola.push(li); });
    }
    var cifra = E.$(".b-cifra", cuerpo), cuenta = E.$(".b-cuenta", cuerpo);
    if (cifra) { E.ajustar(cifra, ANCHO, null, U * 30, U * 8); cola.push(cifra); }
    if (cuenta) cola.push(cuenta);
    E.$$(".b-contacto > *", cuerpo).forEach(function (n) { cola.push(n); });
    if (texto) cola.push(texto);

    var tiempos = E.repartir(cola.length, t0, c.fin - 0.6);
    cola.forEach(function (n, j) {
      if (n === texto) return;
      if (n.classList.contains("ln") || n === cifra || n === cuenta || n === logo) golpe(tl, n, tiempos[j]);
      else aparece(tl, n, tiempos[j]);
    });
    if (cifra && tiempos.length) E.contador(cifra, tiempos[cola.indexOf(cifra)], Math.min(1.2, dur * 0.4));
    if (cuenta) E.cuenta(cuenta, tiempos[cola.indexOf(cuenta)], c.cuenta);
    if (texto) { // narración larga: las palabras salen por pulsos a lo largo de la escena (más o menos al ritmo de la voz)
      if (!titulo) texto.classList.add("relato");
      var ws = E.$$(".w", texto), desde = tiempos[cola.indexOf(texto)];
      var ps = E.pulsos(desde, c.fin - 0.5);
      if (!ps.length) ps = [desde];
      ws.forEach(function (w, j) { aparece(tl, w, ps[Math.min(ps.length - 1, Math.floor(j * ps.length / ws.length))]); });
      E.ajustar(texto, ANCHO, H * 0.42, parseFloat(getComputedStyle(texto).fontSize), U * 2.4);
    }
    if (lista && lista.classList.contains("opciones") && c.correcta !== null) {
      var revela = c.ini + (c.cuenta || 4) + 0.6;
      E.$$("li", lista).forEach(function (li, j) {
        if (j === c.correcta) tl.to(li, { scale: 1.06, duration: 0.18, ease: "power4.out" }, revela);
        else tl.to(li, { opacity: 0.25, duration: 0.12 }, revela);
      });
    }

    // Diálogo: una línea a la vez, cuando le toca a quien habla.
    var lineas = E.$$(".b-linea", cuerpo);
    if (lineas.length) {
      var caja = E.$(".b-dialogo", cuerpo);
      caja.style.position = "relative";
      var altoMax = 0;
      lineas.forEach(function (ln) {
        var dicho = E.$(".b-dicho", ln);
        dicho.style.whiteSpace = "normal";
        dicho.style.maxWidth = ANCHO + "px";
        E.ajustar(dicho, ANCHO, H * 0.36, U * 8, U * 3.4);
        altoMax = Math.max(altoMax, ln.offsetHeight);
      });
      caja.style.height = altoMax + "px";
      lineas.forEach(function (ln, j) {
        ln.style.position = "absolute"; ln.style.left = 0; ln.style.right = 0; ln.style.top = 0;
        var t = c.ini + parseFloat(ln.getAttribute("data-ini") || 0.3);
        golpe(tl, ln, Math.max(c.ini + 0.05, t - 0.1), 1.4);
        var sig = lineas[j + 1];
        if (sig) tl.to(ln, { opacity: 0, duration: 0.01 }, c.ini + parseFloat(sig.getAttribute("data-ini") || 0) - 0.12);
      });
    }
  }, ["400 80px 'BL Anton'", "700 30px 'BL Mono'"]);
})(window.ESTILO);
