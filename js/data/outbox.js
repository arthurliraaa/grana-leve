/*
 * Usar a conta online sem internet. Envolve o armazenamento do servidor (supabase.js):
 *   - cada gravação que não chega ao servidor entra numa fila neste aparelho e é enviada, na ordem, quando a conexão volta;
 *   - uma cópia dos dados fica no aparelho para o app abrir sem internet. Sair da conta apaga a cópia (a fila fica, para não perder nada).
 * O id de cada registro nasce aqui, antes de enviar: reenviar depois de uma resposta perdida grava por cima do mesmo registro, sem
 * duplicar. Se o servidor recusar um item, a fila para nele e a tela oferece tentar de novo ou descartar.
 * O que depende de outras pessoas ou da conta (cobrança compartilhada, senha, restaurar backup) continua precisando de internet.
 */
import {uid} from '../domain/util.js';

var QUEUE = 'granaleve_fila_v1:', COPY = 'copia', WAIT = 10000;
export var FULL_MESSAGE = 'Este aparelho está sem espaço e sem internet: nada foi salvo.';

function clone(x){ return JSON.parse(JSON.stringify(x)); }
function docOf(obj){ var d = Object.assign({}, obj); delete d.id; return d; }
// Aplica uma gravação sobre {coleção: [registros]}.
export function applyOp(data, op){
  var list = data[op.coll] || (data[op.coll] = []);
  function at(id){ return list.findIndex(function(x){ return x.id === id; }); }
  if (op.op === 'put') op.rows.forEach(function(r){ var i = at(r.id), it = Object.assign({id: r.id}, r.doc); if (i < 0) list.push(it); else list[i] = it; });
  else if (op.op === 'patch') op.items.forEach(function(it){ var i = at(it.id); if (i >= 0) list[i] = Object.assign({}, list[i], docOf(it.partial)); });
  else data[op.coll] = list.filter(function(x){ return op.ids.indexOf(x.id) < 0; });
  return data;
}

