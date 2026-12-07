/* Tutorial JMD runtime — p5 (instance mode) driven by ONE paused GSAP timeline.
 *
 * Contract (see skills/pipelines/tutorial-p5-gsap/p5-hyperframes.md):
 * - HyperFrames seeks the GSAP timeline registered on window.__timelines["main"].
 * - A proxy tween on that timeline writes the current time into an accessor
 *   property; its setter redraws the p5 canvas. Tween rendering is not a
 *   callback, so it still runs when HyperFrames seeks with suppressEvents.
 * - p5 never loops (noLoop) and never reads its own clock (millis, frameCount,
 *   deltaTime). Every frame is a pure function of the time, so frames can be
 *   rendered in any order and by any worker.
 * - p5's random()/noise() are re-seeded before every draw with the scene seed.
 */
(function () {
  "use strict";

  var BOCETOS = {};
  var ERRORES = [];
  window.__tutorialErrores = ERRORES;

  // ── Pure helpers handed to every sketch ───────────────────────────────
  var u = {
    cl: function (x, a, b) {
      if (a === undefined) a = 0;
      if (b === undefined) b = 1;
      return Math.max(a, Math.min(b, x));
    },
    // 0..1 progress of t inside [a, b]
    tramo: function (t, a, b) {
      return u.cl((t - a) / (b - a));
    },
    sal: function (k) {
      return 1 - Math.pow(1 - u.cl(k), 3);
    },
    entra: function (k) {
      k = u.cl(k);
      return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    },
    rebote: function (k) {
      k = u.cl(k);
      if (k <= 0) return 0;
      var c = 1.7;
      return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);
    },
    mezcla: function (a, b, k) {
      return a + (b - a) * k;
    },
    // Seeded PRNG (mulberry32). Same seed -> same sequence, on every frame.
    rng: function (semilla) {
      var s = semilla >>> 0;
      return function () {
        s = (s + 0x6d2b79f5) >>> 0;
        var r = Math.imul(s ^ (s >>> 15), 1 | s);
        r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
      };
    },
    // Draw the first k (0..1) of a polyline.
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
        p.vertex(
          pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f,
          pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f
        );
        resto -= largos[i - 1];
      }
      p.endShape();
    },
    // Text inside the canvas with the template fonts.
    texto: function (p, cadena, x, y, op) {
      op = op || {};
      p.push();
      p.noStroke();
      p.fill(op.color || "#1f1a16");
      p.textFont(op.titular ? "JMD Archivo" : "JMD Inter");
      p.textStyle(op.negrita ? p.BOLD : p.NORMAL);
      p.textSize(op.tam || 32);
      p.textAlign(op.alinear === "izq" ? p.LEFT : op.alinear === "der" ? p.RIGHT : p.CENTER, p.CENTER);
      p.text(cadena, x, y);
      p.pop();
    },
  };

  function boceto(nombre, fn) {
    if (typeof fn !== "function") throw new Error("boceto «" + nombre + "» no es una función");
    BOCETOS[nombre] = fn;
  }

  function registrarError(msg) {
    if (ERRORES.indexOf(msg) === -1) {
      ERRORES.push(msg);
      // Surfaces in `hyperframes check` / inspect runtime audits.
      console.error("[tutorial] " + msg);
    }
  }

  function construir(plan) {
    var estado = { t: 0, p: null };
    var escenas = plan.escenas;
    var D = plan.duracion;

    function escenaEn(t) {
      var actual = escenas[0];
      for (var i = 0; i < escenas.length; i++) {
        if (escenas[i].inicio <= t + 1e-6) actual = escenas[i];
      }
      return actual;
    }

    function dibujar() {
      var p = estado.p;
      if (!p) return;
      var t = estado.t;
      p.clear();
      var e = escenaEn(t);
      if (!e || !e.boceto) return;
      var fn = BOCETOS[e.boceto];
      if (!fn) {
        registrarError("falta el boceto «" + e.boceto + "» (escena " + e.id + ")");
        return;
      }
      var local = Math.max(0, Math.min(e.dur, t - e.inicio));
      var alfa = u.cl(Math.min(local / 0.35, (e.dur - local) / 0.3 + (e.ultima ? 1 : 0)));
      var z = e.zona;
      p.push();
      p.drawingContext.globalAlpha = alfa;
      if (e.recortar) {
        var ctx = p.drawingContext;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(z.x, z.y, z.w, z.h, 36);
        else ctx.rect(z.x, z.y, z.w, z.h);
        ctx.clip();
      }
      p.translate(z.x, z.y);
      p.randomSeed(e.semilla);
      p.noiseSeed(e.semilla);
      try {
        fn(p, local, {
          w: z.w,
          h: z.h,
          dur: e.dur,
          k: e.dur > 0 ? local / e.dur : 1,
          paleta: plan.paleta,
          formato: plan.formato,
          escena: e,
          u: u,
        });
      } catch (err) {
        registrarError("el boceto «" + e.boceto + "» falló en t=" + local.toFixed(2) + " s: " + (err && err.message));
      }
      p.pop();
    }

    // Hold the render until p5 has a canvas and the fonts are loaded.
    var avisarListo;
    var listo = new Promise(function (resolve) {
      avisarListo = resolve;
    });
    window.__hf = window.__hf || {};
    window.__hf.buildReady = window.__hf.buildReady || {};
    window.__hf.buildReady["tutorial-p5"] = listo;

    new p5(function (p) {
      p.setup = function () {
        p.pixelDensity(1);
        var lienzo = p.createCanvas(plan.ancho, plan.alto);
        lienzo.parent("lienzo");
        p.noLoop();
        estado.p = p;
        var fuentes = document.fonts
          ? Promise.all([
              document.fonts.load('400 40px "JMD Inter"'),
              document.fonts.load('700 40px "JMD Inter"'),
              document.fonts.load('400 40px "JMD Archivo"'),
            ])
          : Promise.resolve();
        fuentes
          .catch(function () {})
          .then(function () {
            dibujar();
            avisarListo(true);
          });
      };
      p.draw = dibujar;
    });

    // ── The only clock: one paused GSAP timeline ────────────────────────
    var tl = gsap.timeline({ paused: true });
    var reloj = { _t: 0 };
    Object.defineProperty(reloj, "t", {
      get: function () {
        return this._t;
      },
      set: function (v) {
        this._t = v;
        estado.t = v;
        dibujar();
      },
    });
    tl.fromTo(reloj, { t: 0 }, { t: D, duration: D, ease: "none" }, 0);

    var E = "power3.out";
    var SALE = "power2.in";
    function entra(sel, t, extra) {
      var de = { opacity: 0, y: 40 };
      var a = { opacity: 1, y: 0, duration: 0.5, ease: E };
      if (extra) for (var k in extra) a[k] = extra[k];
      tl.fromTo(sel, de, a, t);
    }
    function sale(sel, t) {
      tl.fromTo(sel, { opacity: 1 }, { opacity: 0, duration: 0.25, ease: SALE, immediateRender: false }, t);
    }

    tl.fromTo("#cabecera", { opacity: 0, y: -16 }, { opacity: 1, y: 0, duration: 0.4, ease: E }, 0.05);

    var pasos = escenas.filter(function (e) { return e.tipo === "paso"; });
    var cierre = escenas.filter(function (e) { return e.tipo === "cierre"; })[0];

    if (pasos.length) {
      var t0 = pasos[0].inicio;
      var t1 = cierre ? cierre.inicio : D;
      tl.fromTo(["#panel", "#progreso"], { opacity: 0 }, { opacity: 1, duration: 0.4, ease: E }, t0);
      if (cierre) sale(["#panel", "#progreso"], t1 - 0.3);
    }

    escenas.forEach(function (e) {
      var fin = e.inicio + e.dur;
      if (e.tipo === "portada") {
        entra("#portada-kicker", e.inicio + 0.1);
        entra("#portada-titulo", e.inicio + 0.25, { duration: 0.6 });
        tl.fromTo(
          "#portada-chips .tut-chip",
          { opacity: 0, y: 50, scale: 0.85 },
          { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "back.out(1.8)", stagger: 0.12 },
          e.inicio + 0.7
        );
        if (!e.ultima) sale(["#portada-kicker", "#portada-titulo", "#portada-chips"], fin - 0.3);
      } else if (e.tipo === "paso") {
        var n = e.indice;
        tl.fromTo(
          "#paso-" + n + "-num",
          { opacity: 0, scale: 0.4 },
          { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(2)" },
          e.inicio + 0.05
        );
        entra("#paso-" + n + "-titulo", e.inicio + 0.15);
        entra("#paso-" + n + "-texto", e.inicio + 0.35);
        if (!e.ultima) sale(["#paso-" + n + "-num", "#paso-" + n + "-titulo", "#paso-" + n + "-texto"], fin - 0.3);
        (e.subtitulos || []).forEach(function (s, j) {
          var sel = "#paso-" + n + "-sub-" + j;
          tl.fromTo(sel, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.25, ease: E }, s.inicio);
          tl.fromTo(sel, { opacity: 1 }, { opacity: 0, duration: 0.2, ease: SALE, immediateRender: false }, Math.max(s.inicio + 0.3, s.fin - 0.2));
        });
        tl.fromTo("#seg-" + n + "-relleno", { scaleX: 0 }, { scaleX: 1, duration: e.dur, ease: "none" }, e.inicio);
        tl.fromTo("#seg-" + n + "-etiqueta", { color: "#8a7a6c" }, { color: "#1f1a16", duration: 0.3, ease: E }, e.inicio);
      } else if (e.tipo === "cierre") {
        entra("#cierre-titulo", e.inicio + 0.15, { duration: 0.6 });
        entra("#cierre-texto", e.inicio + 0.45);
        tl.fromTo(
          "#cierre-url",
          { opacity: 0, scale: 0.9 },
          { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(1.8)", transformOrigin: "0% 50%" },
          e.inicio + 0.75
        );
      }
    });

    return tl;
  }

  window.TUTORIAL = { boceto: boceto, construir: construir, util: u };
})();
