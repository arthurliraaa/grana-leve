// Utilitários dos testes E2E do Grana Leve (puppeteer-core + Chrome instalado no sistema).
import puppeteer from 'puppeteer-core';
import {existsSync} from 'node:fs';
import {parseMoneyText} from '../../js/domain/money.js';

// Relógio dos testes: começa sempre em 17/11/2026 às 12h (e anda normalmente a partir daí), no teste e no navegador.
// Assim o resultado não depende do dia em que a bateria roda (fechamento de fatura, fim de mês...).
// E2E_REALDATE=1 usa a data de verdade (para conferir o app em outros dias).
const RealDate = Date;
// Testes que falam com serviços de fora (o Turnstile da Cloudflare recusa relógio desencontrado) usam a hora de verdade.
const REAL_CLOCK = /27-captcha/.test(process.argv[1] || '');
export const CLOCK_OFFSET = process.env.E2E_REALDATE || REAL_CLOCK ? 0 : new RealDate(2026, 10, 17, 12, 0, 0).getTime() - RealDate.now();
if (CLOCK_OFFSET){
  const now = () => RealDate.now() + CLOCK_OFFSET;
  globalThis.Date = class extends RealDate { constructor(...a){ if (a.length === 0) super(now()); else super(...a); } static now(){ return now(); } };
}

export const BASE = process.env.BASE || 'http://127.0.0.1:5510/';
const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => existsSync(p));

let passed = 0, failed = 0;
const failures = [];
export function ok(cond, msg){
  if (cond){ passed++; console.log('  ✓ ' + msg); }
  else { failed++; failures.push(msg); console.log('  ✗ ' + msg); }
}
export function section(t){ console.log('\n## ' + t); }
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// Relógio fixo na página. Vale também para abas abertas pelo próprio teste: com a data real, a sessão do teste parece vencida.
export async function fixClock(page){
  if (CLOCK_OFFSET) await page.evaluateOnNewDocument(off => {
    const R = Date, now = () => R.now() + off;
    window.Date = class extends R { constructor(...a){ if (a.length === 0) super(now()); else super(...a); } static now(){ return now(); } };
  }, CLOCK_OFFSET);
}

