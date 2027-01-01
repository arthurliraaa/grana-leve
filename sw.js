/*
 * Service worker do Grana Leve: permite abrir o app sem internet.
 * Estratégia "rede primeiro": com internet, sempre busca a versão mais nova
 * (não atrapalha o desenvolvimento); sem internet, usa a última cópia salva.
 */
var CACHE = 'grana-leve-v340';
// Todos os módulos de js/ precisam estar aqui para o app abrir sem internet (tests/unit/sw.test.js confere).
var SHELL = ['./', 'index.html', 'css/style.css', 'css/base.css', 'css/frame.css', 'css/home.css', 'css/reports.css', 'css/statement.css', 'css/accounts.css', 'css/plan.css', 'css/more.css', 'css/windows.css', 'css/landing.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/outfit-latin.woff2', 'fonts/ibm-plex-sans-latin.woff2',
  'js/app.js', 'js/config.js', 'js/data/auth.js', 'js/data/backup.js', 'js/data/migrations.js', 'js/data/outbox.js', 'js/data/rates.js', 'js/data/session.js', 'js/data/share.js', 'js/data/store.js', 'js/data/supabase.js', 'js/domain/accounts.js', 'js/domain/advice.js', 'js/domain/agenda.js', 'js/domain/bills.js', 'js/domain/brands.js', 'js/domain/budgets.js', 'js/domain/cards.js', 'js/domain/categories.js', 'js/domain/changelog.js', 'js/domain/closing.js', 'js/domain/contact.js', 'js/domain/daily.js', 'js/domain/dates.js', 'js/domain/debts.js', 'js/domain/forecasts.js', 'js/domain/goals.js', 'js/domain/habits.js', 'js/domain/investments.js', 'js/domain/invoice-split.js', 'js/domain/jobs.js', 'js/domain/mascot.js', 'js/domain/money.js', 'js/domain/month-series.js', 'js/domain/month-summary.js', 'js/domain/parser.js', 'js/domain/receivables.js', 'js/domain/reconcile.js', 'js/domain/reminders.js', 'js/domain/research.js', 'js/domain/salary-plan.js', 'js/domain/salary.js', 'js/domain/search.js', 'js/domain/simulate.js', 'js/domain/statement.js', 'js/domain/synced-prefs.js', 'js/domain/terms.js', 'js/domain/transactions.js', 'js/domain/urgency.js', 'js/domain/util.js', 'js/domain/validate.js', 'js/domain/vouchers.js', 'js/ui/accounts-tab.js', 'js/ui/admin.js', 'js/ui/advice-tab.js', 'js/ui/app.js', 'js/ui/bills.js', 'js/ui/brand-picker.js', 'js/ui/busy.js', 'js/ui/calendar.js', 'js/ui/captcha.js', 'js/ui/cards-tab.js', 'js/ui/cat-picker.js', 'js/ui/charge-pdf.js', 'js/ui/charts.js', 'js/ui/chat.js', 'js/ui/closing.js', 'js/ui/commitments-tab.js', 'js/ui/constants.js', 'js/ui/dash-charts.js', 'js/ui/dash-data.js', 'js/ui/dash-details.js', 'js/ui/dom.js', 'js/ui/feedback.js', 'js/ui/home-cards.js', 'js/ui/home-tab.js', 'js/ui/icons.js', 'js/ui/import-statement.js', 'js/ui/inbox.js', 'js/ui/landing-phone.js', 'js/ui/landing.js', 'js/ui/learn-tab.js', 'js/ui/line-chart.js', 'js/ui/mascot-art.js', 'js/ui/mascot-chat.js', 'js/ui/mascot.js', 'js/ui/modal.js', 'js/ui/money-input.js', 'js/ui/motion.js', 'js/ui/my-data.js', 'js/ui/notices.js', 'js/ui/offline.js', 'js/ui/online.js', 'js/ui/password.js', 'js/ui/pay-picker.js', 'js/ui/pdf-read.js', 'js/ui/pdf.js', 'js/ui/planning-tab.js', 'js/ui/privacy.js', 'js/ui/profile.js', 'js/ui/push.js', 'js/ui/pwa.js', 'js/ui/reconcile.js', 'js/ui/reports.js', 'js/ui/research-term.js', 'js/ui/salary-calc.js', 'js/ui/salary-plan.js', 'js/ui/setup.js', 'js/ui/share-charge.js', 'js/ui/shared-sync.js', 'js/ui/shell.js', 'js/ui/simulator.js', 'js/ui/splash.js', 'js/ui/state.js', 'js/ui/synced-prefs.js', 'js/ui/theme.js', 'js/ui/tutorial.js', 'js/ui/tx-edit.js', 'js/ui/tx-list.js', 'js/ui/tx-others.js', 'js/ui/whats-new.js', 'js/vendor/supabase.umd.js'];

