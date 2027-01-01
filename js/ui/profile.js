/*
 * Perfil e conta: seus dados, preferências, avisos, segurança, dados e backup, ajuda e exclusão da conta.
 * Abre pelo nome no canto superior direito e pelo "Mais".
 */
import {Store} from '../data/store.js';
import {authMessage} from '../data/supabase.js';
import {verifyPassword, makePasswordRecord, passwordProblem, validEmail} from '../data/auth.js';
import {getPrefs, setPref} from '../data/session.js';
import {qs, qsa, escapeHtml, icon, toast} from './dom.js';
import {formatDateFull, toDateKey} from '../domain/dates.js';
import {passwordRulesHtml, wirePasswordRules} from './password.js';

// ctx: {state(), onNameChange(name), themePref(), setThemePref(v), openResearch(), researchStatus(),
//       openData(), clearData(), openFeedback(kind), deleteAccount(), logout(), siteUrl(), renderDaily()}
var ctx = null;

function online(){ return Store.mode === 'supabase'; }
function initial(name){ return (String(name || '?').trim()[0] || '?').toUpperCase(); }
function group(id, title, body, extraClass){
  return '<section class="card profile-card' + (extraClass ? ' ' + extraClass : '') + '" aria-labelledby="' + id + '"><h3 id="' + id + '" class="profile-title">' + title + '</h3>' + body + '</section>';
}
function rowText(name, hint){ return '<span class="set-txt"><span class="set-name">' + name + '</span>' + (hint ? '<small>' + hint + '</small>' : '') + '</span>'; }
// Linha: rótulo à esquerda, controle à direita.
function row(name, hint, control){ return '<div class="set-row">' + rowText(name, hint) + control + '</div>'; }
function rowBtn(id, label, attrs){ return '<button class="btn btn-ghost btn-sm" type="button"' + (id ? ' id="' + id + '"' : '') + (attrs ? ' ' + attrs : '') + '>' + label + '</button>'; }
function rowSwitch(id, name, hint, on){ return '<label class="set-row">' + rowText(name, hint) + '<input type="checkbox" class="switch" id="' + id + '"' + (on ? ' checked' : '') + '></label>'; }
// Linha que abre um formulário embaixo (trocar e-mail, trocar senha).
function rowForm(id, name, hint, label, form){
  return '<details class="set-more" id="' + id + '"><summary class="set-row">' + rowText(name, hint) + '<span class="btn btn-ghost btn-sm">' + label + '</span></summary>' + form + '</details>';
}
function field(id, label, input){ return '<div class="field"><label for="' + id + '">' + label + '</label>' + input + '</div>'; }
function formMsg(id){ return '<p class="form-error" id="' + id + '" role="alert"></p>'; }

