// Prerender de los productos del kit: node prerender.cjs [id ...]  (Backlot andando en :4799, Chrome del sistema)
// Escribe kit/<id>/producto-{cromo,luna,luz}.png (producto + sombra, fondo transparente) y silueta-*.png (solo el producto).
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PW || 'playwright');
(async () => {
  const marcas = ['marcas.json', 'propios.json'].filter((f) => fs.existsSync(path.join(__dirname, f))).flatMap((f) => JSON.parse(fs.readFileSync(path.join(__dirname, f))).marcas).filter((m) => process.argv.length < 3 || process.argv.includes(m.id));
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 1300 } });
  p.on('pageerror', (e) => console.error('error:', e.message));
  await p.goto((process.env.BASE || 'http://localhost:4799/local-editorial') + '/kit/estudio.html');
  await p.waitForFunction(() => window.__productos);
  await p.evaluate(() => window.__productos.listo);
  p.setDefaultTimeout(180000);
  for (const m of marcas) {
    fs.mkdirSync(path.join(__dirname, m.id), { recursive: true });
    for (const toma of ['cromo', 'luna', 'luz']) {
      const r = await p.evaluate(([m, t]) => window.__productos.renderProducto(m, t), [m, toma]);
      fs.writeFileSync(path.join(__dirname, m.id, `producto-${toma}.png`), Buffer.from(r.png.split(',')[1], 'base64'));
      fs.writeFileSync(path.join(__dirname, m.id, `silueta-${toma}.png`), Buffer.from(r.silueta.split(',')[1], 'base64'));
    }
    console.log('listo', m.id);
  }
  await b.close();
})();
