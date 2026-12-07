/* Estudio local — runtime de Backlot Local.
 *
 * Un solo reloj: la línea de tiempo GSAP pausada en window.__timelines["main"].
 * - Un tween proxy escribe el tiempo en una propiedad con setter; el setter
 *   redibuja p5 y avisa a la capa three.js (window.__estudio3d). Como no es un
 *   callback, también corre cuando HyperFrames busca con suppressEvents.
 * - p5 nunca hace loop ni lee su reloj; random()/noise() se siembran en cada
 *   cuadro. three.js dibuja con el mismo t. Cada cuadro es función pura de t.
 * - Los textos se animan con atributos data-a (tipo), data-t (desfase desde el
 *   inicio de la escena) y data-d (duración). El HTML lo escribe Python.
 */
(function () {
  "use strict";

  var VIS = {};
  var ERRORES = [];
  window.__estudioErrores = ERRORES;

  var u = {
    cl: function (x, a, b) {
      if (a === undefined) a = 0;
      if (b === undefined) b = 1;
      return Math.max(a, Math.min(b, x));
    },
    tramo: function (t, a, b) { return u.cl((t - a) / (b - a)); },
    sal: function (k) { return 1 - Math.pow(1 - u.cl(k), 3); },
    entra: function (k) {
      k = u.cl(k);
      return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    },
    mezcla: function (a, b, k) { return a + (b - a) * k; },
    rng: function (semilla) {
      var s = semilla >>> 0;
      return function () {
        s = (s + 0x6d2b79f5) >>> 0;
        var r = Math.imul(s ^ (s >>> 15), 1 | s);
        r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
      };
    },
    // Color de la paleta con alfa 0..255.
    col: function (p, hex, a) {
      var c = p.color(hex);
      if (a !== undefined) c.setAlpha(a);
      return c;
    },
    trazo: function (p, pts, k) {
      k = u.cl(k);
      if (k <= 0 || pts.length < 2) return;
      var largos = [], total = 0, i;
      for (i = 1; i < pts.length; i++) {
        var d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        largos.push(d);
        total += d;
      }
      var resto = total * k;
      p.beginShape();
      p.vertex(pts[0][0], pts[0][1]);
      for (i = 1; i < pts.length && resto > 0; i++) {
        var f = Math.min(1, resto / largos[i - 1]);
        p.vertex(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f);
        resto -= largos[i - 1];
      }
      p.endShape();
    },
  };

  function visual(nombre, fn) { VIS[nombre] = fn; }

  function error(msg) {
    if (ERRORES.indexOf(msg) === -1) {
      ERRORES.push(msg);
      console.error("[estudio] " + msg);
    }
  }

  function escenaEn(escenas, t) {
    var actual = escenas[0];
    for (var i = 0; i < escenas.length; i++) if (escenas[i].inicio <= t + 1e-6) actual = escenas[i];
    return actual;
  }

  function construir(plan) {
    var escenas = plan.escenas;
    var D = plan.duracion;
    var estado = { t: 0, p: null };

    function dibujarVisual(p, e, t, alfa) {
      var fn = VIS[e.p5];
      if (!fn) {
        error("falta el visual p5 «" + e.p5 + "» (escena " + e.id + ")");
        return;
      }
      var local = Math.max(0, Math.min(e.dur, t - e.inicio));
      p.push();
      p.drawingContext.globalAlpha = alfa;
      p.randomSeed(e.semilla);
      p.noiseSeed(e.semilla);
      try {
        fn(p, local, {
          w: plan.ancho, h: plan.alto, dur: e.dur, k: e.dur > 0 ? local / e.dur : 1,
          tg: t, paleta: plan.paleta, formato: plan.formato, bpm: plan.bpm || 100,
          datos: e.datos || {}, escena: e, u: u,
        });
      } catch (err) {
        error("el visual «" + e.p5 + "» falló en t=" + local.toFixed(2) + " s: " + (err && err.message));
      }
      p.pop();
    }

    function dibujar() {
      var p = estado.p;
      if (!p) return;
      var t = estado.t;
      p.clear();
      var i = escenas.indexOf(escenaEn(escenas, t));
      var e = escenas[i];
      if (!e || !e.p5) return;
      var antes = escenas[i - 1], despues = escenas[i + 1];
      var local = t - e.inicio;
      // Si la escena vecina usa el mismo visual, no hay fundido: sigue continuo.
      var entra = antes && antes.p5 === e.p5 ? 1 : u.cl(local / 0.4);
      var sale = !despues || despues.p5 === e.p5 ? 1 : u.cl((e.dur - local) / 0.35);
      dibujarVisual(p, e, t, Math.min(entra, sale));
    }

    var avisar;
    window.__hf = window.__hf || {};
    window.__hf.buildReady = window.__hf.buildReady || {};
    window.__hf.buildReady["estudio-p5"] = new Promise(function (r) { avisar = r; });
    if (plan.usa3d) {
      window.__hf.buildReady["estudio-3d"] = new Promise(function (r) { window.__estudio3dListo = r; });
    }

    new p5(function (p) {
      p.setup = function () {
        p.pixelDensity(1);
        p.createCanvas(plan.ancho, plan.alto).parent("lienzo");
        p.noLoop();
        estado.p = p;
        var fuentes = document.fonts
          ? Promise.all([
              document.fonts.load('400 40px "JMD Inter"'),
              document.fonts.load('700 40px "JMD Inter"'),
              document.fonts.load('400 40px "JMD Archivo"'),
            ])
          : Promise.resolve();
        fuentes.catch(function () {}).then(function () {
          dibujar();
          avisar(true);
        });
      };
      p.draw = dibujar;
    });

    var tl = gsap.timeline({ paused: true });
    var reloj = { _t: 0 };
    Object.defineProperty(reloj, "t", {
      get: function () { return this._t; },
      set: function (v) {
        this._t = v;
        estado.t = v;
        dibujar();
        if (typeof window.__estudio3d === "function") window.__estudio3d(v);
      },
    });
    tl.fromTo(reloj, { t: 0 }, { t: D, duration: D, ease: "none" }, 0);
    tl.fromTo("#barra-relleno", { scaleX: 0 }, { scaleX: 1, duration: D, ease: "none" }, 0);
    tl.fromTo("#marca", { opacity: 0, y: -12 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, 0.05);

    // Un proxy con setter: escribe texto en el elemento en cada búsqueda.
    function proxy(el, desde, hasta, escribir) {
      var o = { _v: desde };
      Object.defineProperty(o, "v", {
        get: function () { return this._v; },
        set: function (v) { this._v = v; escribir(el, v); },
      });
      return o;
    }
    var fmt = new Intl.NumberFormat("es-PE");

    function animar(el, e, ultima) {
      var a = el.getAttribute("data-a");
      var t = e.inicio + parseFloat(el.getAttribute("data-t") || "0");
      var d = parseFloat(el.getAttribute("data-d") || "0.5");
      var E = "power3.out";
      if (a === "sube") tl.fromTo(el, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: d, ease: E }, t);
      else if (a === "aparece") tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: d, ease: "power1.out" }, t);
      else if (a === "escala") tl.fromTo(el, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: d, ease: "back.out(1.8)" }, t);
      else if (a === "izq") tl.fromTo(el, { opacity: 0, x: -80 }, { opacity: 1, x: 0, duration: d, ease: E }, t);
      else if (a === "der") tl.fromTo(el, { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: d, ease: E }, t);
      else if (a === "revela") tl.fromTo(el, { opacity: 0, scale: 1.25, filter: "blur(18px)" }, { opacity: 1, scale: 1, filter: "blur(0px)", duration: d, ease: E }, t);
      else if (a === "palabras") {
        tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.01 }, t);
        tl.fromTo(el.querySelectorAll(".pal"), { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.35, ease: E, stagger: parseFloat(el.getAttribute("data-s") || "0.07") }, t);
      } else if (a === "maquina") {
        var lleno = el.getAttribute("data-texto") || "";
        tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.01 }, t);
        tl.fromTo(proxy(el, 0, lleno.length, function (n, v) { n.textContent = lleno.slice(0, Math.round(v)); }),
          { v: 0 }, { v: lleno.length, duration: d, ease: "none" }, t);
      } else if (a === "karaoke") {
        tl.fromTo(el, { opacity: 0.35 }, { opacity: 1, duration: 0.2 }, t - 0.2);
        tl.fromTo(el, { "--k": "0%" }, { "--k": "100%", duration: d, ease: "none" }, t);
      } else if (a === "cuenta") {
        var desde = parseFloat(el.getAttribute("data-desde") || "10");
        tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.2 }, t);
        tl.fromTo(proxy(el, desde, 0, function (n, v) { n.textContent = String(Math.max(0, Math.ceil(v - 1e-6))); }),
          { v: desde }, { v: 0, duration: d, ease: "none" }, t);
      } else if (a === "contador") {
        var hasta = parseFloat(el.getAttribute("data-hasta") || "0");
        var dec = parseInt(el.getAttribute("data-dec") || "0", 10);
        var pre = el.getAttribute("data-pre") || "", suf = el.getAttribute("data-suf") || "";
        tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.2 }, t);
        tl.fromTo(proxy(el, 0, hasta, function (n, v) {
          n.textContent = pre + (dec ? v.toFixed(dec).replace(".", ",") : fmt.format(Math.round(v))) + suf;
        }), { v: 0 }, { v: hasta, duration: d, ease: "power2.out" }, t);
      } else if (a === "resalta") {
        var cs = getComputedStyle(el);
        tl.fromTo(el, { backgroundColor: cs.backgroundColor, color: cs.color },
          { backgroundColor: el.getAttribute("data-color") || "#1f9d6b", color: "#ffffff", duration: d, ease: "power2.out", immediateRender: false }, t);
      } else if (a === "apaga") {
        tl.fromTo(el, { opacity: 1 }, { opacity: 0.35, duration: d, ease: "power1.out", immediateRender: false }, t);
      } else if (a === "pulso") {
        tl.fromTo(el, { scale: 1 }, { scale: 1.08, duration: d, ease: "sine.inOut", yoyo: true, repeat: 3 }, t);
      } else if (a) {
        error("animación desconocida «" + a + "»");
        return;
      }
      if (!ultima && el.getAttribute("data-sale") !== "no") {
        var fin = e.inicio + e.dur - 0.32;
        if (fin > t + d * 0.5) tl.fromTo(el, { opacity: 1 }, { opacity: 0, duration: 0.26, ease: "power2.in", immediateRender: false }, fin);
      }
    }

    escenas.forEach(function (e, i) {
      var raiz = document.getElementById("esc-" + e.id);
      if (!raiz) return error("falta la escena " + e.id);
      raiz.querySelectorAll("[data-a]").forEach(function (el) { animar(el, e, i === escenas.length - 1); });
    });

    return tl;
  }

  window.ESTUDIO = { visual: visual, construir: construir, util: u };
})();
