/*
 * settings.js: the Settings button on the menu, the themes, and what they change.
 *
 * Choices are saved in the browser (localStorage "jxSettings"), so each person has their own.
 * shared/lock.js reads the same saved choices to hide notifications / polls, mute sounds or skip
 * the loading screen on every page.
 *
 * To add a theme, copy one line in THEMES below:
 *     label    name shown in the settings panel
 *     hue      colour of the page, logo and tab icon (0 = red, 120 = green, 240 = blue, 300 = pink)
 *     sat      how strong that colour is (1 = normal, 0 = gray)
 *     name     website name (logo text and tab name). Leave out to keep "jaxxed"
 *     welcome  the big greeting. Leave out to keep "Welcome!"  (keep it short so it fits on phones)
 *     font     a different font. Leave out to keep the normal one
 *     rainbow  true = the colour keeps moving through the whole rainbow
 */
(function () {
  'use strict';

  var KEY = 'jxSettings';
  var MONO = 'ui-monospace, Menlo, Consolas, "Courier New", monospace';
  var COMIC = '"Comic Sans MS", "Comic Neue", "Chalkboard SE", cursive';
  var SERIF = 'Georgia, "Times New Roman", serif';
  var LOGO_HUE = 276;   // colour of the original purple logo
  var RAINBOW_S = 1;    // seconds the Rainbow theme takes to go all the way round (star power: keep it 0.5 or more)
  var RAINBOW_STEPS = 12;   // colours per trip round; it snaps from one to the next

  var THEMES = {
    classic: { label: 'Classic' },
    purple:  { label: 'Purple', hue: 276 },
    blue:    { label: 'Blue',   hue: 214 },
    teal:    { label: 'Teal',   hue: 175 },
    green:   { label: 'Green',  hue: 135 },
    orange:  { label: 'Orange', hue: 26 },
    pink:    { label: 'Pink',   hue: 328 },
    rainbow: { label: 'Rainbow', hue: 0, rainbow: true },
    evil:    { label: 'Evil',     hue: 0,   sat: 1.25, name: 'EVIL jaxxed',    welcome: 'You again.', font: SERIF },
    hacker:  { label: 'Hacker',   hue: 120, sat: 1.25, name: 'j4xx3d',         welcome: 'ACCESS OK',  font: MONO },
    pirate:  { label: 'Pirate',   hue: 36,  sat: 0.8,  name: "Cap'n jaxxed",   welcome: 'Ahoy!',      font: SERIF },
    royal:   { label: 'Fancy',    hue: 46,  sat: 1.1,  name: 'Sir jaxxed III', welcome: 'Good day.',  font: SERIF },
    uwu:     { label: 'UwU',      hue: 315, sat: 1.2,  name: 'jaxxed uwu',     welcome: 'Hewwo!',     font: COMIC },
    sleepy:  { label: 'Sleepy',   hue: 232, sat: 0.65, name: 'sleepy jaxxed',  welcome: '5 more mins', font: '' },
    old:     { label: 'Grandpa',  hue: 32,  sat: 0.35, name: 'Ol’ jaxxed', welcome: 'Back in my day', font: SERIF }
  };

  var DEFAULTS = {
    theme: 'classic',
    notices: true, polls: true, sounds: true,
    snow: true, motion: true, count: true, clock: true, seconds: true, hour24: false, loading: true,
    size: 'normal',
    sort: 'default',
    cursors: true, cursorShare: true, cursorOpacity: 90, cursorName: '', cursorColor: ''
  };

  /* how the games on the menu are ordered (archive/index.html does the sorting; favorites always stay on top)
       default  the order the cards are written in archive/index.html
       az       by name
       recent   the game whose folder changed most recently on GitHub first
       online   the game with the most people in it right now first (counts come from the menu's live player counts) */
  var SORTS = [['default', 'Default'], ['az', 'A–Z'], ['recent', 'Recently updated'], ['online', 'Most online']];

  var SWITCHES = [
    ['Notifications', [
      ['notices', 'Notification bar', 'Messages at the top of the page'],
      ['polls', 'Polls', 'Vote pop-ups'],
      ['sounds', 'Sounds', 'Soundboard sounds']
    ]],
    ['Display', [
      ['snow', 'Snow'],
      ['motion', 'Animations'],
      ['count', 'People online'],
      ['clock', 'Clock'],
      ['seconds', 'Clock seconds'],
      ['hour24', '24-hour clock'],
      ['loading', 'Loading screen']
    ]]
  ];

  /* ── saved choices ── */
  var memory = {};
  function saved() {
    try { var v = JSON.parse(localStorage.getItem(KEY)); if (v && typeof v === 'object') return v; } catch (e) {}
    return memory;
  }
  function get(name) {
    var v = saved()[name];
    if (name === 'theme') return Object.prototype.hasOwnProperty.call(THEMES, v) ? v : DEFAULTS.theme;
    if (name === 'sort') return SORTS.some(function (s) { return s[0] === v; }) ? v : DEFAULTS.sort;
    return typeof v === typeof DEFAULTS[name] ? v : DEFAULTS[name];
  }
  function store(values) {
    memory = values;
    try { localStorage.setItem(KEY, JSON.stringify(values)); } catch (e) {}
  }
  function set(name, value) {
    var v = {}, old = saved();
    Object.keys(old).forEach(function (k) { v[k] = old[k]; });
    v[name] = value;
    store(v);
    apply();
  }
  /* like set(), but only tells the page's scripts (no theme / tab icon redo), so a slider or a text box can save on every move */
  function quiet(name, value) {
    var v = {}, old = saved();
    Object.keys(old).forEach(function (k) { v[k] = old[k]; });
    v[name] = value;
    store(v);
    window.dispatchEvent(new Event('jx-settings'));
  }

  /* ── colours ── */
  function palette(t) {
    var h = t.hue, s = t.sat === undefined ? 1 : t.sat;
    function c(sat, light) { return 'hsl(' + h + ', ' + Math.min(100, Math.round(sat * s)) + '%, ' + light + '%)'; }
    return {
      '--bg': c(42, 6), '--surface': c(38, 11), '--raised': c(34, 19), '--line': c(34, 23),
      '--text': c(55, 95), '--muted': c(24, 70), '--accent': c(80, 66)
    };
  }

  /* Recolours a GIF by rewriting its colour tables, so every frame keeps its animation. */
  function recolorGif(bytes, hue, sat) {
    var b = new Uint8Array(bytes);
    function table(at, n) {
      for (var i = at; i < at + n * 3; i += 3) {
        var r = b[i] / 255, g = b[i + 1] / 255, bl = b[i + 2] / 255;
        var max = Math.max(r, g, bl), min = Math.min(r, g, bl), d = max - min, l = (max + min) / 2;
        if (!d) continue;                                   // grays, black and white stay as they are
        var s = Math.min(1, d / (1 - Math.abs(2 * l - 1)) * sat);
        var h = max === r ? ((g - bl) / d) % 6 : max === g ? (bl - r) / d + 2 : (r - g) / d + 4;
        h = ((h * 60 + hue - LOGO_HUE) % 360 + 360) % 360;
        var a = s * Math.min(l, 1 - l);
        [0, 8, 4].forEach(function (n, j) {
          var k = (n + h / 30) % 12;
          b[i + j] = Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
        });
      }
    }
    var p = 13;
    function skipBlocks() { while (p < b.length && b[p]) p += b[p] + 1; p++; }
    if (b[10] & 0x80) { var n = 2 << (b[10] & 7); table(p, n); p += n * 3; }
    while (p < b.length) {
      var kind = b[p++];
      if (kind === 0x21) { p++; skipBlocks(); }
      else if (kind === 0x2c) {
        var flags = b[p + 8]; p += 9;
        if (flags & 0x80) { var m = 2 << (flags & 7); table(p, m); p += m * 3; }
        p++; skipBlocks();
      } else break;
    }
    return b;
  }

  var me = document.currentScript;
  function siteFile(name) {
    // The outer preview tab is outside the staged iframe's service worker scope.
    if (name === 'favicon-small.gif' && me.src.includes('/preview/run/')) return new URL('/' + name, me.src).href;
    return new URL('../' + name, me.src).href;
  }
  var gifCache = {};
  /* "turn" is only used by the Rainbow theme, which asks for one colour at a time */
  function iconUrl(file, themeId, turn) {
    var t = THEMES[themeId], hue = turn === undefined ? t.hue : turn;
    if (hue === undefined || (hue === LOGO_HUE && !t.sat) || (t.rainbow && turn === undefined)) return Promise.resolve(siteFile(file));
    var key = file + '|' + themeId + '|' + hue;
    if (!gifCache[key]) {
      gifCache[key] = fetch(siteFile(file)).then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.arrayBuffer();
      }).then(function (buf) {
        return new Promise(function (done, fail) {
          var reader = new FileReader();
          reader.onload = function () { done(reader.result); };
          reader.onerror = fail;
          reader.readAsDataURL(new Blob([recolorGif(buf, hue, t.sat === undefined ? 1 : t.sat)], { type: 'image/gif' }));
        });
      }).catch(function () { delete gifCache[key]; return siteFile(file); });
    }
    return gifCache[key];
  }

  /* ── putting the choices on the page ── */
  // archive/index.html writes the heading (with the player's name), from this greeting
  function greet(text) {
    var h = document.querySelector('.welcome');
    if (!h) return;
    h.setAttribute('data-greeting', text);
    window.dispatchEvent(new Event('jx-greeting'));
  }

  /* The tab belongs to the main page this one is framed in, so the name and icon are set there. */
  function dressTab(themeId, name, bg) {
    var doc = document;
    try { if (window.top !== window && window.top.__jxShell === true) doc = window.top.document; } catch (e) {}
    doc.title = name;
    var color = doc.querySelector('meta[name="theme-color"]');
    if (color) color.setAttribute('content', bg);
    if (!THEMES[themeId].rainbow) tabIcon(themeId);        // the rainbow sets its own as it goes
  }

  function tabIcon(themeId, turn) {
    var doc = document;
    try { if (window.top !== window && window.top.__jxShell === true) doc = window.top.document; } catch (e) {}
    iconUrl('favicon-small.gif', themeId, turn).then(function (url) {
      if (get('theme') !== themeId) return;                // another theme was picked meanwhile
      Array.prototype.forEach.call(doc.querySelectorAll('link[rel~="icon"]'), function (l) { l.parentNode.removeChild(l); });
      var link = doc.createElement('link');
      link.rel = 'icon'; link.type = 'image/gif'; link.href = url;
      doc.head.appendChild(link);
    });
  }

  function styleCount() {
    var frame = document.querySelector('.online iframe');
    try {
      var el = frame.contentDocument.getElementById('count');
      var muted = document.documentElement.style.getPropertyValue('--muted');
      var font = THEMES[get('theme')].font;
      el.style.color = muted;
      el.style.fontFamily = font || '';
    } catch (e) {}
  }

  function paint(colors, hue) {
    var html = document.documentElement;
    Object.keys(colors).forEach(function (v) { html.style.setProperty(v, colors[v]); });
    html.style.setProperty('--welcome-color', colors['--accent']);
    html.style.setProperty('--jx-snow-turn', (hue - 38) + 'deg');
  }

  /* The Rainbow theme flips through colours like a Mario star. With Animations off it holds one colour. */
  var rainbowTimer = null, rainbowIcon = null;
  function rainbowStep() {
    var step = Math.floor(Date.now() / (RAINBOW_S * 1000) * RAINBOW_STEPS) % RAINBOW_STEPS;
    var hue = get('motion') ? step * (360 / RAINBOW_STEPS) : LOGO_HUE;
    document.documentElement.style.setProperty('--jx-hue', hue);
    paint(palette({ hue: hue }), hue);
    styleCount();
    // the tab icon goes at a gentler pace, since browsers can't swap it this quickly
    var turn = get('motion') ? Math.floor(Date.now() / 400) % 6 * 60 : Math.floor(hue / 60) * 60;
    if (turn !== rainbowIcon) { rainbowIcon = turn; tabIcon('rainbow', turn); }
  }
  function rainbow(on) {
    clearInterval(rainbowTimer);
    rainbowTimer = null;
    rainbowIcon = null;
    if (!on) { document.documentElement.style.removeProperty('--jx-hue'); return; }
    rainbowStep();
    if (get('motion')) rainbowTimer = setInterval(rainbowStep, RAINBOW_S * 1000 / RAINBOW_STEPS / 2);
  }

  function apply() {
    var html = document.documentElement, id = get('theme'), t = THEMES[id];
    var colors = t.hue === undefined ? null : palette(t);

    ['--bg', '--surface', '--raised', '--line', '--text', '--muted', '--accent'].forEach(function (v) {
      if (colors) html.style.setProperty(v, colors[v]); else html.style.removeProperty(v);
    });
    if (colors) html.setAttribute('data-jx-theme', id); else html.removeAttribute('data-jx-theme');
    try { localStorage.setItem('jxThemeColors', JSON.stringify(colors ? { c: colors, f: t.font || '' } : null)); } catch (e) {}   // read by the auto-update notice on index.html
    if (colors) html.style.setProperty('--welcome-color', colors['--accent']); else html.style.removeProperty('--welcome-color');
    if (t.font) html.style.setProperty('--jx-font', t.font); else html.style.removeProperty('--jx-font');
    html.classList.toggle('jx-font', !!t.font);

    html.classList.toggle('jx-no-snow', !get('snow'));
    html.classList.toggle('jx-still', !get('motion'));
    html.classList.toggle('jx-no-count', !get('count'));
    html.classList.toggle('jx-no-clock', !get('clock'));
    html.classList.toggle('jx-no-seconds', !get('seconds'));
    html.setAttribute('data-jx-size', get('size'));

    if (colors) html.style.setProperty('--jx-snow-turn', (t.hue - 38) + 'deg'); else html.style.removeProperty('--jx-snow-turn');

    var name = t.name || 'jaxxed';
    var brand = document.querySelector('.brand span'), logo = document.querySelector('.brand img');
    if (brand) brand.textContent = name;
    if (logo) iconUrl('favicon.gif', id).then(function (url) {
      if (get('theme') === id && logo.src !== url) logo.src = url;
    });
    greet(t.welcome || 'Welcome!');
    dressTab(id, name, colors ? colors['--bg'] : '#0f0f0f');
    rainbow(!!t.rainbow);
    styleCount();
    refreshPanel();

    // game pages read these two to match their home button and loading screen to the theme
    var v = saved(), filter = '', bg = colors ? colors['--bg'] : '';
    if (t.rainbow) filter = 'rainbow';
    else if (colors) filter = 'hue-rotate(' + (t.hue - LOGO_HUE) + 'deg) saturate(' + (t.sat === undefined ? 1 : t.sat) + ')';
    if ((v.iconFilter || '') !== filter || (v.loadBg || '') !== bg) {
      var copy = {};
      Object.keys(v).forEach(function (k) { copy[k] = v[k]; });
      copy.iconFilter = filter; copy.loadBg = bg;
      store(copy);
    }

    window.dispatchEvent(new Event('jx-settings'));
  }

  /* ── styles ── */
  var T = 'html[data-jx-theme] ';
  var css = [
    /* themes: the few places the page uses a fixed gray */
    T + '.search input { background: var(--surface); }',
    T + '.search input:focus { box-shadow: 0 0 0 2px var(--accent); }',
    T + '.suggest:hover { background: var(--raised); }',
    T + '.card-go { background: var(--raised); }',
    T + '.aiinfo-panel { background: var(--surface); border-color: var(--line); color: var(--text); }',
    T + '.aiinfo-btn, ' + T + '.jx-gear { background: var(--surface); box-shadow: 0 0 0 1px var(--line); color: var(--text); }',
    T + '.aiinfo-text { color: var(--muted); }',
    T + '::-webkit-scrollbar-thumb { background: var(--raised); }',
    T + '.pl-embed { --pl-v1: var(--accent); --pl-v2: var(--accent); --pl-v5: var(--text); }',
    T + '.pl-time, ' + T + '.pl-wd { color: var(--text); }',
    T + '.pl-mer, ' + T + '.pl-date { color: var(--muted); }',
    T + '#jx-snow, ' + T + '.jx-drift { filter: brightness(.65) sepia(1) saturate(5) hue-rotate(var(--jx-snow-turn, 0deg)); }',
    /* rainbow: every letter of the greeting gets its own colour, and the logo turns with it */
    'html[data-jx-theme="rainbow"] .welcome .ch { color: hsl(calc(var(--jx-hue, 0) + var(--i) * 40), 90%, 68%); }',
    'html[data-jx-theme="rainbow"] .brand img { filter: hue-rotate(calc((var(--jx-hue, 276) - 276) * 1deg)); }',
    'html.jx-font body, html.jx-font .welcome, html.jx-font .pl-embed, html.jx-font .aiinfo-root { font-family: var(--jx-font); }',

    /* switches */
    'html.jx-no-snow #jx-snow, html.jx-no-snow .jx-drift, html.jx-no-count .online, html.jx-no-clock .clock { display: none; }',
    'html.jx-no-count .clock { margin-top: 5px; }',
    'html.jx-no-seconds .pl-colon-s, html.jx-no-seconds .pl-sec { display: none; }',
    'html.jx-still *, html.jx-still *::before, html.jx-still *::after { animation: none !important; transition: none !important; }',
    'html.jx-still .card { transform: none !important; }',
    'html.jx-still .pl-sparks, html.jx-still .card-media::after { display: none; }',

    /* card size */
    'html[data-jx-size="small"] .catalog { grid-template-columns: repeat(8, minmax(0, 1fr)); }',
    'html[data-jx-size="large"] .catalog { grid-template-columns: repeat(4, minmax(0, 1fr)); }',
    '@media (max-width: 1100px) { html[data-jx-size="small"] .catalog { grid-template-columns: repeat(6, minmax(0, 1fr)); }',
    '  html[data-jx-size="large"] .catalog { grid-template-columns: repeat(3, minmax(0, 1fr)); } }',
    '@media (max-width: 800px) { html[data-jx-size="small"] .catalog { grid-template-columns: repeat(4, minmax(0, 1fr)); }',
    '  html[data-jx-size="large"] .catalog { grid-template-columns: repeat(2, minmax(0, 1fr)); } }',
    '@media (max-width: 560px) { html[data-jx-size="small"] .catalog { grid-template-columns: repeat(3, minmax(0, 1fr)); }',
    '  html[data-jx-size="large"] .catalog { grid-template-columns: minmax(0, 1fr); } }',

    /* the button and the panel */
    /* bottom right, mirroring the info button, so a notification at the top never covers it */
    '.jx-gear { position: fixed; z-index: 99999; right: 24px; bottom: 24px; width: 44px; height: 44px; padding: 0; display: grid; place-items: center;',
    '  border: 0; border-radius: 50%; background: #272727; box-shadow: 0 0 0 1px #3d3d3d; color: var(--text); cursor: pointer; }',
    '.jx-gear:hover { filter: brightness(1.3); }',
    '@media (max-width: 480px) { .jx-gear { right: 16px; bottom: 16px; } html .aiinfo-panel { max-width: calc(100vw - 150px); } }',
    '.jx-panel { width: min(100% - 24px, 440px); max-height: min(86vh, 720px); max-height: min(86dvh, 720px); padding: 0; overflow: hidden auto; overscroll-behavior: contain;',
    '  border: 1px solid var(--line); border-radius: 16px; background: var(--bg); color: var(--text); text-align: left; font: inherit; }',
    '.jx-panel::backdrop { background: rgba(0, 0, 0, .65); }',
    '.jx-head { position: sticky; top: 0; display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 12px 20px;',
    '  background: var(--bg); border-bottom: 1px solid var(--line); }',
    '.jx-head h2 { margin: 0; font-size: 18px; font-weight: 500; }',
    /* the title bar is the handle for dragging the window around */
    '.jx-head { z-index: 1; cursor: grab; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }',
    '.jx-head::before { content: ""; position: absolute; top: 6px; left: 50%; width: 36px; height: 4px; margin-left: -18px; border-radius: 4px; background: var(--raised); }',
    '.jx-panel.jx-dragging .jx-head { cursor: grabbing; }',
    '.jx-close { width: 36px; height: 36px; border: 0; border-radius: 50%; background: transparent; color: var(--muted); font-size: 22px; cursor: pointer; }',
    '.jx-close:hover { background: var(--surface); color: var(--text); }',
    '.jx-body { padding: 4px 20px 20px; }',
    '.jx-body h3 { margin: 20px 0 8px; font-size: 12px; font-weight: 500; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }',
    '.jx-choices { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; }',
    '.jx-choices.jx-three { grid-template-columns: repeat(3, minmax(0, 1fr)); }',
    '.jx-choices.jx-two { grid-template-columns: repeat(2, minmax(0, 1fr)); }',
    '.jx-three .jx-choice, .jx-two .jx-choice { text-align: center; line-height: 1.2; }',
    '.jx-choice { display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 40px; padding: 6px 8px; font: inherit; font-size: 13px;',
    '  border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--text); cursor: pointer; }',
    '.jx-choice[aria-pressed="true"] { border-color: var(--text); box-shadow: 0 0 0 1px var(--text); }',
    '.jx-dot { flex: none; width: 12px; height: 12px; border-radius: 50%; }',
    '.jx-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 9px 0; font-size: 15px; cursor: pointer; }',
    '.jx-row small { display: block; font-size: 12px; color: var(--muted); }',
    '.jx-row input { -webkit-appearance: none; appearance: none; flex: none; position: relative; width: 40px; height: 24px; margin: 0; border-radius: 99px; background: var(--raised); cursor: pointer; }',
    '.jx-row input::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: var(--muted); transition: transform .15s ease; }',
    '.jx-row input:checked { background: var(--accent, #d6d6d6); }',
    '.jx-row input:checked::after { transform: translateX(16px); background: var(--bg); }',
    /* cursors */
    '.jx-slide { display: flex; align-items: center; gap: 12px; padding: 9px 0; font-size: 15px; }',
    '.jx-slide span:first-child { flex: none; }',
    '.jx-slide input { flex: 1 1 auto; min-width: 0; accent-color: var(--accent, #d6d6d6); }',
    '.jx-slide output { flex: none; width: 40px; text-align: right; font-size: 13px; color: var(--muted); }',
    '.jx-text { display: block; width: 100%; margin: 0 0 10px; padding: 9px 12px; font: inherit; font-size: 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--text); }',
    '.jx-text::placeholder { color: var(--muted); }',
    '.jx-choice[data-group="cursorColor"] .jx-dot { box-shadow: 0 0 0 1px rgba(255, 255, 255, .35); }',
    '.jx-prev-label { box-shadow: 0 0 0 1px rgba(255, 255, 255, .3); }',
    '.jx-warn { margin: -4px 0 10px; font-size: 12px; color: #ff8a80; }',
    '.jx-note { margin: 10px 0 0; font-size: 12px; line-height: 1.45; color: var(--muted); }',
    '.jx-prev { position: relative; height: 54px; margin: 0 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); overflow: hidden; }',
    '.jx-prev svg { position: absolute; left: 18px; top: 10px; width: 16px; height: 22px; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .55)); }',
    '.jx-prev-label { position: absolute; left: 31px; top: 27px; display: flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: 99px; font-size: 12px; font-weight: 500; line-height: 1.4; white-space: nowrap; }',
    '.jx-prev-label.jx-tagonly { padding: 2px 3px; }',
    '.jx-prev-tag { padding: 0 6px; border-radius: 99px; font-size: 10px; font-weight: 700; letter-spacing: .06em; line-height: 1.5; }',
    '.jx-prev-tag.owner { background: #c4a5ff; color: #24133e; }',
    '.jx-prev-tag.admin { background: #b33939; color: #fff; }',
    '.jx-prev-tag.rng { background:#372354; color:#decaff; }',
    '.jx-prev-tag.mod { background: #58a6ff; color: #06182e; }',
    '.jx-reset { width: 100%; margin-top: 20px; }',
    '.jx-panel button:focus-visible, .jx-panel input:focus-visible, .jx-gear:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; }'
  ].join('\n');

  var style = document.createElement('style');
  style.textContent = css;

  /* ── the panel ── */
  var panel = null;

  /* Dragging the title bar moves the window. It wobbles like jelly: a loose spring leans it with
     sideways speed and squashes it with up / down speed, and each row follows a moment behind,
     which sends a wave down the window. Switching Animations off keeps the dragging, minus the wobble. */
  function makeDraggable(win, head, body) {
    var x = 0, y = 0;                      // how far the window has been moved from the middle
    var drag = null, frame = 0, last = 0;
    var lastX = 0, lastY = 0, vx = 0, vy = 0;
    var lean = { at: 0, v: 0 }, squash = { at: 0, v: 0 };
    var trail = [];                        // recent wobble, newest first: rows further down read older values
    var STIFF = 230, DAMP = 9.5;           // softer / bouncier: lower these

    function limit(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
    function wobbly() { return get('motion'); }

    // part of the window may hang off the left or bottom, but the title bar and close button stay on screen
    function place(nx, ny) {
      var w = win.offsetWidth, h = win.offsetHeight, vw = document.documentElement.clientWidth, vh = window.innerHeight;
      var left = (vw - w) / 2, top = (vh - h) / 2, keep = Math.min(120, w);
      x = limit(nx, keep - w - left, vw - w - left);
      y = limit(ny, -top, vh - head.offsetHeight - top);
      win.style.translate = Math.round(x) + 'px ' + Math.round(y) + 'px';
    }

    function rest() {
      cancelAnimationFrame(frame);
      frame = 0;
      lean.at = lean.v = squash.at = squash.v = vx = vy = 0;
      trail = [];
      win.style.transform = win.style.borderRadius = win.style.transformOrigin = '';
      Array.prototype.forEach.call(body.children, function (row) { row.style.transform = ''; });
    }

    function spring(s, target, dt) {
      s.v += (STIFF * (target - s.at) - DAMP * s.v) * dt;
      s.at += s.v * dt;
    }

    function step(now) {
      var dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
      last = now;
      // pointer speed, smoothed (it fades out by itself when the pointer holds still)
      var blend = Math.min(1, dt * 18);
      vx += ((x - lastX) / dt - vx) * blend;
      vy += ((y - lastY) / dt - vy) * blend;
      lastX = x; lastY = y;

      var toLean = drag ? limit(-vx * 0.008, -11, 11) : 0;
      var toSquash = drag ? limit((Math.abs(vy) - Math.abs(vx)) * 0.00006, -0.07, 0.07) : 0;
      for (var i = 0; i < 4; i++) { spring(lean, toLean, dt / 4); spring(squash, toSquash, dt / 4); }
      var a = limit(lean.at, -14, 14), q = limit(squash.at, -0.12, 0.12);

      win.style.transform = 'skewX(' + a.toFixed(2) + 'deg) scale(' + (1 - q).toFixed(4) + ', ' + (1 + q).toFixed(4) + ')';
      var r1 = limit(16 + a * 2.2 + q * 120, 6, 40).toFixed(1) + 'px', r2 = limit(16 - a * 2.2 - q * 120, 6, 40).toFixed(1) + 'px';
      win.style.borderRadius = r1 + ' ' + r2 + ' ' + r1 + ' ' + r2;

      trail.unshift({ a: a, q: q });
      if (trail.length > 40) trail.pop();
      var moving = false;
      Array.prototype.forEach.call(body.children, function (row, n) {
        var old = trail[Math.min(trail.length - 1, 2 + n * 2)];
        var dx = limit((old.a - a) * 1.8 + (old.q - q) * 90, -18, 18);
        if (Math.abs(dx) > 0.1) moving = true;
        row.style.transform = 'translateX(' + dx.toFixed(2) + 'px)';
      });

      var still = !drag && !moving && Math.abs(lean.at) < 0.05 && Math.abs(lean.v) < 0.5 &&
        Math.abs(squash.at) < 0.001 && Math.abs(squash.v) < 0.01;
      if (still) rest(); else frame = requestAnimationFrame(step);
    }

    function wake() {
      if (frame || !wobbly()) return;
      last = performance.now(); lastX = x; lastY = y;
      frame = requestAnimationFrame(step);
    }

    head.addEventListener('pointerdown', function (e) {
      if (drag || !e.isPrimary || e.button !== 0 || e.target.closest('button')) return;
      e.preventDefault();
      drag = { id: e.pointerId, px: e.clientX - x, py: e.clientY - y };
      try { head.setPointerCapture(e.pointerId); } catch (err) {}
      win.classList.add('jx-dragging');
      if (!wobbly()) return;
      var r = win.getBoundingClientRect();
      win.style.transformOrigin = Math.round(e.clientX - r.left) + 'px ' + Math.round(e.clientY - r.top) + 'px';   // stretches from where it's held
      squash.v -= 0.5;                     // a little squish when grabbed
      wake();
    });
    head.addEventListener('pointermove', function (e) {
      if (drag && e.pointerId === drag.id) place(e.clientX - drag.px, e.clientY - drag.py);
    });
    function drop(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      drag = null;
      win.classList.remove('jx-dragging');
      if (wobbly()) { squash.v += 0.7; wake(); }   // and a plop when let go
    }
    head.addEventListener('pointerup', drop);
    head.addEventListener('pointercancel', drop);
    head.addEventListener('lostpointercapture', drop);
    window.addEventListener('resize', function () { if (win.open) place(x, y); });
    window.addEventListener('jx-settings', function () { if (!wobbly()) rest(); });
    win.addEventListener('close', function () { drop(); rest(); });

    return function () { place(x, y); };   // call after opening: it comes back where it was left
  }

  function make(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function choice(label, group, value, dot) {
    var b = make('button', 'jx-choice');
    b.type = 'button';
    b.setAttribute('data-group', group);
    b.setAttribute('data-value', value);
    if (dot) { var d = make('span', 'jx-dot'); d.style.background = dot; b.appendChild(d); }
    b.appendChild(document.createTextNode(label));
    b.addEventListener('click', function () { set(group, value); });
    return b;
  }
  function refreshPanel() {
    if (!panel) return;
    Array.prototype.forEach.call(panel.querySelectorAll('.jx-choice[data-group]'), function (b) {
      b.setAttribute('aria-pressed', String(get(b.getAttribute('data-group')) === b.getAttribute('data-value')));
    });
    Array.prototype.forEach.call(panel.querySelectorAll('input[data-name]'), function (i) { i.checked = get(i.getAttribute('data-name')); });
    Array.prototype.forEach.call(panel.querySelectorAll('input[data-field]'), function (i) {
      if (document.activeElement === i) return;   // never rewrite what somebody is in the middle of typing or dragging
      i.value = get(i.getAttribute('data-field'));
      var out = i.parentNode.querySelector('output');
      if (out) out.textContent = i.value + '%';
    });
    drawPreview();
  }

  /* the little preview of your own cursor in the panel (what others see, tag included) */
  var preview = null;
  function inkFor(hex) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#111' : '#fff';
  }
  function drawPreview() {
    if (!preview) return;
    var C = window.jxCursors, color = get('cursorColor');
    if (!/^#[0-9a-f]{6}$/i.test(color)) color = C ? C.colors[0] : '#4aa8ff';
    var name = C ? C.cleanName(get('cursorName')) : String(get('cursorName')).trim().slice(0, 16);
    if (C && C.reserved(name)) name = '';
    var tag = window.jxCursorTag === 'owner' || window.jxCursorTag === 'admin' || window.jxCursorTag === 'mod' ? window.jxCursorTag : '';
    preview.innerHTML = '<svg viewBox="0 0 16 22" aria-hidden="true"><path d="M1.5 1.5v15.2l3.9-3.7 2.8 6.3 2.6-1.2-2.8-6.2h5.3z" fill="' + color + '" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/></svg>';
    if (name || tag || window.jxCursorCrown) {
      var label = make('span', 'jx-prev-label' + (name ? '' : ' jx-tagonly'));
      label.style.background = color;
      label.style.color = inkFor(color);
      if (window.jxCursorCrown) label.appendChild(make('b', 'jx-prev-tag rng', '♛ RNG #1'));
      if (tag) label.appendChild(make('b', 'jx-prev-tag ' + tag, tag.toUpperCase()));
      if (name) label.appendChild(document.createTextNode(name));
      preview.appendChild(label);
    }
  }
  window.addEventListener('jx-cursor-tag', drawPreview);

  function switchRow(s) {
    var row = make('label', 'jx-row'), text = make('span', '', s[1]), input = make('input');
    if (s[2]) text.appendChild(make('small', '', s[2]));
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.setAttribute('data-name', s[0]);
    input.addEventListener('change', function () { set(s[0], input.checked); });
    row.appendChild(text);
    row.appendChild(input);
    return row;
  }

  function buildPanel() {
    var gear = make('button', 'jx-gear');
    gear.type = 'button';
    gear.title = 'Settings';
    gear.setAttribute('aria-label', 'Settings');
    gear.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
      '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/></svg>';

    panel = make('dialog', 'jx-panel');
    panel.setAttribute('aria-label', 'Settings');
    var head = make('div', 'jx-head'), close = make('button', 'jx-close', '×'), body = make('div', 'jx-body');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close settings');
    head.appendChild(make('h2', '', 'Settings'));
    head.appendChild(close);
    panel.appendChild(head);
    panel.appendChild(body);

    body.appendChild(make('h3', '', 'Themes'));
    var grid = make('div', 'jx-choices');
    Object.keys(THEMES).forEach(function (id) {
      var t = THEMES[id];
      var dot = t.rainbow ? 'conic-gradient(#f55, #fb3, #fe4, #5d6, #4be, #a6f, #f55)' : t.hue === undefined ? '#9a9a9a' : palette(t)['--accent'];
      grid.appendChild(choice(t.label, 'theme', id, dot));
    });
    body.appendChild(grid);

    SWITCHES.forEach(function (section) {
      body.appendChild(make('h3', '', section[0]));
      section[1].forEach(function (s) { body.appendChild(switchRow(s)); });
    });

    /* cursors: only the main games page loads cursors.js, which is why this section is only filled in there */
    body.appendChild(make('h3', '', 'Cursors'));
    body.appendChild(switchRow(['cursors', 'Show other cursors', 'See where everyone else is pointing and tapping']));
    var slide = make('label', 'jx-slide'), pct = make('output'), range = make('input');
    range.type = 'range'; range.min = '10'; range.max = '100'; range.step = '5';
    range.setAttribute('data-field', 'cursorOpacity');
    range.setAttribute('aria-label', 'Cursor opacity');
    range.addEventListener('input', function () { pct.textContent = range.value + '%'; quiet('cursorOpacity', Number(range.value)); });
    slide.appendChild(make('span', '', 'Opacity'));
    slide.appendChild(range);
    slide.appendChild(pct);
    body.appendChild(slide);
    body.appendChild(switchRow(['cursorShare', 'Show my cursor to others', 'Everyone sees your mouse or taps on this page']));

    body.appendChild(make('h3', '', 'Your cursor'));
    preview = make('div', 'jx-prev');
    body.appendChild(preview);
    var nameBox = make('input', 'jx-text'), warn = make('div', 'jx-warn');
    nameBox.type = 'text'; nameBox.maxLength = 16;
    nameBox.placeholder = 'Name (leave empty for no name)';
    nameBox.setAttribute('data-field', 'cursorName');
    nameBox.setAttribute('aria-label', 'Cursor name');
    nameBox.autocomplete = 'off'; nameBox.spellcheck = false;
    warn.hidden = true;
    nameBox.addEventListener('input', function () {
      var C = window.jxCursors, v = nameBox.value;
      if (C && C.reserved(v)) { warn.textContent = 'That name is kept for the OWNER, ADMIN and MOD tags.'; warn.hidden = false; return; }
      warn.hidden = true;
      quiet('cursorName', v);
      drawPreview();
    });
    body.appendChild(nameBox);
    body.appendChild(warn);
    var swatches = make('div', 'jx-choices jx-three');
    swatches.appendChild(choice('Random', 'cursorColor', ''));
    ['#ff5d5d', '#ff9a3c', '#f2c230', '#5ccf6a', '#2fc4b2', '#4aa8ff', '#7a7cff', '#b36cff', '#ff6cc0', '#9aa4b2', '#000000'].forEach(function (c, i) {
      swatches.appendChild(choice(['Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Blue', 'Indigo', 'Purple', 'Pink', 'Gray', 'Black'][i], 'cursorColor', c, c));
    });
    body.appendChild(swatches);
    body.appendChild(make('p', 'jx-note', 'Tags rely on the admin panel, so sign in to the panel to get your tag.'));

    body.appendChild(make('h3', '', 'Sort games'));
    var sorts = make('div', 'jx-choices jx-two');
    SORTS.forEach(function (s) { sorts.appendChild(choice(s[1], 'sort', s[0])); });
    body.appendChild(sorts);

    body.appendChild(make('h3', '', 'Game card size'));
    var sizes = make('div', 'jx-choices jx-three');
    [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']].forEach(function (s) { sizes.appendChild(choice(s[1], 'size', s[0])); });
    body.appendChild(sizes);

    var reset = make('button', 'jx-choice jx-reset', 'Reset to default');
    reset.type = 'button';
    reset.addEventListener('click', function () { store({}); apply(); });
    body.appendChild(reset);

    var settle = makeDraggable(panel, head, body);
    gear.addEventListener('click', function () { refreshPanel(); panel.showModal(); settle(); });
    close.addEventListener('click', function () { panel.close(); });
    // a click on the dimmed area around the panel closes it
    panel.addEventListener('click', function (e) {
      var r = panel.getBoundingClientRect();
      if (e.target === panel && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) panel.close();
    });

    document.body.appendChild(gear);
    document.body.appendChild(panel);
  }

  window.jxSettings = { get: get, set: set, quiet: quiet };

  function start() {
    document.head.appendChild(style);     // added last, so it wins over the page's own styles
    buildPanel();
    var count = document.querySelector('.online iframe');
    if (count) count.addEventListener('load', styleCount);
    apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
