// Página inicial: os números da pesquisa, o celular da chamada final e a página sem rolagem para o lado em telas pequenas.
import * as L from './lib.js';

L.run(async ({page}) => {
  await page.goto(L.BASE, {waitUntil: 'domcontentloaded'}); await L.sleep(500);

  L.section('Pesquisa');
  const now = () => page.evaluate(() => [document.querySelector('[data-crowd-pct]').textContent, document.querySelector('[data-crowd-text]').textContent, document.querySelectorAll('.lp-people i').length, document.querySelectorAll('.lp-people i.on').length].join('|'));
  L.ok(await now() === '54%|esquecem de anotar os gastos no dia a dia|48|26', 'são 48 pessoas, e 26 acendem para 54%');
  for (const [n, want] of [[1, '71%|só usariam algo fácil de mexer|48|34'], [2, '67%|têm algum tipo de dívida hoje|48|32'], [3, '79%|acessam a internet principalmente pelo celular|48|38']]){
    await page.$$eval('[data-fact]', (b, n) => b[n].click(), n);
    L.ok(await now() === want && await page.$$eval('[data-fact]', (b, n) => b.every((x, i) => x.getAttribute('aria-pressed') === String(i === n)), n), 'escolher mostra ' + want.split('|')[0]);
  }
  L.ok(await page.$$eval('[data-fact]', b => b.every(x => Math.round(x.getAttribute('data-fact') / 48 * 100) === parseInt(x.getAttribute('aria-label'), 10))), 'os bonecos batem com as porcentagens');

  L.section('Passar sozinho');
  await page.emulateMediaFeatures([{name: 'prefers-reduced-motion', value: 'no-preference'}]); await page.reload(); await L.sleep(500);
  await page.$eval('#lpCrowd', el => el.scrollIntoView({block: 'center', behavior: 'instant'})); await L.sleep(1400);
  L.ok(/^54%/.test(await now()), 'conta até 54% quando aparece');
  await L.sleep(5300); L.ok(/^71%/.test(await now()), 'e passa para a próxima resposta');
  await page.$$eval('[data-fact]', b => b[3].click()); await L.sleep(6000);
  L.ok(/^79%/.test(await now()), 'depois de escolher, fica na escolhida');

  L.section('Chamada final e telas pequenas');
  for (const width of [1280, 860, 390, 320]){
    await page.setViewport({width, height: 800}); await L.sleep(150);
    const r = await page.evaluate(() => { const box = document.querySelector('.lp-final .lp-wrap').getBoundingClientRect(), b = document.querySelector('.lp-final .btn').getBoundingClientRect(); return b.bottom < box.bottom && b.right <= box.right && !!document.querySelector('#lpStageEnd .lp-phone'); });
    const fits = await page.evaluate(() => ['.lp-ask .grana-chatbox', '.lp-crowd', '.lp-also', '.lp-how'].every(sel => { const el = document.querySelector(sel), edge = el.getBoundingClientRect().right + 1; return [...el.querySelectorAll('*')].every(n => n.getBoundingClientRect().right <= edge); }));
    L.ok(fits, width + ' px: nada passa da borda nas partes de baixo');
    L.ok(r && await L.noHorizontalScroll(page), width + ' px: botão inteiro dentro do cartão, com o celular, sem rolagem para o lado');
  }
});
