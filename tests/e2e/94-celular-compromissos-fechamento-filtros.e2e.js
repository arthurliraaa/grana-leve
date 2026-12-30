// Celular: primeiro uso calmo, avisos legíveis, filtros rápidos, Compromissos com a lista primeiro e o fechamento do mês.
import * as L from './lib.js';

L.run(async ({page}) => {
  const phone = {width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2};
  await page.setViewport(phone);
  await L.signup(page);
  await page.setViewport(phone);

  L.section('Primeiro gasto de quem acabou de começar');
  await page.$eval('#fabAdd', e => e.click()); await L.sleep(400);
  await page.type('#mAmount', '35'); await page.type('#mDesc', 'Mercado');
  await L.submitModal(page); await L.sleep(500);
  const toastW = await page.$eval('.toast', e => Math.round(e.getBoundingClientRect().width)).catch(() => 0);
  L.ok(toastW > 240, 'o aviso “Gasto registrado… Desfazer” tem largura de verdade, não de uma palavra por linha (' + toastW + ' px)');
  await L.tab(page, 'dashboard'); await L.sleep(400);
  const st = await L.text(page, '#monthStatus'), kp = await L.text(page, '#monthKpis');
  L.ok(/Neste mês saíram R\$\s?35,00/.test(st) && !/Atenção|vermelho/.test(st) && !/Saldo do mês/.test(kp), 'sem conta nem ganho: mostra só o que saiu, sem saldo negativo nem alerta vermelho');
  L.ok(/Gastos do mês/.test(kp) && !(await page.$('#monthKpis .neg-text')), 'e o número grande é o gasto do mês, sem vermelho');
  const qt = await L.text(page, '#summaryCards .sum-card:nth-child(1)');
  L.ok(/Quanto tenho\s*—/.test(qt) && /Cadastre uma conta/.test(qt) && !(await page.$('#summaryCards .sum-card:nth-child(1) .neg-text')), '“Quanto tenho” não mostra -R$ 35,00 em vermelho: pede a conta');

  L.section('Filtros rápidos na lista');
  await L.patchDb(page, `
    u.accounts = [{id: 'a1', name: 'Nubank', initialBalance: 1000, baseDate: '2000-01-01', baseAt: 0, createdAt: 1}];
    const d = arg.m + '-05';
    u.transactions.push({id: 'g1', type: 'expense', category: 'lazer', amount: 40, date: d, description: 'Cinema', paymentMethod: 'conta', accountId: 'a1', createdAt: 5});
    u.transactions.push({id: 'g2', type: 'expense', category: 'lazer', amount: 70, date: d, description: 'Loja no cartão', paymentMethod: 'cartao', cardId: arg.card, createdAt: 6});
    u.transactions.push({id: 'r1', type: 'income', category: 'salario', amount: 2000, date: d, description: 'Salário', accountId: 'a1', createdAt: 7});
  `, {m: L.monthKey(0), card: 'card-x'});
  await L.tab(page, 'lancamentos'); await L.sleep(500);
  const list = () => L.text(page, '#txList');
  const chips = () => page.$$eval('[data-quick]', bs => bs.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.getAttribute('data-quick')));
  L.ok((await chips()).join() === 'all', 'começa em “Tudo”');
  for (const w of [390, 360]){
    await page.setViewport({...phone, width: w}); await L.sleep(250);
    L.ok(await page.$$eval('.tx-quick .chip', bs => new Set(bs.map(b => Math.round(b.getBoundingClientRect().top))).size === 1 && bs.every(b => b.getBoundingClientRect().right <= innerWidth)), 'os quatro botões cabem numa linha só em ' + w + ' px');
  }
  await page.setViewport(phone);
  await page.$eval('[data-quick="expense"]', e => e.click()); await L.sleep(250);
  let t = await list();
  L.ok(/Cinema/.test(t) && !/Salário/.test(t) && (await chips()).join() === 'expense', '“Gastos” mostra só os gastos e fica marcado');
  await page.$eval('[data-quick="income"]', e => e.click()); await L.sleep(250);
  t = await list();
  L.ok(/Salário/.test(t) && !/Cinema/.test(t) && (await chips()).join() === 'income', '“Ganhos” mostra só os ganhos');
  await page.$eval('[data-quick="card"]', e => e.click()); await L.sleep(250);
  t = await list();
  L.ok(/Loja no cartão/.test(t) && !/Cinema/.test(t) && !/Salário/.test(t) && (await chips()).join() === 'card', '“No cartão” mostra só as compras no cartão');
  await page.$eval('[data-quick="all"]', e => e.click()); await L.sleep(250);
  t = await list();
  L.ok(/Cinema/.test(t) && /Salário/.test(t) && /Loja no cartão/.test(t), '“Tudo” volta a mostrar tudo');
  await page.$eval('#txFilterBtn', e => e.click());
  await page.select('#txFilterCat', 'lazer'); await page.$eval('#txFilterCat', e => e.dispatchEvent(new Event('change', {bubbles: true}))); await L.sleep(250);
  L.ok((await chips()).length === 0, 'com um filtro do painel (categoria), nenhum botão rápido fica marcado');
  await page.select('#txFilterCat', 'all'); await page.$eval('#txFilterCat', e => e.dispatchEvent(new Event('change', {bubbles: true}))); await L.sleep(200);

  L.section('Compromissos: a lista primeiro');
  await L.patchDb(page, `
    u.debts = [{id: 'd1', name: 'Empréstimo pessoal', creditor: 'Banco Alfa', totalAmount: 2000, paidAmount: 400, monthlyPayment: 200, kind: 'pessoal', urgency: 'media', createdAt: 1}];
    u.receivables = [{id: 'r9', person: 'Maria Souza', kind: 'combinado', description: 'Jantar', totalAmount: 300, receivedAmount: 50, dueDate: arg.m + '-20', urgency: 'media', createdAt: 1}];
  `, {m: L.monthKey(0)});
  await L.tab(page, 'dividas'); await L.sleep(500);
  const comp = async sub => page.evaluate(sub => ({intro: getComputedStyle(document.querySelector('#tab-' + sub + ' > .tab-intro')).display, toggle: getComputedStyle(document.querySelector('#tab-' + sub + ' .form-toggle')).display,
    form: getComputedStyle(document.querySelector('#tab-' + sub + ' .collapsible-form')).display, firstCard: Math.round(document.querySelector('#tab-' + sub + ' .debt-grid > *').getBoundingClientRect().top), vh: innerHeight}), sub);
  let c = await comp('dividas');
  L.ok(c.intro === 'none' && c.toggle !== 'none' && c.form === 'none', 'Eu devo: sem texto de ajuda, com o botão “Nova dívida” e o formulário recolhido');
  L.ok(c.firstCard > 0 && c.firstCard < c.vh - 150, 'a primeira dívida aparece na primeira tela (' + c.firstCard + ' de ' + c.vh + ' px)');
  await page.$eval('[data-toggle-form="debtFormCard"]', e => e.click()); await L.sleep(400);
  L.ok(await page.$eval('#debtFormCard', e => getComputedStyle(e).display !== 'none') && await page.$eval('[data-toggle-form="debtFormCard"]', e => e.getAttribute('aria-expanded') === 'true'), 'o botão abre o formulário');
  await page.type('#debtName', 'Dívida nova'); await L.setVal(page, '#debtTotal', '500');
  await page.$eval('#debtForm button[type=submit]', e => e.click()); await L.sleep(600);
  L.ok(await page.$eval('#debtFormCard', e => getComputedStyle(e).display === 'none') && /Dívida nova/.test(await L.text(page, '#debtGrid')), 'depois de adicionar, o formulário se recolhe e a dívida aparece na lista');
  await L.tab(page, 'receber'); await L.sleep(400);
  c = await comp('receber');
  L.ok(c.toggle !== 'none' && c.form === 'none' && c.firstCard < c.vh - 150, 'Me devem: igual (botão, formulário recolhido, lista na primeira tela)');
  L.ok(await L.noHorizontalScroll(page), 'sem rolagem lateral');
  await page.setViewport({width: 1200, height: 900});
  await L.tab(page, 'dividas'); await L.sleep(300);
  L.ok(await page.$eval('#debtFormCard', e => getComputedStyle(e).display === 'none') && await page.$eval('#tab-dividas .form-toggle', e => getComputedStyle(e).display !== 'none'), 'no computador também: formulário recolhido e botão à vista');
  await page.setViewport(phone);

  L.section('Fechamento do mês');
  await page.evaluateOnNewDocument(() => { const D = Date, off = -10 * 86400000; window.Date = class extends D { constructor(...a){ if (a.length) super(...a); else super(D.now() + off); } static now(){ return D.now() + off; } }; });
  await L.patchDb(page, `
    u.transactions = [];
    const t = (id, type, amount, date, cat, description) => u.transactions.push({id, type, amount, date, category: cat, description, paymentMethod: type === 'expense' ? 'conta' : null, accountId: 'a1', createdAt: 1});
    t('s1', 'income', 3000, '2026-09-05', 'salario', 'Salário'); t('m1', 'expense', 600, '2026-09-10', 'alimentacao', 'Mercado'); t('u1', 'expense', 300, '2026-09-12', 'transporte', 'Uber');
    t('s2', 'income', 3000, '2026-10-05', 'salario', 'Salário'); t('m2', 'expense', 800, '2026-10-10', 'alimentacao', 'Mercado'); t('u2', 'expense', 200, '2026-10-12', 'transporte', 'Uber'); t('c2', 'expense', 100, '2026-10-20', 'lazer', 'Cinema');
  `, {});
  await L.reload(page); await L.tab(page, 'dashboard'); await L.sleep(600);
  if (await L.modalOpen(page)) await L.closeModal(page);
  L.ok(!(await page.$eval('#closingCard', e => e.hidden)) && /Seu mês de outubro fechou: sobrou R\$\s?1\.900,00/.test(await L.text(page, '#closingCard')), 'nos primeiros dias do mês, aviso de que outubro fechou e quanto sobrou');
  await page.$eval('#closingCard [data-closing-open]', e => e.click()); await L.sleep(600);
  const body = await L.text(page, '#modalRoot');
  L.ok(/Fechamento de outubro de 2026/.test(await L.modalTitle(page)) && /Sobrou\s*R\$\s?1\.900,00/.test(body), 'o resumo abre com o que sobrou');
  L.ok(/Você ficou com 63% do que entrou/.test(body) && /22% a mais do que em setembro \(R\$\s?900,00\)/.test(body), 'diz quanto ficou e como foi em relação a setembro');
  L.ok(/Para onde foi/.test(body) && /Alimentação[\s\S]*R\$\s?800,00/.test(body) && /Maior gasto[\s\S]*Mercado[\s\S]*R\$\s?800,00/.test(body), 'mostra para onde foi e o maior gasto');
  await L.submitModal(page); await L.sleep(600);
  L.ok(/outubro de 2026/.test(await L.text(page, '#txMonthLabel')), '“Ver os lançamentos de outubro” leva à lista daquele mês');
  await L.tab(page, 'dashboard'); await L.sleep(400);
  L.ok(await page.$eval('#closingCard', e => e.hidden), 'depois de ver, o aviso some');
  await page.$eval('#dashDetailsBtn', e => e.click()); await L.sleep(200);
  await page.$eval('#dashSecBtn-analises', e => e.click()); await L.sleep(300);
  await page.$eval('#dashSec-analises [data-closing-open]', e => e.click()); await L.sleep(600);
  L.ok(/Fechamento de outubro/.test(await L.modalTitle(page) || ''), 'o resumo também abre por “Comparação com o mês anterior”');
  await L.closeModal(page);
});
