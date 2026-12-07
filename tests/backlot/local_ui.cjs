// Prueba de navegador de /local (la usa test_local_ui.py). Uso: node local_ui.cjs <url-base> <ruta-a-playwright>
// Recorre el flujo de 3 pasos en 1280 y 390 px, claro y oscuro: tipo + tema, estudio, cada estilo de animación, hoja del
// guion y «Más opciones». Falla si hay errores de JS, diálogos nativos, scroll horizontal o un control sin foco visible.
const [base, pw] = process.argv.slice(2);
const { chromium } = require(pw);
const fallas = [];
const falla = (m) => fallas.push(m);

(async () => {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
  for (const [ancho, alto] of [[1280, 860], [390, 844]]) for (const tema of ["light", "dark"]) {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, colorScheme: tema });
    const page = await ctx.newPage();
    const tag = `${ancho}-${tema}`;
    page.on("pageerror", (e) => falla(`${tag} error de JS: ${e.message}`));
    page.on("dialog", (d) => { falla(`${tag} diálogo nativo ${d.type()}`); d.dismiss(); });
    await page.goto(base + "/local", { waitUntil: "networkidle" });

    // Paso 1: sin tipo, el campo está y los pasos 2 y 3 están apagados.
    if (!(await page.isVisible("#tema"))) falla(`${tag} falta el campo del tema`);
    if ((await page.getAttribute('#pasos-nav a[data-paso="2"]', "aria-disabled")) !== "true") falla(`${tag} el paso 2 debería estar apagado`);
    const anchoDoc = await page.evaluate(() => document.documentElement.scrollWidth);
    if (anchoDoc > ancho + 1) falla(`${tag} scroll horizontal en el paso 1 (${anchoDoc}px)`);
    // Teclado: el primer Tab lleva a un control con contorno visible.
    await page.keyboard.press("Tab");
    const contorno = await page.evaluate(() => { const a = document.activeElement, cs = getComputedStyle(a); return cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2; });
    if (!contorno) falla(`${tag} el foco del teclado no se ve`);

    // Tocar un tipo y volver a tocarlo lo quita.
    await page.click('[data-tipo="ensenar"]');
    await page.click('[data-tipo="ensenar"]');
    if ((await page.getAttribute('[data-tipo="ensenar"]', "aria-pressed")) !== "false") falla(`${tag} el tipo no se quita al tocarlo otra vez`);
    await page.click('[data-tipo="anuncio"]');
    if (await page.isHidden("#empresa-inicio")) falla(`${tag} «Usar los datos de mi negocio» no aparece con Anuncio`);
    await page.fill("#tema", "Lanzamiento de un curso de cocina saludable");
    await page.press("#tema", "Enter");
    await page.waitForSelector("#estudio:not([hidden])", { timeout: 30000 });
    if ((await page.getAttribute('#pasos-nav a[data-paso="2"]', "aria-disabled")) !== "false") falla(`${tag} el paso 2 sigue apagado con el estudio abierto`);
    // El paso 1 queda en una línea («Anuncio · …  Cambiar») mientras se configura.
    if (!(await page.isVisible("#pedido-resumen")) || (await page.isVisible("#fichas"))) falla(`${tag} el paso 1 no se resume`);
    if (!/Anuncio/.test(await page.textContent("#pedido-texto"))) falla(`${tag} el resumen no dice el tipo`);

    // Paso 2: estilos de animación, cada uno cambia la vista previa sin errores.
    await page.waitForSelector("#estilos [role=radio]", { timeout: 15000 });
    const ids = await page.$$eval("#estilos [role=radio]", (bs) => bs.map((b) => b.dataset.valor));
    if (ids[0] !== "realista" || ids.length < 4) falla(`${tag} estilos: ${ids.join(",")}`);
    for (const id of ids.slice(1).concat("realista")) {
      await page.click(`#estilos [data-valor="${id}"]`);
      await page.waitForTimeout(900);
      const src = await page.getAttribute("#vista", "src");
      if (!src) { falla(`${tag} sin vista previa para ${id}`); continue; }
      const gen = await page.frameLocator("#vista").locator('meta[name="generator"]').getAttribute("content").catch(() => "");
      if (id !== "realista" && !String(gen).includes(`estilo ${id}`)) falla(`${tag} la vista no cambió a ${id} (${gen})`);
      const colores = await page.isVisible("#bloque-color");
      if (id !== "realista" && colores) falla(`${tag} «Colores» visible con el estilo ${id}`);
    }
    if ((await page.getAttribute('#estilos [data-valor="realista"]', "aria-checked")) !== "true") falla(`${tag} realista no quedó elegido`);

    // Paso 3: una sola entrada al guion, la hoja abre y cierra con Escape.
    const editores = await page.$$eval("button", (bs) => bs.filter((b) => /^Editar( guion)?/.test(b.textContent.trim()) && b.offsetParent && !b.closest("#bloque-empresa")).length);
    if (editores !== 1) falla(`${tag} hay ${editores} botones para editar el guion`);
    await page.click("#editar");
    await page.waitForSelector("#hoja[open]");
    await page.keyboard.press("Escape");
    await page.waitForSelector("#hoja:not([open])", { state: "attached" });
    await page.click("#grandes summary");
    if (!(await page.isVisible("#motor"))) falla(`${tag} «Más opciones» no muestra el motor de voz`);
    const espera = await page.textContent("#espera-crear");
    if (!/Se crea en/.test(espera || "")) falla(`${tag} falta la estimación debajo de «Crear video»`);
    const anchoDoc2 = await page.evaluate(() => document.documentElement.scrollWidth);
    if (anchoDoc2 > ancho + 1) falla(`${tag} scroll horizontal en el estudio (${anchoDoc2}px)`);
    await ctx.close();
  }
  await browser.close();
  if (fallas.length) { console.log(fallas.join("\n")); process.exit(1); }
  console.log("ok");
})().catch((e) => { console.error(e); process.exit(2); });
