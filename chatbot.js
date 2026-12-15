/* Nafter sales chatbot widget (Phase 1). Talks to chatbot/chat.php. */
(function () {
  'use strict';
  if (window.__nafterChat) return;
  window.__nafterChat = true;

  var ENDPOINT = 'chatbot/chat.php';
  var STORE_KEY = 'nafter_chat_log_v1';
  var OPEN_KEY = 'nafter_chat_open_v1';
  var GREETING = "Hi! I'm Nafter's assistant. Ask me about our AI services, platforms like Nafter EMS or Juzento, pricing, or book a **free 30-min AI audit**.";
  var CHIPS = ['What services do you offer?', 'Nafter EMS pricing', 'AI sales agents', 'Book a free AI audit'];

  var ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  var ICON_CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  var ICON_RESET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
  var ICON_SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>';

  // ---------- safe mini-markdown: escape first, then allow bold, links, bullets ----------
  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function inline(s) {
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,!?])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    s = s.replace(/(^|[\s(])([\w.+-]+@[\w-]+\.[\w.]+\w)/g, '$1<a href="mailto:$2">$2</a>');
    return s;
  }
  function render(md) {
    var lines = esc(md).split(/\r?\n/), html = '', list = false, para = [];
    function flush() { if (para.length) { html += '<p>' + inline(para.join('<br>')) + '</p>'; para = []; } }
    lines.forEach(function (line) {
      var m = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (m) { flush(); if (!list) { html += '<ul>'; list = true; } html += '<li>' + inline(m[1]) + '</li>'; return; }
      if (list) { html += '</ul>'; list = false; }
      if (line.trim() === '') { flush(); return; }
      para.push(line.replace(/^#+\s*/, ''));
    });
    flush();
    if (list) html += '</ul>';
    return html;
  }

  // ---------- state (kept per browser tab so the chat survives page navigation) ----------
  function load() { try { return JSON.parse(sessionStorage.getItem(STORE_KEY)) || []; } catch (e) { return []; } }
  function save() { try { sessionStorage.setItem(STORE_KEY, JSON.stringify(log.slice(-80))); } catch (e) {} }
  var log = load();
  var busy = false;

  // ---------- DOM ----------
  var root = document.createElement('div');
  root.className = 'nfc-root';
  root.innerHTML =
    '<button type="button" class="nfc-launcher" aria-label="Open chat with Nafter">' + ICON_CHAT + '<span>Chat with us</span></button>' +
    '<section class="nfc-panel" role="dialog" aria-label="Nafter sales assistant">' +
      '<header class="nfc-head"><div class="nfc-avatar">N</div>' +
        '<div class="nfc-title"><strong>Nafter Assistant</strong><span>Typically replies instantly</span></div>' +
        '<button type="button" class="nfc-icon-btn" data-act="reset" title="Start a new chat" aria-label="Start a new chat">' + ICON_RESET + '</button>' +
        '<button type="button" class="nfc-icon-btn" data-act="close" title="Close" aria-label="Close chat">' + ICON_CLOSE + '</button>' +
      '</header>' +
      '<div class="nfc-body" aria-live="polite"></div>' +
      '<div class="nfc-chips"></div>' +
      '<form class="nfc-form"><textarea class="nfc-input" rows="1" maxlength="1500" placeholder="Type your question…" aria-label="Your message"></textarea>' +
        '<button type="submit" class="nfc-send" aria-label="Send">' + ICON_SEND + '</button></form>' +
      '<div class="nfc-foot">Nafter Assistant · <a href="https://wa.me/918015795921" target="_blank" rel="noopener">WhatsApp a human</a></div>' +
    '</section>';

  var body = root.querySelector('.nfc-body');
  var chips = root.querySelector('.nfc-chips');
  var form = root.querySelector('.nfc-form');
  var input = root.querySelector('.nfc-input');
  var send = root.querySelector('.nfc-send');

  function bubble(role, text, extra) {
    var el = document.createElement('div');
    el.className = 'nfc-msg ' + role + (extra ? ' ' + extra : '');
    if (role === 'user') el.textContent = text; else el.innerHTML = render(text);
    body.appendChild(el);
    body.scrollTop = body.scrollHeight;
  }
  // "Related topics" buttons under the latest answer; clicking one asks about it.
  function suggest(list) {
    var old = body.querySelector('.nfc-suggest');
    if (old) old.remove();
    if (!list || !list.length) return;
    var wrap = document.createElement('div');
    wrap.className = 'nfc-suggest';
    list.slice(0, 3).forEach(function (title) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'nfc-chip'; b.textContent = title;
      b.addEventListener('click', function () { wrap.remove(); ask(title); });
      wrap.appendChild(b);
    });
    body.appendChild(wrap);
    body.scrollTop = body.scrollHeight;
  }
  function renderAll() {
    body.innerHTML = '';
    bubble('bot', GREETING);
    log.forEach(function (m) { bubble(m.role, m.text); });
    chips.style.display = log.length ? 'none' : '';
  }
  CHIPS.forEach(function (c) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'nfc-chip'; b.textContent = c;
    b.addEventListener('click', function () { ask(c); });
    chips.appendChild(b);
  });

  function setOpen(open) {
    root.classList.toggle('is-open', open);
    try { sessionStorage.setItem(OPEN_KEY, open ? '1' : ''); } catch (e) {}
    if (open) { body.scrollTop = body.scrollHeight; setTimeout(function () { input.focus(); }, 50); }
  }

  function post(payload) {
    return fetch(ENDPOINT, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify(payload)
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false }; });
    });
  }

  function ask(text) {
    text = (text || '').trim();
    if (!text || busy) return;
    busy = true; send.disabled = true; chips.style.display = 'none';
    log.push({ role: 'user', text: text }); save();
    bubble('user', text);
    input.value = ''; autosize();

    var typing = document.createElement('div');
    typing.className = 'nfc-typing'; typing.innerHTML = '<i></i><i></i><i></i>';
    body.appendChild(typing); body.scrollTop = body.scrollHeight;

    post({ action: 'message', message: text, page: location.pathname })
      .then(function (res) {
        typing.remove();
        if (res && res.ok && res.reply) {
          log.push({ role: 'bot', text: res.reply }); save();
          bubble('bot', res.reply);
          suggest(res.suggestions);
        } else {
          bubble('bot', (res && res.error) || 'Sorry, something went wrong. Please email hi@nafter.in or WhatsApp +91 8015795921.', 'error');
        }
      })
      .catch(function () {
        typing.remove();
        bubble('bot', "I couldn't connect. Please check your internet, or email hi@nafter.in.", 'error');
      })
      .then(function () { busy = false; send.disabled = false; input.focus(); });
  }

  function autosize() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 110) + 'px'; }

  root.querySelector('.nfc-launcher').addEventListener('click', function () { setOpen(true); });
  root.querySelector('[data-act="close"]').addEventListener('click', function () { setOpen(false); });
  root.querySelector('[data-act="reset"]').addEventListener('click', function () {
    if (busy) return;
    log = []; save(); renderAll();
    post({ action: 'reset' }).catch(function () {});
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); });
  input.addEventListener('input', autosize);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && root.classList.contains('is-open')) setOpen(false); });

  function mount() {
    document.body.appendChild(root);
    renderAll();
    var wasOpen = false;
    try { wasOpen = sessionStorage.getItem(OPEN_KEY) === '1'; } catch (e) {}
    if (wasOpen) setOpen(true);
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
