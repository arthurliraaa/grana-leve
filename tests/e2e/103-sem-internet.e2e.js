// Conta online sem internet: anota, guarda no aparelho, abre de novo e envia quando a conexão volta. Usa um servidor de mentira.
import * as L from './lib.js';
import {TERMS_VERSION as version} from '../../js/domain/terms.js';   // lido aqui, e não na página: a versão publicada não tem os módulos soltos
import {FAKE_CLIENT} from './supabase-de-mentira.js';

L.run(async ({page}) => {
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  page.on('request', r => /supabase\.umd\.js/.test(r.url()) ? r.respond({contentType: 'text/javascript', body: FAKE_CLIENT}) : r.continue());
  await page.goto(L.BASE, {waitUntil: 'domcontentloaded'});
  await page.evaluate(v => { localStorage.clear();
    for (const k of ['granaleve_tutorial', 'granaleve_grana', 'granaleve_whatsnew']) localStorage.setItem(k, 'off');
    localStorage.setItem('FAKE_TERMS', JSON.stringify({version: v}));
    localStorage.setItem('FAKE_DB', JSON.stringify({profiles: [{id: 'u1', name: 'Teste Silva'}], user_data: [{collection: 'transactions', id: 't0', doc: {type: 'expense', amount: 15, category: 'lazer', date: '2026-11-10', description: 'Cinema', paymentMethod: 'conta'}}]}));
  }, version);
  const open = async () => { await page.goto('about:blank'); await page.goto(L.BASE, {waitUntil: 'domcontentloaded'}); await L.sleep(1600); };
  const net = async up => { await page.evaluate(u => { localStorage.setItem('FAKE_OFF', u ? '0' : '1'); window.dispatchEvent(new Event(u ? 'online' : 'offline')); }, up); await L.sleep(500); };
  const server = () => page.evaluate(() => JSON.parse(localStorage.getItem('FAKE_DB')).user_data.filter(r => r.collection === 'transactions').map(r => r.doc.description + ':' + r.doc.amount).sort());
  const bar = () => page.$eval('#offlineBar', el => el.hidden ? '' : el.textContent.replace(/\s+/g, ' '));

  L.section('A conexão cai');
  await open();
  L.ok(await bar() === '' && /Cinema/.test(await (async () => { await L.tab(page, 'lancamentos'); return L.text(page, '#txList'); })()), 'com internet, abre normal e sem aviso');
  await net(false);
  L.ok(/Sem internet\. Pode anotar/.test(await bar()), 'avisa que pode anotar');
  await L.addTx(page, {amount: 30, desc: 'Padaria', category: 'alimentacao'});
  L.ok(/Padaria/.test(await L.text(page, '#txList')) && (await server()).length === 1, 'o gasto aparece na tela sem ter ido ao servidor');
  L.ok(/1 alteração esperando/.test(await bar()), 'conta o que está esperando');

  L.section('Fechar e abrir sem internet');
  await open();
  await L.tab(page, 'lancamentos');
  L.ok(/Cinema/.test(await L.text(page, '#txList')) && /Padaria/.test(await L.text(page, '#txList')), 'abre com a última cópia e com o que foi anotado');
  await page.click('#txList [data-edit-tx]'); await L.sleep(150);
  const first = await page.$eval('#mDesc', el => el.value);
  await L.setVal(page, '#mAmount', 33); await L.submitModal(page); await L.sleep(200);
  L.ok(/2 alterações esperando/.test(await bar()) && first === 'Padaria', 'editar também fica na fila');

  L.section('A conexão volta');
  await net(true); await L.sleep(600);
  L.ok(JSON.stringify(await server()) === '["Cinema:15","Padaria:33"]', 'envia tudo, uma vez só e na ordem');
  L.ok(await bar() === '', 'e o aviso some');

  L.section('O servidor recusa');
  await net(false); await L.addTx(page, {amount: 7, desc: 'Bala', category: 'lazer'});
  await page.evaluate(() => localStorage.setItem('FAKE_REFUSE', 'limite_registros')); await net(true);
  L.ok(/1 alteração sem enviar\./.test(await bar()) && /limite de 20 mil/.test(await bar()) && /Bala/.test(await L.text(page, '#txList')), 'explica o motivo e não perde a anotação');
  await page.evaluate(() => localStorage.removeItem('FAKE_REFUSE'));
  await page.click('[data-sync="retry"]'); await L.sleep(600);
  L.ok(await bar() === '' && (await server()).includes('Bala:7'), '“Tentar de novo” envia');
  L.ok(await L.noHorizontalScroll(page), 'sem rolagem para o lado');

  L.section('Sair da conta');
  await net(false); await L.addTx(page, {amount: 8, desc: 'Suco', category: 'lazer'});
  await page.$eval('#logoutBtn', el => el.click()); await L.sleep(600);
  const disk = await page.evaluate(() => new Promise(ok => { const r = indexedDB.open('granaleve', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').count(); q.onsuccess = () => ok(q.result); }; }));
  L.ok(disk === 0 && /entrar na conta/.test(await bar()), 'a cópia dos dados sai do aparelho');
  await page.evaluate(() => { localStorage.setItem('FAKE_OFF', '0'); localStorage.removeItem('FAKE_OUT'); });
  await open();
  L.ok((await server()).includes('Suco:8'), 'o que faltava enviar segue ao entrar de novo');
});
