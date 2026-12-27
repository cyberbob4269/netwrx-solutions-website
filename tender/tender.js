(function () {
  var PROMPT_URL = 'prompt-plain.txt';
  var CONSENT_LABEL =
    'I agree to receive occasional tender tips and updates by email from Netwrx Solutions. I can unsubscribe at any time.';

  var promptText = '';
  var copyBtn = document.getElementById('copy-prompt');
  var preview = document.getElementById('prompt-preview');
  var form = document.getElementById('starter-pack-form');
  var statusEl = document.getElementById('form-status');
  var submitBtn = document.getElementById('submit-pack');
  var frame = document.getElementById('signup-frame');

  function setStatus(kind, message) {
    if (!statusEl) return;
    statusEl.className = 'status show ' + kind;
    statusEl.textContent = message;
    statusEl.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  }

  function webAppUrl() {
    var cfg = window.TENDER_SIGNUP || {};
    return (cfg.webAppUrl || '').trim();
  }

  function loadPrompt() {
    return fetch(PROMPT_URL)
      .then(function (r) {
        if (!r.ok) throw new Error('load failed');
        return r.text();
      })
      .then(function (t) {
        promptText = t.trim();
        if (preview) {
          preview.textContent = promptText.slice(0, 420) + (promptText.length > 420 ? '…' : '');
        }
      })
      .catch(function () {
        if (preview) preview.textContent = 'Could not load the prompt. Use the link in your starter pack email, or try again later.';
      });
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var text = promptText;
      if (!text) {
        setStatus('err', 'The prompt is still loading. Try again in a moment.');
        return;
      }
      function done(ok) {
        if (ok) {
          copyBtn.textContent = 'Copied';
          setTimeout(function () {
            copyBtn.textContent = 'Copy prompt';
          }, 2500);
        } else {
          setStatus('err', 'Copy failed. Select the text on the guide page or use the email we send you.');
        }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }).catch(function () { done(false); });
      } else {
        done(false);
      }
    });
  }

  window.addEventListener('message', function (ev) {
    if (!ev.data || ev.data.type !== 'tender-signup') return;
    var allowed = ['https://www.netwrxsolutions.com', 'http://localhost:8080', 'http://127.0.0.1:8080'];
    if (allowed.indexOf(ev.origin) === -1) return;
    if (ev.data.ok) {
      setStatus('ok', ev.data.message || 'Check your inbox for the starter pack (and your spam folder just in case).');
      if (form) form.reset();
      if (submitBtn) submitBtn.disabled = false;
    } else {
      setStatus('err', ev.data.message || 'Something went wrong. Email scott@netwrxsolutions.com and we will help.');
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var hp = form.querySelector('[name="company_url"]');
      if (hp && hp.value) {
        setStatus('ok', 'Thank you.');
        return;
      }

      var email = (form.querySelector('[name="email"]') || {}).value || '';
      email = email.trim().toLowerCase();
      if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setStatus('err', 'Enter a valid email address.');
        return;
      }

      var url = webAppUrl();
      if (!url) {
        setStatus(
          'info',
          'The email signup is not connected yet. You can still copy the prompt above and read the free guide on this site.'
        );
        return;
      }

      var firstName = ((form.querySelector('[name="first_name"]') || {}).value || '').trim();
      if (firstName.length > 80) firstName = firstName.slice(0, 80);

      var sector = (form.querySelector('[name="sector"]') || {}).value || '';
      var marketing = !!(form.querySelector('[name="marketing_consent"]') || {}).checked;

      setStatus('info', 'Sending…');
      if (submitBtn) submitBtn.disabled = true;

      var payload = document.createElement('form');
      payload.method = 'POST';
      payload.action = url;
      payload.target = 'signup-frame';
      payload.style.display = 'none';

      function add(name, value) {
        var input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        payload.appendChild(input);
      }

      add('email', email);
      add('first_name', firstName);
      add('sector', sector);
      add('marketing_consent', marketing ? 'yes' : 'no');
      add('consent_wording', CONSENT_LABEL);
      add('origin', window.location.origin);
      add('company_url', hp ? hp.value : '');

      document.body.appendChild(payload);
      payload.submit();
      document.body.removeChild(payload);

      setTimeout(function () {
        if (submitBtn && submitBtn.disabled) {
          submitBtn.disabled = false;
          setStatus('err', 'No response from the server. Check your connection and try again in a minute.');
        }
      }, 45000);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    loadPrompt();
    if (!webAppUrl() && form) {
      setStatus(
        'info',
        'Copy the prompt free above, or open the guide below. Email signup will work once the site owner connects the form.'
      );
    }
  });
})();