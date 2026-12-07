/* Visuales p5 de Backlot Local. Cada uno es función pura de (t, c):
 *   t  segundos dentro de la escena      c.tg  segundos desde el inicio del video
 *   c.w, c.h tamaño del cuadro           c.k   avance 0..1 de la escena
 *   c.paleta {fondo, fondo2, tinta, suave, acento, acento2, claro}
 *   c.datos  datos de la escena (pose, valores, n, i, lineas, emocion…)
 *   c.u      ayudas (rng sembrado, tramo, sal, trazo, col)
 * Nada de Math.random, Date ni millis(): p.random() ya viene sembrado.
 */
(function () {
  "use strict";
  var V = ESTUDIO.visual;
  var TAU = Math.PI * 2;

  function lado(c) { return Math.min(c.w, c.h); }

  V("particulas", function (p, t, c) {
    var r = c.u.rng(11), n = 80, P = c.paleta;
    p.noStroke();
    for (var i = 0; i < n; i++) {
      var x0 = r() * c.w, y0 = r() * c.h, v = 18 + r() * 70, s = 4 + r() * 12, ph = r() * TAU;
      var y = (((y0 - v * c.tg) % c.h) + c.h) % c.h;
      var x = x0 + Math.sin(c.tg * 0.7 + ph) * 34;
      p.fill(c.u.col(p, i % 3 ? P.acento : P.acento2, 70 + r() * 110));
      p.circle(x, y, s);
    }
  });

  V("bokeh", function (p, t, c) {
    var r = c.u.rng(23), P = c.paleta, L = lado(c);
    p.noStroke();
    for (var i = 0; i < 18; i++) {
      var x = r() * c.w + Math.sin(c.tg * 0.25 + i) * 60, y = r() * c.h + Math.cos(c.tg * 0.2 + i * 1.7) * 50;
      var s = L * (0.08 + r() * 0.22);
      p.fill(c.u.col(p, [P.acento, P.acento2, P.claro][i % 3], 26 + r() * 30));
      p.circle(x, y, s);
    }
  });

  V("confeti", function (p, t, c) {
    var r = c.u.rng(5), P = c.paleta, cols = [P.acento, P.acento2, P.claro, P.suave];
    p.noStroke();
    for (var i = 0; i < 140; i++) {
      var x0 = r() * c.w, v = 160 + r() * 260, ph = r() * TAU, s = 10 + r() * 16, d0 = r() * c.h * 1.5;
      var y = ((d0 + v * c.tg) % (c.h + 60)) - 30;
      var x = x0 + Math.sin(c.tg * 2 + ph) * 40;
      p.push();
      p.translate(x, y);
      p.rotate(c.tg * (2 + r() * 4) + ph);
      p.fill(cols[i % cols.length]);
      p.rect(-s / 2, -s / 4, s, s / 2, 2);
      p.pop();
    }
  });

  V("ondas", function (p, t, c) {
    var P = c.paleta, cols = [P.acento, P.acento2, P.suave, P.acento];
    p.noStroke();
    for (var b = 0; b < 4; b++) {
      p.fill(c.u.col(p, cols[b], 60 + b * 30));
      p.beginShape();
      p.vertex(0, c.h);
      for (var x = 0; x <= c.w; x += 20) {
        var y = c.h * (0.7 + b * 0.07) + Math.sin(x * 0.006 + c.tg * (0.9 + b * 0.3) + b) * (26 + b * 8)
          + Math.sin(x * 0.013 - c.tg * 0.6) * 12;
        p.vertex(x, y);
      }
      p.vertex(c.w, c.h);
      p.endShape(p.CLOSE);
    }
  });

  // Ecualizador al compás: c.bpm define el golpe.
  V("barras", function (p, t, c) {
    var P = c.paleta, n = c.formato === "vertical" ? 16 : 28, r = c.u.rng(3);
    var fase = (c.tg * c.bpm / 60) % 1, golpe = Math.exp(-fase * 5);
    var ancho = c.w / n, base = c.h * 0.97;
    p.noStroke();
    for (var i = 0; i < n; i++) {
      var semilla = r();
      var alto = c.h * (0.05 + 0.16 * (0.5 + 0.5 * Math.sin(c.tg * (1.3 + semilla * 2) + i)) + 0.18 * golpe * (0.4 + semilla));
      p.fill(c.u.col(p, i % 2 ? P.acento : P.acento2, 150));
      p.rect(i * ancho + ancho * 0.18, base - alto, ancho * 0.64, alto, 8);
    }
  });

  function nota(p, x, y, s, doble) {
    p.ellipse(x, y, s * 1.3, s);
    p.rect(x + s * 0.55, y - s * 2.6, s * 0.18, s * 2.6);
    if (doble) {
      p.ellipse(x + s * 1.6, y - s * 0.4, s * 1.3, s);
      p.rect(x + s * 2.15, y - s * 3, s * 0.18, s * 2.6);
      p.rect(x + s * 0.55, y - s * 2.6, s * 1.78, s * 0.4);
    }
  }
  V("notas", function (p, t, c) {
    var r = c.u.rng(17), P = c.paleta;
    p.noStroke();
    for (var i = 0; i < 26; i++) {
      var x = r() * c.w, v = 30 + r() * 60, s = 14 + r() * 22, y0 = r() * c.h;
      var y = (((y0 - v * c.tg) % (c.h + 120)) + c.h + 120) % (c.h + 120);
      p.fill(c.u.col(p, i % 2 ? P.acento : P.acento2, 120 + r() * 100));
      p.push();
      p.translate(x + Math.sin(c.tg + i) * 20, y);
      p.rotate(Math.sin(c.tg * 0.8 + i) * 0.25);
      nota(p, 0, 0, s, i % 3 === 0);
      p.pop();
    }
  });

  // Muñeco que actúa sin hablar (mímica). c.datos.pose elige el gesto.
  var POSES = {
    saludar: function (f) { return { bi: [-0.5, -0.3], bd: [-2.4 + Math.sin(f * 7) * 0.35, -0.4], pi: [-0.15, 0], pd: [-0.15, 0] }; },
    correr: function (f) { var s = Math.sin(f * 8); return { bi: [0.9 * s, -0.6], bd: [-0.9 * s, -0.6], pi: [0.7 * s, 0.6 * Math.max(0, -s)], pd: [-0.7 * s, 0.6 * Math.max(0, s)] }; },
    nadar: function (f) { return { bi: [-1.6 + Math.sin(f * 5) * 1.4, 0], bd: [-1.6 + Math.sin(f * 5 + Math.PI) * 1.4, 0], pi: [0.3 * Math.sin(f * 9), 0], pd: [-0.3 * Math.sin(f * 9), 0] }; },
    cocinar: function (f) { return { bi: [-1.1, -1.2], bd: [-1.2 + Math.sin(f * 6) * 0.5, -1.4 + Math.cos(f * 6) * 0.4], pi: [-0.15, 0], pd: [-0.15, 0] }; },
    bailar: function (f) { var s = Math.sin(f * 6); return { bi: [-2.2 + s * 0.6, -0.8], bd: [-0.6 - s * 0.6, 0.8], pi: [0.35 * s, 0.3], pd: [-0.2, 0.3 * Math.max(0, s)] }; },
    pensar: function (f) { return { bi: [0.2, -0.2], bd: [-1.3, -2.3 + Math.sin(f * 2) * 0.1], pi: [-0.15, 0], pd: [-0.15, 0] }; },
    manejar: function (f) { var s = Math.sin(f * 2.4) * 0.35; return { bi: [-1.2 + s, -0.9], bd: [-1.2 - s, -0.9], pi: [-1.2, 1.3], pd: [-1.2, 1.3] }; },
    pescar: function (f) { return { bi: [-1.0, -0.7], bd: [-1.3 + Math.sin(f * 3) * 0.3, -0.5], pi: [-0.15, 0], pd: [-0.15, 0], cana: true }; },
    dormir: function (f) { return { bi: [-2.6, -1.6], bd: [-2.4, -1.8], pi: [-0.15, 0], pd: [-0.15, 0], cabeza: 0.35 }; },
    comer: function (f) { var s = Math.max(0, Math.sin(f * 4)); return { bi: [0.2, -0.3], bd: [-1.0 - s * 0.8, -2.2 * s - 0.4], pi: [-0.15, 0], pd: [-0.15, 0] }; },
    volar: function (f) { var s = Math.sin(f * 6) * 0.6; return { bi: [-1.6 + s, 0], bd: [-1.6 - s, 0], pi: [-0.25, 0.2], pd: [-0.25, 0.2] }; },
    levantar: function (f) { var s = 0.5 + 0.5 * Math.sin(f * 2.5); return { bi: [-2.9 * s - 0.2, 0], bd: [-2.9 * s - 0.2, 0], pi: [-0.3, 0], pd: [-0.3, 0] }; },
    actuar: function (f) { var s = Math.sin(f * 3); return { bi: [-1.4 + s * 0.8, -0.6], bd: [-1.0 - s * 0.8, -0.9], pi: [-0.18 * s, 0], pd: [-0.18, 0] }; },
  };
  V("muneco", function (p, t, c) {
    var P = c.paleta, L = lado(c), esc = L * 0.0036;
    // El texto va arriba (vertical) o a la izquierda (horizontal): el muñeco, abajo o a la derecha.
    var cx = c.formato === "vertical" ? c.w / 2 : c.w * 0.7, cy = c.formato === "vertical" ? c.h * 0.7 : c.h * 0.64;
    var pose = (POSES[c.datos.pose] || POSES.actuar)(c.tg);
    // reflector
    p.noStroke();
    for (var k = 6; k > 0; k--) {
      p.fill(c.u.col(p, P.claro, 10));
      p.ellipse(cx, cy + 40 * esc, L * 0.16 * k, L * 0.05 * k);
    }
    p.push();
    p.translate(cx, cy + Math.sin(c.tg * 3) * 3 * esc);
    p.scale(esc);
    p.stroke(P.tinta);
    p.strokeWeight(9);
    p.strokeCap(p.ROUND);
    p.noFill();
    var cuello = [0, -60], cadera = [0, 20];
    p.line(cuello[0], cuello[1], cadera[0], cadera[1]);
    // Ángulo 0 = hacia abajo; negativo = se abre hacia afuera y sube.
    function brazo(o, ang, signo, l1, l2) {
      var a1 = ang[0], a2 = ang[0] + ang[1];
      var x1 = o[0] + signo * Math.sin(-a1) * l1, y1 = o[1] + Math.cos(a1) * l1;
      var x2 = x1 + signo * Math.sin(-a2) * l2, y2 = y1 + Math.cos(a2) * l2;
      p.line(o[0], o[1], x1, y1);
      p.line(x1, y1, x2, y2);
      return [x2, y2];
    }
    var mano = brazo([0, -48], pose.bi, -1, 42, 40);
    brazo([0, -48], pose.bd, 1, 42, 40);
    brazo(cadera, pose.pi, -1, 50, 48);
    brazo(cadera, pose.pd, 1, 50, 48);
    if (pose.cana) {
      p.strokeWeight(5);
      p.line(mano[0], mano[1], mano[0] - 110, mano[1] - 120);
      p.strokeWeight(2);
      p.line(mano[0] - 110, mano[1] - 120, mano[0] - 120, mano[1] + 40 + Math.sin(c.tg * 3) * 8);
    }
    p.strokeWeight(9);
    p.fill(P.claro);
    p.push();
    p.translate(0, -88);
    p.rotate(pose.cabeza || Math.sin(c.tg * 1.5) * 0.08);
    p.circle(0, 0, 54);
    p.pop();
    p.pop();
  });

  V("telon", function (p, t, c) {
    var P = c.paleta, abre = c.u.sal(c.u.tramo(t, 0.2, 1.6)), mitad = c.w / 2;
    p.noStroke();
    p.fill(c.u.col(p, P.tinta, 60));
    p.rect(0, c.h * 0.86, c.w, c.h * 0.14);
    var rojo = P.acento2;
    for (var s = 0; s < 2; s++) {
      var dir = s ? 1 : -1, borde = mitad + dir * abre * mitad * 0.82;
      for (var i = 0; i < 9; i++) {
        var x0 = s ? borde + i * (c.w - borde) / 9 : i * borde / 9, w = s ? (c.w - borde) / 9 : borde / 9;
        p.fill(c.u.col(p, rojo, i % 2 ? 255 : 215));
        p.rect(x0, 0, w + 1, c.h);
      }
    }
    p.fill(c.u.col(p, rojo, 255));
    p.rect(0, 0, c.w, c.h * 0.07);
  });

  V("reloj", function (p, t, c) {
    // Anillo chico en la esquina: el número grande ya está en el texto.
    var P = c.paleta, L = lado(c), r = L * 0.075, k = 1 - c.u.cl(t / Math.max(0.1, c.dur - 0.2));
    var cx = c.w - L * 0.14, cy = L * 0.2;
    p.noFill();
    p.strokeWeight(L * 0.025);
    p.stroke(c.u.col(p, P.tinta, 40));
    p.circle(cx, cy, r * 2);
    p.stroke(P.acento);
    p.strokeCap(p.ROUND);
    if (k > 0.002) p.arc(cx, cy, r * 2, r * 2, -Math.PI / 2, -Math.PI / 2 + TAU * k);
  });

  V("lluvia", function (p, t, c) {
    var r = c.u.rng(9), P = c.paleta;
    p.strokeWeight(2);
    for (var i = 0; i < 160; i++) {
      var x = r() * c.w, v = 900 + r() * 700, y0 = r() * c.h, l = 30 + r() * 40;
      var y = ((y0 + v * c.tg) % (c.h + l)) - l;
      p.stroke(c.u.col(p, P.claro, 60 + r() * 80));
      p.line(x, y, x - 6, y + l);
    }
  });

  V("estrellas", function (p, t, c) {
    var r = c.u.rng(21), P = c.paleta, L = lado(c);
    p.noStroke();
    for (var i = 0; i < 180; i++) {
      var x = r() * c.w, y = r() * c.h * 0.85, s = 1 + r() * 3.5, ph = r() * TAU;
      p.fill(c.u.col(p, P.claro, 90 + 160 * (0.5 + 0.5 * Math.sin(c.tg * (1 + r() * 2) + ph))));
      p.circle(x, y, s);
    }
    var lx = c.w * 0.78, ly = c.h * 0.2, lr = L * 0.11;
    p.fill(c.u.col(p, P.claro, 230));
    p.circle(lx, ly, lr * 2);
    p.fill(P.fondo);
    p.circle(lx + lr * 0.45, ly - lr * 0.2, lr * 1.8);
  });

  V("ciudad", function (p, t, c) {
    var r = c.u.rng(31), P = c.paleta;
    for (var capa = 0; capa < 2; capa++) {
      var x = -((c.tg * (12 + capa * 18)) % 400) - 40, base = c.h * (0.92 - capa * 0.02);
      while (x < c.w + 40) {
        var w = 70 + r() * 120, h = c.h * (0.12 + r() * (capa ? 0.3 : 0.42));
        p.noStroke();
        p.fill(c.u.col(p, capa ? P.tinta : P.suave, capa ? 235 : 120));
        p.rect(x, base - h, w, h);
        if (capa) {
          for (var wy = base - h + 16; wy < base - 20; wy += 28) {
            for (var wx = x + 12; wx < x + w - 14; wx += 22) {
              if (r() > 0.55) { p.fill(c.u.col(p, P.acento, 200)); p.rect(wx, wy, 10, 14); }
            }
          }
        }
        x += w + 6;
      }
    }
  });

  V("bosque", function (p, t, c) {
    var P = c.paleta, L = lado(c);
    p.noStroke();
    p.fill(c.u.col(p, P.acento, 220));
    p.circle(c.w * 0.72, c.h * 0.3 + Math.sin(c.tg * 0.3) * 6, L * 0.2);
    for (var capa = 0; capa < 3; capa++) {
      var base = c.h * (0.62 + capa * 0.12), desp = c.tg * (6 + capa * 10);
      p.fill(c.u.col(p, capa === 2 ? P.tinta : P.suave, 90 + capa * 70));
      p.beginShape();
      p.vertex(0, c.h);
      for (var x = 0; x <= c.w; x += 24) p.vertex(x, base - p.noise((x + desp) * 0.004, capa) * c.h * 0.14);
      p.vertex(c.w, c.h);
      p.endShape(p.CLOSE);
      var r = c.u.rng(40 + capa);
      for (var i = 0; i < 14; i++) {
        var tx = ((r() * (c.w + 200) - desp) % (c.w + 200) + c.w + 200) % (c.w + 200) - 100;
        var th = L * (0.06 + r() * 0.05) * (1 + capa * 0.4);
        p.triangle(tx, base - th * 1.6, tx - th * 0.45, base + 6, tx + th * 0.45, base + 6);
      }
    }
  });

  V("mar", function (p, t, c) {
    var P = c.paleta, L = lado(c);
    p.noStroke();
    p.fill(c.u.col(p, P.acento, 230));
    p.circle(c.w * 0.5, c.h * 0.5, L * 0.3);
    for (var b = 0; b < 5; b++) {
      p.fill(c.u.col(p, b % 2 ? P.acento2 : P.suave, 120 + b * 25));
      p.beginShape();
      p.vertex(0, c.h);
      for (var x = 0; x <= c.w; x += 18) p.vertex(x, c.h * (0.55 + b * 0.08) + Math.sin(x * 0.01 + c.tg * (1 + b * 0.25) + b * 2) * (10 + b * 5));
      p.vertex(c.w, c.h);
      p.endShape(p.CLOSE);
    }
  });

  V("grafico", function (p, t, c) {
    var P = c.paleta, vals = c.datos.valores || [3, 5, 4, 7, 6, 9], n = vals.length, max = Math.max.apply(null, vals) || 1;
    var x0 = c.w * 0.12, x1 = c.w * 0.88, y1 = c.h * (c.formato === "vertical" ? 0.88 : 0.86), alto = c.h * 0.42;
    var ancho = (x1 - x0) / n;
    p.stroke(c.u.col(p, P.tinta, 60));
    p.strokeWeight(3);
    p.line(x0, y1, x1, y1);
    p.noStroke();
    for (var i = 0; i < n; i++) {
      var k = c.u.sal(c.u.tramo(t, 0.3 + i * 0.15, 1.1 + i * 0.15));
      var h = alto * (vals[i] / max) * k;
      p.fill(i === n - 1 ? P.acento : c.u.col(p, P.acento2, 200));
      p.rect(x0 + i * ancho + ancho * 0.15, y1 - h, ancho * 0.7, h, 10, 10, 0, 0);
    }
  });

  V("flujo", function (p, t, c) {
    var P = c.paleta, n = Math.max(2, Math.min(8, c.datos.n || 4)), act = c.datos.i || 0, L = lado(c);
    var vertical = c.formato === "vertical";
    var pts = [];
    for (var i = 0; i < n; i++) {
      var f = n === 1 ? 0.5 : i / (n - 1);
      pts.push(vertical ? [c.w * 0.5 + Math.sin(i * 1.7) * c.w * 0.25, c.h * (0.3 + f * 0.55)] : [c.w * (0.12 + f * 0.76), c.h * 0.78 + Math.sin(i * 1.9) * 40]);
    }
    p.noFill();
    p.stroke(c.u.col(p, P.tinta, 70));
    p.strokeWeight(L * 0.008);
    c.u.trazo(p, pts, c.u.sal(c.u.tramo(c.tg, 0, 1.6)));
    p.noStroke();
    for (i = 0; i < n; i++) {
      var on = i <= act, r = L * (i === act ? 0.06 : 0.04) * (1 + (i === act ? 0.08 * Math.sin(c.tg * 4) : 0));
      p.fill(on ? P.acento : c.u.col(p, P.suave, 120));
      p.circle(pts[i][0], pts[i][1], r * 2);
      p.fill(P.claro);
      p.textAlign(p.CENTER, p.CENTER);
      p.textFont("JMD Archivo");
      p.textSize(r * 0.9);
      p.text(String(i + 1), pts[i][0], pts[i][1] + 2);
    }
  });

  V("papel", function (p, t, c) {
    var P = c.paleta;
    p.stroke(c.u.col(p, P.acento2, 45));
    p.strokeWeight(2);
    for (var y = 120; y < c.h; y += 54) p.line(0, y, c.w, y);
    p.stroke(c.u.col(p, P.acento, 90));
    p.line(c.w * 0.08, 0, c.w * 0.08, c.h);
    var r = c.u.rng(14);
    p.noFill();
    p.strokeWeight(5);
    for (var i = 0; i < 6; i++) {
      var cx = r() * c.w, cy = r() * c.h, s = 30 + r() * 40, pts = [];
      for (var a = 0; a <= 26; a++) {
        var ang = a / 26 * TAU * 1.5, rr = s * (0.4 + a / 26);
        pts.push([cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr]);
      }
      p.stroke(c.u.col(p, i % 2 ? P.acento : P.acento2, 90));
      c.u.trazo(p, pts, c.u.tramo(c.tg, i * 0.4, i * 0.4 + 1.5));
    }
  });

  function corazon(p, x, y, s) {
    p.beginShape();
    p.vertex(x, y + s * 0.3);
    p.bezierVertex(x - s, y - s * 0.4, x - s * 0.4, y - s, x, y - s * 0.45);
    p.bezierVertex(x + s * 0.4, y - s, x + s, y - s * 0.4, x, y + s * 0.3);
    p.endShape();
  }
  V("corazones", function (p, t, c) {
    var r = c.u.rng(8), P = c.paleta;
    p.noStroke();
    for (var i = 0; i < 30; i++) {
      var x = r() * c.w, v = 40 + r() * 60, s = 20 + r() * 40, y0 = r() * c.h;
      var y = (((y0 - v * c.tg) % (c.h + 100)) + c.h + 100) % (c.h + 100);
      p.fill(c.u.col(p, i % 2 ? P.acento : P.acento2, 90 + r() * 120));
      corazon(p, x + Math.sin(c.tg + i) * 24, y, s * (1 + 0.08 * Math.sin(c.tg * 5 + i)));
    }
  });

  V("codigo", function (p, t, c) {
    var P = c.paleta, L = lado(c);
    var lineas = c.datos.lineas || ["const idea = 'tu tema';", "for (const paso of pasos) {", "  aprende(paso);", "  practica(paso);", "}", "console.log('¡Listo!');"];
    var x = c.w * 0.1, w = c.w * 0.8, y = c.h * (c.formato === "vertical" ? 0.58 : 0.5), h = L * 0.07 * (lineas.length + 1.6);
    p.noStroke();
    p.fill(c.u.col(p, "#0f1117", 235));
    p.rect(x, y, w, h, 24);
    ["#ff5f57", "#febc2e", "#28c840"].forEach(function (col, i) { p.fill(col); p.circle(x + 40 + i * 34, y + 34, 18); });
    p.textFont("monospace");
    p.textSize(L * 0.034);
    p.textAlign(p.LEFT, p.TOP);
    var cps = 26, escritos = Math.floor(Math.max(0, t - 0.3) * cps);
    for (var i = 0; i < lineas.length; i++) {
      var l = lineas[i], muestra = l.slice(0, Math.max(0, escritos));
      escritos -= l.length;
      p.fill(i % 3 === 0 ? P.acento : "#e6e6e6");
      p.text(muestra, x + 40, y + 70 + i * L * 0.062);
      if (escritos < 0) break;
    }
  });

  V("mapa", function (p, t, c) {
    var P = c.paleta, L = lado(c), r = c.u.rng(4);
    p.noStroke();
    for (var x = 30; x < c.w; x += 36) for (var y = 30; y < c.h; y += 36) {
      if (p.noise(x * 0.004, y * 0.004) > 0.5) { p.fill(c.u.col(p, P.suave, 70)); p.circle(x, y, 7); }
    }
    var pts = [];
    for (var i = 0; i < 6; i++) pts.push([c.w * (0.15 + 0.7 * i / 5), c.h * (0.3 + r() * 0.45)]);
    var curva = [];
    for (i = 0; i < pts.length - 1; i++) for (var s = 0; s < 12; s++) {
      var f = s / 12;
      curva.push([u3(pts[i][0], pts[i + 1][0], f), u3(pts[i][1], pts[i + 1][1], f) - Math.sin(f * Math.PI) * 40]);
    }
    curva.push(pts[pts.length - 1]);
    p.noFill();
    p.stroke(P.acento);
    p.strokeWeight(L * 0.008);
    p.drawingContext.setLineDash([18, 14]);
    c.u.trazo(p, curva, c.u.sal(c.u.tramo(t, 0.2, Math.max(1, c.dur - 0.5))));
    p.drawingContext.setLineDash([]);
    p.noStroke();
    for (i = 0; i < pts.length; i++) {
      var k = c.u.sal(c.u.tramo(t, 0.2 + i * (c.dur - 0.7) / pts.length, 0.6 + i * (c.dur - 0.7) / pts.length));
      if (k <= 0) continue;
      p.fill(i === pts.length - 1 ? P.acento : P.acento2);
      p.circle(pts[i][0], pts[i][1] - 22 * k, L * 0.03 * k);
      p.triangle(pts[i][0] - 10 * k, pts[i][1] - 16 * k, pts[i][0] + 10 * k, pts[i][1] - 16 * k, pts[i][0], pts[i][1]);
    }
    function u3(a, b, f) { return a + (b - a) * f; }
  });

  V("cuadricula", function (p, t, c) {
    var P = c.paleta, paso = 60, des = (c.tg * 30) % paso;
    p.stroke(c.u.col(p, P.acento2, 40));
    p.strokeWeight(1.5);
    for (var x = -paso + des; x < c.w + paso; x += paso) p.line(x, 0, x, c.h);
    for (var y = -paso + des; y < c.h + paso; y += paso) p.line(0, y, c.w, y);
    var r = c.u.rng(2);
    p.noStroke();
    for (var i = 0; i < 26; i++) {
      var gx = Math.floor(r() * c.w / paso) * paso + des, gy = Math.floor(r() * c.h / paso) * paso + des;
      p.fill(c.u.col(p, P.acento, 80 + 150 * (0.5 + 0.5 * Math.sin(c.tg * 2.5 + i))));
      p.circle(gx, gy, 10);
    }
  });

  V("rayos", function (p, t, c) {
    var P = c.paleta, L = Math.hypot(c.w, c.h), cx = c.w / 2, cy = c.h * 0.45;
    p.noStroke();
    p.push();
    p.translate(cx, cy);
    p.rotate(c.tg * 0.15);
    for (var i = 0; i < 24; i++) {
      p.fill(c.u.col(p, i % 2 ? P.acento : P.acento2, 40));
      var a = i / 24 * TAU, b = (i + 0.5) / 24 * TAU;
      p.triangle(0, 0, Math.cos(a) * L, Math.sin(a) * L, Math.cos(b) * L, Math.sin(b) * L);
    }
    p.pop();
  });

  // Carita para mímica de emociones. c.datos.emocion: feliz, triste, sorpresa, enojo, miedo, risa.
  V("carita", function (p, t, c) {
    var P = c.paleta, L = lado(c), r = L * 0.2;
    var cx = c.formato === "vertical" ? c.w / 2 : c.w * 0.7, cy = c.h * (c.formato === "vertical" ? 0.68 : 0.52);
    var emo = c.datos.emocion || "feliz", s = Math.sin(c.tg * 3);
    p.noStroke();
    p.fill(P.acento);
    p.circle(cx, cy + s * 4, r * 2);
    p.fill(P.tinta);
    var ojoY = cy - r * 0.2, abre = emo === "sorpresa" || emo === "miedo" ? 1.6 : 1;
    var parpadeo = (c.tg % 3.2) < 0.12 ? 0.1 : 1;
    p.ellipse(cx - r * 0.35, ojoY, r * 0.18 * abre, r * 0.26 * abre * parpadeo);
    p.ellipse(cx + r * 0.35, ojoY, r * 0.18 * abre, r * 0.26 * abre * parpadeo);
    p.noFill();
    p.stroke(P.tinta);
    p.strokeWeight(r * 0.08);
    p.strokeCap(p.ROUND);
    var my = cy + r * 0.38;
    if (emo === "triste") p.arc(cx, my + r * 0.2, r * 0.8, r * 0.5, Math.PI + 0.3, TAU - 0.3);
    else if (emo === "sorpresa" || emo === "miedo") { p.noStroke(); p.fill(P.tinta); p.ellipse(cx, my, r * 0.3, r * 0.4 * (1 + 0.1 * s)); }
    else if (emo === "enojo") {
      p.line(cx - r * 0.3, my, cx + r * 0.3, my);
      p.line(cx - r * 0.55, ojoY - r * 0.3, cx - r * 0.15, ojoY - r * 0.18);
      p.line(cx + r * 0.55, ojoY - r * 0.3, cx + r * 0.15, ojoY - r * 0.18);
    } else p.arc(cx, my - r * 0.1, r * (emo === "risa" ? 1.0 : 0.8), r * (emo === "risa" ? 0.8 : 0.5), 0.2, Math.PI - 0.2);
  });
})();
