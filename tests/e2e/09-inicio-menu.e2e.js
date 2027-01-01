// Início com 3 cartões e +, menu lateral / barra inferior / Mais, urgência e categorias com emoji.
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  const card = n => '#sumCard' + n;

  L.section('Início: os três números, com o resto em Relatórios');
  const titles = await page.$$eval('#sumCard1 h3, #sumCard2 h3, #sumCard3 h3', els => els.map(e => e.textContent));
  L.ok(titles.join('|') === 'Quanto tenho|Gastos do mês|Próximos pagamentos', 'três cartões: Quanto tenho, Gastos do mês, Próximos pagamentos');
  L.ok(await page.$eval('#tab-relatorios', el => el.hidden) && !(await page.$('#tab-dashboard #dashDetails')), 'números e gráficos do mês ficam em Relatórios, fora do Início');
  L.ok(/Nada pendente/.test(await L.text(page, card(3))), 'sem compromissos: “Nada pendente”');
  await page.click('#dashDetailsBtn');
  await L.sleep(150);
  L.ok(!(await page.$eval('#tab-relatorios', el => el.hidden)) && await page.$eval('#statTiles', el => el.getBoundingClientRect().height > 0) && await page.evaluate(() => location.hash) === '#/relatorios', '“Ver os relatórios do mês” abre os números do mês');
  L.ok(await page.$eval('.sidenav [data-tab="relatorios"]', el => el.getAttribute('aria-current')) === 'page', 'o menu marca Relatórios');
  await page.goBack(); await L.sleep(150);
  L.ok(!(await page.$eval('#tab-dashboard', el => el.hidden)), 'e Voltar traz de volta ao Início');

  await L.tab(page, 'cartoes');
  await page.type('#accName', 'Nubank'); await page.type('#accBalance', '1000'); await page.click('#accountForm button[type=submit]'); await L.sleep(150);
  await L.tab(page, 'limites');
  await L.setVal(page, '[data-budget-cat="alimentacao"]', '400'); await L.setVal(page, '[data-budget-cat="transporte"]', '100'); await L.sleep(150);
  await L.addTx(page, {amount: 200, category: 'alimentacao', desc: 'Mercado'});
  await L.addTx(page, {amount: 50, category: 'transporte', desc: 'Uber'});
  await L.addTx(page, {amount: 30, category: 'lazer', desc: 'Cinema'});
  await L.tab(page, 'dashboard');
  L.ok(L.moneyOf(await L.text(page, card(1) + ' .sum-value')) === 720 && /Disponível hoje em 1 conta/.test(await L.text(page, card(1))), 'Quanto tenho = saldo das contas (720)');
  L.ok(L.moneyOf(await L.text(page, card(2) + ' .sum-value')) === 280 && /70% de R\$\s?400,00|56% de R\$\s?500,00/.test(await L.text(page, card(2))), 'Gastos do mês comparados com o planejado (56% de 500)');
  L.ok(await page.$(card(2) + ' .progress') !== null, 'barra do planejado aparece');
  await page.click('[data-sum-more="2"]'); await L.sleep(80);
  L.ok(await page.$eval('[data-sum-more="2"]', el => el.getAttribute('aria-expanded')) === 'true' && !(await page.$eval('#sumD2', el => el.hidden)), '+ abre os detalhes do cartão');
  L.ok(await page.evaluate(() => document.activeElement.getAttribute('data-sum-more')) === '2', 'foco continua no +');
  const rows = await page.$$eval('#sumD2 .bp-row', els => els.map(e => [...e.children].map(c => c.textContent.trim()).join(' | ')));
  L.ok(rows.some(r => /^Nubank \| R\$\s?280,00 \| R\$\s?0,00 \| R\$\s?0,00$/.test(r)) && rows.some(r => /^Total \| R\$\s?280,00/.test(r)), 'por banco: o que foi pago e o que falta no mês (Nubank: pagou 280, falta 0)');
  L.ok(/Nenhum pagamento pendente|Tudo pago neste mês/.test(await L.text(page, card(2))), 'sem nada pendente, diz que está tudo pago');
  await page.click('[data-sum-more="1"]'); await L.sleep(80);
  L.ok(/Nubank\s*R\$\s?720,00/.test(await L.text(page, '#sumD1')), 'detalhe de Quanto tenho lista as contas');
  await page.click('#sumD1 [data-go]'); await L.sleep(120);
  L.ok(!(await page.$eval('#tab-cartoes', el => el.hidden)), 'link do detalhe leva à área certa');

  L.section('Urgência em dívidas, a receber e metas');
  await L.tab(page, 'dividas');
  L.ok(await page.$eval('#debtUrgency', el => el.value) === 'media', 'nova dívida começa com urgência média');
  await page.type('#debtName', 'Cartão atrasado'); await page.type('#debtTotal', '900'); await page.type('#debtInstallment', '300');
  await page.click('#debtForm button[type=submit]'); await L.sleep(200);
  await page.type('#debtName', 'Empréstimo da tia'); await page.type('#debtTotal', '500');
  await L.setVal(page, '#debtUrgency', 'baixa');
  await page.click('#debtForm button[type=submit]'); await L.sleep(200);
  L.ok(await page.$eval('#debtUrgency', el => el.value) === 'media', 'depois de salvar, a urgência volta para média');
  let d = await L.db(page);
  const atrasado = d.debts.find(x => x.name === 'Cartão atrasado');
  L.ok(atrasado.urgency === 'media' && d.debts.find(x => x.name === 'Empréstimo da tia').urgency === 'baixa', 'urgência salva');
  await L.setVal(page, '[data-urgency="debts:' + atrasado.id + '"]', 'alta'); await L.sleep(200);
  d = await L.db(page);
  L.ok(d.debts.find(x => x.id === atrasado.id).urgency === 'alta', 'urgência muda direto no card');
  L.ok(/agora é alta/.test(await L.lastToast(page)), 'toast confirma a mudança');
  const order = await page.$$eval('#debtGrid .debt-card h4', els => els.map(e => e.textContent));
  L.ok(order[0] === 'Cartão atrasado' && order[order.length - 1] === 'Empréstimo da tia', 'mais urgente primeiro, menos urgente por último');
  L.ok(await page.$eval('[data-urgency="debts:' + atrasado.id + '"]', el => el.classList.contains('u-alta')), 'urgência alta fica destacada');
  await L.tab(page, 'dashboard');
  const first = card(3) + ' .pay-row:first-child';
  L.ok(/Cartão atrasado/.test(await L.text(page, first)) && /urgente/.test(await L.text(page, first)) && L.moneyOf(await L.text(page, first + ' .pay-amount')) === 300, 'Próximos pagamentos mostra a dívida urgente (parcela de 300)');

  await L.tab(page, 'receber');
  await page.type('#recvPerson', 'Maria'); await page.type('#recvTotal', '100'); await L.setVal(page, '#recvUrgency', 'baixa');
  await page.click('#recvForm button[type=submit]'); await L.sleep(200);
  await page.type('#recvPerson', 'João'); await page.type('#recvTotal', '80'); await L.setVal(page, '#recvUrgency', 'alta');
  await page.click('#recvForm button[type=submit]'); await L.sleep(200);
  L.ok((await page.$$eval('#recvGrid .person-info h4', els => els.map(e => e.textContent)))[0] === 'João', 'a receber: urgente primeiro');

  await L.tab(page, 'metas');
  await page.type('#goalName', 'Viagem'); await page.type('#goalTarget', '3000');
  await page.click('#goalForm button[type=submit]'); await L.sleep(200);
  await page.type('#goalName', 'Reserva de emergência'); await page.type('#goalTarget', '5000'); await L.setVal(page, '#goalUrgency', 'alta');
  await page.click('#goalForm button[type=submit]'); await L.sleep(200);
  L.ok((await page.$$eval('#goalGrid .goal-card h4', els => els.map(e => e.textContent)))[0] === 'Reserva de emergência', 'metas: urgente primeiro');
  d = await L.db(page);
  const viagem = d.goals.find(g => g.name === 'Viagem');
  await L.menuAction(page, '[data-goal-edit="' + viagem.id + '"]'); await L.sleep(150);
  L.ok(await page.$eval('#egUrgency', el => el.value) === 'media', 'editar meta mostra a urgência');
  await L.setVal(page, '#egUrgency', 'alta');
  await L.submitModal(page);
  L.ok((await L.db(page)).goals.find(g => g.id === viagem.id).urgency === 'alta', 'editar meta salva a urgência');

  L.section('Celular: barra inferior e “Mais”');
  await page.setViewport({width: 375, height: 800});
  await L.tab(page, 'dashboard');
  L.ok(await page.$eval('.sidenav', el => getComputedStyle(el).display) === 'none', 'menu lateral some no celular');
  const items = await page.$$eval('#bottomnav > *', els => els.map(e => (e.textContent || e.getAttribute('aria-label')).trim()));
  L.ok(items.join('|') === 'Início|Extrato|Novo lançamento|Cartões|Mais', 'barra: Início, Extrato, +, Cartões, Mais');
  await page.click('#bottomnav [data-tab="cartoes"]'); await L.sleep(120);
  L.ok(!(await page.$eval('#tab-cartoes', el => el.hidden)) && await page.$eval('#bottomnav [data-tab="cartoes"]', el => el.classList.contains('active')), 'barra abre Cartões e marca o item');
  await page.click('#moreBtn'); await L.sleep(150);
  L.ok(await L.modalTitle(page) === 'Mais', '“Mais” abre as outras áreas');
  L.ok(/Contas fixas.*Orçamento.*Metas.*Compromissos.*Relatórios.*Conselhos.*Aprenda.*Conexões.*Perfil e conta.*Seus dados e backup.*Tutorial.*Ajuda e sugestões.*Sair da conta/.test(await L.text(page, '#modalRoot')), 'lista todas as outras áreas, Seus dados, tutorial, ajuda e sair');
  await page.click('[data-more="metas"]'); await L.sleep(150);
  L.ok(!(await L.modalOpen(page)) && !(await page.$eval('#tab-metas', el => el.hidden)), 'escolher no “Mais” abre a área');
  L.ok(await page.$eval('#moreBtn', el => el.classList.contains('active')), '“Mais” fica marcado quando a área está nele');
  await page.click('#fabAdd'); await L.sleep(150);
  L.ok(await L.modalTitle(page) === 'Novo lançamento', '+ do centro abre o lançamento');
  await L.closeModal(page);
  for (const t of ['dashboard', 'dividas', 'receber', 'metas']){ await L.tab(page, t); L.ok(await L.noHorizontalScroll(page), t + ' cabe na tela'); }
  await page.click('#bottomnav [data-tab="dashboard"]'); await L.sleep(100);
  for (const n of [1, 2]) if (await page.$eval('#sumD' + n, e => e.hidden)) await page.click('[data-sum-more="' + n + '"]');
  await L.sleep(80);
  L.ok(await page.$eval('#sumD2', e => e.getBoundingClientRect().height > 0) && await page.$eval('#sumD1', e => e.getBoundingClientRect().height > 0), 'os detalhes abrem também no celular');
  L.ok(await L.noHorizontalScroll(page), 'cartão aberto cabe na tela');
});
