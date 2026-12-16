/*
 * account.js: the one account for the whole site (Duel Chess, Ink Riot, Duel Wordle and the main menu).
 *
 * It IS the Ink Riot account that already existed: same Firebase app name ("inkriot"), same username + password,
 * same account id. So everyone who had one keeps their level, coins and items, and stays logged in.
 *
 * Without an account you play as a guest and nothing is saved.
 *
 * Also here, because more than one game needs them:
 *   - the log in / sign up window and the "make an account?" pop-up
 *   - win / loss records and the matchmaking rating (wordle/rank/<game>/<uid>)
 *   - matchmaking (wordle/mm/<game>). Both sit under "wordle" so the database rules don't need to change.
 */
(function () {
  'use strict';
  if (window.JXAccount) return;

  var CFG = {
    apiKey: 'AIzaSyC7_n5f5x1a1bz8Cko_3E7nzhX4sBp362w', authDomain: 'jaxxedarchive.firebaseapp.com',
    databaseURL: 'https://jaxxedarchive-default-rtdb.firebaseio.com', projectId: 'jaxxedarchive',
    storageBucket: 'jaxxedarchive.firebasestorage.app', messagingSenderId: '495939418727',
    appId: '1:495939418727:web:32a574d4b492647ee8f2c2'
  };
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
  var MAIL = '@players.inkriot.example';   // usernames are turned into a fake address; nothing is ever emailed
  var OWNER_UID = 'NuyMrQIZfeMc0x1mk3eY8CwZsHa2';

  var AUTH = null, DB = null, user, listeners = [], signingUp = false, readyDone, offset = 0;
  var ready = new Promise(function (r) { readyDone = r; });

  function get(kind, k) { try { return (kind === 's' ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } }
  function put(kind, k, v) { try { (kind === 's' ? sessionStorage : localStorage).setItem(k, v); } catch (e) {} }
  function within(p, ms) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, ms); })]); }
  function now() { return Date.now() + offset; }

  /* ---------- who is signed in ---------- */
  function shape(u) {
    if (!u || !u.email) return null;
    var low = u.email.split('@')[0], shown = u.displayName;
    return { uid: u.uid, name: shown && shown.toLowerCase() === low ? shown : low };
  }
  function emit(u) {
    var next = shape(u), same = user !== undefined && JSON.stringify(next) === JSON.stringify(user);
    user = next;
    readyDone(user);
    if (!same) listeners.slice().forEach(function (f) { try { f(user); } catch (e) { console.error(e); } });
  }
  function script(part, have) {
    if (have()) return Promise.resolve();
    return new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = SDK + part + '-compat.js';
      s.onload = ok; s.onerror = no;
      document.head.appendChild(s);
    });
  }
  function init() {
    script('app', function () { return window.firebase && firebase.initializeApp; })
      .then(function () {
        return Promise.all([
          script('auth', function () { return !!firebase.auth; }),
          script('database', function () { return !!firebase.database; })
        ]);
      })
      .then(function () {
        var app = firebase.apps.filter(function (a) { return a.name === 'inkriot'; })[0] || firebase.initializeApp(CFG, 'inkriot');
        AUTH = app.auth(); DB = app.database();
        DB.ref('.info/serverTimeOffset').on('value', function (s) { offset = s.val() || 0; });
        AUTH.onAuthStateChanged(function (u) {
          if (signingUp) return;      // wait until the new account has its name
          emit(u);
          // made in another tab a moment ago: the capital letters arrive shortly after
          if (u && !u.displayName) setTimeout(function () { u.reload().then(function () { emit(AUTH.currentUser); }, function () {}); }, 2000);
        });
      })
      .catch(function (e) { console.error(e); emit(null); });
    setTimeout(function () { readyDone(user || null); }, 8000);
  }

  /* ---------- names and passwords ---------- */
  function validName(n) {
    if (!/^[A-Za-z0-9_]{3,14}$/.test(n)) return 'Use 3-14 letters, numbers or underscores.';
    var leet = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't' };
    var flat = n.toLowerCase().replace(/_/g, '').replace(/[013457]/g, function (c) { return leet[c]; });
    if (flat.indexOf('jaxxed') !== -1) return 'That username is reserved.';
    if (/^guest/i.test(n)) return 'Names starting with "guest" are for guests.';
    var bad = ['fuck', 'shit', 'bitch', 'cunt', 'porn', 'nazi', 'rape', 'slut', 'whore', 'nigg', 'fag', 'hitler', 'penis', 'vagina', 'sex', 'sketchbot'];
    if (bad.some(function (b) { return flat.indexOf(b) !== -1; })) return 'Please pick a different username.';
    return '';
  }
  function validPass(p, n) {
    if (p.length < 6) return 'Use a password with at least 6 characters.';
    if (p.toLowerCase() === n.toLowerCase()) return "Your password can't be your username.";
    if (/^(password|123456|1234567|12345678|123456789|qwerty|abc123|111111|000000)$/i.test(p)) return 'That password is too easy to guess.';
    return '';
  }
  function guestName() {
    var n = get('s', 'jxGuest');
    if (!n) { n = 'Guest_' + (1000 + Math.floor(Math.random() * 9000)); put('s', 'jxGuest', n); }
    return n;
  }
  function friendly(e) {
    var code = (e && e.code) || '', s = String((e && e.message) || e);
    if (/email-already-in-use/.test(code)) return 'That username is taken.';
    if (/wrong-password|user-not-found|invalid-credential|invalid-login/.test(code)) return 'Wrong username or password.';
    if (/too-many-requests/.test(code)) return 'Too many tries. Wait a few minutes and try again.';
    if (/network-request-failed/.test(code) || /timeout/.test(s)) return "Can't reach the login server. Your network may be blocking it.";
    return s;
  }

  /* ---------- the window ---------- */
  var CSS = '.jxa{width:min(100% - 24px,380px);max-height:90vh;overflow:auto;box-sizing:border-box;padding:22px;border:1px solid #333;border-radius:18px;background:#1c1c1c;color:#f1f1f1;font:400 15px/1.45 Roboto,system-ui,-apple-system,"Segoe UI",Arial,sans-serif;text-align:left;box-shadow:0 30px 80px rgba(0,0,0,.6)}' +
    '.jxa::backdrop{background:rgba(0,0,0,.72)}.jxa *{box-sizing:border-box}.jxa h2{margin:0 0 8px;font-size:21px;font-weight:700}.jxa p{margin:0 0 12px;color:#a0a0a0}' +
    '.jxa input[type=text],.jxa input[type=password]{display:block;width:100%;margin:0 0 10px;padding:12px;border-radius:10px;border:1px solid #3a3a3a;background:#111;color:#f1f1f1;font:inherit;font-size:16px}' +
    '.jxa button{display:block;width:100%;margin:8px 0 0;padding:12px;border:0;border-radius:11px;background:#2f2f2f;color:#f1f1f1;font:700 15px inherit;font-family:inherit;cursor:pointer}' +
    '.jxa button.go{background:#f1f1f1;color:#111}.jxa button:disabled{opacity:.5}' +
    '.jxa .tabs{display:flex;gap:8px;margin-bottom:12px}.jxa .tabs button{margin:0;padding:9px}.jxa .tabs button.on{background:#f1f1f1;color:#111}' +
    '.jxa label{display:flex;gap:8px;align-items:flex-start;font-size:13px;color:#a0a0a0;margin:2px 0 6px;cursor:pointer}.jxa .err{color:#ff8a80;margin:10px 0 0;min-height:1.2em;font-size:14px}';

  var box = null, done = null;
  function shut(result) {
    var d = done; done = null;
    if (box) { try { box.close(); } catch (e) {} box.remove(); box = null; }
    if (d) d(result);
  }
  function make(html) {
    shut(false);
    if (!document.getElementById('jxa-css')) {
      var st = document.createElement('style'); st.id = 'jxa-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    box = document.createElement('dialog');
    box.className = 'jxa';
    box.innerHTML = html;
    // typing in here must not move fighters, type Wordle letters and so on
    ['keydown', 'keyup', 'keypress'].forEach(function (t) { box.addEventListener(t, function (e) { if (e.key !== 'Escape') e.stopPropagation(); }); });
    box.addEventListener('cancel', function (e) { e.preventDefault(); shut(false); });
    document.body.appendChild(box);
    box.showModal();
    return box;
  }
  function q(s) { return box.querySelector(s); }

  // log in / sign up, or (when already signed in) the account with a log out button. Resolves true if signed in.
  function open(tab) {
    return ready.then(function () { return new Promise(function (resolve) {
      if (user) {
        var b = make('<h2></h2><p>One account for Duel Chess, Ink Riot and Duel Wordle. Your progress is saved to it.</p>' +
          '<p>To change your username or password, open Ink Riot.</p><button class="go" data-x>Done</button><button data-out>Log out</button>');
        done = resolve;
        b.querySelector('h2').textContent = user.name;
        q('[data-x]').onclick = function () { shut(true); };
        q('[data-out]').onclick = function () { signOut().then(function () { shut(false); }); };
        return;
      }
      var up = tab === 'up', busy = false;
      make('<div class="tabs"><button type="button" data-t="in">Log in</button><button type="button" data-t="up">Sign up</button></div>' +
        '<form autocomplete="on"><input type="text" name="username" maxlength="14" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="Username">' +
        '<input type="password" name="password" maxlength="64" placeholder="Password">' +
        '<div class="up"><input type="password" name="again" maxlength="64" autocomplete="new-password" placeholder="Type the password again">' +
        '<p>One account for Chess, Ink Riot and Wordle. Username: 3-14 letters, numbers or _. There is no email, so <b>a forgotten password cannot be reset</b>. Don\'t use your real name.</p></div>' +
        '<label><input type="checkbox" name="stay"><span>Keep me logged in (leave off on a shared or school computer)</span></label>' +
        '<button type="submit" class="go"></button></form><div class="err"></div><button type="button" data-x>Not now</button>');
      done = resolve;
      var f = q('form'), say = function (t) { if (box) q('.err').textContent = t; };
      function setTab(v) {
        up = v;
        box.querySelectorAll('[data-t]').forEach(function (btn) { btn.classList.toggle('on', (btn.dataset.t === 'up') === up); });
        q('.up').style.display = up ? '' : 'none';
        f.password.autocomplete = up ? 'new-password' : 'current-password';
        q('.go').textContent = up ? 'Create account' : 'Log in';
        say('');
      }
      box.querySelectorAll('[data-t]').forEach(function (btn) { btn.onclick = function () { setTab(btn.dataset.t === 'up'); }; });
      q('[data-x]').onclick = function () { shut(false); };
      setTab(up);
      f.onsubmit = function (e) {
        e.preventDefault();
        if (busy) return;
        var n = f.username.value.trim(), pw = f.password.value;
        if (!AUTH) return say("Can't reach the login server. Your network may be blocking it.");
        if (up) {
          var err = validName(n) || validPass(pw, n) || (pw !== f.again.value ? "The two passwords don't match." : '');
          if (err) return say(err);
        } else if (!/^[A-Za-z0-9_]{3,14}$/.test(n) || !pw) return say('Wrong username or password.');
        busy = true; q('.go').disabled = true; say('');
        var mail = n.toLowerCase() + MAIL;
        var go = AUTH.setPersistence(f.stay.checked ? 'local' : 'session').then(function () {
          if (!up) return within(AUTH.signInWithEmailAndPassword(mail, pw), 15000);
          signingUp = true;
          return within(AUTH.createUserWithEmailAndPassword(mail, pw), 15000)
            .then(function (c) { return c.user.updateProfile({ displayName: n }).catch(function () {}); });
        });
        go.then(function () { signingUp = false; emit(AUTH.currentUser); shut(true); },
          function (x) { signingUp = false; busy = false; if (box) q('.go').disabled = false; say(friendly(x)); });
      };
    }); });
  }

  /* the little pop-up for guests. Resolves true to carry on (signed in, or chose to stay a guest), false if closed.
     o: { text, guest (button label; leave out if a guest can't carry on), once (only once per visit) } */
  function nudge(o) {
    return ready.then(function () {
      if (user) return true;
      if (o.once) {
        if (get('s', 'jxAsked')) return true;
        put('s', 'jxAsked', '1');
      }
      return new Promise(function (resolve) {
        make('<h2>Make an account?</h2><p></p><button class="go" data-up>Sign up / Log in</button>' +
          (o.guest ? '<button data-g></button>' : '<button data-x>Not now</button>'));
        done = resolve;
        q('p').textContent = o.text || "You're playing as a guest, so nothing is saved once you leave.";
        q('[data-up]').onclick = function () { done = null; open('up').then(function (ok) { resolve(ok); }); };
        if (o.guest) { q('[data-g]').textContent = o.guest; q('[data-g]').onclick = function () { shut(true); }; }
        else q('[data-x]').onclick = function () { shut(false); };
      });
    });
  }
  function signOut() { return AUTH ? AUTH.signOut() : Promise.resolve(); }

  /* ---------- records and rating ---------- */
  var START = 1000, STALE = 150000;
  function blank() { return { r: START, w: 0, l: 0, d: 0 }; }
  function rankRef(game, uid) { return DB.ref('wordle/rank/' + game + '/' + uid); }
  function backup(game, uid, v) { if (v) put('l', 'jxRank_' + game + '_' + uid, JSON.stringify(v)); }
  // score: 1 win, .5 draw, 0 loss. Counting the same match twice does nothing.
  function apply(c, mid, score, oppR) {
    c = Object.assign(blank(), c);
    if (c.last === mid) return c;
    var expect = 1 / (1 + Math.pow(10, ((oppR || START) - c.r) / 400));
    c.r = Math.max(100, Math.round(c.r + 32 * (score - expect)));
    if (score === 1) c.w++; else if (score === 0) c.l++; else c.d++;
    c.last = mid;
    if (c.pending && c.pending.mid === mid) delete c.pending;
    c.name = user ? user.name : c.name || '';
    return c;
  }
  var rank = {
    // the signed-in player's record (null for a guest). Puts it back from this browser's copy if the database lost it,
    // and counts a rated match that was abandoned (the page closed halfway) as a loss.
    load: function (game) {
      if (!user || !DB) return Promise.resolve(null);
      var uid = user.uid, ref = rankRef(game, uid);
      return within(ref.once('value'), 10000).then(function (s) {
        var v = s.val();
        if (!v) {
          try { v = JSON.parse(get('l', 'jxRank_' + game + '_' + uid)); } catch (e) { v = null; }
          if (v) ref.set(v).catch(function () {});
        }
        v = Object.assign(blank(), v);
        if (v.pending && now() - (v.pending.t || 0) > STALE) {
          v = apply(v, v.pending.mid, 0, v.pending.r);
          ref.set(v).catch(function () {});
        }
        backup(game, uid, v);
        return v;
      }).catch(function () { return null; });
    },
    result: function (game, mid, score, oppR) {
      if (!user || !DB) return Promise.resolve(null);
      var uid = user.uid;
      return rankRef(game, uid).transaction(function (c) { return apply(c, mid, score, oppR); }, undefined, false)
        .then(function (res) { var v = res.snapshot.val(); backup(game, uid, v); return v; })
        .catch(function () { return null; });
    },
    // while a rated match is being played (call again every 30s or so)
    pending: function (game, mid, oppR) {
      if (!user || !DB) return;
      var ref = rankRef(game, user.uid);
      if (!mid) return void ref.child('pending').remove().catch(function () {});
      // starting another rated match with one still unfinished counts the old one as a loss
      ref.transaction(function (c) {
        c = Object.assign(blank(), c);
        if (c.last === mid) return c;
        if (c.pending && c.pending.mid !== mid) c = apply(c, c.pending.mid, 0, c.pending.r);
        c.pending = { mid: mid, r: oppR || START, t: now() };
        return c;
      }, undefined, false).catch(function () {});
    }
  };

  /* ---------- matchmaking ----------
     Everyone waiting has an entry { name, r, t }. Of any two players only the one with the smaller id makes the
     match, so two can't both do it. How far apart two ratings may be grows the longer somebody waits; after 40
     seconds anyone will do.
       o.id, o.name, o.r, o.u (account id, '' for a guest)
       o.create(opp)        optional: set the match up first; returns what to hand the opponent
       o.paired(opp, extra) I made the match
       o.claimed(entry)     somebody made a match with me (entry.by is their id)
       o.drop(extra)        optional: the opponent was gone after all
       o.failed(error) */
  function matchmake(db, game, o) {
    var list = db.ref('wordle/mm/' + game), mine = list.child(o.id);
    var all = {}, over = false, busy = false, timer = null, t0 = now();
    function enter() {
      mine.onDisconnect().remove();
      return mine.set({ name: o.name, r: o.r, t: t0, u: o.u || '' });
    }
    function stop() {
      if (over) return;
      over = true; clearInterval(timer); list.off('value', onList);
      mine.onDisconnect().cancel(); mine.remove().catch(function () {});
    }
    function fresh(e) { return e && e.by && now() - (e.byT || 0) < 10000; }
    function lock(ref, patch) {
      var wrote = null;       // judged by what was written: the other player may remove the entry the moment they see it
      return ref.transaction(function (c) {
        wrote = null;
        if (c === null) return c;                 // not loaded: the server will say what is really there
        if (fresh(c) && c.by !== o.id) return;
        wrote = Object.assign({}, c, patch);
        return wrote;
      }, undefined, false).then(function (res) { return res.committed ? wrote : null; });
    }
    function unlock() { return mine.transaction(function (c) { return c && c.by === o.id ? { name: c.name, r: c.r, t: c.t, u: c.u || '' } : c; }, undefined, false); }
    function pick() {
      var waited = function (e) { return (now() - (e.t || now())) / 1000; };
      var best = null, gap = Infinity;
      Object.keys(all).forEach(function (id) {
        var e = all[id];
        if (id <= o.id || !e || !e.name || fresh(e)) return;
        var w = Math.max(waited(e), (now() - t0) / 1000), d = Math.abs((e.r || START) - o.r);
        if ((w >= 40 || d <= 100 + w * 15) && d < gap) { gap = d; best = Object.assign({ id: id }, e); }
      });
      return best;
    }
    function step() {
      if (over || busy) return;
      var opp = pick();
      if (!opp) return;
      busy = true;
      var extra = null;
      lock(mine, { by: o.id, byT: now() }).then(function (ok) {
        if (!ok || over) return null;
        return Promise.resolve(o.create ? o.create(opp) : {}).then(function (x) {
          extra = x || {};
          if (over) { if (o.drop) o.drop(extra); return null; }
          return lock(list.child(opp.id), Object.assign({}, extra, { by: o.id, byT: now() })).then(function (got) {
            if (got && !over) { stop(); o.paired(opp, extra); }
            else { if (o.drop) o.drop(extra); delete all[opp.id]; return unlock(); }
          });
        });
      }).catch(function (e) { if (o.failed) { stop(); o.failed(e); } }).then(function () { busy = false; });
    }
    function onList(s) {
      if (over) return;
      all = s.val() || {};
      var e = all[o.id];
      if (e && e.by && e.by !== o.id && fresh(e)) { stop(); o.claimed(e); return; }
      if (!e) enter().catch(function () {});       // the connection dropped and the server removed it
      step();
    }
    enter().then(function () {
      if (over) return;
      list.on('value', onList, function (e) { stop(); if (o.failed) o.failed(e); });
      timer = setInterval(step, 2000);
    }).catch(function (e) { stop(); if (o.failed) o.failed(e); });
    return { stop: stop };
  }

  window.JXAccount = {
    OWNER_UID: OWNER_UID, ready: ready,
    user: function () { return user || null; },
    // called now (if known) and every time somebody logs in or out
    onChange: function (f) { listeners.push(f); if (user !== undefined) f(user); },
    open: open, nudge: nudge, signOut: signOut, guestName: guestName, friendly: friendly,
    validName: validName, validPass: validPass, rank: rank, matchmake: matchmake
  };
  init();
})();