// "Compartilhar" do celular: o sistema manda o arquivo do banco ou o texto num POST para ./compartilhar (share_target do
// manifest). Nada vai para a internet: fica guardado neste aparelho até o app ler e apagar (js/data/share.js).
var SHARE = 'grana-leve-share', SHARE_MAX = 10 * 1024 * 1024;
function receiveShare(request){
  var back = Response.redirect(new URL('./#/compartilhado', self.registration.scope).href, 303);
  return caches.delete(SHARE).then(function(){ return request.formData(); }).then(function(form){
    var file = form.getAll('arquivo').filter(function(f){ return f && typeof f === 'object' && f.size > 0 && f.size <= SHARE_MAX; })[0];
    var text = String(form.get('texto') || form.get('titulo') || '').slice(0, 500);
    return caches.open(SHARE).then(function(c){
      var info = new Response(JSON.stringify({at: Date.now(), text: file ? '' : text, name: file ? String(file.name || 'extrato').slice(0, 120) : ''}));
      return Promise.all([c.put('compartilhado/info', info), file ? c.put('compartilhado/arquivo', new Response(file)) : null]);
    });
  }).then(function(){ return back; }, function(){ return back; });
}

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(SHELL); }).then(function(){ return self.skipWaiting(); }));
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== CACHE && k !== SHARE; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

self.addEventListener('fetch', function(e){
  var url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.href === new URL('compartilhar', self.registration.scope).href){ e.respondWith(receiveShare(e.request)); return; }
  if (e.request.method !== 'GET') return;
  var cacheable = url.origin === self.location.origin || /(^|\.)cdnjs\.cloudflare\.com$/.test(url.hostname);
  if (!cacheable) return;
  e.respondWith(
    fetch(e.request).then(function(res){
      if (res && (res.ok || res.type === 'opaque')){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(e.request, copy); });
      }
      return res;
    }).catch(function(){
      return caches.match(e.request).then(function(hit){ return hit || caches.match('index.html'); });
    })
  );
});

// Avisos (Web Push): o servidor manda {title, body, url, tag} cifrado. O texto é genérico (nunca tem valores) e o aviso só abre
// rotas do próprio app (mesma regra do banco: ./#/nome).
self.addEventListener('push', function(e){
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch(err){ d = {}; }
  var url = /^\.\/#\/[a-z-]{1,30}$/.test(String(d.url || '')) ? d.url : './#/inicio';
  e.waitUntil(self.registration.showNotification(String(d.title || 'Grana Leve').slice(0, 80), {
    body: String(d.body || '').slice(0, 160), icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
    tag: String(d.tag || 'grana-leve').slice(0, 120), data: {url: url}
  }));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || './#/inicio', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(function(list){
    var open = list.filter(function(c){ return c.url.indexOf(self.registration.scope) === 0; })[0];
    if (open && open.focus) return open.focus().then(function(c){ return c && c.navigate ? c.navigate(url) : null; }).catch(function(){ return self.clients.openWindow(url); });
    return self.clients.openWindow(url);
  }));
});