export async function launch(){
  if (!CHROME) throw new Error('Chrome não encontrado. Defina CHROME_PATH.');
  const browser = await puppeteer.launch({executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--lang=pt-BR']});
  const page = openFormsLikeAPerson(await browser.newPage());
  await fixClock(page);
  // Avisos com “Desfazer” aceitam toque e podem ficar por cima de botões perto do rodapé: nos testes eles
  // não interceptam cliques por coordenada (o teste do Desfazer clica no próprio botão).
  await page.evaluateOnNewDocument(() => { document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.toast.toast-action{pointer-events:none !important}'; document.head.appendChild(st); }); });
  // O tutorial de primeiro uso fica desligado nos testes (o teste dele liga de volta).
  await page.evaluateOnNewDocument(() => { try { if (!localStorage.getItem('granaleve_tutorial')) localStorage.setItem('granaleve_tutorial', 'off'); } catch(e){} });
  // O Grana do cantinho (flutua sobre a tela e solta dicas) também fica desligado nos testes, para não cobrir botões (o teste dele liga de volta).
  await page.evaluateOnNewDocument(() => { try { if (!localStorage.getItem('granaleve_grana')) localStorage.setItem('granaleve_grana', 'off'); } catch(e){} });
  // As novidades de atualização também ficam desligadas nos testes (o teste delas liga de volta).
  await page.evaluateOnNewDocument(() => { try { if (!localStorage.getItem('granaleve_whatsnew')) localStorage.setItem('granaleve_whatsnew', 'off'); } catch(e){} });
  await page.setViewport({width: 1280, height: 900});
  // Sem animações nos testes (como quem pede menos movimento no sistema): o estado é verificado na hora.
  if (!process.env.E2E_MOTION) await page.emulateMediaFeatures([{name: 'prefers-reduced-motion', value: 'reduce'}]);
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|net::ERR|Failed to load resource|cdnjs/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  return {browser, page, errors};
}

// Cria uma conta nova (sem o chat de boas-vindas, salvo se welcome=true) e entra no app.
export async function signup(page, opts = {}){
  const email = opts.email || ('t' + Date.now() + Math.random().toString(36).slice(2, 6) + '@teste.com');
  await page.goto(BASE, {waitUntil: 'domcontentloaded'});
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('granaleve_backend', 'local'); });
  if (!opts.welcome) await page.evaluate((key) => localStorage.setItem('granaleve_prefs_' + key, JSON.stringify({quickEntryOff: true})), email.toLowerCase());
  await page.goto(BASE, {waitUntil: 'domcontentloaded'});
  await page.waitForSelector('[data-action="go-signup"]');
  await page.click('[data-action="go-signup"]');
  await page.type('#signupName', 'Arthur Teste');
  await page.type('#signupEmail', email);
  await page.type('#signupPassword', 'senha@123');
  await acceptTerms(page);
  if (await page.$('#signupStorageOk')) await page.click('#signupStorageOk');
  await page.click('#signupForm button[type=submit]');
  await page.waitForSelector('#viewApp:not([hidden])');
  await sleep(300);
  return email;
}
// Formulários de cadastro ficam recolhidos: antes de digitar ou clicar num campo escondido, toca no botão que abre.
// Nos campos de dinheiro os números entram pelos centavos, como no app do banco: para R$ 100,00 a pessoa tecla 10000. Os testes continuam
// escrevendo o valor em reais ('100', '1.500', '32,50'), e aqui ele vira as teclas.
export function moneyKeys(text){
  const v = parseMoneyText(text);
  return v === '' || v === 'NaN' ? text : (v.startsWith('-') ? '-' : '') + Math.round(Math.abs(Number(v)) * 100);
}
function openFormsLikeAPerson(page){
  for (const act of ['type', 'click']){
    const original = page[act].bind(page);
    page[act] = async (sel, ...rest) => {
      const opened = await page.evaluate(s => {
        let el = null; try { el = document.querySelector(s); } catch { return false; }
        const box = el && el.closest('.collapsible-form');
        if (!box || getComputedStyle(box).display !== 'none') return false;
        document.querySelector('[data-toggle-form="' + box.id + '"]').click(); return true;
      }, sel);
      if (opened) await sleep(500);   // a página rola até o formulário
      if (act === 'type' && await page.$eval(sel, el => el.matches('input[data-money]:not([data-money="pct"])')).catch(() => false)) rest[0] = moneyKeys(rest[0]);
      return original(sel, ...rest);
    };
  }
  return page;
}
// Aceita os termos no cadastro.
export async function acceptTerms(page){
  await page.$eval('#signupTerms', el => { if (!el.checked) el.click(); });
}
// Relatórios: abre a parte pedida (numeros, graficos ou analises).
export async function dashSection(page, sec){
  if (await page.$eval('#tab-relatorios', el => el.hidden)) await tab(page, 'relatorios');
  await page.$eval('#dashSecBtn-' + sec, el => el.click()); await sleep(200);
}
export async function reload(page){
  await page.reload({waitUntil: 'domcontentloaded'});
  await page.waitForSelector('#viewApp:not([hidden])');
  await sleep(300);
}

// Abre uma área do app: pelo menu lateral quando ele aparece (computador) ou pelo endereço (celular).
// 'dividas' e 'receber' são as duas partes de Compromissos (Eu devo / Me devem).
const ROUTES = {dashboard: 'inicio', lancamentos: 'lancamentos', cartoes: 'contas', limites: 'planejar', metas: 'metas',
  compromissos: 'compromissos', relatorios: 'relatorios', conselhos: 'conselhos', aprenda: 'aprenda', conexoes: 'conexoes', perfil: 'perfil'};
export async function tab(page, name){
  // Partes de áreas: Compromissos (Eu devo | Me devem) e Extrato (Lançamentos | Contas fixas).
  const SUBS = {dividas: 'compromissos', receber: 'compromissos', lanc: 'lancamentos', fixas: 'lancamentos'};
  const sub = SUBS[name] ? name : (name === 'lancamentos' ? 'lanc' : null);
  const area = SUBS[name] || name;
  const link = '.sidenav [data-tab="' + area + '"]';
  // Tira o foco do campo atual (fecha sugestões de nomes que possam ficar por cima do menu).
  await page.evaluate(() => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); });
  // Clique pelo próprio elemento: a rolagem suave do menu pode mover o link entre a medição e o clique.
  if (await page.$eval(link, el => el.getBoundingClientRect().width > 0).catch(() => false)) await page.$eval(link, el => el.click());
  else await page.evaluate(r => { location.hash = '#/' + r; }, ROUTES[area]);
  await sleep(80);
  if (sub) await page.$eval('#segbtn-' + sub, el => el.click());   // pelo elemento: rolada, a aba pode estar atrás da barra do topo
  await sleep(80);
}
// Ação que fica no menu ⋯ (Mais) de um cartão: abre o menu e clica.
export async function menuAction(page, sel){
  await page.$eval(sel, el => { const d = el.closest('details.card-menu'); if (d && !d.open) d.querySelector('summary').click(); });
  await sleep(80);
  await page.click(sel);
}
export async function modalOpen(page){ return page.$eval('#modalRoot', el => !el.hidden).catch(() => false); }
export async function modalTitle(page){ return page.$eval('#modalTitle', el => el.textContent).catch(() => null); }
// Formulário do Extrato: a categoria também é obrigatória; sem uma escolhida no teste, usa Compras.
export async function submitTxForm(page){
  if (!(await page.$eval('#txCategory', el => el.value))) await setVal(page, '#txCategory', 'compras');
  await page.click('#txForm button[type=submit]');
}
// Novo lançamento continua aberto depois de salvar: fecha em seguida, a não ser com {keep: true}.
export async function submitModal(page, opts){
  // Novo lançamento: nada vem marcado. Sem categoria no teste e sem sugestão pela descrição, usa a primeira da lista.
  await page.evaluate(() => { const el = document.getElementById('mCategory'); if (!el || el.value) return;
    el.value = [...el.options].find(x => x.value && x.value !== '__new').value; el.dispatchEvent(new Event('change', {bubbles: true})); });
 await page.click('#modalRoot .modal-actions button[type=submit]'); await sleep(250);
  if (!(opts && opts.keep) && await page.$('#modalRoot .lq-saved')) await closeModal(page); }
