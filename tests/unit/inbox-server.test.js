import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {handleShortcut, handleTelegram, sameSecret} from '../../supabase/functions/_shared/inbox.js';

const KEY = 'gl_' + 'ab'.repeat(32), sha = s => createHash('sha256').update(s).digest('hex');
function db(answer){ const calls = []; return {calls, call: async (name, args) => { calls.push([name, args]); return answer; }}; }
const post = (body, authorization = 'Bearer ' + KEY) => ({method: 'POST', authorization, body});
const msg = (text, o = {}) => ({message: {text, chat: {id: 5, type: 'private'}, ...o}});

test('atalho: manda ao banco o resumo da chave, nunca a chave, e o texto ditado', async () => {
  const d = db('ok');
  assert.deepEqual(await handleShortcut(post('{"texto":"gastei 30 no mercado"}'), d.call), {status: 200, text: 'Anotado. Confira no Grana Leve.'});
  assert.deepEqual(d.calls, [['inbox_add_by_key', {p_hash: sha(KEY), p_text: 'gastei 30 no mercado'}]]);
  await handleShortcut(post('recebi 50'), d.call);
  assert.equal(d.calls[1][1].p_text, 'recebi 50');
});
test('atalho: sem chave, chave torta, texto enorme ou outro método nem chegam ao banco', async () => {
  const d = db('ok');
  const st = [];
  for (const r of [post('x', null), post('x', 'Bearer gl_1'), post('x'.repeat(5000)), {...post('x'), method: 'GET'}]) st.push((await handleShortcut(r, d.call)).status);
  assert.deepEqual([st, d.calls.length], [[401, 401, 413, 405], 0]);
});
test('atalho: explica chave vencida, limite e silêncio', async () => {
  assert.deepEqual([(await handleShortcut(post('x'), db('invalid').call)).status, (await handleShortcut(post('x'), db('limit').call)).status, (await handleShortcut(post('{"outro":1}'), db('empty').call)).status], [401, 429, 422]);
});
test('telegram: liga com o código, anota, desliga', async () => {
  const code = '0f'.repeat(16), a = db(true);
  assert.match(await handleTelegram(msg('/start ' + code), a.call), /^Pronto/);
  assert.deepEqual(a.calls[0], ['telegram_link', {p_hash: sha(code), p_chat: 5}]);
  assert.match(await handleTelegram(msg('/start ' + code), db(false).call), /já foi usado/);
  const b = db('ok');
  assert.match(await handleTelegram(msg(' gastei 30 '), b.call), /^Anotado/);
  assert.deepEqual(b.calls[0], ['inbox_add_by_chat', {p_chat: 5, p_text: 'gastei 30'}]);
  assert.match(await handleTelegram(msg('/desligar'), db(true).call), /^Desliguei/);
  assert.match(await handleTelegram(msg('gastei 30'), db('invalid').call), /ainda não está ligada/);
});
test('telegram: ignora grupo e o que não é mensagem; foto e áudio recebem uma explicação', async () => {
  const d = db('ok');
  assert.equal(await handleTelegram(msg('gastei 30', {chat: {id: -9, type: 'group'}}), d.call), null);
  assert.equal(await handleTelegram({edited_message: {text: 'x'}}, d.call), null);
  assert.match(await handleTelegram(msg(undefined, {voice: {}}), d.call), /só leio texto/);
  assert.match(await handleTelegram(msg('/start'), d.call), /ainda não está ligada/);
  assert.match(await handleTelegram(msg('/ajuda'), d.call), /do seu jeito/);
  assert.equal(d.calls.length, 0);
});
test('segredo: só o valor idêntico passa', () => { assert.deepEqual([sameSecret('abc', 'abc'), sameSecret('abc', 'abd'), sameSecret('', 'abc')], [true, false, false]); });
