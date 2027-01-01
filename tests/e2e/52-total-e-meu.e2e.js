// Total × realmente meu: o que sai de verdade (inclusive o de outras pessoas) e a parte que é minha,
// com a mesma regra no resumo, nos quadros, no gráfico, na lista e nos tooltips.
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  await L.addCard(page, 'Itaú', 5000, 3, 10);
  const card = (await L.db(page)).cards[0];
  const today = L.dayOffset(0);
  await L.patchDb(page, `
    u.accounts = [{id: 'a1', name: 'Nubank', initialBalance: 3000, baseDate: '2000-01-01', baseAt: 0, createdAt: 1}];
    const t = (id, o) => u.transactions.push(Object.assign({id, type: 'expense', category: 'lazer', date: arg.today, description: id, createdAt: 1}, o));
    t('salario', {type: 'income', amount: 1000, category: 'salario', paymentMethod: null, accountId: 'a1'});
    t('meu', {amount: 200, paymentMethod: 'conta', accountId: 'a1'});
    t('maria', {amount: 300, paymentMethod: 'conta', accountId: 'a1', forOther: {person: 'Maria', receivableId: 'r1'}});
    t('jantar', {amount: 400, category: 'alimentacao', paymentMethod: 'conta', accountId: 'a1', split: {total: 400, mine: 100, people: [{person: 'João', amount: 300}]}});
    // Fatura antiga e ainda não paga: 100 meus + 300 de outra pessoa (vence/venceu até este mês).
    t('c1', {amount: 100, date: arg.old, paymentMethod: 'cartao', cardId: arg.card});
    t('c2', {amount: 300, date: arg.old, paymentMethod: 'cartao', cardId: arg.card, forOther: {person: 'Maria', receivableId: 'r2'}});
  `, {today, old: L.monthKey(-2) + '-15', card: card.id});
  await L.tab(page, 'dashboard');
  const have = L.moneyOf((/Você tem (R\$\s?[\d.,]+) nas contas/.exec(await L.text(page, '#monthStatus')) || [])[1]);
  L.ok(have === 3100, 'o resumo diz quanto há nas contas (3.000 + 1.000 − 900)');

  const hero = await L.text(page, '#sumCard1');
  L.ok(L.moneyOf(await L.text(page, '#sumCard1 .sum-value')) === 3100 && /Saiu em novembro\s*R\$\s?900,00/.test(hero), 'à vista no Início: 3.100 nas contas e 900 que saíram');
  await page.click('[data-sum-more="1"]'); await L.sleep(100);
  const more1 = await page.$eval('#sumD1', e => e.innerText.replace(/\s+/g, ' '));
  L.ok(/Sobra depois de pagar o que falta\s*R\$\s?2\.700,00/.test(more1) && /E se te devolverem\s*R\$\s?3\.000,00/.test(more1), 'em “Detalhes”, os dois saldos: 2.700, ou 3.000 se te devolverem');
  await page.click('#sumD1 [data-explain]'); await L.sleep(200);
  L.ok(await L.modalTitle(page) === 'Os dois saldos', 'e a explicação dos dois saldos');
  await L.closeModal(page);

  L.section('Resumo do mês');
  const status = await L.text(page, '#monthStatus');
  L.ok(/saíram R\$\s?900,00 \(R\$\s?300,00 seus\)/.test(status), 'saíram 900 no total (300 seus)');
  L.ok(/sobram R\$\s?2\.700,00, ou R\$\s?3\.000,00 se te devolverem/.test(status), 'dois saldos numa frase curta: 3.100 − 400, ou 3.100 − 100 se te devolverem');
  await page.$eval('#monthStatus [data-explain]', el => el.click()); await L.sleep(200);
  L.ok(await L.modalTitle(page) === 'Os dois saldos' && /Se te devolverem/.test(await L.text(page, '#modalRoot')), 'o “i” explica os dois saldos');
  await L.closeModal(page);
  const tile = async l => page.evaluate(x => { const t = [...document.querySelectorAll('#statTiles .tile')].find(e => e.querySelector('.tile-lbl').firstChild.textContent.trim() === x); return t ? {text: t.textContent.replace(/\s+/g, ' ').trim(), val: (t.querySelector('.tile-val') || {}).textContent || ''} : null; }, l);
  let g = await tile('Gastos do mês');
  L.ok(L.moneyOf(g.val) === 900 && /Seus\s*R\$\s?300,00/.test(g.text) && /Outras pessoas\s*R\$\s?600,00/.test(g.text), 'Gastos do mês: total 900, seus 300 e de outras pessoas 600');
  const f = await tile('Falta pagar');
  L.ok(L.moneyOf(f.val) === 400 && /Desse total, seu\s*R\$\s?100,00/.test(f.text), 'Falta pagar: o total da fatura (400) e quanto é seu (100)');
  const s = await tile('Saldo do mês');
  L.ok(/Se ninguém devolver\s*R\$\s?2\.700,00/.test(s.text) && /Se te devolverem\s*R\$\s?3\.000,00/.test(s.text), 'Saldo do mês: duas opções');
  const g1 = await tile('Ganhos do mês');
  L.ok(L.moneyOf(g1.val) === 1000 && /^Ganhos do mês\s*R\$\s?1\.000,00\s*Nas contas hoje\s*R\$\s?3\.100,00$/.test(g1.text), 'Ganhos do mês: o valor e quanto há nas contas hoje');

  await L.dashSection(page, 'numeros');
  const gaps = await page.$$eval('#statTiles .tile', els => els.filter(t => t.querySelector('.tile-val') && t.getBoundingClientRect().height > 0).map(t => t.querySelector('.tile-val').getBoundingClientRect().top - t.querySelector('.tile-lbl').getBoundingClientRect().bottom));
  L.ok(gaps.length >= 3 && gaps.every(g => g < 12), 'em todos os quadros o valor fica logo abaixo do rótulo (sem espaço em branco no meio)');

  L.section('Gráficos: barras na largura toda, rosca embaixo, sem espaço vazio');
  await L.dashSection(page, 'graficos');
  const geo = await page.evaluate(() => {
    const card = id => document.getElementById(id).closest('.card'), h = e => Math.round(e.getBoundingClientRect().height);
    const bar = card('barWrap'), donut = card('donutWrap'), rect = e => e.getBoundingClientRect(), stats = bar.querySelector('.chart-note.figs'), last = bar.querySelector('.legend');
    const inv = document.getElementById('invSplitCard'), cd = document.getElementById('creditDebitCard');
    return {wide: Math.abs(rect(bar).width - rect(bar.parentElement).width), order: rect(donut).top - rect(bar).bottom, figs: rect(bar.querySelector('.bar-svg')).top - rect(stats).bottom, gap: Math.round(rect(bar).bottom - rect(last).bottom), inv: h(inv), cd: h(cd)};
  });
  L.ok(geo.wide <= 1 && geo.order >= 0, 'as barras ocupam a largura toda e a rosca fica embaixo');
  L.ok(geo.figs >= 0 && geo.gap < 40, 'o resumo do mês fica acima das barras e o cartão termina na legenda, sem vazio embaixo (' + geo.gap + ' px)');
  L.ok(Math.abs(geo.inv - geo.cd) <= 3, 'faturas e crédito × débito têm a mesma altura');

  L.section('Gastos do mês (cartão do Início)');
  await L.tab(page, 'dashboard');
  const c2 = '#sumCard2';
  L.ok(L.moneyOf(await L.text(page, c2 + ' .sum-value')) === 900 && /Realmente seus: R\$\s?300,00/.test(await L.text(page, c2)) && /Falta pagar R\$\s?400,00 neste mês, dos quais R\$\s?100,00 são seus/.test(await L.text(page, c2)), 'o cartão traz o total, o que é realmente seu e o que falta pagar');
  await page.click('[data-sum-more="2"]'); await L.sleep(150);
  const heads = await page.$$eval('#sumD2 .bp-head [role=columnheader]', els => els.map(e => e.textContent));
  L.ok(heads.join('|') === 'Banco|Pago|Falta|Seu', 'tabela por banco: Banco, Pago, Falta, Seu');
  const rows = await page.$$eval('#sumD2 .bp-row', els => els.map(e => [...e.children].map(c => c.textContent.trim()).join(' | ')));
  L.ok(rows.some(r => /^Itaú \| R\$\s?0,00 \| R\$\s?400,00 \| R\$\s?100,00$/.test(r)) && rows.some(r => /^Nubank \| R\$\s?900,00 \| R\$\s?0,00 \| R\$\s?0,00$/.test(r)), 'por banco: Itaú falta 400 e 100 é seu; Nubank pagou 900');
  L.ok(/realmente sua/.test(await L.text(page, '#sumD2 .sum-explain')), 'explica o que significa “Seu”');
  await page.click('[data-sum-more="2"]'); await L.sleep(100);

  L.section('Gráfico por categoria: Tudo × Somente meus gastos');
  await L.dashSection(page, 'graficos');
  await page.$eval('#donutWrap', el => el.scrollIntoView({block: 'center'})); await L.sleep(200);
  L.ok(await page.$eval('[data-donut-scope="all"]', el => el.getAttribute('aria-pressed')) === 'true' && /R\$\s?900,00/.test(await L.text(page, '#donutWrap .donut-svg')), 'começa em “Tudo”: 900 no centro');
  await page.$eval('[data-donut-scope="mine"]', el => el.click()); await L.sleep(250);
  L.ok(await page.$eval('[data-donut-scope="mine"]', el => el.getAttribute('aria-pressed')) === 'true' && /R\$\s?300,00/.test(await L.text(page, '#donutWrap .donut-svg')) && /Seus gastos/.test(await L.text(page, '#donutWrap .donut-svg')), '“Somente meus gastos”: 300 no centro');
  const catTxt = await L.text(page, '#donutWrap .cat-rank');
  L.ok(/Lazer.*R\$\s?200,00/.test(catTxt) && /Alimentação.*R\$\s?100,00/.test(catTxt), 'categorias mudam: lazer 200 e alimentação 100');
  await page.$eval('[data-donut-scope="all"]', el => el.click()); await L.sleep(250);
  L.ok(/Alimentação.*R\$\s?400,00/.test(await L.text(page, '#donutWrap .cat-rank')), 'voltando a “Tudo”: alimentação 400');

  L.section('Tooltip claro e perto do ponteiro');
  // Um ponto em cima do anel, logo depois do topo (onde começa a maior categoria).
  const seg = await page.$eval('#donutWrap .donut-svg', el => { const r = el.getBoundingClientRect(); return {x: r.left + r.width * 0.58, y: r.top + r.height * 0.1}; });
  await page.mouse.move(seg.x, seg.y); await L.sleep(150);
  const tip = await page.$eval('#donutWrap .chart-tooltip:not([hidden])', el => { const r = el.getBoundingClientRect(); return {text: el.textContent, left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth}; }).catch(() => null);
  L.ok(tip && /Total: R\$/.test(tip.text) && /Seus: R\$/.test(tip.text) && /De outras pessoas: R\$/.test(tip.text), 'o tooltip traz título, total, seus e de outras pessoas');
  L.ok(tip && tip.left >= 0 && tip.right <= tip.vw && Math.abs(tip.bottom - seg.y) < 90 || (tip && Math.abs(tip.top - seg.y) < 90), 'e aparece junto do ponteiro, dentro da tela');
  await page.mouse.move(5, 5);

  L.section('Legenda e frase do gráfico de barras');
  L.ok(/Gastos R\$\s?900,00 seus R\$\s?300,00/.test(await L.text(page, '#barWrap .chart-note')) && /se te devolverem/.test(await L.text(page, '#barWrap .chart-note')), 'frase: gastos 900 (seus 300), saldo e saldo só com os seus gastos');

  L.section('Contas e cartões');
  await L.tab(page, 'cartoes');
  const ws = await L.text(page, '#walletSummary');
  L.ok(/Faturas a pagar\s*R\$\s?400,00\s*Desse total, seu: R\$\s?100,00/.test(ws) && /Sobra depois de pagar\s*i?\s*Se ninguém devolver\s*R\$\s?2\.700,00\s*Se te devolverem\s*R\$\s?3\.000,00/.test(ws), 'faturas a pagar: total 400 e quanto é seu; sobra em duas opções: 2.700 com a fatura total e 3.000 só com a minha parte');

  L.section('Lista de lançamentos');
  await L.tab(page, 'lancamentos');
  L.ok(/gastos R\$\s?900,00 \(seus R\$\s?300,00 · de outras pessoas R\$\s?600,00\)/.test(await L.text(page, '#txSummary')), 'resumo da lista: total, seus e de outras pessoas');

  L.section('Fatura paga em parte: o que se paga abate primeiro a sua parte');
  const key = await page.evaluate(async (c, d) => { const {invoiceKeyFor} = await import('/js/domain/cards.js'); return invoiceKeyFor(d, c); }, card, L.monthKey(-2) + '-15');
  await L.patchDb(page, `u.cards[0].invoiceAdvances = {[arg.key]: [{id: 'ad1', amount: 40, date: arg.today}]};`, {key, today});
  await L.tab(page, 'dashboard'); await L.sleep(200);
  const f1 = await tile('Falta pagar');
  L.ok(L.moneyOf(f1.val) === 360 && /Desse total, seu\s*R\$\s?60,00/.test(f1.text), 'pagou 40 de 400: falta 360, dos quais 60 são seus');
  await L.patchDb(page, `u.cards[0].invoiceAdvances = {[arg.key]: [{id: 'ad1', amount: 100, date: arg.today}]};`, {key, today});
  await L.tab(page, 'dashboard'); await L.sleep(200);
  const f2 = await tile('Falta pagar');
  L.ok(L.moneyOf(f2.val) === 300 && /Desse total, seu\s*R\$\s?0,00/.test(f2.text) && /Outras pessoas\s*R\$\s?300,00/.test(f2.text), 'pagou a sua parte (100): falta 300, nada seu, tudo de outras pessoas');
  const c2b = await L.text(page, '#sumCard2');
  L.ok(/Falta pagar R\$\s?300,00 neste mês, dos quais R\$\s?0,00 são seus/.test(c2b), 'a frase do cartão de gastos acompanha');
  await page.click('[data-sum-more="2"]'); await L.sleep(150);
  const rows2 = await page.$$eval('#sumD2 .bp-row', els => els.map(e => [...e.children].map(c => c.textContent.trim()).join(' | ')));
  L.ok(rows2.some(r => /^Itaú \| R\$\s?[\d.,]+ \| R\$\s?300,00 \| R\$\s?0,00$/.test(r)), 'por banco: Itaú falta 300 e nada disso é seu');
  await page.click('[data-sum-more="2"]'); await L.sleep(100);
  // O pagamento aqui não saiu de conta, então o saldo segue 3.100; falta 300, que Maria ainda vai devolver.
  const st2 = await L.text(page, '#monthStatus');
  L.ok(/ainda faltam R\$\s?300,00 para pagar, então sobram R\$\s?2\.800,00, ou R\$\s?3\.100,00 se te devolverem/.test(st2), 'a frase do Início se atualiza com o pagamento');
  await L.tab(page, 'cartoes'); await L.sleep(200);
  L.ok(/Faturas a pagar\s*R\$\s?300,00\s*Desse total, seu: R\$\s?0,00/.test(await L.text(page, '#walletSummary')), 'Contas e cartões mostra o mesmo');
  L.section('Pagamento com dinheiro de outras pessoas e devolução já recebida');
  await L.patchDb(page, `u.cards[0].invoiceAdvances = {[arg.key]: [{id: 'ad1', amount: 150, date: arg.today, covers: 'others'}]};`, {key, today});
  await L.tab(page, 'dashboard'); await L.sleep(200);
  const f3 = await tile('Falta pagar');
  L.ok(L.moneyOf(f3.val) === 250 && /Desse total, seu\s*R\$\s?100,00/.test(f3.text), 'pagou 150 com dinheiro dos outros: falta 250, e os seus 100 continuam');
  await L.patchDb(page, `u.cards[0].invoiceAdvances = {};
    u.receivables = [{id: 'r2', person: 'Maria', kind: 'cartao', totalAmount: 300, receivedAmount: 300, linked: true, createdAt: 1, payments: [{id: 'p1', date: arg.today, amount: 300, accountId: 'a1', asIncome: false, txId: 'dev'}]}];
    u.transactions.push({id: 'dev', type: 'income', refund: true, amount: 300, category: 'recebimento', date: arg.today, accountId: 'a1', receivableId: 'r2', createdAt: 5});`, {today});
  await L.tab(page, 'dashboard'); await L.sleep(200);
  const s4 = await tile('Saldo do mês');
  L.ok(/R\$\s?3\.000,00/.test(s4.text) && !/R\$\s?3\.300,00/.test(s4.text), 'Maria já devolveu para a conta (saldo 3.400): paga a fatura de 400 e sobram 3.000, sem contar os 300 duas vezes');
  await L.patchDb(page, `u.transactions = u.transactions.filter(t => t.id !== 'dev');`);
  await L.patchDb(page, `u.receivables = [];`);
  await L.patchDb(page, `u.cards[0].invoiceAdvances = {};`);

  L.section('Celular');
  await page.setViewport({width: 375, height: 800});
  for (const t of ['dashboard', 'lancamentos', 'cartoes']){ await L.tab(page, t); await L.sleep(150); L.ok(await L.noHorizontalScroll(page), t + ' cabe na tela'); }
  await L.tab(page, 'lancamentos'); await L.sleep(150);
  const overlap = await page.$$eval('#txList .tx-row', rows => rows.some(r => {
    const a = r.querySelector('.tx-amount').getBoundingClientRect();
    return [...r.querySelectorAll('.tx-tag, .tx-name, .tx-meta')].some(e => { const b = e.getBoundingClientRect(); return b.width > 0 && !(b.right <= a.left + 1 || b.left >= a.right - 1 || b.bottom <= a.top + 1 || b.top >= a.bottom - 1); });
  }));
  L.ok(!overlap, 'no celular o valor não fica por cima do nome nem das etiquetas');
  L.ok(await page.$eval('#txSummary', el => /manual|none/.test(getComputedStyle(el).hyphens)), 'o resumo não corta palavras com hífen');

  L.section('Celular: listas do cartão abrem numa janela');
  await L.patchDb(page, `u.transactions.push({id: 'hoje1', type: 'expense', amount: 20, category: 'lazer', date: arg.today, description: 'Lanche no cartão', createdAt: 9, paymentMethod: 'cartao', cardId: arg.card});`, {today, card: card.id});
  await L.tab(page, 'cartoes'); await L.sleep(200);
  await page.$eval('#bankList .credit-card details[data-pop] summary', el => el.click()); await L.sleep(250);
  L.ok(/Compras desta fatura \(\d+\)/.test(await L.modalTitle(page) || '') && /Lanche no cartão/.test(await L.text(page, '#modalRoot .pop-body')), 'no celular, “Compras desta fatura” abre numa janela com as compras');
  L.ok(await page.$eval('#bankList .credit-card details[data-pop]', el => !el.open), 'e a lista dentro do cartão continua recolhida');
  await L.closeModal(page);

  L.section('Celular: menus e centralização');
  const centered = async sel => page.$eval(sel, el => { const r = el.getBoundingClientRect(); return Math.abs((r.left + r.right) / 2 - innerWidth / 2) <= 3; });
  await L.tab(page, 'lancamentos'); await L.sleep(150);
  L.ok(await centered('#tab-lancamentos .segmented.seg-wide'), '“Lançamentos | Contas fixas” fica centralizado');
  L.ok(await centered('.tx-views'), '“Lista | Calendário | Ano” fica centralizado');
  await L.tab(page, 'cartoes'); await L.sleep(150);
  L.ok(await page.$eval('.ws-box', el => getComputedStyle(el).textAlign) === 'center', 'as caixas do resumo de Contas e cartões têm o texto centralizado');
  // No celular o menu ⋯ abre como folha de baixo (janela “Mais ações”), inteira dentro da tela.
  await page.$eval('#bankList .card-menu > summary', el => el.click()); await L.sleep(300);
  const sheet = await page.$eval('#modalRoot .modal', el => { const r = el.getBoundingClientRect(); return {l: r.left, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight}; }).catch(() => null);
  L.ok(/Mais ações/.test(await L.modalTitle(page) || '') && sheet && sheet.l >= 0 && sheet.r <= sheet.vw && sheet.b <= sheet.vh + 1, 'o menu ⋯ da conta abre como folha, inteira dentro da tela');
  await L.closeModal(page);
  await page.$eval('#moreBtn', el => el.click()); await L.sleep(250);
  // Áreas em cartões e, embaixo, as ações em linhas (tutorial, ajuda…): em cada grupo, tudo alinhado igual e sem passar da borda.
  const items = await page.evaluate(() => [['.more-menu .more-item', '.tone, .more-name'], ['.more-rows .more-row', '.ico, span']].map(([sel, inner]) => [...document.querySelectorAll(sel)].map(e => {
    const r = e.getBoundingClientRect(), parts = [...e.querySelectorAll(inner)].map(x => x.getBoundingClientRect());
    return {start: Math.round(parts[0].left - r.left), inside: parts.every(p => p.left >= r.left && p.right <= r.right + 1 && p.top >= r.top && p.bottom <= r.bottom + 1)};
  })));
  L.ok(items[0].length >= 9 && items[1].length >= 5 && items.every(g => g.every(x => x.inside && x.start === g[0].start)), 'os itens do “Mais” (inclusive tutorial e ajuda) ficam alinhados entre si e cabem nos quadros');
});
