// Botão do olho (esconder valores), metas antes do formulário no celular e botão Novo lançamento no menu lateral no computador.
import * as L from './lib.js';

L.run(async ({page}) => {
  const shown = sel => page.$eval(sel, e => !e.hidden && getComputedStyle(e).display !== 'none');
  const go = async h => { await page.evaluate(x => { location.hash = '#/' + x; }, h); await L.sleep(300); };
  await L.signup(page);

  L.section('Computador: Novo lançamento no menu');
  L.ok(await page.$eval('#fabAdd', e => !!e.closest('.sidenav #sideNew') && /Novo lançamento/.test(e.innerText)), 'o + fica no alto do menu lateral, com o nome escrito');
  await L.addTx(page, {amount: 100, desc: 'Cinema', category: 'lazer'});
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await L.sleep(200);
  L.ok(await page.evaluate(() => { const r = document.getElementById('fabAdd').getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && !!t.closest('#fabAdd'); }), 'no fim da página, continua à vista e clicável');

  await page.setViewport({width: 390, height: 844, isMobile: true, hasTouch: true}); await L.reload(page); await L.sleep(400);
  L.ok(await page.$eval('#fabAdd', e => !!e.closest('#bottomnav') && [...e.parentElement.children].indexOf(e) === 2), 'no celular, o + segue no centro da barra de baixo');

  L.section('Esconder valores');
  const visible = () => page.evaluate(() => document.getElementById('viewApp').innerText.match(/R\$\s?-?\d/g));
  const figures = async () => await L.text(page, '#sumCard1 .hero-flows') + ' | ' + await L.text(page, '#sumCard2 .sum-value');
  const before = await figures();
  await page.$eval('#tab-dashboard [data-hide-values]', e => e.click()); await L.sleep(150);
  L.ok(!(await visible()) && (await figures()).match(/R\$ ••••/g).length === 3, 'nenhum valor em reais fica à vista no Início');
  await L.reload(page); await L.sleep(400);
  L.ok(!(await visible()), 'continua escondido ao abrir de novo');
  await go('lancamentos');
  L.ok(!(await visible()), 'nem no Extrato');
  await page.$eval('#fabAdd', e => e.click()); await L.sleep(300);
  L.ok(/R\$/.test(await L.text(page, '#modalRoot .money-input')), 'a janela de lançar continua normal');
  await L.closeModal(page);
  await go('contas'); await page.$eval('.topbar [data-hide-values]', e => e.click()); await go('inicio');
  L.ok(/R\$\s?100,00.*\| R\$\s?100,00/.test(before) && await figures() === before, 'outro toque no olho traz os mesmos valores de volta');

  L.section('Metas antes do formulário (celular)');
  await go('metas');
  L.ok(!(await shown('#goalFormCard')) && await shown('[data-toggle-form="goalFormCard"]'), 'sem metas, o formulário também fica recolhido');
  await page.evaluate(() => { document.getElementById('goalNoTarget').click(); document.getElementById('goalNoDate').click(); }); await page.type('#goalName', 'Viagem');
  await page.$eval('#goalForm button[type=submit]', e => e.click()); await L.sleep(400);
  const top = await page.$eval('#goalGrid', e => e.getBoundingClientRect().top + scrollY);
  L.ok(!(await shown('#goalFormCard')) && top < 844, 'com metas, a lista aparece na primeira tela (' + Math.round(top) + ' px)');
  await page.$eval('[data-toggle-form="goalFormCard"]', e => e.click()); await L.sleep(200);
  L.ok(await shown('#goalFormCard'), '“Nova meta” abre o formulário');
  L.ok(await L.noHorizontalScroll(page), 'nada passa da largura da tela');
});
