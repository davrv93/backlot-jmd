/* Núcleo de los estilos de animación de Backlot Local.
 * Lee window.__ESTILO (lo escribe backlot/local/estilos.py), crea la línea de tiempo «main» de HyperFrames en pausa
 * y, cuando las fuentes están cargadas, le pide al estilo que agregue sus tweens escena por escena:
 *   ESTILO.usar(function (tl, c, sec) { ... }, ["400 80px 'BL Anton'"]);
 * Todo es función del tiempo (tweens y onUpdate de proxies), así que cualquier cuadro se puede buscar en desorden. */
(function () {
  var D = window.__ESTILO;
  window.__timelines = window.__timelines || {};
  window.__hf = window.__hf || {};
  window.__hf.buildReady = window.__hf.buildReady || {};
  var tl = gsap.timeline({ paused: true });
  window.__timelines["main"] = tl;
  tl.set({}, {}, D.D); // la duración exacta del video
  var listo;
  window.__hf.buildReady["estilo"] = new Promise(function (r) { listo = r; });
  var root = document.getElementById("root");
  var U = Math.min(D.W, D.H) / 100; // 1 u = 1 % del lado corto
  root.style.setProperty("--u", U + "px");
  root.style.width = D.W + "px";
  root.style.height = D.H + "px";

  function azar(semilla) { // mulberry32: el mismo número da siempre lo mismo
    var a = (semilla >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var E = {
    d: D, tl: tl, U: U, W: D.W, H: D.H, B: D.B, vertical: D.H > D.W * 1.2, horizontal: D.W > D.H * 1.2,
    azar: azar,
    $: function (s, base) { return (base || document).querySelector(s); },
    $$: function (s, base) { return Array.prototype.slice.call((base || document).querySelectorAll(s)); },
    el: function (tag, clase, padre, html) {
      var n = document.createElement(tag);
      if (clase) n.className = clase;
      if (html != null) n.innerHTML = html;
      if (padre) padre.appendChild(n);
      return n;
    },
    svg: function (tag, attrs, padre) {
      var n = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (var k in attrs || {}) n.setAttribute(k, attrs[k]);
      if (padre) padre.appendChild(n);
      return n;
    },
    /* Pulsos de la música entre t0 y t1 (la música sintetizada arranca en 0, en pulso). */
    pulsos: function (t0, t1) {
      var out = [], k = Math.ceil(t0 / D.B - 1e-6);
      for (; k * D.B < t1 - 1e-6; k++) out.push(+(k * D.B).toFixed(4));
      return out;
    },
    siguiente: function (t) { return +(Math.ceil(t / D.B - 1e-6) * D.B).toFixed(4); },
    /* Tiempos repartidos: n apariciones desde t0, una por pulso si caben; si no, más juntas. */
    repartir: function (n, t0, t1, paso) {
      if (n <= 0) return [];
      paso = paso || D.B;
      var p = n > 1 ? Math.min(paso, Math.max(0.12, (t1 - t0) / n)) : paso;
      var out = [];
      for (var i = 0; i < n; i++) out.push(+(t0 + i * p).toFixed(4));
      return out;
    },
    /* Achica la letra de un elemento hasta que entre en (ancho × alto). Devuelve el tamaño elegido. */
    ajustar: function (el, ancho, alto, max, min) {
      var lo = min || 12, hi = max || 400, mejor = lo;
      el.style.fontSize = hi + "px";
      if (el.scrollWidth <= ancho + 1 && (!alto || el.scrollHeight <= alto + 1)) return hi;
      for (var i = 0; i < 14; i++) {
        var m = (lo + hi) / 2;
        el.style.fontSize = m + "px";
        if (el.scrollWidth <= ancho + 1 && (!alto || el.scrollHeight <= alto + 1)) { mejor = m; lo = m; } else hi = m;
      }
      el.style.fontSize = Math.floor(mejor) + "px";
      return Math.floor(mejor);
    },
    /* Agrupa las palabras (.w) de un título en renglones de hasta «max» letras: cada renglón entra en un pulso. */
    renglones: function (cont, max) {
      var ws = E.$$(".w", cont), grupos = [], g = [], largo = 0;
      ws.forEach(function (w) {
        var n = w.textContent.length;
        if (g.length && largo + n > max) { grupos.push(g); g = []; largo = 0; }
        g.push(w); largo += n + 1;
      });
      if (g.length) grupos.push(g);
      cont.innerHTML = "";
      return grupos.map(function (ws2) {
        var ln = E.el("div", "ln", cont);
        ws2.forEach(function (w, i) { if (i) ln.appendChild(document.createTextNode(" ")); ln.appendChild(w); });
        return ln;
      });
    },
    /* Un número que sube hasta su valor (cifra) y una cuenta regresiva, ambos buscables. */
    contador: function (el, t0, dur) {
      var v = parseFloat(el.getAttribute("data-valor"));
      if (isNaN(v)) return;
      var dec = parseInt(el.getAttribute("data-dec") || "0", 10), pre = el.getAttribute("data-pre") || "", suf = el.getAttribute("data-suf") || "";
      var o = { v: 0 };
      var pinta = function () { el.textContent = pre + o.v.toLocaleString("es-PE", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf; };
      pinta();
      tl.fromTo(o, { v: 0 }, { v: v, duration: dur, ease: "power2.out", onUpdate: pinta, immediateRender: false }, t0);
    },
    cuenta: function (el, t0, segundos) {
      var o = { s: segundos };
      var pinta = function () { el.textContent = String(Math.max(0, Math.ceil(o.s - 1e-6))); };
      pinta();
      tl.fromTo(o, { s: segundos }, { s: 0, duration: segundos, ease: "none", onUpdate: pinta, immediateRender: false }, t0);
    },
    /* Triángulo equilátero centrado en (cx, cy), radio r, girado rot grados (vértice arriba con rot = 0). */
    tri: function (cx, cy, r, rot) {
      var p = [];
      for (var i = 0; i < 3; i++) {
        var a = (rot - 90 + i * 120) * Math.PI / 180;
        p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
      return p;
    },
    puntos: function (p, sep) { return p.map(function (q) { return q[0].toFixed(1) + (sep || ",") + q[1].toFixed(1); }).join(" "); },
    usar: function (fn, fuentes) {
      var cargas = document.fonts ? (fuentes || []).map(function (f) { return document.fonts.load(f); }) : [];
      Promise.all(cargas).catch(function () {}).then(function () { return document.fonts ? document.fonts.ready : null; })
        .catch(function () {}).then(function () {
          D.tarjetas.forEach(function (c) {
            var sec = document.getElementById("b-" + c.id);
            if (!sec) return;
            try { fn(tl, c, sec); } catch (err) { if (window.console) console.error("estilo", c.id, err); }
          });
          listo(true);
        });
    },
  };
  window.ESTILO = E;
})();