export async function closeModal(page){ if (await modalOpen(page)){ await page.click('#modalRoot .modal-x'); await sleep(150); } }
export async function modalError(page){ return page.$eval('#modalRoot [data-modal-error]', el => el.textContent).catch(() => ''); }
export async function setVal(page, sel, val){
  await page.$eval(sel, (el, v) => { el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true})); }, String(val));
}
// Texto visível normalizado (espaços colapsados).
export async function text(page, sel){ return page.$eval(sel, el => el.textContent.replace(/\s+/g, ' ').trim()).catch(() => ''); }
export async function lastToast(page){ return page.$$eval('#toastWrap .toast', els => els.length ? els[els.length - 1].textContent : ''); }
export async function allToasts(page){ return page.$$eval('#toastWrap .toast', els => els.map(e => e.textContent).join(' | ')); }
// Lê os dados salvos do usuário logado direto do localStorage.
export async function db(page){
  return page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('granaleve_session_v1'));
    const all = JSON.parse(localStorage.getItem('granaleve_local_db_v1'));
    return all.users[s.emailKey];
  });
}
// Grava dados direto no localStorage (para simular dados antigos) e recarrega.
export async function patchDb(page, fn, arg){
  await page.evaluate((src, arg) => {
    const s = JSON.parse(localStorage.getItem('granaleve_session_v1'));
    const all = JSON.parse(localStorage.getItem('granaleve_local_db_v1'));
    new Function('u', 'arg', src)(all.users[s.emailKey], arg);
    localStorage.setItem('granaleve_local_db_v1', JSON.stringify(all));
  }, fn, arg);
  await reload(page);
}
export async function noHorizontalScroll(page){ return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); }

