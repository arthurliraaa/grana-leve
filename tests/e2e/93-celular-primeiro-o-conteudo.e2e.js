// Celular: o que importa vem primeiro (números do Início, lista do Extrato, soma de Contas e cartões numa linha).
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

  // Os números principais do Início, e se cada um cabe no painel e está à vista.
  const heroNow = () => page.evaluate(() => {
    const box = document.getElementById('sumCard1').getBoundingClientRect();
    const fits = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= box.left && r.right <= Math.min(box.right, innerWidth) + 1; };
    const big = document.querySelector('#sumCard1 .sum-value'), vals = [big, ...document.querySelectorAll('#sumCard1 .hero-flow strong, #sumD1:not([hidden]) .sum-row strong')];
    return {text: document.getElementById('sumCard1').innerText.replace(/\s+/g, ' '), size: parseFloat(getComputedStyle(big).fontSize), bottom: document.querySelector('#sumCard1 .hero-flows').getBoundingClientRect().bottom, n: vals.length, fit: vals.every(fits), vh: innerHeight};
  });

  L.section('No computador');
  await L.tab(page, 'dashboard'); await L.sleep(300);
  let k = await heroNow();
  L.ok(/Quanto tenho R\$\s?2\.032,00/.test(k.text) && /Entrou em novembro R\$\s?0,00/.test(k.text) && /Saiu em novembro R\$\s?768,00/.test(k.text) && k.fit, 'o painel traz quanto há nas contas, o que entrou e o que saiu');

  await page.setViewport({width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2}); await L.sleep(300);
  L.section('Início');
  await L.tab(page, 'dashboard'); await L.sleep(300);
  k = await heroNow();
  L.ok(k.size >= 30 && k.bottom < k.vh / 2 && /R\$\s?2\.032,00/.test(k.text), 'no celular, o número grande e o que entrou e saiu ficam na metade de cima da tela (' + Math.round(k.bottom) + ' de ' + k.vh + ' px)');
  await page.click('[data-sum-more="1"]'); await L.sleep(150);
  k = await heroNow();
  L.ok(/Sobra depois de pagar o que falta R\$/.test(k.text) && k.n >= 5 && k.fit, 'a sobra depois de pagar está a um toque, em “Detalhes”, e todos os valores cabem');

  L.section('Extrato');
  await L.tab(page, 'lancamentos'); await L.sleep(400);
  const g = await page.evaluate(() => ({intro: getComputedStyle(document.querySelector('#tab-lancamentos > .tab-intro')).display, btn: getComputedStyle(document.querySelector('.tx-mobile-open')).display,
    row: document.querySelector('#txList .tx-row') ? Math.round(document.querySelector('#txList .tx-row').getBoundingClientRect().top) : -1, vh: innerHeight,
    notes: document.querySelector('.purchase-notes') ? document.querySelector('.purchase-notes').open : null}));
  L.ok(g.intro === 'none' && g.btn === 'none', 'sem o texto de ajuda e sem o botão repetido (o + do rodapé faz o lançamento)');
  L.ok(g.row > 0 && g.row < g.vh - 120, 'a primeira linha da lista aparece na primeira tela (' + g.row + ' de ' + g.vh + ' px)');

  L.section('Contas e cartões');
  await L.tab(page, 'cartoes'); await L.sleep(400);
  const w = await page.evaluate(() => ({boxes: [...document.querySelectorAll('.ws-eq .ws-box')].map(e => Math.round(e.getBoundingClientRect().top)), pdf: [...document.querySelectorAll('#cardsPdf .ws-actions .btn')].map(e => Math.round(e.getBoundingClientRect().top)),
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
  await page.click('[data-sum-more="1"]'); await L.sleep(150);
  k = await heroNow();
  L.ok(/R\$\s?122\.988,78/.test(k.text) && k.fit && k.n >= 5, 'no Início os valores grandes cabem');
  await L.tab(page, 'cartoes'); await L.sleep(400);
  L.ok(await page.evaluate(() => [...document.querySelectorAll('.ws-eq .ws-box')].every(b => [...b.querySelectorAll('strong')].every(e => e.getBoundingClientRect().right <= b.getBoundingClientRect().right + 1 && e.getBoundingClientRect().left >= b.getBoundingClientRect().left - 1))), 'em Contas e cartões, os valores grandes cabem nas caixas (360 px)');
  L.ok(await L.noHorizontalScroll(page), 'sem rolagem lateral');

  L.section('Tela de 340 px: nada colado nem tapado');
  await page.setViewport({width: 340, height: 740, isMobile: true, hasTouch: true, deviceScaleFactor: 2});
  const clash = sel => page.$$eval(sel, els => { const r = els.map(e => e.getBoundingClientRect()).filter(x => x.width > 0);
    return r.length < 2 || r.some((a, i) => a.left < 0 || a.right > innerWidth || r.slice(i + 1).some(b => a.left < b.right + 4 && b.left < a.right + 4 && a.top < b.bottom && b.top < a.bottom)); });
  await L.tab(page, 'lancamentos'); await L.sleep(300);
  L.ok(!(await clash('#tab-lanc .st-sums > div')), 'no Extrato, Entrou, Saiu e Diferença não se encostam');
  await L.dashSection(page, 'graficos');
  L.ok(!(await clash('#dashPrev, #dashNavLabel, #dashNavBadge, #dashNext')), 'em Relatórios, o mês e o selo “Este mês” não ficam embaixo das setas');
  await page.click('#dashNext'); await L.sleep(200);
  L.ok(!(await clash('#dashPrev, #dashNavLabel, #dashNavBadge, #dashNext')), 'nem com o selo maior, o da previsão');

  L.section('Nenhuma informação abaixo de 12 px');
  await page.setViewport({width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2});
  for (const t of ['dashboard', 'lancamentos', 'cartoes', 'limites', 'metas', 'dividas', 'receber', 'relatorios', 'conselhos', 'perfil']){
    await L.tab(page, t); await L.sleep(300);
    await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; }));
    const small = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => {
      if (!e.offsetParent || e.closest('.sr-only, .bell-badge') || e.classList.contains('sr-only')) return false;
      return [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1) && parseFloat(getComputedStyle(e).fontSize) < 11.99;
    }).map(e => (e.className || e.tagName) + ' ' + getComputedStyle(e).fontSize + ' «' + e.textContent.trim().slice(0, 20) + '»').slice(0, 4));
    L.ok(small.length === 0, t + ': letras de 12 px ou mais' + (small.length ? ' → ' + small.join(', ') : ''));
  }
});