// env: {lines: localStorage, disk: {get, set, del} (assíncrono), isOnline(), saveDelay}
export function withOutbox(base, env){
  var user = null, copy = null, old = false, flushing = null, saveTimer = 0, saving = Promise.resolve(), onChange = null;

  /* ---------- Fila ---------- */
  function read(id){ try { return JSON.parse(env.lines.getItem(QUEUE + (id || user)) || '[]'); } catch(e){ return []; } }
  function write(q){
    try { if (q.length) env.lines.setItem(QUEUE + user, JSON.stringify(q)); else env.lines.removeItem(QUEUE + user); }
    catch(e){ throw Object.assign(new Error('sem espaço'), {offline: true, userMessage: FULL_MESSAGE}); }
    if (onChange) onChange();
  }
  function send(op){
    if (op.op === 'put') return base.upsertMany(user, op.coll, op.rows);
    if (op.op === 'patch') return base.updateMany(user, op.coll, op.items);
    return base.removeMany(user, op.coll, op.ids);
  }
  function locked(fn){ return env.locks ? env.locks.request('granaleve-fila', fn) : fn(); }   // duas abas não enviam ao mesmo tempo
  // Envia a fila na ordem. {sent, left, error}: error é a mensagem do servidor quando ele recusou o primeiro item que sobrou.
  function flush(){
    if (flushing) return flushing;
    if (!read().length) return Promise.resolve({sent: 0, left: 0, error: null});
    flushing = locked(async function(){
      var sent = 0, error = null, q;
      while ((q = read()).length){
        try { await send(q[0]); }
        catch(e){ if (!e.offline) error = e.userMessage || 'O servidor recusou a operação.'; break; }
        write(read().filter(function(x){ return x.key !== q[0].key; })); sent++;
      }
      return {sent: sent, left: read().length, error: error};
    }).finally(function(){ flushing = null; });
    return flushing;
  }
  async function save(op){
    var waiting = read().length > 0;
    if (!waiting && env.isOnline()){
      try { await send(op); note(op); return; }
      catch(e){ if (!e.offline) throw e; }
    }
    write(read().concat([clone(Object.assign({key: uid()}, op))]));
    note(op);
    if (waiting && env.isOnline()) flush().catch(function(){});
  }

  /* ---------- Cópia dos dados no aparelho ---------- */
  function store(){
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function(){ var c = copy; if (c) saving = saving.then(function(){ return copy ? env.disk.set(COPY, c) : null; }).catch(function(){ /* sem espaço: só não abre sem internet */ }); }, env.saveDelay === undefined ? 800 : env.saveDelay);
  }
  function note(op){ if (copy && copy.data){ applyOp(copy.data, clone(op)); store(); } }
  async function loadCopy(id){
    if (copy && copy.data && (!id || copy.user.id === id)) return copy;
    var c = await env.disk.get(COPY).catch(function(){ return null; });
    return c && c.data && (!id || c.user.id === id) ? c : null;
  }
  function wipe(){ copy = null; old = false; clearTimeout(saveTimer); saving = saving.then(function(){ return env.disk.del(COPY); }).catch(function(){}); return saving; }
  // Internet que parece ligada mas não responde: depois de alguns segundos, vale a cópia do aparelho.
  function late(promise){
    var t; return Promise.race([promise, new Promise(function(_, no){ t = setTimeout(function(){ no(Object.assign(new Error('timeout'), {offline: true})); }, WAIT); })]).finally(function(){ clearTimeout(t); });
  }

  return Object.assign({}, base, {
    async getSession(){
      var c = await loadCopy(), s = null;
      try {
        if (c && !env.isOnline()) throw Object.assign(new Error('offline'), {offline: true});
        s = await (c ? late(base.getSession()) : base.getSession());
      } catch(e){
        if (!e.offline || !c) throw e;
        s = {user: c.user};
      }
      if (s && s.user){ user = s.user.id; if (!copy || copy.user.id !== user) copy = {user: s.user, profile: null, data: null}; else copy.user = s.user; }
      return s;
    },
    async getUser(id){
      user = id;
      var c = await loadCopy(id), p;
      try { p = await (c ? late(base.getUser(id)) : base.getUser(id)); }
      catch(e){ if (e.offline && c) return c.profile; throw e; }
      if (copy && copy.user.id === id) copy.profile = p;
      return p;
    },
    async listAll(key){
      key = user = key || user;
      await flush();
      var c = await loadCopy(key), data;
      try { data = await (c ? late(base.listAll(key)) : base.listAll(key)); old = false; }
      catch(e){
        if (!e.offline || !c) throw e;
        old = true; copy = c;
        read().forEach(function(op){ applyOp(copy.data, clone(op)); });   // a cópia pode ter sido guardada antes da última gravação
        return clone(c.data);
      }
      read().forEach(function(op){ applyOp(data, op); });   // o que o servidor ainda não aceitou continua à vista
      copy = {user: copy && copy.user.id === key ? copy.user : c ? c.user : {id: key}, profile: copy && copy.profile || (c ? c.profile : null), data: clone(data)};
      store();
      return data;
    },
    async list(key, coll){ return (await this.listAll(key))[coll] || []; },
    async add(key, coll, obj){ return (await this.addMany(key, coll, [obj]))[0]; },
    async addMany(key, coll, list){
      var rows = list.map(function(obj){ return {id: uid(), doc: docOf(obj)}; });
      if (rows.length) await save({op: 'put', coll: coll, rows: rows});
      return list.map(function(obj, i){ return Object.assign({}, obj, {id: rows[i].id}); });
    },
    async put(key, coll, id, obj){ await save({op: 'put', coll: coll, rows: [{id: id, doc: docOf(obj)}]}); },
    async update(key, coll, id, partial){ await this.updateMany(key, coll, [{id: id, partial: partial}]); },
    async updateMany(key, coll, items){ if (items.length) await save({op: 'patch', coll: coll, items: items}); },
    async remove(key, coll, id){ await this.removeMany(key, coll, [id]); },
    async removeMany(key, coll, ids){ if (ids.length) await save({op: 'del', coll: coll, ids: ids}); },
    async replaceAll(key, data){
      var r = await flush();
      if (r.left && !r.error) throw Object.assign(new Error('offline'), {offline: true, userMessage: 'Sem internet: nada foi trocado. Tente de novo quando a conexão voltar.'});
      await base.replaceAll(key, data);
      write([]);
      if (copy){ copy.data = clone(data); store(); }
    },
    async signOut(){ await wipe(); return base.signOut(); },
    async signOutAll(){ await base.signOutAll(); await wipe(); },
    async deleteUser(){ await base.deleteUser(); write([]); await wipe(); },
    forget: wipe,   // a conta saiu por outro caminho (sessão encerrada em outro aparelho)
    flush: flush,
    pendingWrites: function(id){ return id || user ? read(id).length : 0; },
    dropFirst: function(){ write(read().slice(1)); },
    stale: function(){ return old; },
    onQueueChange: function(fn){ onChange = fn; }
  });
}

// Guarda simples em IndexedDB (a cópia pode passar do limite do localStorage).
export function idbDisk(name){
  function run(mode, fn){
    return new Promise(function(ok, no){
      var open = indexedDB.open(name, 1);
      open.onupgradeneeded = function(){ open.result.createObjectStore('kv'); };
      open.onerror = function(){ no(open.error); };
      open.onsuccess = function(){
        var db = open.result, tx = db.transaction('kv', mode), req = fn(tx.objectStore('kv'));
        tx.oncomplete = function(){ db.close(); ok(req.result === undefined ? null : req.result); };
        tx.onerror = tx.onabort = function(){ db.close(); no(tx.error); };
      };
    });
  }
  return {
    get: function(k){ return run('readonly', function(s){ return s.get(k); }); },
    set: function(k, v){ return run('readwrite', function(s){ return s.put(v, k); }); },
    del: function(k){ return run('readwrite', function(s){ return s.delete(k); }); }
  };
}
