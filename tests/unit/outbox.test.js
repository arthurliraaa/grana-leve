import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyOp, withOutbox} from '../../js/data/outbox.js';

const COLL = ['transactions', 'goals'];
const clone = x => JSON.parse(JSON.stringify(x));
const off = () => Object.assign(new Error('Failed to fetch'), {offline: true});

// Servidor de mentira: net.up liga e desliga a internet; net.lose grava mas perde a resposta; net.refuse recusa.
function setup(o = {}){
  const net = {up: true, lose: false, refuse: null, calls: []}, db = o.db || {transactions: [], goals: []};
  const mem = o.mem || {}, disk = o.disk || new Map();
  async function go(name, fn){
    net.calls.push(name);
    if (!net.up) throw off();
    if (net.refuse) throw Object.assign(new Error('recusado'), {offline: false, userMessage: net.refuse});
    const r = fn();
    if (net.lose){ net.lose = false; throw off(); }
    return r;
  }
  const base = {
    mode: 'supabase',
    async getSession(){ if (!net.up) throw off(); return o.session === undefined ? {user: {id: 'u1', email: 'a@b.c', user_metadata: {name: 'Ana'}}} : o.session; },
    getUser: id => go('getUser', () => ({name: 'Ana'})),
    listAll: () => go('listAll', () => clone(db)),
    upsertMany: (k, c, rows) => go('upsert', () => { rows.forEach(r => applyOp(db, {op: 'put', coll: c, rows: [r]})); }),
    updateMany: (k, c, items) => go('patch', () => applyOp(db, {op: 'patch', coll: c, items})),
    removeMany: (k, c, ids) => go('del', () => applyOp(db, {op: 'del', coll: c, ids})),
    replaceAll: (k, d) => go('replace', () => { COLL.forEach(c => { db[c] = clone(d[c] || []); }); }),
    signOut: async () => {}, signOutAll: async () => {}, deleteUser: () => go('delete', () => {})
  };
  const store = withOutbox(base, {
    lines: {getItem: k => mem[k] ?? null, setItem: (k, v) => { if (o.full) throw new Error('QuotaExceeded'); mem[k] = v; }, removeItem: k => { delete mem[k]; }},
    disk: {get: async k => disk.has(k) ? clone(disk.get(k)) : null, set: async (k, v) => { disk.set(k, clone(v)); }, del: async k => { disk.delete(k); }},
    isOnline: () => net.up, saveDelay: 0
  });
  return {net, db, store, mem, disk};
}
const tick = () => new Promise(r => setTimeout(r, 5));

