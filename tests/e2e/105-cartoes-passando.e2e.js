// Início: os cartões passam sozinhos, esperam quando a pessoa está neles e param quando ela toca.
import * as L from './lib.js';

L.run(async ({page}) => {
  await page.setViewport({width: 1280, height: 900});
  await L.signup(page);
  await L.patchDb(page, "u.cards = ['Nubank', 'Itaú', 'Inter', 'C6'].map((name, i) => ({id: 'k' + i, name, limit: 1000, closingDay: 20, dueDay: 27}));");
  await L.sleep(500);
  const front = () => page.$eval('#homeDeck .front', el => el.textContent.match(/Nubank|Itaú|Inter|C6/)[0]);
  const see = () => page.$eval('#homeDeck', el => el.scrollIntoView({block: 'center'}));
  const motion = value => page.emulateMediaFeatures([{name: 'prefers-reduced-motion', value}]);
  await page.mouse.move(5, 5); await see();

  L.section('Passar sozinho');
  L.ok(await front() === 'Nubank', (await front()) + ' ' + 'começa no primeiro');
  await L.sleep(6500);
  L.ok(await front() === 'Nubank', (await front()) + ' ' + 'com “reduzir movimento”, não passa');
  await motion('no-preference'); await L.sleep(6500);
  L.ok(await front() === 'Itaú' && await page.$eval('#homeDeck [aria-current]', el => /Itaú/.test(el.getAttribute('aria-label'))), 'passa para o próximo, com a bolinha junto');
  L.ok(!(await page.$('#homeDeck .out')) && await L.noHorizontalScroll(page), 'a animação termina sem deixar resto nem rolagem para o lado');

  L.section('Esperar e parar');
  await page.hover('#homeDeck .front'); await L.sleep(6500);
  L.ok(await front() === 'Itaú', (await front()) + ' ' + 'com o mouse em cima, espera');
  await page.click('[data-home-dot="3"]'); await page.mouse.move(5, 5); await L.sleep(6500);
  L.ok(await front() === 'C6', (await front()) + ' ' + 'depois de escolher um cartão, fica nele');
  await L.tab(page, 'lancamentos'); await L.sleep(1300); await L.tab(page, 'dashboard'); await page.mouse.move(5, 5); await L.sleep(300); await see(); await L.sleep(6500);
  L.ok(await front() === 'Nubank', (await front()) + ' ' + 'ao voltar ao Início, passa de novo, do último para o primeiro');
  await page.click('#fabAdd').catch(() => page.evaluate(() => document.getElementById('fabAdd').click())); await L.sleep(6500);
  L.ok(await front() === 'Nubank', (await front()) + ' ' + 'com uma janela aberta, espera');
});
