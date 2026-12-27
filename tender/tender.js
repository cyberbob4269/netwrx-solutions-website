(function () {
  var PROMPT_URL = 'prompt-plain.txt';
  var FETCH_TIMEOUT_MS = 90000;

  var promptText = '';
  var copyBtn = document.getElementById('copy-prompt');
  var preview = document.getElementById('prompt-preview');
  var promptFull = document.getElementById('prompt-full');
  var form = document.getElementById('starter-pack-form');
  var statusEl = document.getElementById('form-status');
  var submitBtn = document.getElementById('submit-pack');
  var submitInFlight = false;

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

  function isValidEmail(email) {
    if (!email || email.length > 254) return false;
    if (/[,;\s]/.test(email)) return false;
    if ((email.match(/@/g) || []).length !== 1) return false;
    return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email);
  }

  function sanitizeFirstNameClient(raw) {
    var s = String(raw || '').trim();
    if (!s) return '';
    if (!/^[A-Za-z]{1,40}$/.test(s)) return '';
    return s;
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
        if (promptFull) {
          promptFull.value = promptText;
        }
      })
      .catch(function () {
        if (preview) {
          preview.textContent = 'Could not load the prompt here. Use Download as text or request the starter pack by email.';
        }
      });
  }

  function copyExecCommand(text) {
    var ta = promptFull;
    var detached = false;
    if (!ta) {
      ta = document.createElement('textarea');
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      detached = true;
    }
    ta.value = text;
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    if (detached) {
      document.body.removeChild(ta);
    }
    return ok;
  }

  function copyWithFallback(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () {
        return copyExecCommand(text);
      });
    }
    return Promise.resolve(copyExecCommand(text));
  }

  function showCopyFallbackUI() {
    if (!promptFull) return;
    promptFull.classList.add('prompt-fallback-visible');
    promptFull.focus();
    promptFull.select();
    setStatus('info', 'Select all (tap and hold the text box, then Copy) or use Download as text.');
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var text = promptText;
      if (!text) {
        setStatus('err', 'The prompt is still loading. Try again in a moment.');
        return;
      }
      copyWithFallback(text).then(function (ok) {
        if (ok) {
          copyBtn.textContent = 'Copied';
          setTimeout(function () {
            copyBtn.textContent = 'Copy prompt';
          }, 2500);
        } else {
          setStatus(
            'info',
            'Your browser blocked automatic copy. Use Download as text, or select from the box below.'
          );
          showCopyFallbackUI();
        }
      });
    });
  }

  function finishSubmit(ok, message) {
    submitInFlight = false;
    if (submitBtn) submitBtn.disabled = false;
    setStatus(ok ? 'ok' : 'err', message);
    if (ok && form) form.reset();
  }

  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (submitInFlight) return;

      var hp = form.querySelector('[name="company_url"]');
      if (hp && hp.value) {
        setStatus('ok', 'Thank you.');
        return;
      }

      var email = (form.querySelector('[name="email"]') || {}).value || '';
      email = email.trim().toLowerCase();
      if (!isValidEmail(email)) {
        setStatus('err', 'Enter one valid email address.');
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

      var firstName = sanitizeFirstNameClient((form.querySelector('[name="first_name"]') || {}).value);
      var sector = (form.querySelector('[name="sector"]') || {}).value || '';
      var marketing = !!(form.querySelector('[name="marketing_consent"]') || {}).checked;

      setStatus('info', 'Sending…');
      submitInFlight = true;
      if (submitBtn) submitBtn.disabled = true;

      var body = JSON.stringify({
        email: email,
        first_name: firstName,
        sector: sector,
        marketing_consent: marketing ? 'yes' : 'no',
        origin: window.location.origin,
        company_url: hp ? hp.value : ''
      });

      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timeoutId = setTimeout(function () {
        if (controller) controller.abort();
      }, FETCH_TIMEOUT_MS);

      fetch(url, {
        method: 'POST',
        mode: 'cors',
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
            if (!res.ok && (!data || data.ok === undefined)) {
              throw new Error('http');
            }
            return data;
          });
        })
        .then(function (data) {
          clearTimeout(timeoutId);
          if (data.ok) {
            finishSubmit(true, data.message || 'Check your inbox for the starter pack (and your spam folder just in case).');
          } else {
            finishSubmit(false, data.message || 'Something went wrong. Email scott@netwrxsolutions.com and we will help.');
          }
        })
        .catch(function (err) {
          clearTimeout(timeoutId);
          if (err && err.name === 'AbortError') {
            finishSubmit(
              false,
              'This is taking longer than usual. Check your inbox in a few minutes before you try again, to avoid duplicate emails.'
            );
            return;
          }
          finishSubmit(
            false,
            'Could not reach the signup service. Check your connection and try again, or email scott@netwrxsolutions.com.'
          );
        });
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