// Ao redesenhar por causa de um toque na própria tela (again), o que estava aberto e o foco continuam, sem repetir a entrada.
export function renderProfile(again){
  var root = qs('#profileBody'), open = again === true ? qsa('details[open][id]', root).map(function(d){ return d.id; }) : [];
  var focus = again === true && root.contains(document.activeElement) ? focusKey(document.activeElement) : '';
  root.innerHTML = profileHtml(again === true ? '' : ' cascade');
  open.forEach(function(id){ var d = qs('#' + id); if (d) d.open = true; });
  var el = focus && qs(focus, root);
  if (el) el.focus({preventScroll: true});
  wirePasswordRules(qs('#pfNew'), qs('#pfPwRules'));
}
function focusKey(el){
  if (el.id) return '#' + el.id;
  var a = Array.prototype.filter.call(el.attributes, function(x){ return /^data-(push|rem)-/.test(x.name); })[0];
  return a ? '[' + a.name + '="' + CSS.escape(a.value) + '"]' : '';
}
function profileHtml(enter){
  var st = ctx.state(), s = st.session;
  var skipped = Object.keys(getPrefs().skipConfirm || {}).length;
  var theme = ctx.themePref();
  function themeOpt(v, label){ return '<label><input type="radio" name="pfTheme" value="' + v + '"' + (theme === v ? ' checked' : '') + '><span>' + label + '</span></label>'; }

  return '<div class="stack c7' + enter + '">' +
    group('pfT1', 'Seus dados',
      '<div class="profile-hero"><span class="avatar avatar-lg" aria-hidden="true">' + escapeHtml(initial(s.name)) + '</span>' +
        '<div><strong>' + escapeHtml(s.name) + '</strong>' + (st.profileCreatedAt ? '<span class="tx-meta">Conta criada em ' + formatDateFull(toDateKey(new Date(st.profileCreatedAt))) + '</span>' : '') + '</div></div>' +
      '<form id="pfNameForm" class="profile-form name-form">' + field('pfName', 'Como você quer ser chamado(a)', '<input id="pfName" type="text" maxlength="60" autocomplete="name" value="' + escapeHtml(s.name) + '">') +
        '<button class="btn btn-ghost" type="submit">Salvar nome</button>' + formMsg('pfNameMsg') + '</form>' +
      (online() ?
        rowForm('pfEmailBox', 'E-mail', escapeHtml(s.email), 'Trocar',
          '<form id="pfEmailForm" class="profile-form">' + field('pfEmail', 'Novo e-mail', '<input id="pfEmail" type="email" maxlength="120" autocomplete="email">') +
          '<p class="field-hint">Por segurança, enviamos um link de confirmação para o e-mail atual e outro para o novo. A troca só vale depois de confirmar nos dois.</p>' +
          formMsg('pfEmailMsg') + '<button class="btn btn-primary" type="submit">Trocar e-mail</button></form>') :
        row('E-mail', escapeHtml(s.email) + '<br>Nesta versão, que guarda os dados só no navegador, o e-mail não pode ser trocado.', ''))) +

    group('pfT4', 'Preferências',
      '<div class="set-row">' + '<span class="set-txt"><span class="set-name" id="pfThemeLbl">Tema</span><small>O automático acompanha o aparelho.</small></span>' +
        '<div class="theme-pick" role="radiogroup" aria-labelledby="pfThemeLbl">' + themeOpt('system', 'Automático') + themeOpt('light', 'Claro') + themeOpt('dark', 'Escuro') + '</div></div>' +
      rowSwitch('pfDaily', 'Quanto posso gastar por dia', 'Mostra no Início, até o próximo salário.', !getPrefs().dailyOff) +
      rowSwitch('pfCorner', 'Botão de dúvidas no cantinho', 'O Grana aparece no canto da tela para ajudar.', !getPrefs().cornerOff) +
      rowSwitch('pfWelcome', 'Perguntar dos gastos ao entrar', 'Só logo depois do login.', !getPrefs().quickEntryOff) +
      row('Confirmações', 'Que você pediu para não mostrar mais: <strong>' + skipped + '</strong>', rowBtn('pfResetConfirm', 'Voltar a perguntar', skipped ? '' : 'disabled')) +
      row('Configuração rápida', 'Bancos, cartões, salário e outras coisas úteis, passo a passo.', rowBtn('', 'Configurar', 'data-setup')) +
      row('Tutorial', 'As partes principais do app e por onde começar.', rowBtn('', 'Ver o tutorial', 'data-tutorial'))) +

    group('pfT10', 'Avisos no celular', ctx.pushCardHtml()) +
    '</div><div class="stack c5' + enter + '">' +

    group('pfT3', 'Segurança',
      rowForm('pfPassBox', 'Senha', 'Troque quando quiser.', 'Trocar',
        '<form id="pfPassForm" class="profile-form">' +
          field('pfCurrent', 'Senha atual', '<input id="pfCurrent" type="password" autocomplete="current-password" maxlength="128">') +
          field('pfNew', 'Nova senha', '<input id="pfNew" type="password" autocomplete="new-password" maxlength="128">') +
          field('pfNew2', 'Repita a nova senha', '<input id="pfNew2" type="password" autocomplete="new-password" maxlength="128">') +
          passwordRulesHtml('pfPwRules') +
          (online() ? '<p class="field-hint">Esqueceu a senha atual? <button type="button" class="linklike" id="pfForgot">Receber um link por e-mail</button> para criar outra sem precisar dela.</p>' : '') +
          formMsg('pfPassMsg') + '<button class="btn btn-primary" type="submit">Trocar senha</button></form>') +
      (online() ? row('Outros aparelhos', 'Esqueceu a conta aberta em algum? Isto encerra todas as sessões, inclusive esta.', rowBtn('pfSignOutAll', 'Sair de todos')) : '')) +

    group('pfT6', 'Dados e backup',
      row('Backup', 'Salvar uma cópia, trazer de volta e ver onde os dados ficam.', rowBtn('pfData', 'Abrir')) +
      row('Pesquisa acadêmica', '<span id="pfResearch">' + ctx.researchStatus() + '</span>', rowBtn('pfResearchBtn', 'Ver o termo')) +
      row('Apagar o que anotei', 'Tudo ou só uma parte, como os gastos ou os cartões. A conta continua.', rowBtn('pfClear', 'Escolher'))) +

    group('pfT9', 'Ajuda e sugestões',
      row('Preciso de ajuda', 'Dúvida ou problema: a mensagem chega para a equipe.', rowBtn('pfHelp', 'Escrever')) +
      row('Tenho uma ideia', 'Conte o que deixaria o app melhor.', rowBtn('pfIdea', 'Sugerir')) +
      row('Novidades', 'O que mudou nas últimas atualizações.', rowBtn('pfWhatsNew', 'Ver'))) +

    group('pfT7', 'Apagar conta',
      '<p class="card-sub">Apaga a conta e todos os seus dados' + (online() ? ' do servidor' : ' deste navegador') + ', inclusive a participação no estudo. Não dá para desfazer: se quiser guardar, salve um backup antes.</p>' +
      '<button class="btn btn-danger" type="button" id="pfDelete">Apagar minha conta</button>', 'profile-danger') +

    '<div class="profile-out"><button class="btn btn-ghost btn-block" type="button" id="pfLogout">' + icon('logout') + 'Sair da conta</button><p class="field-hint">Seus dados continuam salvos.</p></div>' +
    '</div>';
}

