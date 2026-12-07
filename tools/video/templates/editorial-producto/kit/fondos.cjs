// node fondos.cjs [id ...] → kit/<id>/fondo-{cromo,luna,luz}.jpg en tres estilos abstractos distintos por marca.
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PW || 'playwright');
const PLANOS = { cromo: [1024, 1536, 0.80], luna: [1086, 1448, 0.75], luz: [1104, 1424, 0.705] };
(async () => {
  const todas = ['marcas.json', 'propios.json'].filter((f) => fs.existsSync(path.join(__dirname, f))).flatMap((f) => JSON.parse(fs.readFileSync(path.join(__dirname, f))).marcas);
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal'] });
  const p = await b.newPage({ viewport: { width: 1104, height: 1536 } });
  p.on('pageerror', (e) => console.error('error:', e.message));
  await p.goto((process.env.BASE || 'http://localhost:4799/local-editorial') + '/kit/estudio.html');
  await p.waitForFunction(() => window.__fondos);
  const ESTILOS = await p.evaluate(() => window.__fondos.ESTILOS);
  for (const [i, m] of todas.entries()) {
    if (process.argv.length > 2 && !process.argv.includes(m.id)) continue;
    const c = m.colores, colores = c.pantalla || [c.primario, c.liquido || c.secundario, c.secundario];
    const estilos = m.fondos || [0, 1, 2].map((k) => ESTILOS[(i * 7 + k * 3 + Math.floor(i / 10)) % ESTILOS.length]);
    const usados = {};
    for (const [k, [w, h, horizonte]] of Object.entries(PLANOS)) {
      const estilo = estilos[Object.keys(PLANOS).indexOf(k)];
      const url = await p.evaluate((o) => window.__fondos.renderFondo(o), { w, h, horizonte, estilo, colores, n: i + 1 });
      fs.writeFileSync(path.join(__dirname, m.id, `fondo-${k}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      usados[k] = estilo;
    }
    fs.writeFileSync(path.join(__dirname, m.id, 'fondos.json'), JSON.stringify(usados));
    console.log('listo', m.id, JSON.stringify(usados));
  }
  await b.close();
})();
