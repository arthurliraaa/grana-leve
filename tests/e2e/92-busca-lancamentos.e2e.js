// Busca em Ganhos e gastos: nome, valor, data e cartão, em todos os meses.
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  await L.addCard(page, 'Nubank', 9000, 28, 5);
  const card = (await L.db(page)).cards[0];
  await L.patchDb(page, `
    u.accounts = [{id: 'a1', name: 'Inter', initialBalance: 1000, baseDate: '2000-01-01', baseAt: 0, createdAt: 1}];
    const t = (id, o) => u.transactions.push(Object.assign({id, type: 'expense', category: 'alimentacao', createdAt: 1, paymentMethod: 'conta', accountId: 'a1'}, o));
    t('m1', {description: 'Mercado da semana', amount: 150.75, date: arg.d1});
    t('m2', {description: 'Farmácia', amount: 89.9, date: arg.d2});
    t('m3', {description: 'Livraria', amount: 1234.56, date: arg.d3, paymentMethod: 'cartao', cardId: arg.card, accountId: null});
    t('m4', {description: 'Pizza', amount: 150, date: arg.d3, paymentMethod: 'cartao', cardId: arg.card, accountId: null, forOther: {person: 'Gessi Lira', receivableId: 'r1'}});
  `, {d1: L.monthKey(0) + '-10', d2: L.monthKey(-2) + '-03', d3: L.monthKey(-1) + '-20', card: card.id});
  await L.tab(page, 'lancamentos'); await L.sleep(400);
  const search = async q => { await page.$eval('#txSearch', e => { e.value = ''; e.dispatchEvent(new Event('input', {bubbles: true})); }); if (q) await page.type('#txSearch', q); await L.sleep(250); return L.text(page, '#txList'); };
  const names = async q => { const txt = await search(q); return ['Mercado da semana', 'Farmácia', 'Livraria', 'Pizza'].filter(n => txt.includes(n)); };

  L.section('Nome, cartão, conta e pessoa');
  L.ok((await names('mercado')).join() === 'Mercado da semana', 'pelo nome');
  L.ok((await names('nubank')).join() === 'Livraria,Pizza', 'pelo cartão');
  L.ok((await names('inter')).join() === 'Mercado da semana,Farmácia', 'pela conta');
  L.ok((await names('gessi')).join() === 'Pizza', 'pela pessoa que vai devolver');

  L.section('Valor');
  L.ok((await names('150')).join() === 'Mercado da semana,Pizza', 'sem centavos: 150,75 e 150,00');
  L.ok((await names('150,75')).join() === 'Mercado da semana', 'com centavos: o exato');
  L.ok((await names('R$ 89,90')).join() === 'Farmácia', 'com R$');
  L.ok((await names('1.234,56')).join() === 'Livraria', 'com milhar');

  L.section('Data');
  const mm = n => L.monthKey(n).slice(5, 7), yy = n => L.monthKey(n).slice(0, 4);
  L.ok((await names('10/' + mm(0))).join() === 'Mercado da semana', 'dia/mês');
  L.ok((await names('03/' + mm(-2) + '/' + yy(-2))).join() === 'Farmácia', 'data completa');
  L.ok((await names('20')).join() === 'Livraria,Pizza', 'só o dia');
  L.ok((await names(mm(-1) + '/' + yy(-1))).join() === 'Livraria,Pizza', 'mês/ano');

  L.section('Juntando as palavras e o aviso de “todos os meses”');
  L.ok((await names('nubank 150')).join() === 'Pizza', 'cartão + valor');
  L.ok((await names('nubank 20/' + mm(-1))).join() === 'Livraria,Pizza', 'cartão + data');
  L.ok(/Todos os meses/.test(await L.text(page, '#txMonthLabel')) && /Buscando em todos os meses/.test(await L.text(page, '#txSummary')), 'a tela diz que a busca vale para todos os meses');
  L.ok(/Nada encontrado em nenhum mês/.test(await search('zzzz')), 'sem resultado, sugere o que digitar');
  await search('');
  L.ok(!/Todos os meses/.test(await L.text(page, '#txMonthLabel')), 'apagando a busca, volta ao mês');
  L.ok(/Nome, valor, data ou cartão/.test(await page.$eval('#txSearch', e => e.placeholder)), 'o campo diz o que dá para digitar');
});
