/* gate.js: keeps the games and the admin page from opening on their own address.

   They only run inside the full-screen frame that the main page (index.html) opens after O + P
   (or after the hidden admin shortcut), so the address bar and the tab title never change.
   Opened any other way (typing /archive, a game's address, /admin ...), the visitor is sent to the main page.

   Every page that should be hidden needs this as the FIRST thing in its <head>:
       <script src="../shared/gate.js"></script>
   (shared/lock.js has the same check built in, so a new game that loads lock.js is covered too.)

   This hides the addresses, it is not real security: the files are still public on GitHub Pages. */
(function () {
  var me = document.currentScript, only = me && me.getAttribute('data-only-mode');
  // data-only-mode="admin": only guard the page when its address has ?mode=admin (the notice page is also an embed)
  if (only) { try { if (new URLSearchParams(location.search).get('mode') !== only) return; } catch (e) {} }
  try { if (window.top !== window && window.top.__jxShell === true) return; } catch (e) {}
  document.documentElement.style.display = 'none';
  location.replace('/');
})();
