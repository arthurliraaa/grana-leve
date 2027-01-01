// Cliente do Supabase de mentira para os testes E2E do modo com conta online: os dados ficam no localStorage (FAKE_DB) e
// FAKE_OFF = '1' simula ficar sem internet. Serve no lugar de js/vendor/supabase.umd.js.
export const FAKE_CLIENT = `(() => {
  const ls = localStorage, off = () => ls.getItem('FAKE_OFF') === '1';
  Object.defineProperty(navigator, 'onLine', {get: () => !off(), configurable: true});
  const db = () => JSON.parse(ls.getItem('FAKE_DB') || '{}'), save = d => ls.setItem('FAKE_DB', JSON.stringify(d));
  const user = {id: 'u1', email: 'teste@exemplo.com', user_metadata: {name: 'Teste Silva', terms: JSON.parse(ls.getItem('FAKE_TERMS') || 'null')}};
  const KEYS = {user_data: ['collection', 'id'], profiles: ['id']};
  function from(table){
    const q = {act: 'select', f: [], one: 0, rows: null, patch: null};
    const same = (a, b) => (KEYS[table] || ['id']).every(k => a[k] === b[k]);
    function run(){
      if (off()) return {data: null, error: {message: 'TypeError: Failed to fetch'}};
      const d = db(); let t = d[table] || [];
      if (ls.getItem('FAKE_REFUSE') && q.act !== 'select') return {data: null, error: {message: ls.getItem('FAKE_REFUSE')}};
      const hit = r => q.f.every(fn => fn(r));
      if (q.act === 'select'){ let out = t.filter(hit); if (q.range) out = out.slice(q.range[0], q.range[1] + 1); return {data: out, error: null}; }
      if (q.act === 'insert' || q.act === 'upsert') for (const r of q.rows){ const i = t.findIndex(x => same(x, r)); if (i < 0) t.push(r); else if (q.act === 'upsert') t[i] = {...t[i], ...r}; }
      if (q.act === 'update') t = t.map(r => hit(r) ? {...r, ...q.patch} : r);
      if (q.act === 'delete') t = t.filter(r => !hit(r));
      d[table] = t; save(d); return {data: null, error: null};
    }
    const api = {
      select(){ return api; }, order(){ return api; }, limit(){ return api; }, range(a, b){ q.range = [a, b]; return api; },
      eq(k, v){ q.f.push(r => r[k] === v); return api; }, in(k, v){ q.f.push(r => v.includes(r[k])); return api; }, not(){ return api; }, is(){ return api; },
      insert(r){ q.act = 'insert'; q.rows = [].concat(r); return api; }, upsert(r){ q.act = 'upsert'; q.rows = [].concat(r); return api; },
      update(p){ q.act = 'update'; q.patch = p; return api; }, delete(){ q.act = 'delete'; return api; },
      then(ok, no){ return Promise.resolve().then(run).then(ok, no); }
    };
    return api;
  }
  async function rpc(name, a){
    if (off()) return {data: null, error: {message: 'TypeError: Failed to fetch'}};
    if (name === 'patch_docs'){
      if (ls.getItem('FAKE_REFUSE')) return {data: null, error: {message: ls.getItem('FAKE_REFUSE')}};
      const d = db(); for (const it of a.p_items) for (const r of d.user_data || []) if (r.collection === a.p_collection && r.id === it.id) r.doc = {...r.doc, ...it.patch};
      save(d); return {data: null, error: null};
    }
    const fn = (window.FAKE_RPC || {})[name];
    return fn ? {data: fn(a, {db, save}), error: null} : {data: null, error: {code: 'PGRST202', message: 'Could not find the function ' + name}};
  }
  window.supabase = {createClient: () => ({from, rpc, auth: {
    async getSession(){ return off() ? {data: {session: null}, error: {message: 'Failed to fetch'}} : {data: {session: ls.getItem('FAKE_OUT') ? null : {user}}, error: null}; },
    onAuthStateChange(){ return {data: {subscription: {unsubscribe(){}}}}; }, async signOut(){ ls.setItem('FAKE_OUT', '1'); return {error: null}; }
  }})};
})();`;
