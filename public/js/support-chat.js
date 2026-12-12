'use strict';
/**
 * KRYOFALCON support chat widget.
 * Talks only to /api/support on this website. No third-party service.
 */
(function () {
  var root = document.getElementById('kfy-support');
  if (!root) return;
  var openBtn = document.getElementById('kfy-support-open');
  var closeBtn = document.getElementById('kfy-support-close');
  var panel = document.getElementById('kfy-support-panel');
  var startBox = document.getElementById('kfy-support-start');
  var threadBox = document.getElementById('kfy-support-thread');
  var messagesBox = document.getElementById('kfy-support-messages');
  var errorBox = document.getElementById('kfy-support-error');
  var threadError = document.getElementById('kfy-support-thread-error');
  var callLink = document.getElementById('kfy-support-call');
  var currentId = null;
  var pollTimer = null;
  var lastCount = 0;

  function csrf() {
    var m = document.cookie.match(/(?:^|;\s*)kfy_csrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  function api(method, url, body) {
    return fetch(url, {
      method: method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf(), Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: 'The server did not answer. Try again.' }; })
        .then(function (data) {
          if (!r.ok || !data.ok) throw new Error(data.error || 'Request failed.');
          return data;
        });
    });
  }

  function showError(el, msg) {
    el.textContent = msg;
    el.hidden = !msg;
  }

  function render(data) {
    document.getElementById('kfy-support-ticket').textContent = data.ticket;
    document.getElementById('kfy-support-status').textContent = data.status;
    if (data.messages.length === lastCount) return;
    lastCount = data.messages.length;
    messagesBox.innerHTML = '';
    data.messages.forEach(function (m) {
      var p = document.createElement('p');
      p.className = 'kfy-support-msg kfy-support-msg--' + m.from;
      p.textContent = m.body;
      messagesBox.appendChild(p);
    });
    messagesBox.scrollTop = messagesBox.scrollHeight;
  }

  function loadThread() {
    if (!currentId) return;
    api('GET', '/api/support/' + currentId)
      .then(render)
      .catch(function (e) { showError(threadError, e.message); });
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    // Poll only while the tab is visible: a phone left on another app or a
    // locked screen must not keep asking the server for a conversation.
    pollTimer = setInterval(function () {
      if (document.hidden) return;
      loadThread();
    }, 8000);
  }

  function openPanel() {
    panel.hidden = false;
    openBtn.setAttribute('aria-expanded', 'true');
    api('GET', '/api/support/settings').then(function (data) {
      var s = data.settings || {};
      document.getElementById('kfy-support-title').textContent = s.name || 'KRYOFALCON Support';
      if (s.hours) document.getElementById('kfy-support-hours').textContent = s.hours;
      if (s.welcome) document.getElementById('kfy-support-welcome').textContent = s.welcome;
      if (s.phone && s.phoneLink) {
        callLink.href = 'tel:' + s.phoneLink;
        callLink.textContent = 'Call ' + s.phone;
        callLink.hidden = false;
      }
      if (data.signedIn) {
        document.getElementById('kfy-support-contact').hidden = true;
      }
    }).catch(function () { /* the widget still works with default text */ });
    if (currentId) { threadBox.hidden = false; startBox.hidden = true; loadThread(); startPolling(); }
    var first = panel.querySelector('textarea, input, button');
    if (first) first.focus();
  }

  function closePanel() {
    panel.hidden = true;
    openBtn.setAttribute('aria-expanded', 'false');
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    openBtn.focus();
  }

  openBtn.addEventListener('click', function () {
    if (panel.hidden) openPanel(); else closePanel();
  });
  closeBtn.addEventListener('click', closePanel);
  panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePanel(); });

  document.getElementById('kfy-support-send').addEventListener('click', function () {
    var message = document.getElementById('kfy-support-message').value.trim();
    if (message.length < 2) { showError(errorBox, 'Write your message first.'); return; }
    showError(errorBox, '');
    var body = {
      message: message,
      name: document.getElementById('kfy-support-name').value.trim(),
      email: document.getElementById('kfy-support-email').value.trim(),
      phone: document.getElementById('kfy-support-phone').value.trim(),
    };
    api('POST', '/api/support/start', body).then(function (data) {
      currentId = data.id;
      lastCount = 0;
      startBox.hidden = true;
      threadBox.hidden = false;
      loadThread();
      startPolling();
    }).catch(function (e) { showError(errorBox, e.message); });
  });

  document.getElementById('kfy-support-reply-send').addEventListener('click', function () {
    var input = document.getElementById('kfy-support-reply');
    var message = input.value.trim();
    if (!message) return;
    showError(threadError, '');
    api('POST', '/api/support/' + currentId + '/messages', { message: message }).then(function () {
      input.value = '';
      loadThread();
    }).catch(function (e) { showError(threadError, e.message); });
  });
})();
