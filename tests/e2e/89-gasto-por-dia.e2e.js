// “Quanto posso gastar por dia” até o próximo salário, e o atalho “Anotar gasto” do ícone do app (#/anotar).
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  const hidden = () => page.$eval('#dailyCard', e => e.hidden);
  L.section('Sem contas');
  L.ok(await hidden(), 'sem contas cadastradas o quadro não aparece');

  L.section('Com salário previsto');
  await L.addCard(page, 'Inter', 9000, 28, 5);
  const card = (await L.db(page)).cards[0];
  // Relógio dos testes: 17/11. Salário no dia 27 (10 dias). Antes dele: fatura atrasada 500 (200 de outra pessoa), conta fixa 100 e gasto agendado 100.
  await L.patchDb(page, `
    u.accounts = [{id: 'a1', name: 'Nubank', initialBalance: 2000, baseDate: '2000-01-01', baseAt: 0, createdAt: 1}];
    const t = (id, o) => u.transactions.push(Object.assign({id, type: 'expense', category: 'lazer', description: id, createdAt: 1}, o));
    t('meu', {amount: 300, date: arg.old, paymentMethod: 'cartao', cardId: arg.card});
    t('dela', {amount: 200, date: arg.old, paymentMethod: 'cartao', cardId: arg.card, forOther: {person: 'Maria', receivableId: 'r1'}});
    t('Dentista', {amount: 100, date: arg.soon, paymentMethod: 'conta', accountId: 'a1'});
    u.bills = [{id: 'b1', name: 'Internet', amount: 100, dueDay: 25, every: 1, startMonth: arg.month, pay: 'conta', category: 'moradia', createdAt: Date.now()}];
    u.receivables = [{id: 'r1', person: 'Maria', kind: 'cartao', totalAmount: 200, receivedAmount: 0, linked: true, createdAt: 1}];
    u.forecasts = [{id: 'f1', description: 'Salário', amount: 3000, date: arg.pay, recurring: true, category: 'salario', received: {}, createdAt: 1}];
  `, {old: L.monthKey(-1) + '-10', soon: L.dayOffset(3), pay: L.monthKey(0) + '-27', month: L.monthKey(0), card: card.id});
  await L.tab(page, 'dashboard'); await L.sleep(300);
  let txt = await L.text(page, '#dailyCard');
  L.ok(!(await hidden()) && /Você pode gastar R\$\s?130,00 por dia/.test(txt), '2.000 − 700 que vencem antes = 1.300, em 10 dias: R$ 130 por dia');
  L.ok(/Até 27\/11, quando cai o salário \(10 dias\)/.test(txt) && /Sobra\s*R\$\s?1\.300,00/.test(txt), 'diz até quando, quantos dias e quanto sobra');
  L.ok(/Se te devolverem: R\$\s?150,00 por dia/.test(txt), 'e quanto fica se a Maria devolver');
  await page.$eval('#dailyCard summary', e => e.click()); await L.sleep(150);
  const items = await page.$$eval('#dailyCard li', ls => ls.map(l => l.textContent.replace(/\s+/g, ' ').trim()));
  L.ok(items.some(i => /Fatura Inter atrasada, 05\/11/.test(i)) && items.some(i => /Internet 25\/11/.test(i)) && items.some(i => /Dentista 20\/11/.test(i)), 'a conta mostra a fatura atrasada, a conta fixa e o gasto agendado');

  L.section('Falta dinheiro');
  await L.patchDb(page, `u.accounts[0].initialBalance = 300;`);
  await L.tab(page, 'dashboard'); await L.sleep(300);
  txt = await L.text(page, '#dailyCard');
  L.ok(/Faltam R\$\s?400,00 para pagar o que vence antes/.test(txt) && !/por dia/.test(txt.split('Como chegamos')[0]), 'sem sobra não sugere gasto: diz quanto falta');
  L.ok(/Contando a devolução, faltam R\$\s?200,00/.test(txt) && /O maior pagamento é Fatura Inter: R\$\s?500,00/.test(txt), 'mostra o efeito da devolução e o pagamento que mais pesa');
  await page.setViewport({width: 390, height: 800}); await L.tab(page, 'dashboard'); await L.sleep(300);
  L.ok(await L.noHorizontalScroll(page), 'cabe no celular');
  await page.screenshot({path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/dia-celular.png' : '/dev/null', type: 'png'}).catch(() => {});
  await page.setViewport({width: 1200, height: 900});

  L.section('Sem salário informado');
  await L.patchDb(page, `u.accounts[0].initialBalance = 2000; u.forecasts = [];`);
  await L.tab(page, 'dashboard'); await L.sleep(300);
  txt = await L.text(page, '#dailyCard');
  L.ok(/Até o fim do mês \(14 dias\)/.test(txt) && /R\$\s?92,85 por dia/.test(txt), 'sem salário, vale até o fim do mês (1.300 ÷ 14)');
  await page.$eval('#dailyCard summary', e => { if (!e.parentElement.open) e.click(); }); await L.sleep(100);
  await page.$eval('#dailyCard [data-salary-open]', e => e.click()); await L.sleep(500);
  L.ok(/salário/i.test(await L.modalTitle(page) || ''), 'o link para informar o salário abre a área do salário');
  await L.closeModal(page);

  L.section('Ocultar o quadro');
  await L.tab(page, 'dashboard'); await L.sleep(300);
  await page.$eval('#dailyCard [data-daily-hide]', e => e.click()); await L.sleep(300);
  L.ok(await hidden(), 'o “×” do quadro o oculta');
  await L.reload(page); await L.tab(page, 'dashboard'); await L.sleep(400);
  L.ok(await hidden(), 'e ele continua oculto ao reabrir o app');
  await L.tab(page, 'perfil'); await L.sleep(300);
  L.ok(!(await page.$eval('#pfDaily', e => e.checked)), 'em Perfil → Preferências a opção aparece desmarcada');
  await page.$eval('#pfDaily', e => e.click()); await L.sleep(200);
  await L.tab(page, 'dashboard'); await L.sleep(300);
  L.ok(!(await hidden()), 'marcar a opção traz o quadro de volta');
  await page.$eval('#dailyCard [data-daily-hide]', e => e.click()); await L.sleep(200);
  await page.$eval('.toast-btn', e => e.click()); await L.sleep(300);
  L.ok(!(await hidden()), '“Desfazer” no aviso também traz de volta');

  L.section('Atalho “Anotar gasto”');
  const manifest = await page.evaluate(async () => await (await fetch('manifest.webmanifest')).json());
  L.ok(manifest.shortcuts && manifest.shortcuts[0].url === './#/anotar', 'o app instalado oferece o atalho no ícone');
  await page.evaluate(() => { location.hash = '#/anotar'; }); await L.sleep(500);
  L.ok(await L.modalTitle(page) === 'Novo lançamento' && await page.evaluate(() => location.hash) === '#/inicio', 'com o app aberto, abre o lançamento e limpa o endereço');
  await L.closeModal(page);
  await page.goto('about:blank'); await page.goto(L.BASE + '#/anotar', {waitUntil: 'domcontentloaded'});
  await page.waitForSelector('#viewApp:not([hidden])'); await L.sleep(1800);
  L.ok(await L.modalTitle(page) === 'Novo lançamento', 'abrindo o app pelo atalho, vai direto ao lançamento (sem outro popup por cima)');
  await L.closeModal(page);
  await L.reload(page); await L.sleep(400);
  L.ok(!(await L.modalOpen(page)) || await L.modalTitle(page) !== 'Novo lançamento', 'ao recarregar depois, não abre de novo');
});