function msg(id, text, ok){
  var el = qs('#' + id);
  el.textContent = text || '';
  el.classList.toggle('form-ok', !!ok);
}

async function saveName(e){
  e.preventDefault();
  var name = qs('#pfName').value.trim();
  if (!name){ msg('pfNameMsg', 'Informe um nome.'); return; }
  try { await Store.updateUser(ctx.state().session.emailKey, {name: name}); }
  catch(err){ msg('pfNameMsg', err.userMessage || 'Não foi possível salvar agora.'); return; }
  ctx.onNameChange(name);
  renderProfile(true);
  toast('Nome atualizado.');
}

async function changeEmail(e){
  e.preventDefault();
  var email = qs('#pfEmail').value.trim();
  var current = ctx.state().session.email;
  if (!validEmail(email)){ msg('pfEmailMsg', 'Informe um e-mail válido.'); return; }
  if (email.toLowerCase() === current.toLowerCase()){ msg('pfEmailMsg', 'Esse já é o seu e-mail.'); return; }
  var chosen = await ctx.confirmEmailTypo(email);
  if (!chosen) return;
  email = chosen; qs('#pfEmail').value = chosen;
  try { await Store.updateEmail(email, ctx.siteUrl()); }
  catch(err){ msg('pfEmailMsg', authMessage(err.cause || err)); return; }
  qs('#pfEmail').value = '';
  msg('pfEmailMsg', 'Pronto! Abra os dois links: um foi para ' + current + ' e outro para ' + email + '. A troca só vale depois dos dois; cada link vale por 1 hora. Depois, entre com o novo e-mail.', true);
}

