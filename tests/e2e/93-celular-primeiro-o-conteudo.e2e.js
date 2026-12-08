// Celular: o que importa vem primeiro (números do Início, lista de Ganhos e gastos, soma de Contas e cartões numa linha).
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  await L.addCard(page, 'Nubank', 5000, 5, 12);
  const card = (await L.db(page)).cards[0];
  await L.patchDb(page, `
    u.accounts = [{id: 'a1', name: 'Nubank', initialBalance: 2500, baseDate: '2000-01-01', baseAt: 0, createdAt: 1}];
    for (let i = 0; i < 8; i++) u.transactions.push({id: 't' + i, type: 'expense', category: 'lazer', amount: 20 + i * 11, date: arg.m + '-0' + (1 + i), description: 'Gasto ' + i, paymentMethod: 'conta', accountId: 'a1', createdAt: i});
    u.transactions.push({id: 'c1', type: 'expense', category: 'lazer', amount: 300, date: arg.m + '-04', description: 'Compra no cartão', paymentMethod: 'cartao', cardId: arg.card, createdAt: 50});
  `, {m: L.monthKey(0), card: card.id});

  L.section('No computador: tudo como antes');
  await L.tab(page, 'dashboard'); await L.sleep(300);
  L.ok(await page.$eval('#monthKpis', e => getComputedStyle(e).display === 'none') && await page.$eval('#monthStatus .ms-numbers', e => getComputedStyle(e).display !== 'none'), 'o parágrafo com os números continua; os números grandes só aparecem no celular');

  await page.setViewport({width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2}); await L.sleep(300);
  L.section('Início');
  await L.tab(page, 'dashboard'); await L.sleep(300);
  const k = await page.evaluate(() => ({kpis: getComputedStyle(document.getElementById('monthKpis')).display, prose: getComputedStyle(document.querySelector('#monthStatus .ms-numbers')).display,
    cells: [...document.querySelectorAll('#monthKpis .mk')].map(e => { const r = e.getBoundingClientRect(), v = e.querySelector('.mk-val').getBoundingClientRect(); return {lbl: e.querySelector('.mk-lbl').textContent, inside: v.right <= r.right && v.left >= r.left}; })}));
  L.ok(k.kpis !== 'none' && k.prose === 'none', 'no celular, os números grandes no lugar do parágrafo');
  L.ok(k.cells.length >= 2 && k.cells[0].lbl === 'Sobra depois de pagar' && k.cells.every(c => c.inside), 'a sobra vem primeiro e todos os valores cabem nos quadros');

  L.section('Ganhos e gastos');
  await L.tab(page, 'lancamentos'); await L.sleep(400);
  const g = await page.evaluate(() => ({intro: getComputedStyle(document.querySelector('#tab-lancamentos > .tab-intro')).display, btn: getComputedStyle(document.querySelector('.tx-mobile-open')).display,
    row: document.querySelector('#txList .tx-row') ? Math.round(document.querySelector('#txList .tx-row').getBoundingClientRect().top) : -1, vh: innerHeight,
    notes: document.querySelector('.purchase-notes') ? document.querySelector('.purchase-notes').open : null}));
  L.ok(g.intro === 'none' && g.btn === 'none', 'sem o texto de ajuda e sem o botão repetido (o + do rodapé faz o lançamento)');
  L.ok(g.row > 0 && g.row < g.vh - 120, 'a primeira linha da lista aparece na primeira tela (' + g.row + ' de ' + g.vh + ' px)');

  L.section('Contas e cartões');
  await L.tab(page, 'cartoes'); await L.sleep(400);
  const w = await page.evaluate(() => ({boxes: [...document.querySelectorAll('.ws-eq .ws-box')].map(e => Math.round(e.getBoundingClientRect().top)), pdf: [...document.querySelectorAll('#walletSummary .ws-actions .btn')].map(e => Math.round(e.getBoundingClientRect().top)),
    over: [...document.querySelectorAll('.ws-eq .ws-box strong')].some(e => e.getBoundingClientRect().right > e.closest('.ws-box').getBoundingClientRect().right + 1),
    bank: document.querySelector('#bankList .bank-sec, #bankList .card, #secBanks') ? Math.round(document.querySelector('#secBanks').getBoundingClientRect().top) : -1, vh: innerHeight}));
  L.ok(w.boxes.length === 3 && new Set(w.boxes).size === 1, '“nas contas − faturas = sobra” numa linha só');
  L.ok(!w.over, 'e os valores cabem nas caixas');
  L.ok(w.pdf.length === 2 && w.pdf[0] === w.pdf[1], 'os dois PDFs ficam lado a lado');
  L.ok(w.bank > 0 && w.bank < w.vh - 150, 'o bloco de bancos e cartões já começa na primeira tela (' + w.bank + ' de ' + w.vh + ' px)');
  L.ok(await L.noHorizontalScroll(page), 'sem rolagem lateral');

  L.section('Valores grandes (6 dígitos) em tela estreita');
  await L.patchDb(page, `u.accounts[0].initialBalance = 123456.78; u.transactions.push({id: 'big', type: 'expense', category: 'lazer', amount: 9876.54, date: arg.m + '-03', description: 'Grande', paymentMethod: 'cartao', cardId: arg.card, createdAt: 60});`, {m: L.monthKey(0), card: card.id});
  await page.setViewport({width: 360, height: 740, isMobile: true, hasTouch: true, deviceScaleFactor: 2});
  await L.tab(page, 'dashboard'); await L.sleep(400);
  L.ok(await page.evaluate(() => [...document.querySelectorAll('#monthKpis .mk')].every(e => e.querySelector('.mk-val').getBoundingClientRect().right <= e.getBoundingClientRect().right + 1)), 'no Início os valores grandes cabem');
  await L.tab(page, 'cartoes'); await L.sleep(400);
  L.ok(await page.evaluate(() => [...document.querySelectorAll('.ws-eq .ws-box')].every(b => [...b.querySelectorAll('strong')].every(e => e.getBoundingClientRect().right <= b.getBoundingClientRect().right + 1 && e.getBoundingClientRect().left >= b.getBoundingClientRect().left - 1))), 'em Contas e cartões, os valores grandes cabem nas caixas (360 px)');
  L.ok(await L.noHorizontalScroll(page), 'sem rolagem lateral');

  L.section('Nenhuma informação abaixo de 12 px');
  await page.setViewport({width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2});
  for (const t of ['dashboard', 'lancamentos', 'cartoes', 'limites', 'metas', 'dividas', 'receber', 'conselhos', 'perfil']){
    await L.tab(page, t); await L.sleep(300);
    await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; }));
    const small = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => {
      if (!e.offsetParent || e.closest('.sr-only, .bell-badge') || e.classList.contains('sr-only')) return false;
      return [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1) && parseFloat(getComputedStyle(e).fontSize) < 11.99;
    }).map(e => (e.className || e.tagName) + ' ' + getComputedStyle(e).fontSize + ' «' + e.textContent.trim().slice(0, 20) + '»').slice(0, 4));
    L.ok(small.length === 0, t + ': letras de 12 px ou mais' + (small.length ? ' → ' + small.join(', ') : ''));
  }
});