// Novo lançamento pelo botão +.
export async function addTx(page, o){
  await page.click('#fabAdd'); await sleep(150);
  if (o.type === 'income') await page.click('#mType button[data-type="income"]');
  await setVal(page, '#mAmount', o.amount);
  if (o.category) await setVal(page, '#mCategory', o.category);
  if (o.newCat){ await setVal(page, '#mCategory', '__new'); await page.type('#mNewCat', o.newCat); }
  if (o.date) await setVal(page, '#mDate', o.date);
  if (o.pay) await setVal(page, '#mPay', o.pay);
  if (o.install) await setVal(page, '#mInstall', o.install);
  if (o.desc) await page.type('#mDesc', o.desc);
  await submitModal(page);
}
// No Extrato, as compras que caem em faturas seguintes ficam num aviso recolhido: abre antes de usar o que está dentro.
export async function openNotes(page){
  await page.$$eval('#txList .purchase-notes', els => els.forEach(d => { d.open = true; })); await sleep(80);
}
// As previsões de entrada ficam recolhidas no card de novo lançamento.
export async function openForecasts(page){
  await tab(page, 'lancamentos');
  if (await page.$eval('#forecastPanel', el => el.hidden)) await page.click('#forecastToggle');
  await sleep(80);
}
// Cartão sozinho pelo cadastro único de banco (só "Cartão de crédito" marcado).
export async function addCard(page, name, limit, closing, due){
  await tab(page, 'cartoes');
  await page.type('#accName', name);
  // Marca pelo próprio elemento (a rolagem da página pode mover a caixinha entre medir e clicar).
  await page.$eval('#bankHasAcc', el => { if (el.checked) el.click(); });
  await page.$eval('#bankHasCard', el => { if (!el.checked) el.click(); });
  await page.type('#cardLimit', String(limit));
  await page.type('#cardClosing', String(closing)); await page.type('#cardDue', String(due));
  await page.$eval('#accountForm button[type=submit]', el => el.click()); await sleep(250);   // no celular ele pode estar atrás da barra de baixo
}

// Datas relativas a hoje, no formato do app.
const pad = n => String(n).padStart(2, '0');
export const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const br = s => s.split('-').reverse().join('/');
export function monthKey(off){ const n = new Date(); const d = new Date(n.getFullYear(), n.getMonth() + off, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
export function dayOffset(n){ const t = new Date(); return iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n)); }
export function plusMonths(s, n){
  const [y, m, d] = s.split('-').map(Number); const f = new Date(y, m - 1 + n, 1);
  return iso(new Date(f.getFullYear(), f.getMonth(), Math.min(d, new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate())));
}
export const moneyOf = s => Number(String(s).replace(/[^\d,-]/g, '').replace(',', '.'));

// Executa um arquivo de teste e encerra com o código certo.
export async function run(body){
  const ctx = await launch();
  try { await body(ctx); }
  catch (e){ ok(false, 'exceção: ' + e.stack); }
  finally {
    ok(ctx.errors.length === 0, 'nenhum erro de JavaScript' + (ctx.errors.length ? ': ' + ctx.errors.join(' | ') : ''));
    await ctx.browser.close();
    console.log('\n' + passed + ' passaram, ' + failed + ' falharam');
    if (failures.length) console.log('Falhas:\n - ' + failures.join('\n - '));
    process.exit(failed ? 1 : 0);
  }
}
