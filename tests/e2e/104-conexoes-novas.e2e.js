// Conexões: anotações que chegam pela Siri e pelo Telegram, janelas para ligar cada uma e vencimentos na agenda. Servidor de mentira.
import * as L from './lib.js';
import {TERMS_VERSION as version} from '../../js/domain/terms.js';   // lido aqui, e não na página: a versão publicada não tem os módulos soltos
import {FAKE_CLIENT} from './supabase-de-mentira.js';

const RPC = `window.FAKE_RPC = localStorage.getItem('FAKE_OLD') ? {} : {
  inbox_status: () => JSON.parse(localStorage.getItem('FAKE_LINKS') || '{"siri":null,"siri_used":null,"telegram":null}'),
  inbox_key_create: () => { localStorage.setItem('FAKE_LINKS', '{"siri":"2026-11-17T12:00:00Z","siri_used":null,"telegram":null}'); return 'gl_' + 'ab'.repeat(32); },
  inbox_key_revoke: () => { localStorage.removeItem('FAKE_LINKS'); return null; }, telegram_code_create: () => '0f'.repeat(16)};`;

L.run(async ({page}) => {
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  let bot = '';
  page.on('request', r => /supabase\.umd\.js/.test(r.url()) ? r.respond({contentType: 'text/javascript', body: FAKE_CLIENT + RPC})
    : bot && /js\/config\.js/.test(r.url()) ? fetch(r.url()).then(x => x.text()).then(t => r.respond({contentType: 'text/javascript', body: t.replace("TELEGRAM_BOT = ''", "TELEGRAM_BOT = '" + bot + "'")})) : r.continue());
  await page.goto(L.BASE, {waitUntil: 'domcontentloaded'});
  await page.evaluate(v => { localStorage.clear();
    for (const k of ['granaleve_tutorial', 'granaleve_grana', 'granaleve_whatsnew']) localStorage.setItem(k, 'off');
    localStorage.setItem('FAKE_TERMS', JSON.stringify({version: v})); localStorage.setItem('FAKE_OLD', '1');
    localStorage.setItem('FAKE_DB', JSON.stringify({profiles: [{id: 'u1', name: 'Teste Silva'}], user_data: [
      {collection: 'bills', id: 'b1', doc: {name: 'Internet', amount: 100, category: 'moradia', every: 1, dueDay: 20, startMonth: '2026-11', pay: 'conta'}}],
      inbox_notes: [{id: 'n1', source: 'siri', body: 'gastei 30 no mercado', created_at: '2026-11-15T15:00:00Z'}, {id: 'n2', source: 'telegram', body: 'bom dia', created_at: '2026-11-16T15:00:00Z'}]}));
  }, version);
  const open = async () => { await page.goto('about:blank'); await page.goto(L.BASE, {waitUntil: 'domcontentloaded'}); await L.sleep(1600); };
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('FAKE_DB')));

  L.section('Anotações para conferir');
  await open();
  L.ok(/2 anotações para conferir/.test(await L.text(page, '#inboxCard')) && /pela Siri e pelo Telegram/.test(await L.text(page, '#inboxCard')), 'o Início mostra o que chegou');
  await page.click('[data-inbox-open]'); await L.sleep(400);
  L.ok((await page.$$('[data-preview]')).length === 1 && /Não entendi esta anotação/.test(await L.text(page, '#chatLog')), 'uma vira prévia; a outra, sem valor, pede ajuda');
  L.ok(await page.$eval('[data-preview] [data-f="date"]', el => el.value) === '2026-11-15', 'com a data em que foi ditada');
  L.ok(!(await db()).user_data.some(r => r.collection === 'transactions'), 'nada é salvo sozinho');
  await page.click('[data-preview-save]'); await L.sleep(400);
  await page.click('[data-note-drop]'); await L.sleep(300);
  let d = await db();
  L.ok(d.user_data.some(r => r.collection === 'transactions' && r.doc.amount === 30) && d.inbox_notes.length === 0, 'salvar ou descartar tira da espera');
  await L.closeModal(page);
  L.ok(await page.$eval('#inboxCard', el => el.hidden), 'e o aviso some');

  L.section('Servidor ainda sem a novidade');
  await L.tab(page, 'conexoes'); await L.sleep(500);
  L.ok(!(await page.$('[data-conn="siri"]')) && !(await page.$('[data-conn="telegram"]')) && /Siri no iPhone.*Em breve/.test(await L.text(page, '#connWrap')), 'não oferece o que não funciona');

  L.section('Ligar a Siri');
  await page.evaluate(() => localStorage.removeItem('FAKE_OLD'));
  await open(); await L.tab(page, 'conexoes'); await L.sleep(500);
  L.ok(!(await page.$('[data-conn="telegram"]')), 'sem robô configurado, o Telegram continua como “em breve”');
  await page.click('[data-conn="siri"]'); await L.sleep(400);
  const t = await L.text(page, '#modalRoot');
  L.ok(/Bearer gl_abab/.test(t) && /functions\/v1\/inbox/.test(t), 'mostra o passo a passo com endereço e chave');
  L.ok(await page.$$eval('#modalRoot .modal li, #modalRoot .copy-row', (els) => els.every(e => e.getBoundingClientRect().right <= document.querySelector('#modalRoot .modal').getBoundingClientRect().right)), 'nada passa da borda da janela');
  await L.closeModal(page);
  L.ok(/Ligado/.test(await L.text(page, '#connWrap')), 'a linha mostra que está ligada');
  await page.click('[data-conn="siri-off"]'); await L.sleep(250); await L.submitModal(page); await L.sleep(300);
  L.ok(!/Ligado/.test(await L.text(page, '#connWrap')), 'dá para desligar');

  L.section('Ligar o Telegram');
  // O robô de teste entra trocando js/config.js no caminho. Na versão compactada esse arquivo não existe solto, então esta parte não se aplica.
  const loose = await page.evaluate(() => performance.getEntriesByType('resource').some(r => /js\/config\.js/.test(r.name)));
  if (!loose) console.log('  (pulado na versão compactada)');
  else {
  bot = 'GranaLeveTesteBot';
  await open(); await L.tab(page, 'conexoes'); await L.sleep(500);
  await page.click('[data-conn="telegram"]'); await L.sleep(400);
  L.ok(await page.$eval('#modalRoot a.btn', a => a.href) === 'https://t.me/GranaLeveTesteBot?start=' + '0f'.repeat(16), 'abre a conversa com o código de uso único');
  await L.closeModal(page);
  }

  L.section('Vencimentos na agenda');
  await page.evaluate(() => { const c = URL.createObjectURL; URL.createObjectURL = b => { b.text().then(x => { window.saved = x; }); return c.call(URL, b); }; });
  await page.click('[data-conn="agenda"]'); await L.sleep(400);
  const ics = await page.evaluate(() => window.saved || '');
  L.ok(/SUMMARY:Vence: Internet/.test(ics) && /DTSTART;VALUE=DATE:20261120/.test(ics) && !/100/.test(ics.replace(/DTSTAMP.*/g, '')), 'baixa as contas fixas, sem valores');
});