async function changePassword(e){
  e.preventDefault();
  var cur = qs('#pfCurrent').value, next = qs('#pfNew').value, again = qs('#pfNew2').value;
  var s = ctx.state().session;
  if (!cur){ msg('pfPassMsg', 'Informe a senha atual.'); return; }
  var problem = passwordProblem(next);
  if (problem){ msg('pfPassMsg', problem); return; }
  if (next !== again){ msg('pfPassMsg', 'As duas senhas novas não são iguais.'); return; }
  if (next === cur){ msg('pfPassMsg', 'A nova senha precisa ser diferente da atual.'); return; }
  try {
    if (online()){
      try { await Store.checkPassword(s.email, cur); } catch(err){ msg('pfPassMsg', /credentials/i.test(String(err.message)) ? 'A senha atual está incorreta.' : authMessage(err.cause || err)); return; }
      await Store.updatePassword(next);
    } else {
      var user = await Store.getUser(s.emailKey);
      var check = await verifyPassword(user, s.email, cur);
      if (!check.ok){ msg('pfPassMsg', 'A senha atual está incorreta.'); return; }
      await Store.updateUser(s.emailKey, await makePasswordRecord(next));
    }
  } catch(err){ msg('pfPassMsg', err.userMessage || authMessage(err.cause || err)); return; }
  ['#pfCurrent', '#pfNew', '#pfNew2'].forEach(function(sel){ qs(sel).value = ''; });
  qs('#pfNew').dispatchEvent(new Event('input'));
  msg('pfPassMsg', 'Senha trocada. Use a nova senha nas próximas entradas.', true);
  toast('Senha trocada.');
}

export function initProfile(context){
  ctx = context;
  var panel = document.getElementById('tab-perfil');
  panel.addEventListener('submit', function(e){
    if (e.target.id === 'pfNameForm') saveName(e);
    if (e.target.id === 'pfEmailForm') changeEmail(e);
    if (e.target.id === 'pfPassForm') changePassword(e);
  });
  panel.addEventListener('change', async function(e){
    var t = e.target;
    if (t.hasAttribute('data-push-kind') || t.hasAttribute('data-push-lead') || t.hasAttribute('data-push-hour') || t.hasAttribute('data-rem-toggle')){ await ctx.pushAction(t); if (t.hasAttribute('data-push-kind') || t.hasAttribute('data-rem-toggle')) renderProfile(true); return; }
    if (e.target.name === 'pfTheme') ctx.setThemePref(e.target.value, e.target);
    if (e.target.id === 'pfCorner'){ setPref('cornerOff', !e.target.checked); ctx.syncCorner(); toast(e.target.checked ? 'Botão de dúvidas de volta ao cantinho.' : 'Botão de dúvidas escondido.'); }
    if (e.target.id === 'pfDaily'){ setPref('dailyOff', !e.target.checked); ctx.renderDaily(); toast(e.target.checked ? 'O quadro “quanto posso gastar por dia” voltou ao Início.' : 'O quadro “quanto posso gastar por dia” foi ocultado.'); }
    if (e.target.id === 'pfWelcome'){ setPref('quickEntryOff', !e.target.checked); toast(e.target.checked ? 'A pergunta ao entrar está ligada.' : 'A pergunta ao entrar está desligada.'); }
  });
  panel.addEventListener('click', async function(e){
    var id = e.target.closest('button') && e.target.closest('button').id;
    if (id === 'pfPushOn' || id === 'pfPushOff'){ await ctx.pushAction(e.target); renderProfile(true); return; }
    if (e.target.closest('[data-rem-add], [data-rem-edit], [data-rem-del]')){ await ctx.pushAction(e.target); renderProfile(true); return; }
    if (id === 'pfResetConfirm'){ setPref('skipConfirm', {}); renderProfile(true); toast('As confirmações voltaram a aparecer.'); }
    if (id === 'pfResearchBtn') ctx.openResearch();
    if (id === 'pfLogout') ctx.logout();
    if (id === 'pfData') ctx.openData();
    if (id === 'pfDelete') ctx.deleteAccount();
    if (id === 'pfClear') ctx.clearData();
    if (id === 'pfForgot') ctx.forgotPassword(ctx.state().session.email);
    if (id === 'pfWhatsNew') ctx.openWhatsNew();
    if (id === 'pfHelp') ctx.openFeedback('ajuda');
    if (id === 'pfIdea') ctx.openFeedback('melhoria');
    if (id === 'pfSignOutAll'){
      try { await Store.signOutAll(); } catch(err){ toast('Não foi possível agora. Verifique a internet.'); return; }
      ctx.logout();
      toast('Você saiu de todos os aparelhos.');
    }
  });
}
