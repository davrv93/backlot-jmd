/* «Láminas»: cada escena es una lámina de papel que entra como una hoja nueva. El título (serifa, la palabra resaltada en
 * cursiva ámbar) sube palabra por palabra; debajo, la figura: notas que se pegan una a una, unidas por flechas que se
 * dibujan solas y un punto que recorre cada flecha. Las notas salen repartidas a lo largo de la escena, más o menos
 * cuando la voz llega a esa parte. */
(function (E) {
  var COLORES = ["act", "ev", "cmd", "info", "pol", "sis"];
  var W = E.W, H = E.H, U = E.U, N = E.d.tarjetas.length;

  function trozos(texto) { // la narración en 1 a 3 ideas, sin partir frases cortas
    var partes = texto.split(/(?<=[.;:!?])\s+|,\s+(?=\S+\s+\S+\s+\S+)/).map(function (s) { return s.trim(); }).filter(Boolean);
    var out = [];
    partes.forEach(function (p) {
      if (out.length && (out[out.length - 1].split(" ").length < 4 || p.split(" ").length < 3)) out[out.length - 1] += (/[.;:!?]$/.test(out[out.length - 1]) ? " " : ", ") + p;
      else out.push(p);
    });
    while (out.length > 3) { var a = out.pop(); out[out.length - 1] += " " + a; }
    return out;
  }
  function pegar(tl, el, t, giro) {
    tl.fromTo(el, { opacity: 0, y: -U * 3, rotation: giro - 6, scale: 1.08 },
      { opacity: 1, y: 0, rotation: giro, scale: 1, duration: 0.45, ease: "back.out(1.7)" }, t);
  }
  function trazar(tl, path, t, dur) {
    var L = path.getTotalLength();
    path.style.strokeDasharray = L;
    tl.fromTo(path, { strokeDashoffset: L }, { strokeDashoffset: 0, duration: dur, ease: "power2.inOut" }, t);
    return L;
  }

  E.usar(function (tl, c, sec) {
    var capa = E.$(".b-capa", sec), cuerpo = E.$(".b-cuerpo", sec), rng = E.azar(c.semilla * 13 + c.n * 7);
    var dur = c.fin - c.ini, especial = c.rol !== "medio";
    if (c.entrada > 0) { // la hoja nueva entra desde la derecha
      var hoja = { x: 100 };
      var pinta = function () { capa.style.clipPath = hoja.x <= 0.01 ? "none" : "inset(0 0 0 " + hoja.x.toFixed(2) + "%)"; };
      pinta();
      tl.fromTo(hoja, { x: 100 }, { x: 0, duration: c.entrada, ease: "power2.inOut", onUpdate: pinta, immediateRender: false }, c.start);
    }
    if (N > 2) E.el("div", "folio", E.$(".b-deco", sec), String(c.n + 1).padStart(2, "0") + " / " + String(N).padStart(2, "0"));

    var kicker0 = E.$(".b-kicker", cuerpo);
    // ── La figura: qué notas lleva ───────────────────────────────────────────
    var notas = [];
    var texto = E.$(".b-texto", cuerpo), lista = E.$(".b-lista", cuerpo), cifra = E.$(".b-cifra", cuerpo), cuenta = E.$(".b-cuenta", cuerpo);
    var lineas = E.$$(".b-linea", cuerpo), qr = E.$(".b-qr img", cuerpo), url = E.$(".b-url", cuerpo);
    if (lista) E.$$("li", lista).forEach(function (li, j) {
      notas.push({ k: lista.classList.contains("opciones") ? "ABCDEF"[j] : String(j + 1), t: li.textContent, clase: COLORES[j % COLORES.length], correcta: c.correcta === j });
    });
    lineas.forEach(function (ln, j) {
      notas.push({ k: E.$(".b-quien", ln).textContent, t: E.$(".b-dicho", ln).textContent, clase: j % 2 ? "cmd" : "sis", ini: parseFloat(ln.getAttribute("data-ini") || 0.3) });
    });
    if (cifra) notas.push({ ficha: true, grande: cifra, k: "" });
    if (cuenta) notas.push({ ficha: true, grande: cuenta, k: "" });
    E.$$(".b-contacto li", cuerpo).forEach(function (li, j) {
      notas.push({ k: E.$("small", li).textContent, t: li.textContent.replace(E.$("small", li).textContent, ""), clase: COLORES[(j + 2) % COLORES.length] });
    });
    if (qr) notas.push({ ficha: true, img: qr.getAttribute("src"), k: url ? url.textContent : "" });
    if (texto && !lineas.length) trozos(texto.textContent).forEach(function (p, j) { notas.push({ t: p, clase: COLORES[(j + c.n) % 3] }); });
    // Paso o puesto con una sola idea: el número va en una ficha grande y una flecha lo une a la nota.
    if ((c.tipo === "paso" || c.tipo === "puesto") && notas.length === 1 && kicker0 && /\d/.test(kicker0.textContent)) {
      var num = kicker0.textContent.replace(/[^0-9]/g, "");
      var gr = document.createElement("span"); gr.textContent = num;
      notas.unshift({ ficha: true, grande: gr, k: kicker0.textContent.replace(num, "").trim() });
      kicker0.remove();
    }
    var solo = !notas.length;
    if (solo) { especial = true; cuerpo.style.justifyContent = "center"; }
    var kicker = E.$(".b-kicker", cuerpo), titulo = E.$(".b-titulo", cuerpo), logo = E.$(".b-logo", cuerpo);
    var ancho = W - U * (E.horizontal ? 18 : 14);
    var t = c.ini + 0.15;
    if (logo) { pegar(tl, logo, t, -1.5); t += 0.3; }
    if (kicker) { tl.fromTo(kicker, { opacity: 0, y: U }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" }, t); t += 0.15; }
    if (titulo) {
      E.ajustar(titulo, ancho, H * (especial ? 0.42 : 0.26), U * (solo ? 16 : especial ? 13 : 10), U * 4.2);
      var desde = c.revela ? c.ini + c.revela : t;
      tl.fromTo(E.$$(".w", titulo), { opacity: 0, y: U * 1.6 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out", stagger: 0.06 }, desde);
      t = desde + 0.3 + E.$$(".w", titulo).length * 0.06;
      if (especial) {
        var sv = E.svg("svg", { class: "subraya", viewBox: "0 0 600 30", preserveAspectRatio: "none" });
        titulo.after(sv);
        var curva = E.svg("path", { d: "M4 18 C 120 6, 260 26, 380 14 S 560 8, 596 16", class: "trazo" }, sv);
        curva.style.stroke = "var(--acento)";
        trazar(tl, curva, t, 0.7);
        t += 0.5;
      }
    }

    if (!notas.length) return;

    var fig = E.el("div", "figura", cuerpo);
    var svg = E.svg("svg", {}, fig);
    var nodos = notas.map(function (nt) {
      var n = E.el("div", "nt " + (nt.ficha ? "ficha" : nt.clase), fig);
      if (nt.k) E.el("span", "k", n, "").textContent = nt.k;
      if (nt.grande) { var g = E.el("span", "grande", n); g.textContent = nt.grande.textContent; if (nt.grande.hasAttribute("data-valor")) ["valor", "dec", "pre", "suf"].forEach(function (a) { g.setAttribute("data-" + a, nt.grande.getAttribute("data-" + a) || ""); }); nt.g = g; }
      if (nt.img) { var im = E.el("img", "", n); im.src = nt.img; im.alt = "Código QR"; }
      if (nt.t) E.el("span", "t", n).textContent = nt.t;
      return n;
    });

    // ── Colocación: zigzag en vertical, fila (o dos) en horizontal; se achica si no entra ──
    var fw = fig.clientWidth, fh = fig.clientHeight;
    var n = nodos.length, fila = !E.vertical && n <= 4, cols = fila ? n : E.vertical ? 1 : 2;
    var anchoNota = nodos.length === 1 ? fw * (notas[0].ficha ? 0.5 : 0.74) : fila ? (fw - U * 4 * (n - 1)) / n : E.vertical ? fw * 0.8 : (fw - U * 4) / 2;
    var escala = (E.vertical ? (n <= 2 ? 1.6 : n <= 4 ? 1.3 : 1.1) : (n <= 2 ? 1.3 : n <= 4 ? 1.1 : 1)), pos = [];
    for (var intento = 0; intento < 8; intento++) {
      nodos.forEach(function (nd) { nd.style.width = anchoNota + "px"; nd.style.fontSize = (U * 4 * escala) + "px"; });
      var altos = nodos.map(function (nd) { return nd.offsetHeight; });
      pos = [];
      if (fila) {
        var maxH = Math.max.apply(null, altos);
        nodos.forEach(function (nd, j) { pos.push([j * (anchoNota + U * 4), (j % 2 ? maxH * 0.25 : 0) + (fh - maxH * 1.25) / 2]); });
        if (maxH * 1.25 <= fh) break;
      } else if (cols === 1) {
        var total = altos.reduce(function (a, b) { return a + b; }, 0), hueco = n > 1 ? (fh - total) / (n - 1) : 0;
        if (hueco < U * 3 && n > 1) { escala *= 0.88; continue; }
        hueco = Math.min(hueco, U * 9);
        var y = Math.max(0, (fh - total - hueco * (n - 1)) / 2);
        nodos.forEach(function (nd, j) {
          var x = n === 1 ? (fw - anchoNota) / 2 : j % 2 ? fw - anchoNota - U : U;
          pos.push([x, y]); y += altos[j] + hueco;
        });
        break;
      } else {
        var filas = Math.ceil(n / 2), alto2 = 0;
        for (var r = 0; r < filas; r++) alto2 += Math.max(altos[r * 2], altos[r * 2 + 1] || 0);
        if (alto2 + U * 5 * (filas - 1) > fh) { escala *= 0.88; continue; }
        var yy = (fh - alto2 - U * 5 * (filas - 1)) / 2;
        for (var r2 = 0; r2 < filas; r2++) {
          for (var cc = 0; cc < 2 && r2 * 2 + cc < n; cc++) pos.push([cc * (anchoNota + U * 4), yy]);
          yy += Math.max(altos[r2 * 2], altos[r2 * 2 + 1] || 0) + U * 5;
        }
        break;
      }
    }
    nodos.forEach(function (nd, j) { nd.style.left = pos[j][0] + "px"; nd.style.top = pos[j][1] + "px"; });

    // ── Tiempos: repartidas en la escena (las del diálogo, cuando habla cada quien) ──
    var t0 = Math.max(t, c.ini + 0.6), t1 = c.fin - 0.9;
    var tiempos = notas.map(function (nt, j) {
      if (nt.ini !== undefined) return c.ini + Math.max(0.2, nt.ini - 0.15);
      if (lista && lista.classList.contains("opciones")) return t0 + j * 0.45;
      return t0 + (n > 1 ? j * Math.max(0.35, (t1 - t0) / n) : 0);
    });
    nodos.forEach(function (nd, j) {
      pegar(tl, nd, tiempos[j], (rng() - 0.5) * 5);
      if (notas[j].g && notas[j].g.hasAttribute("data-valor")) E.contador(notas[j].g, tiempos[j] + 0.2, Math.min(1.4, dur * 0.4));
      if (notas[j].grande === cuenta && cuenta) E.cuenta(notas[j].g, tiempos[j] + 0.2, c.cuenta);
    });
    // Flechas entre notas seguidas: se dibujan justo antes de que llegue la siguiente; un punto las recorre.
    for (var j = 1; j < n; j++) {
      var a = pos[j - 1], b = pos[j], ha = nodos[j - 1].offsetHeight, hb = nodos[j].offsetHeight;
      var x1, y1, x2, y2, d;
      if (fila) { x1 = a[0] + anchoNota; y1 = a[1] + ha / 2; x2 = b[0] - U * 0.8; y2 = b[1] + hb / 2; d = "M" + x1 + " " + y1 + " C " + (x1 + U * 3) + " " + y1 + ", " + (x2 - U * 3) + " " + y2 + ", " + x2 + " " + y2; }
      else { x1 = a[0] + anchoNota / 2; y1 = a[1] + ha + U * 0.6; x2 = b[0] + anchoNota / 2; y2 = b[1] - U * 1; d = "M" + x1 + " " + y1 + " C " + x1 + " " + (y1 + (y2 - y1) * 0.6) + ", " + x2 + " " + (y2 - (y2 - y1) * 0.6) + ", " + x2 + " " + y2; }
      if (y2 - y1 < U * 1.5 && !fila) continue; // sin espacio para una flecha legible
      var p = E.svg("path", { d: d, class: "trazo" }, svg);
      var tf = Math.max(tiempos[j - 1] + 0.4, tiempos[j] - 0.55);
      var L = trazar(tl, p, tf, 0.45);
      var fin = p.getPointAtLength(L), antes = p.getPointAtLength(Math.max(0, L - U * 1.5));
      var ang = Math.atan2(fin.y - antes.y, fin.x - antes.x), s = U * 1.6;
      var punta = E.svg("path", { class: "trazo", d: "M" + (fin.x - s * Math.cos(ang - 0.5)) + " " + (fin.y - s * Math.sin(ang - 0.5)) + " L" + fin.x + " " + fin.y + " L" + (fin.x - s * Math.cos(ang + 0.5)) + " " + (fin.y - s * Math.sin(ang + 0.5)) }, svg);
      tl.fromTo(punta, { opacity: 0 }, { opacity: 1, duration: 0.1 }, tf + 0.4);
      var punto = E.svg("circle", { r: U * 0.9, class: "punto", cx: x1, cy: y1 }, svg);
      var via = { u: 0 };
      (function (p, punto, via, L) {
        var mueve = function () { var q = p.getPointAtLength(L * via.u); punto.setAttribute("cx", q.x.toFixed(1)); punto.setAttribute("cy", q.y.toFixed(1)); };
        tl.fromTo(punto, { opacity: 0 }, { opacity: 1, duration: 0.1 }, tf + 0.45);
        tl.fromTo(via, { u: 0 }, { u: 1, duration: 0.7, ease: "power1.inOut", onUpdate: mueve, immediateRender: false }, tf + 0.45);
        tl.to(punto, { opacity: 0, duration: 0.2 }, tf + 1.15);
      })(p, punto, via, L);
    }
    // Pregunta: la correcta queda; las demás se apagan.
    if (lista && lista.classList.contains("opciones") && c.correcta !== null) {
      var revela = c.ini + (c.cuenta || 4) + 0.6;
      nodos.forEach(function (nd, j) {
        if (notas[j].correcta) tl.to(nd, { scale: 1.06, boxShadow: "0 0 0 " + (U * 0.6) + "px #9a4f08", duration: 0.3, ease: "back.out(2)" }, revela);
        else if (!notas[j].ficha) tl.to(nd, { opacity: 0.35, duration: 0.25 }, revela);
      });
    }
  }, ["400 80px 'BL Serif'", "italic 400 80px 'BL Serif'", "700 30px 'BL Mono'", "400 30px 'BL Inter'", "700 30px 'BL Inter'"]);
})(window.ESTILO);
