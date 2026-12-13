(function(){
  const cfg = window.FIREBASE_CONFIG;
  const configured = cfg && cfg.apiKey && !/PASTE/i.test(cfg.apiKey);
  const KEYS = Object.keys(blank);
  const badge = document.createElement('div');
  badge.className = 'no-print';
  badge.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:50;background:#082d1b;color:#f2df9d;border:1px solid #d8b95d;border-radius:20px;padding:6px 12px;font:600 12px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 12px #0003';
  document.body.appendChild(badge);
  const setBadge = t => badge.textContent = t;

  if (!configured) { setBadge('💾 Local only – cloud set nathi'); return; }
  if (typeof firebase === 'undefined') { setBadge('⚠ Offline – local data'); return; }

  firebase.initializeApp(cfg);
  const auth = firebase.auth(), fs = firebase.firestore();
  fs.enablePersistence({ synchronizeTabs: true }).catch(() => {});
  let uid = null, unsubs = [], last = {};
  const ref = k => fs.doc('users/' + uid + '/erp/' + k);

  function friendly(e) {
    const c = (e && e.code) || '';
    if (/wrong-password|invalid-credential|user-not-found/.test(c)) return 'Email ke password khotu che';
    if (/email-already-in-use/.test(c)) return 'Aa email no account pehla thi che – Login karo';
    if (/weak-password/.test(c)) return 'Password minimum 6 akshar no rakho';
    if (/invalid-email/.test(c)) return 'Email barabar nathi';
    if (/network/.test(c)) return 'Internet check karo';
    return 'Error: ' + (c || e.message);
  }

  function showLogin(msg) {
    let o = document.getElementById('hvLogin');
    if (!o) {
      o = document.createElement('div');
      o.id = 'hvLogin';
      o.style.cssText = 'position:fixed;inset:0;z-index:100;background:linear-gradient(115deg,#041b10,#0b3822 58%,#185437);display:grid;place-items:center;padding:20px';
      o.innerHTML = '<div style="background:#fffdf7;border-radius:16px;padding:24px;width:100%;max-width:360px;border-top:4px solid #d8b95d;box-shadow:0 20px 50px #0006">'
        + '<h2 style="margin:0 0 4px;font:700 20px Georgia,serif;color:#082d1b">H V ROYAL SPICE</h2>'
        + '<p style="margin:0 0 14px;color:#68766c;font-size:12px">Login karo – badha device ma same data malse</p>'
        + '<input id="hvEmail" type="email" placeholder="Email" autocomplete="username" style="width:100%;margin-bottom:8px">'
        + '<input id="hvPass" type="password" placeholder="Password (min 6)" autocomplete="current-password" style="width:100%;margin-bottom:10px">'
        + '<div id="hvMsg" style="color:#a43d32;font-size:12px;min-height:16px;margin-bottom:8px"></div>'
        + '<button class="btn primary" id="hvLogBtn" style="width:100%;margin-bottom:8px">Login</button>'
        + '<button class="btn soft" id="hvRegBtn" style="width:100%">Navu account banavo (pehli var j)</button></div>';
      document.body.appendChild(o);
      const say = m => document.getElementById('hvMsg').textContent = m || '';
      const creds = () => [document.getElementById('hvEmail').value.trim(), document.getElementById('hvPass').value];
      document.getElementById('hvLogBtn').onclick = () => { const [e, p] = creds(); say(''); auth.signInWithEmailAndPassword(e, p).catch(x => say(friendly(x))); };
      document.getElementById('hvRegBtn').onclick = () => { const [e, p] = creds(); say(''); auth.createUserWithEmailAndPassword(e, p).catch(x => say(friendly(x))); };
      document.getElementById('hvPass').addEventListener('keydown', ev => { if (ev.key === 'Enter') document.getElementById('hvLogBtn').click(); });
    }
    o.style.display = 'grid';
    document.getElementById('hvMsg').textContent = msg || '';
  }
  const hideLogin = () => { const o = document.getElementById('hvLogin'); if (o) o.style.display = 'none'; };

  function push(k) {
    if (!uid) return;
    const j = JSON.stringify(db[k]);
    if (j === last[k]) return;
    last[k] = j;
    setBadge(navigator.onLine ? '☁ Saving…' : '📴 Offline – online thata sync thase');
    ref(k).set({ json: j, updated: firebase.firestore.FieldValue.serverTimestamp() })
      .then(() => setBadge('☁ Synced'))
      .catch(() => setBadge('⚠ Sync error'));
  }

  let seedT;
  const afterSync = () => { clearTimeout(seedT); seedT = setTimeout(() => window.hvSeedDefaults && window.hvSeedDefaults(), 1500); };

  function startSync() {
    stopSync();
    setBadge('☁ Syncing…');
    KEYS.forEach(k => {
      unsubs.push(ref(k).onSnapshot(snap => {
        afterSync();
        if (!snap.exists) {
          if (!snap.metadata.fromCache) {
            const hasLocal = Array.isArray(db[k]) ? db[k].length > 0 : Object.keys(db[k] || {}).length > 0;
            if (hasLocal) push(k); else setBadge('☁ Synced');
          }
          return;
        }
        if (snap.metadata.hasPendingWrites) return;
        const d = snap.data();
        last[k] = d.json;
        if (d.json === JSON.stringify(db[k])) { setBadge('☁ Synced'); return; }
        try {
          db[k] = JSON.parse(d.json);
          localStorage.setItem(KEY, JSON.stringify(db));
          renderAll();
          setBadge('☁ Synced');
        } catch (e) { setBadge('⚠ Sync error'); }
      }, () => setBadge('⚠ Sync error')));
    });
  }
  function stopSync() { unsubs.forEach(u => u()); unsubs = []; last = {}; }

  // data save thay tyare cloud ma pan jay
  window.persist = function () {
    localStorage.setItem(KEY, JSON.stringify(db));
    renderAll();
    toast('Saved successfully');
    KEYS.forEach(push);
  };

  badge.onclick = () => {
    if (!uid) return;
    if (confirm('Logout karvu che? Tamaro data cloud ma safe che, pachi login karta pacho malse.')) {
      stopSync(); auth.signOut().then(() => {
        localStorage.removeItem(KEY); db = { ...blank }; renderAll();
      });
    }
  };
  window.addEventListener('online', () => uid && setBadge('☁ Syncing…'));
  window.addEventListener('offline', () => uid && setBadge('📴 Offline'));

  auth.onAuthStateChanged(u => {
    if (u) { uid = u.uid; hideLogin(); startSync(); }
    else { uid = null; stopSync(); setBadge('🔒 Login karo'); showLogin(); }
  });
})();
