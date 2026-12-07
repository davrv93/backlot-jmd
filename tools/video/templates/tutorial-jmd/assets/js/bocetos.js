/* Bocetos p5 del tutorial: una función por escena.
 *
 * Firma: TUTORIAL.boceto("nombre", (p, t, c) => { ... })
 *   p  instancia de p5 (modo instancia; nunca uses funciones globales de p5)
 *   t  segundos LOCALES de la escena (0 .. c.dur). Es el único reloj.
 *   c  { w, h, dur, k (= t / dur), paleta, formato, escena, u }
 *      u = ayudas puras: tramo(t, a, b), sal(k), entra(k), rebote(k), mezcla(a, b, k),
 *          rng(semilla), trazo(p, puntos, k), texto(p, cadena, x, y, opciones)
 *
 * El origen (0, 0) es la esquina superior izquierda de la zona de la escena
 * (el panel blanco en los pasos). Dibuja dentro de 0..c.w x 0..c.h.
 *
 * Reglas (las revisa el preflight): nada de Math.random, Date, millis(),
 * frameCount, deltaTime, requestAnimationFrame, setTimeout ni p.loop().
 * p.random() y p.noise() sí valen: el runtime los siembra antes de cada cuadro.
 */

// Portada: una constelación que se arma, nodo a nodo.
TUTORIAL.boceto("portada", function (p, t, c) {
  var u = c.u, P = c.paleta;
  var azar = u.rng(7);
  var nodos = [];
  for (var i = 0; i < 14; i++) {
    nodos.push([c.w * (0.12 + 0.76 * azar()), c.h * (0.1 + 0.8 * azar()), azar() * 6.28]);
  }
  var punto = function (i) {
    var n = nodos[i];
    return [n[0] + Math.sin(t * 0.9 + n[2]) * 10, n[1] + Math.cos(t * 0.7 + n[2]) * 10];
  };
  p.strokeWeight(3);
  for (var a = 0; a < nodos.length; a++) {
    for (var b = a + 1; b < nodos.length; b++) {
      var pa = punto(a), pb = punto(b);
      var d = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
      if (d > c.w * 0.3) continue;
      var k = u.sal(u.tramo(t, 0.3 + a * 0.08, 0.9 + a * 0.08));
      if (k <= 0) continue;
      p.stroke(P.acento + "88");
      p.line(pa[0], pa[1], u.mezcla(pa[0], pb[0], k), u.mezcla(pa[1], pb[1], k));
    }
  }
  p.noStroke();
  for (var j = 0; j < nodos.length; j++) {
    var s = u.rebote(u.tramo(t, 0.1 + j * 0.06, 0.45 + j * 0.06));
    var q = punto(j);
    p.fill(j % 5 === 0 ? P.oro : P.marino);
    p.circle(q[0], q[1], (j % 5 === 0 ? 26 : 16) * s);
  }
});

// Paso de ejemplo: reemplázalo por el dibujo que explique tu concepto.
TUTORIAL.boceto("ejemplo", function (p, t, c) {
  var u = c.u, P = c.paleta;
  var cx = c.w / 2, cy = c.h / 2;
  var k = u.sal(u.tramo(t, 0.2, 1.2));
  p.noFill();
  p.stroke(P.linea);
  p.strokeWeight(14);
  p.circle(cx, cy, 380);
  p.stroke(P.acento);
  p.strokeCap(p.ROUND);
  p.arc(cx, cy, 380, 380, -p.HALF_PI, -p.HALF_PI + p.TWO_PI * c.k * k);
  u.texto(p, Math.round(c.k * 100) + " %", cx, cy, { tam: 72, titular: true, color: P.tinta });
});

// Cierre: el logo de JMD Learning (Osa Mayor + cuerdas de arpa + estrella dorada).
TUTORIAL.boceto("cierre", function (p, t, c) {
  var u = c.u, P = c.paleta;
  var S = Math.min(c.w, c.h) / 200 * 0.92;
  var ox = (c.w - 200 * S) / 2, oy = (c.h - 200 * S) / 2;
  var X = function (x) { return ox + x * S; }, Y = function (y) { return oy + y * S; };
  var estrellas = [[22, 52], [28, 88], [68, 98], [78, 69], [112, 64], [142, 58]];
  var linea1 = [[22, 52], [28, 88], [68, 98], [78, 69], [22, 52]];
  var linea2 = [[78, 69], [112, 64], [142, 58], [177, 78]];
  var cuerdas = [[95, 66.6, 177], [112, 64, 181], [127, 61.2, 182], [142, 58, 181], [160, 68.3, 176]];
  var esc = function (pts) { return pts.map(function (q) { return [X(q[0]), Y(q[1])]; }); };

  p.noFill();
  p.strokeJoin(p.ROUND);
  p.strokeCap(p.ROUND);
  // cuerdas que caen y vibran
  cuerdas.forEach(function (cu, i) {
    var k = u.sal(u.tramo(t, 0.5 + i * 0.08, 1.0 + i * 0.08));
    if (k <= 0) return;
    var dt = Math.max(0, t - (1.1 + i * 0.1));
    var amp = Math.exp(-dt * 2.2) * 3.5 * (dt > 0 ? 1 : 0);
    p.stroke(P.azul);
    p.strokeWeight(1.6 * S);
    p.beginShape();
    for (var n = 0; n <= 30; n++) {
      var yy = cu[1] + (cu[2] - cu[1]) * k * (n / 30);
      var s = (yy - cu[1]) / (cu[2] - cu[1]);
      p.vertex(X(cu[0] + amp * Math.sin(Math.PI * s) * Math.sin(t * 40 + i)), Y(yy));
    }
    p.endShape();
  });
  // base del arpa
  p.stroke(P.marino);
  p.strokeWeight(2.4 * S);
  var curva = [];
  for (var m = 0; m <= 24; m++) {
    var v = m / 24;
    curva.push([X((1 - v) * (1 - v) * 92 + 2 * v * (1 - v) * 138 + v * v * 186),
                Y((1 - v) * (1 - v) * 176 + 2 * v * (1 - v) * 190 + v * v * 160)]);
  }
  u.trazo(p, curva, u.sal(u.tramo(t, 0.9, 1.4)));
  // constelación
  p.strokeWeight(2.6 * S);
  var kl = u.sal(u.tramo(t, 0.15, 0.8));
  u.trazo(p, esc(linea1), kl);
  u.trazo(p, esc(linea2), kl);
  p.noStroke();
  p.fill(P.marino);
  estrellas.forEach(function (e, i) {
    var k = u.rebote(u.tramo(t, 0.02 + i * 0.07, 0.32 + i * 0.07));
    p.circle(X(e[0]), Y(e[1]), 9 * S * k);
  });
  // estrella dorada
  var ke = u.rebote(u.tramo(t, 1.4, 1.8));
  if (ke > 0) {
    p.fill(P.oro + "33");
    p.circle(X(177), Y(78), 32 * S * ke * (1 + 0.05 * Math.sin(t * 3)));
    p.fill(P.oro);
    p.push();
    p.translate(X(177), Y(78));
    p.rotate((1 - u.cl(ke)) * -0.9);
    p.scale(ke * S);
    p.beginShape();
    p.vertex(0, -18);
    p.quadraticVertex(0, 0, 18, 0);
    p.quadraticVertex(0, 0, 0, 18);
    p.quadraticVertex(0, 0, -18, 0);
    p.quadraticVertex(0, 0, 0, -18);
    p.endShape(p.CLOSE);
    p.pop();
  }
});
