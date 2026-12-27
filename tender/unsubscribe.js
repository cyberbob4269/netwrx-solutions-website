(function () {
  var FETCH_TIMEOUT_MS = 60000;
  var statusEl = document.getElementById('unsub-status');
  var confirmBox = document.getElementById('unsub-confirm');
  var btn = document.getElementById('unsub-btn');
  var inFlight = false;

  function webAppUrl() {
    var cfg = window.TENDER_SIGNUP || {};
    return (cfg.webAppUrl || '').trim();
  }

  function setStatus(kind, message) {
    if (!statusEl) return;
    statusEl.className = 'status show ' + kind;
    statusEl.textContent = message;
    statusEl.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  }

  function readToken() {
    try {
      var params = new URLSearchParams(window.location.search);
      return (params.get('token') || '').trim();
    } catch (e) {
      return '';
    }
  }

  function isValidToken(token) {
    return token && token.length >= 20 && token.length <= 80 && /^[0-9a-f-]+$/i.test(token);
  }

  function stripTokenFromUrl() {
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }

  function runUnsubscribe(token) {
    if (inFlight) return;
    var url = webAppUrl();
    if (!url) {
      setStatus('err', 'This page is not fully configured yet. Email scott@netwrxsolutions.com to unsubscribe.');
      return;
    }

    inFlight = true;
    if (btn) btn.disabled = true;
    setStatus('info', 'Working…');

    var body = JSON.stringify({
      action: 'unsubscribe',
      token: token,
      origin: window.location.origin
    });

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timeoutId = setTimeout(function () {
      if (controller) controller.abort();
    }, FETCH_TIMEOUT_MS);

    fetch(url, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: body,
      signal: controller ? controller.signal : undefined
    })
      .then(function (res) {
        return res.text().then(function (text) {
          var data;
          try {
            data = JSON.parse(text);
          } catch (err) {
            throw new Error('bad response');
          }
          return data;
        });
      })
      .then(function (data) {
        clearTimeout(timeoutId);
        inFlight = false;
        if (data.ok) {
          stripTokenFromUrl();
          if (confirmBox) confirmBox.hidden = true;
          if (btn) btn.disabled = true;
          setStatus(
            'ok',
            data.message || 'You are unsubscribed from tender tips and updates. You can still use the free guide on our website.'
          );
        } else {
          setStatus('err', data.message || 'Could not unsubscribe. Email scott@netwrxsolutions.com.');
          if (btn) btn.disabled = false;
        }
      })
      .catch(function () {
        clearTimeout(timeoutId);
        setStatus('err', 'Could not reach the server. Try again later or email scott@netwrxsolutions.com.');
        if (btn) btn.disabled = false;
        inFlight = false;
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var token = readToken();
    if (!isValidToken(token)) {
      setStatus('err', 'This unsubscribe link is not valid. Use the link in your email or contact scott@netwrxsolutions.com.');
      return;
    }
    if (confirmBox) confirmBox.hidden = false;
    if (btn) {
      btn.addEventListener('click', function () {
        runUnsubscribe(token);
      });
    }
  });
})();