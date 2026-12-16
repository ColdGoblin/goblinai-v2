/* GoblinAI shared enhancement: menu, project filter, contact form.
   The only network call is the contact form's JSON POST to Web3Forms, made
   after validation when the visitor presses Send. No storage, no prefill of
   personal data, nothing personal in any URL. */
(function () {
  'use strict';
  var he = document.documentElement.lang === 'he';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* ---------- disclosure menu below 1024px ---------- */
  var head = $('.masthead'), btn = $('.menu-btn'), nav = $('#site-menu');
  if (head && btn && nav) {
    var mq = window.matchMedia('(max-width: 1023px)');
    function setOpen(open, focusBtn) {
      nav.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
      if (open) { var f = $('a', nav); if (f) f.focus(); }
      else if (focusBtn) btn.focus();
    }
    btn.hidden = false;
    head.classList.add('js-nav');
    btn.addEventListener('click', function () { setOpen(btn.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) setOpen(false, true);
    });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('is-open') && !head.contains(e.target)) setOpen(false);
    });
    nav.addEventListener('focusout', function (e) {
      if (mq.matches && nav.classList.contains('is-open') && e.relatedTarget && !head.contains(e.relatedTarget)) setOpen(false);
    });
    $$('a', nav).forEach(function (a) { a.addEventListener('click', function () { setOpen(false); }); });
    mq.addEventListener('change', function () { if (!mq.matches) setOpen(false); });
  }

  /* ---------- project status filter (all items visible without JS) ---------- */
  var filter = $('.filter');
  if (filter) {
    filter.hidden = false;
    $$('.chip', filter).forEach(function (c) {
      c.addEventListener('click', function () {
        var v = c.getAttribute('data-filter');
        $$('.chip', filter).forEach(function (o) { o.setAttribute('aria-pressed', String(o === c)); });
        $$('.group').forEach(function (g) { g.hidden = v !== 'all' && g.getAttribute('data-status') !== v; });
      });
    });
  }

  /* ---------- contact form: JSON POST to Web3Forms ---------- */
  var form = $('#contactForm');
  if (!form) return;
  var fs = $('fieldset', form), submit = $('button[type="submit"]', form), result = $('#formResult');
  var endpoint = form.getAttribute('data-endpoint'), accessKey = form.getAttribute('data-key');
  var to = form.getAttribute('data-to');
  var TIMEOUT_MS = 15000;
  field('copy').onclick=async function(){
    const msg=field('f-msg');
    try{await navigator.clipboard.writeText(msg.value);field('copied').textContent=he?'הועתק':'Copied';}
    catch{msg.focus();msg.select();field('copied').textContent=he?'הטקסט מסומן להעתקה':'Message selected for copying';}
  };
  var sendLabel = submit.textContent;
  var msgs = he ? {
    name: 'כתבו שם של 2 עד 100 תווים.', email: 'כתבו כתובת אימייל מלאה, למשל name@school.org.',
    org: 'שם המוסד ארוך מדי (עד 150 תווים).', topic: 'בחרו נושא מהרשימה.', msg: 'כתבו הודעה של 10 עד 3,000 תווים.',
    fix: function (n) { return n === 1 ? 'יש לתקן שדה אחד לפני השליחה.' : 'יש לתקן ' + n + ' שדות לפני השליחה.'; },
    sending: 'שולח…', pending: 'שולחים את הפנייה לשירות הטפסים…',
    okTitle: 'שירות הטפסים קיבל את הפנייה.',
    okBody: 'Web3Forms אישר שקיבל את ההודעה להעברה אליי. האישור מעיד שהשירות קיבל אותה, לא שהיא כבר הגיעה לתיבת הדואר. אענה בדוא״ל. אם לא חזרתי אליכם, כתבו ישירות.',
    network: 'לא הצלחנו להתחבר לשירות הטפסים. בדקו את החיבור ונסו שוב. ההודעה שלכם נשארה בטופס.',
    timeout: 'שירות הטפסים לא ענה בתוך 15 שניות, ולכן אין אישור שההודעה הגיעה. ההודעה נשארה בטופס. נסו שוב או כתבו ישירות בדוא״ל.',
    rate: 'שירות הטפסים מקבל כרגע יותר מדי פניות (שגיאה 429). המתינו דקה ונסו שוב. ההודעה נשארה בטופס.',
    server: function (c) { return 'בשירות הטפסים אירעה תקלה (שגיאה ' + c + '). ההודעה נשארה בטופס. נסו שוב בעוד רגע או כתבו ישירות בדוא״ל.'; },
    rejected: 'שירות הטפסים לא קיבל את ההודעה. ההודעה נשארה בטופס. נסו שוב או כתבו ישירות בדוא״ל.',
    provider: 'תשובת השירות: ',
    bot: 'בדיקת הספאם עצרה את השליחה, וההודעה לא נשלחה. כתבו ישירות בדוא״ל.',
    retry: 'ניסיון נוסף', mail: 'כתיבה ישירה אל '
  } : {
    name: 'Enter a name of 2 to 100 characters.', email: 'Enter a full email address, such as name@school.org.',
    org: 'Keep the organisation under 150 characters.', topic: 'Choose a topic from the list.', msg: 'Write a message of 10 to 3,000 characters.',
    fix: function (n) { return 'Fix ' + n + ' field' + (n > 1 ? 's' : '') + ' before sending.'; },
    sending: 'Sending…', pending: 'Sending your message to the form service…',
    okTitle: 'The form service accepted your message.',
    okBody: 'Web3Forms confirmed it received your message for delivery to me. That confirms the service has it, not that it has reached my inbox. I will reply by email. If you don’t hear back, please email directly.',
    network: 'Couldn’t reach the form service. Check your connection and try again. Your message is still in the form.',
    timeout: 'The form service didn’t answer within 15 seconds, so there is no confirmation your message arrived. It is still in the form. Try again, or email directly.',
    rate: 'The form service is receiving too many messages right now (error 429). Wait a minute, then try again. Your message is still in the form.',
    server: function (c) { return 'The form service had a problem (error ' + c + '). Your message is still in the form. Try again shortly, or email directly.'; },
    rejected: 'The form service did not accept the message. It is still in the form. Try again, or email directly.',
    provider: 'Service response: ',
    bot: 'The spam check stopped this submission, so nothing was sent. Please email directly.',
    retry: 'Try again', mail: 'Email '
  };
  function field(id) { return document.getElementById(id); }
  function v(id) { return (field(id).value || '').trim(); }
  function setErr(id, text) {
    var el = field(id), err = field('e-' + id.slice(2));
    if (text) { el.setAttribute('aria-invalid', 'true'); err.textContent = text; err.hidden = false; }
    else { el.removeAttribute('aria-invalid'); err.textContent = ''; err.hidden = true; }
    return !text;
  }
  function between(s, a, b) { return s.length >= a && s.length <= b; }
  function validate() {
    var bad = [], em = v('f-email');
    if (!setErr('f-name', between(v('f-name'), 2, 100) ? '' : msgs.name)) bad.push('f-name');
    if (!setErr('f-email', em.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em) ? '' : msgs.email)) bad.push('f-email');
    if (!setErr('f-org', v('f-org').length <= 150 ? '' : msgs.org)) bad.push('f-org');
    if (!setErr('f-topic', v('f-topic') ? '' : msgs.topic)) bad.push('f-topic');
    if (!setErr('f-msg', between(v('f-msg'), 10, 3000) ? '' : msgs.msg)) bad.push('f-msg');
    if (bad.length) { show('bad', [msgs.fix(bad.length)]); field(bad[0]).focus(); }
    return !bad.length;
  }

  function mailLink() {
    var a = document.createElement('a');
    a.href = 'mailto:' + to + '?subject=GoblinAI';
    a.textContent = msgs.mail;
    var s = document.createElement('span'); s.dir = 'ltr'; s.className = 'ltr'; s.textContent = to;
    a.appendChild(s);
    return a;
  }
  /* kind: ok | bad | pending. lines: plain strings rendered as text only. */
  function show(kind, lines, opts) {
    opts = opts || {};
    result.textContent = '';
    var box = document.createElement('div'); box.className = kind;
    lines.forEach(function (t, i) {
      var p = document.createElement('p'); p.textContent = t;
      if (i === 0) p.className = 'form__lead';
      box.appendChild(p);
    });
    if (opts.provider) {
      var pm = document.createElement('p'); pm.className = 'form__provider'; pm.dir = 'auto';
      pm.textContent = msgs.provider + opts.provider;
      box.appendChild(pm);
    }
    var actions = null;
    if (opts.retry || opts.mail) { actions = document.createElement('p'); actions.className = 'form__actions'; box.appendChild(actions); }
    if (opts.retry) {
      var r = document.createElement('button'); r.type = 'button'; r.className = 'btn btn--quiet'; r.textContent = msgs.retry;
      r.addEventListener('click', send);
      actions.appendChild(r);
    }
    if (opts.mail) actions.appendChild(mailLink());
    result.appendChild(box);
    return box;
  }

  var busy = false;
  function setPending(on) {
    busy = on;
    submit.disabled = on;
    submit.textContent = on ? msgs.sending : sendLabel;
    form.setAttribute('aria-busy', String(on));
    $$('input, textarea', fs).forEach(function (el) { el.readOnly = on; });
    field('f-topic').disabled = on;
  }

  function succeed() {
    ['f-name', 'f-email', 'f-org', 'f-msg'].forEach(function (id) { field(id).value = ''; });
    field('f-topic').selectedIndex = 0; field('f-topic').dispatchEvent(new Event('change'));
    var box = show('ok', [msgs.okTitle, msgs.okBody], { mail: true });
    box.tabIndex = -1;
    box.focus();
  }
  function failWith(text, provider) {
    var box = show('bad', [text], { provider: provider, retry: true, mail: true });
    var r = $('button', box); if (r) r.focus();
  }

  function send() {
    if (busy) return; // duplicate guard: one request in flight at a time
    result.textContent = '';
    if (!validate()) return;
    if (field('f-botcheck').checked) { show('bad', [msgs.bot], { mail: true }); return; }
    var sel = field('f-topic');
    var payload = {
      access_key: accessKey,
      subject: form.getAttribute('data-subject'),
      from_name: 'GoblinAI website',
      name: v('f-name'),
      email: v('f-email'),
      organisation: v('f-org'),
      topic: sel.options[sel.selectedIndex].text,
      message: v('f-msg')
    };
    setPending(true);
    show('pending', [msgs.pending]);
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timedOut = false, settled = false, timer = 0;
    function done(fn) {
      return function (x) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        setPending(false);
        fn(x);
      };
    }
    var onFail = done(function () { failWith(timedOut ? msgs.timeout : msgs.network); });
    timer = setTimeout(function () { timedOut = true; if (ctrl) ctrl.abort(); onFail(); }, TIMEOUT_MS);
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined,
      credentials: 'omit',
      cache: 'no-store'
    }).then(function (res) {
      return res.text().then(function (txt) {
        var body = null;
        try { body = JSON.parse(txt); } catch (e) { body = null; }
        return { status: res.status, ok: res.ok, body: body };
      });
    }).then(done(function (r) {
      // Success only when HTTP is 2xx AND the provider says success: true.
      if (r.ok && r.body && r.body.success === true) { succeed(); return; }
      var pm = r.body && typeof r.body.message === 'string' ? r.body.message.slice(0, 200) : '';
      if (r.status === 429) failWith(msgs.rate, pm);
      else if (r.status >= 500) failWith(msgs.server(r.status), pm);
      else failWith(msgs.rejected, pm);
    }), onFail);
  }

  /* 1. Install the blocking submit handler first. */
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    send();
  });
  /* 2. Preselect topic from ?topic= (the only query value read; no personal data). */
  var m = /[?&]topic=([a-z]+)/.exec(location.search);
  if (m) {
    var o = $('#f-topic option[value="' + m[1] + '"]');
    if (o) {
      o.selected = true;
      /* Keep the accepted topic when the visitor changes language. */
      var other = he ? 'en' : 'he';
      $$('a[hreflang="' + other + '"]').forEach(function (a) {
        a.setAttribute('href', a.getAttribute('href').split('?')[0] + '?topic=' + m[1]);
      });
    }
  }
  /* 3. Only now enable the controls. */
  fs.disabled = false;
  submit.disabled = false;
  form.classList.add('is-ready');

  /* ---------- four questions: suggest a fit and write the message ----------
     Runs in the browser only. Answers are not stored, not put in the address bar,
     and leave the page only inside the message when the visitor presses Send. */
  (function () {
    var box = $('#fit');
    if (!box) return;
    var body = $('.fit__body', box), open = $('[data-fit-open]', box), result = $('.fit__result', box);
    var steps = $$('.fit__step', box), skipRow = $('.fit__skip', box), msg = field('f-msg');
    var labels = box.getAttribute('data-msg').split('|');
    var answers = {}, written = '';
    /* A specific offer link (?topic=) already answers the first question. */
    var FROM_TOPIC = { workshop: 'confidence', training: 'confidence', assessment: 'trust', policy: 'rules', implementation: 'routine', talk: 'spark', unsure: 'unsure' };

    function fitFor(a) {
      /* Feeling confident and getting time back are learnt hands-on: the time they can give picks the length. */
      if (a.need === 'confidence' || a.need === 'time') return a.time === 'term' || a.time === 'year' ? 'training' : 'workshop';
      return { rules: 'policy', trust: 'assessment', routine: 'implementation', spark: 'talk', unsure: 'unsure' }[a.need];
    }
    function option(key, value) { return $('[data-step="' + key + '"] [data-value="' + value + '"]', box); }
    function press(key, value) {
      answers[key] = value;
      $$('[data-step="' + key + '"] .fit__opt', box).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-value') === value)); });
    }
    function showStep(i, focus) { if (known && i === 1) i = steps[2].hidden ? 2 : 0;
      result.hidden = true;
      skipRow.hidden = false;
      steps.forEach(function (s, n) { s.hidden = n !== i; });
      if (focus) $('h3', steps[i]).focus();
    }
    function finish() {
      var fit = known ? m[1] : fitFor(answers), title = '';
      steps.forEach(function (s) { s.hidden = true; });
      $$('.fit__card', box).forEach(function (c) {
        var on = c.getAttribute('data-result') === fit;
        c.hidden = !on;
        if (on) title = $('h3', c).textContent;
      });
      $('[data-all]', box).hidden = answers.who !== 'all';
      var kept = false;
      if (!busy) {
        field('f-topic').value = fit;
        setErr('f-topic', '');
        /* Never overwrite what the visitor typed: only an empty box or our own earlier text. */
        if (msg.value.trim() === '' || msg.value === written) {
          var lines = ['need', 'who', 'time'].map(function (k, n) { return labels[n + 1] + ': ' + option(k, answers[k]).textContent; });
          /* joined with ; because one of the choices has a comma of its own */
          var chips = $$('[data-step="ache"] .fit__opt[aria-pressed="true"]', box).map(function (b) { return b.textContent; });
          var worry = [chips.join('; '), field('fit-own').value.trim()].filter(Boolean).join('. ');
          if (worry) lines.unshift(labels[0] + ': ' + worry);
          written = lines.concat(labels[4] + ': ' + title, labels[5] + ':').join('\n') + ' ';
          msg.value = written;
          setErr('f-msg', '');
        } else kept = true;
      }
      $('[data-written]', box).hidden = kept;
      $('[data-kept]', box).hidden = !kept;
      result.hidden = false;
      skipRow.hidden = true;
      $('[data-result="' + fit + '"] h3', box).focus();
    }
    function collapse(collapsed) {
      body.hidden = collapsed;
      open.hidden = !collapsed;
      box.classList.toggle('is-collapsed', collapsed);
    }
    function toForm() { field('f-name').scrollIntoView({ block: 'center' }); field('f-name').focus({ preventScroll: true }); }

    steps.forEach(function (s, n) {
      var key = s.getAttribute('data-step');
      $$('.fit__opt', s).forEach(function (b) {
        b.addEventListener('click', function () {
          /* The first question is optional and open: any number of chips, each toggles, and it does not move on. */
          if (key === 'ache') { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); return; }
          press(key, b.getAttribute('data-value'));
          if (n < steps.length - 1) showStep(n + 1, true); else finish();
        });
      });
      var done = $('[data-fit-done]', s);
      if (done) done.addEventListener('click', function () { showStep(n + 1, true); });
      var back = $('[data-fit-back]', s);
      if (back) back.addEventListener('click', function () { showStep(n - 1, true); });
    });
    $('[data-fit-again]', box).addEventListener('click', function () { showStep(0, true); });
    $('[data-fit-go]', box).addEventListener('click', toForm);
    $('[data-fit-skip]', box).addEventListener('click', function () { collapse(true); toForm(); });
    open.addEventListener('click', function () { collapse(false); var h = $('h3', steps.filter(function (s) { return !s.hidden; })[0] || result); if (h) h.focus(); });

    var known = m && Object.prototype.hasOwnProperty.call(FROM_TOPIC, m[1]) && FROM_TOPIC[m[1]];
        const guide=field('guide'), topic=field('f-topic');
    guide.hidden=false;
    guide.onclick=function(){box.classList.add('started');open.click();};
    field('direct').onclick=function(e){e.preventDefault();collapse(true);toForm();};
    function refresh(){
      known=FROM_TOPIC[topic.value];
      m=known?[null,topic.value]:null;
      field('chosen').textContent=known?(he?'הנושא שנבחר · ':'Selected topic · ')+topic.selectedOptions[0].textContent:'';
      if(known) press('need',known);
      guide.textContent=known?(he?'עזרו לי בשלוש שאלות':'Guide me in three questions'):(he?'עזרו לי לבחור בארבע שאלות':'Help me choose in four questions');
      field('fit-t').textContent=guide.textContent;
      steps.forEach(function(step,i){
        const n=known && i>1?i:i+1,total=known?3:4;
        $('.fit__count',step).textContent=he?'שאלה '+n+' מתוך '+total:'Question '+n+' of '+total;
      });
      $$('a[hreflang]').forEach(a=>a.href=a.href.split('?')[0]+(known?'?topic='+topic.value:''));
    }
    refresh();
    topic.addEventListener('change',function(){refresh();showStep(0,false);collapse(true);});


    showStep(0, false);
    box.hidden = false; collapse(true);
  })();
})();