test('com internet: grava direto, sem fila', async () => {
  const {store, db} = setup(); await store.getSession();
  const t = await store.add('u1', 'transactions', {amount: 10});
  assert.equal(db.transactions[0].id, t.id);
  await store.update('u1', 'transactions', t.id, {amount: 12});
  assert.deepEqual([db.transactions[0].amount, store.pendingWrites()], [12, 0]);
});
test('sem internet: guarda, devolve o registro e envia na ordem quando a conexão volta', async () => {
  const {store, db, net} = setup(); await store.getSession(); await store.listAll('u1');
  net.up = false;
  const a = await store.add('u1', 'transactions', {amount: 10}), [b] = await store.addMany('u1', 'transactions', [{amount: 20}]);
  await store.update('u1', 'transactions', a.id, {amount: 11}); await store.remove('u1', 'transactions', b.id);
  await store.put('u1', 'goals', 'g', {name: 'Viagem'});
  assert.equal(store.pendingWrites(), 5); assert.equal(db.transactions.length, 0);
  net.up = true;
  assert.deepEqual(await store.flush(), {sent: 5, left: 0, error: null});
  assert.deepEqual(db, {transactions: [{id: a.id, amount: 11}], goals: [{id: 'g', name: 'Viagem'}]});
});
test('resposta perdida: reenvia o mesmo registro, sem duplicar', async () => {
  const {store, db, net} = setup(); await store.getSession();
  net.lose = true;
  const t = await store.add('u1', 'transactions', {amount: 10});
  assert.equal(store.pendingWrites(), 1);
  await store.flush();
  assert.deepEqual(db.transactions, [{id: t.id, amount: 10}]);
});
test('com fila, o que vem depois espera a vez (não passa na frente)', async () => {
  const {store, db, net} = setup(); await store.getSession();
  net.up = false; const t = await store.add('u1', 'transactions', {amount: 1});
  net.up = true; await store.update('u1', 'transactions', t.id, {amount: 2}); await tick();
  assert.deepEqual([db.transactions, store.pendingWrites()], [[{id: t.id, amount: 2}], 0]);
});
test('abre sem internet com a última cópia e o que está na fila, mesmo fechando o app', async () => {
  const s = setup({db: {transactions: [{id: 'x', amount: 5}], goals: []}}); await s.store.getSession(); await s.store.getUser('u1'); await s.store.listAll('u1');
  await s.store.add('u1', 'transactions', {amount: 6}); await tick();
  s.net.up = false; await s.store.add('u1', 'transactions', {amount: 7});
  const again = setup({mem: s.mem, disk: s.disk}); again.net.up = false;
  const ses = await again.store.getSession();
  assert.deepEqual([ses.user.id, ses.user.user_metadata.name, (await again.store.getUser('u1')).name], ['u1', 'Ana', 'Ana']);
  assert.deepEqual((await again.store.listAll('u1')).transactions.map(t => t.amount), [5, 6, 7]);
  assert.equal(again.store.stale(), true);
});
test('sem cópia no aparelho, abrir sem internet continua dando o erro de conexão', async () => {
  const {store, net} = setup(); net.up = false;
  await assert.rejects(store.getSession(), e => e.offline);
  await assert.rejects(store.listAll('u1'), e => e.offline);
});
test('o servidor recusa: nada se perde, a fila para e a pessoa pode descartar', async () => {
  const {store, net, db} = setup(); await store.getSession();
  net.up = false; await store.add('u1', 'transactions', {amount: 1}); await store.add('u1', 'transactions', {amount: 2});
  net.up = true; net.refuse = 'Limite'; const r = await store.flush();
  assert.deepEqual([r.sent, r.left, r.error], [0, 2, 'Limite']);
  net.refuse = null; store.dropFirst(); await store.flush();
  assert.deepEqual(db.transactions.map(t => t.amount), [2]);
});
test('com internet e sem fila, o erro do servidor aparece na hora, como antes', async () => {
  const {store, net} = setup(); await store.getSession(); net.refuse = 'Limite';
  await assert.rejects(store.add('u1', 'transactions', {amount: 1}), e => e.userMessage === 'Limite');
  assert.equal(store.pendingWrites(), 0);
});
test('listAll envia a fila antes de buscar', async () => {
  const {store, net} = setup(); await store.getSession();
  net.up = false; await store.add('u1', 'transactions', {amount: 3}); net.up = true;
  assert.deepEqual((await store.listAll('u1')).transactions.map(t => t.amount), [3]);
  assert.equal(store.pendingWrites(), 0);
});
test('sair apaga a cópia do aparelho, mas guarda o que não foi enviado; a fila é de cada conta', async () => {
  const {store, net, disk} = setup(); await store.getSession(); await store.listAll('u1');
  net.up = false; await store.add('u1', 'transactions', {amount: 3}); await store.signOut(); await tick();
  assert.equal(disk.size, 0);
  assert.equal(store.pendingWrites('u1'), 1); assert.equal(store.pendingWrites('u2'), 0);
});
test('restaurar backup não passa por cima da fila', async () => {
  const {store, net, db} = setup(); await store.getSession();
  net.up = false; await store.add('u1', 'transactions', {amount: 3});
  await assert.rejects(store.replaceAll('u1', {transactions: []}), e => e.offline);
  net.up = true; await store.replaceAll('u1', {transactions: [{id: 'n', amount: 9}]});
  assert.deepEqual([db.transactions.map(t => t.amount), store.pendingWrites()], [[9], 0]);
});
test('aparelho sem espaço: avisa que não salvou', async () => {
  const {store, net} = setup({full: true}); await store.getSession(); net.up = false;
  await assert.rejects(store.add('u1', 'transactions', {amount: 3}), e => /espaço/.test(e.userMessage));
});
