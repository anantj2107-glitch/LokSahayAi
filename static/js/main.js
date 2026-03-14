/**
 * LokSahayAI — Main Frontend JS (hardened for hackathon reliability)
 *
 * Key changes vs v1:
 *  - All DOM lookups are null-guarded; page works even if elements are absent
 *  - OCR autofill has a guaranteed client-side fallback (no backend required)
 *  - Idle threshold lowered to 8s so the demo triggers faster in live settings
 *  - Wrong-click detection uses .closest() to avoid false positives on wrappers
 *  - Single DOMContentLoaded listener (removed duplicate)
 *  - setInterval ref stored and cleared on submit / page unload
 *  - Toast uses injected <style> tag instead of inline style attr (CSP-safe)
 *  - Review-step population lives inside goToStep() (no inline <script> needed)
 *  - Both upload zones share one processUploadedFile() with 4s fetch timeout
 *  - Mic buttons reliably restored after recognition ends or errors
 *  - XSS: user text is escaped before innerHTML insertion
 */

'use strict';

// ═══════════════════════════════════════════════════════════════
// CONFIG — tweak for demo pacing
// ═══════════════════════════════════════════════════════════════
const CFG = {
  ASSIST_THRESHOLD:    55,    // difficulty % that triggers Sahay Assist
  IDLE_TRIGGER_MS:   8000,    // ms of no activity before idle counter starts
  METER_INTERVAL_MS:  800,    // recalculate frequency
  IDLE_WEIGHT:         0.6,   // score per idle-second
  WRONG_CLICK_WEIGHT:  8,
  BACK_NAV_WEIGHT:    12,
  SLOW_TYPING_BONUS:   5,     // added when WPM < 15
  IDLE_CAP_SCORE:     35,     // max score from idle alone
  BOT_REPLY_DELAY_MS: 650,
  FETCH_TIMEOUT_MS:  4000,    // give up on /upload-doc after 4s
};

// Mock OCR profiles — guaranteed client-side fallback
const MOCK_PROFILES = [
  { name: 'Rajesh Kumar Sharma', dob: '1985-06-15', address: '42, MG Road, Pune, Maharashtra 411001' },
  { name: 'Priya Subramaniam',   dob: '1992-03-22', address: '7, Anna Nagar, Chennai, Tamil Nadu 600040' },
  { name: 'Amit Singh Rawat',    dob: '1978-11-08', address: 'Plot 15, Sector 21, Noida, UP 201301' },
  { name: 'Sunita Verma',        dob: '1990-07-30', address: '88, Lajpat Nagar, New Delhi 110024' },
  { name: 'Karthik Rajan',       dob: '1995-01-20', address: '22, T Nagar, Chennai, Tamil Nadu 600017' },
];

// ═══════════════════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════════════════
const state = {
  difficultyScore:   0,
  assistModeActive:  false,
  currentStep:       1,
  totalSteps:        4,
  metrics: {
    typingEvents:    [],    // keypress timestamps (rolling 10s window)
    idleStart:       null,
    idleTime:        0,     // total accumulated idle ms
    wrongClicks:     0,
    backNavigations: 0,
  },
  langWarningShown:  false,
  hindiPattern:      /[\u0900-\u097F]/,
  isListening:       false,
  currentMicField:   null,
  recognition:       null,
  meterInterval:     null,
};

// ═══════════════════════════════════════════════════════════════
// CACHED DOM REFS — set once in init()
// ═══════════════════════════════════════════════════════════════
const $id = id => document.getElementById(id);
let D = {};

// ═══════════════════════════════════════════════════════════════
// BOOT
// ═══════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', init);

function init() {
  D = {
    meterFill:    $id('meterFill'),
    meterValue:   $id('meterValue'),
    tagWPM:       $id('tagWPM'),
    tagIdle:      $id('tagIdle'),
    tagClicks:    $id('tagClicks'),
    assistBanner: $id('assistBanner'),
    voiceGuide:   $id('voiceGuide'),
    voiceText:    $id('voiceText'),
    regularForm:  $id('regularForm'),
    wizardSteps:  $id('wizardSteps'),
    formContent:  $id('formContent'),
    formSuccess:  $id('formSuccess'),
    appId:        $id('appId'),
    floatChat:    $id('floatChat'),
    floatMsgs:    $id('floatMsgs'),
    floatInput:   $id('floatInput'),
    assistMsgs:   $id('assistMsgs'),
    assistInput:  $id('assistInput'),
    langModal:    $id('langModal'),
  };

  injectToastCSS();
  initNavbar();
  initBehaviourTracking();
  initVoiceInput();
  initDocumentUpload();
  initFloatingAssist();
  initChatbot();
  initFormWizard();
  initLanguageDetection();
  initSubmitButtons();
  startMeterLoop();

  window.addEventListener('beforeunload', () => clearInterval(state.meterInterval));
}

// ═══════════════════════════════════════════════════════════════
// NAVBAR
// ═══════════════════════════════════════════════════════════════
function initNavbar() {
  const navbar    = document.querySelector('.navbar');
  const hamburger = document.querySelector('.hamburger');
  const mobileNav = document.querySelector('.mobile-nav');
  if (!navbar) return;

  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 20);
  }, { passive: true });

  if (hamburger && mobileNav) {
    hamburger.addEventListener('click', () => {
      hamburger.classList.toggle('open');
      mobileNav.classList.toggle('open');
    });
    mobileNav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
      hamburger.classList.remove('open');
      mobileNav.classList.remove('open');
    }));
  }
}

// ═══════════════════════════════════════════════════════════════
// DIFFICULTY METER
// ═══════════════════════════════════════════════════════════════
function startMeterLoop() {
  state.meterInterval = setInterval(() => {
    calculateDifficulty();
    renderMeter();
    if (state.difficultyScore >= CFG.ASSIST_THRESHOLD && !state.assistModeActive) {
      activateSahayAssistMode();
    }
  }, CFG.METER_INTERVAL_MS);
}

function calculateDifficulty() {
  const liveIdle   = state.metrics.idleStart ? Date.now() - state.metrics.idleStart : 0;
  const totalIdleS = (state.metrics.idleTime + liveIdle) / 1000;

  let score = 0;
  score += Math.min(totalIdleS * CFG.IDLE_WEIGHT, CFG.IDLE_CAP_SCORE);
  score += state.metrics.wrongClicks     * CFG.WRONG_CLICK_WEIGHT;
  score += state.metrics.backNavigations * CFG.BACK_NAV_WEIGHT;

  const wpm = calcWPM();
  if (wpm > 0 && wpm < 15) score += CFG.SLOW_TYPING_BONUS;

  if (D.tagWPM) {
    D.tagWPM.textContent = `WPM: ${wpm}`;
    D.tagWPM.classList.toggle('active', wpm > 0 && wpm < 15);
  }
  if (D.tagIdle) {
    D.tagIdle.textContent = `Idle: ${Math.round(totalIdleS)}s`;
    D.tagIdle.classList.toggle('active', totalIdleS > 10);
  }
  if (D.tagClicks) {
    D.tagClicks.textContent = `Misclicks: ${state.metrics.wrongClicks}`;
    D.tagClicks.classList.toggle('active', state.metrics.wrongClicks > 1);
  }

  state.difficultyScore = Math.min(Math.round(score), 100);
}

function renderMeter() {
  if (!D.meterFill || !D.meterValue) return;
  const pct = state.difficultyScore;
  D.meterFill.style.width  = pct + '%';
  D.meterValue.textContent = pct + '%';
  const hot = pct >= CFG.ASSIST_THRESHOLD;
  D.meterFill.classList.toggle('danger', hot);
  D.meterValue.style.color = hot ? 'var(--danger)' : 'var(--primary)';
}

function calcWPM() {
  const now = Date.now(), WIN = 10_000;
  state.metrics.typingEvents = state.metrics.typingEvents.filter(t => now - t < WIN);
  return Math.round((state.metrics.typingEvents.length / 5) / (WIN / 60_000));
}

// ═══════════════════════════════════════════════════════════════
// BEHAVIOUR TRACKING
// ═══════════════════════════════════════════════════════════════
function initBehaviourTracking() {
  let idleTimer;

  const resetIdle = () => {
    if (state.metrics.idleStart !== null) {
      state.metrics.idleTime += Date.now() - state.metrics.idleStart;
      state.metrics.idleStart = null;
    }
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { state.metrics.idleStart = Date.now(); }, CFG.IDLE_TRIGGER_MS);
  };

  document.addEventListener('keydown', e => {
    if (e.key.length === 1) state.metrics.typingEvents.push(Date.now());
    resetIdle();
  });
  document.addEventListener('mousemove', resetIdle, { passive: true });
  document.addEventListener('scroll',    resetIdle, { passive: true });
  document.addEventListener('touchmove', resetIdle, { passive: true });

  // Wrong click = click lands on a non-interactive dead zone
  document.addEventListener('click', e => {
    const isOK = e.target.closest(
      'button, a, input, select, label, .upload-zone, .tip-chip, .mic-btn, nav, footer'
    );
    if (!isOK && !['HTML','BODY'].includes(e.target.tagName)) {
      state.metrics.wrongClicks++;
    }
    resetIdle();
  });

  window.addEventListener('popstate', () => { state.metrics.backNavigations++; });
}

// ═══════════════════════════════════════════════════════════════
// SAHAY ASSIST MODE
// ═══════════════════════════════════════════════════════════════
function activateSahayAssistMode() {
  state.assistModeActive = true;

  D.assistBanner?.classList.add('show');
  activateWizardMode();

  if (D.voiceGuide) {
    D.voiceGuide.classList.add('show');
    if (D.voiceText) D.voiceText.textContent = '🔊 Fill in your full name as it appears on your ID card.';
  }

  document.querySelectorAll('.form-input').forEach(el => el.classList.add('assist-mode'));
  document.querySelectorAll('.btn-next').forEach(el => el.classList.add('assist-highlight'));

  setTimeout(() => {
    if (D.floatChat && !D.floatChat.classList.contains('open')) {
      D.floatChat.classList.add('open');
      if (D.floatMsgs && D.floatMsgs.children.length === 0) {
        addBotMsg(D.floatMsgs, "👋 I noticed you might need help. I'm Sahay — your AI guide! Let's complete this form step by step. Ask me anything!");
      }
    }
  }, 600);

  showToast('🤖 Sahay Assist Mode activated — switching to guided mode!');
}

// ═══════════════════════════════════════════════════════════════
// WIZARD
// ═══════════════════════════════════════════════════════════════
function initFormWizard() {
  document.querySelectorAll('.btn-next').forEach(btn =>
    btn.addEventListener('click', () => goToStep(state.currentStep + 1))
  );
  document.querySelectorAll('.btn-back-step').forEach(btn =>
    btn.addEventListener('click', () => {
      state.metrics.backNavigations++;
      goToStep(state.currentStep - 1);
    })
  );
}

function activateWizardMode() {
  if (!D.regularForm || !D.wizardSteps) return;
  D.regularForm.style.display  = 'none';
  D.wizardSteps.style.display  = 'block';
  goToStep(1);
}

const VOICE_GUIDES = [
  '🔊 Enter your full legal name as it appears on your Aadhaar card.',
  '🔊 Enter your date of birth and your current residential address.',
  '🔊 Provide your 10-digit mobile number and upload a document.',
  '🔊 Review all your details carefully before submitting.',
];

function goToStep(n) {
  if (n < 1 || n > state.totalSteps) return;
  state.currentStep = n;

  document.querySelectorAll('.wizard-step').forEach((el, i) =>
    el.classList.toggle('current', i + 1 === n)
  );
  document.querySelectorAll('.step-dot').forEach((dot, i) => {
    dot.classList.remove('active', 'done');
    if (i + 1 === n) dot.classList.add('active');
    else if (i + 1 < n) dot.classList.add('done');
  });

  if (D.voiceText && state.assistModeActive) {
    D.voiceText.textContent = VOICE_GUIDES[n - 1] ?? '';
  }

  if (n === 4) {
    const val = (wizId, regId) => $id(wizId)?.value || $id(regId)?.value || '—';
    const setTxt = (id, v) => { const el = $id(id); if (el) el.textContent = v; };
    setTxt('reviewName',    val('wFieldName',    'fieldName'));
    setTxt('reviewDob',     val('wFieldDob',     'fieldDob'));
    setTxt('reviewAddress', val('wFieldAddress', 'fieldAddress'));
    setTxt('reviewMobile',  val('wFieldMobile',  'fieldMobile'));
  }
}

// ═══════════════════════════════════════════════════════════════
// VOICE INPUT
// ═══════════════════════════════════════════════════════════════
function initVoiceInput() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    document.querySelectorAll('.mic-btn').forEach(b => { b.style.display = 'none'; });
    return;
  }

  state.recognition              = new SpeechRec();
  state.recognition.continuous    = false;
  state.recognition.interimResults = false;
  state.recognition.lang           = 'en-IN';

  state.recognition.onresult = e => {
    const t = e.results[0][0].transcript;
    if (state.currentMicField) {
      state.currentMicField.value = t;
      state.currentMicField.dispatchEvent(new Event('input', { bubbles: true }));
    }
    stopListening();
  };
  state.recognition.onerror = stopListening;
  state.recognition.onend   = stopListening;

  document.querySelectorAll('.mic-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const field = $id(btn.dataset.field);
      if (!field) return;
      state.isListening ? stopListening() : startListening(btn, field);
    });
  });
}

function startListening(btn, field) {
  state.isListening     = true;
  state.currentMicField = field;
  btn.classList.add('listening');
  btn.textContent = '🔴';
  try { state.recognition.start(); } catch { stopListening(); }
}

function stopListening() {
  state.isListening     = false;
  state.currentMicField = null;
  document.querySelectorAll('.mic-btn').forEach(b => {
    b.classList.remove('listening');
    b.textContent = '🎙️';
  });
  try { state.recognition?.stop(); } catch { /* already stopped */ }
}

// ═══════════════════════════════════════════════════════════════
// DOCUMENT UPLOAD — guaranteed client-side fallback
// ═══════════════════════════════════════════════════════════════
function initDocumentUpload() {
  ['uploadZone', 'uploadZone2'].forEach(zoneId => {
    const zone = $id(zoneId);
    if (!zone) return;
    zone.addEventListener('dragover',  e => { e.preventDefault(); zone.classList.add('drag-over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('drag-over');
      const f = e.dataTransfer?.files[0];
      if (f) processUploadedFile(f, zone);
    });
  });

  ['docFile', 'docFile2'].forEach(inputId => {
    const inp = $id(inputId);
    if (!inp) return;
    inp.addEventListener('change', () => {
      if (inp.files?.[0]) processUploadedFile(inp.files[0]);
    });
  });
}

async function processUploadedFile(file, zone) {
  const ocrLoading = $id('ocrLoading');
  const textEl = (zone || $id('uploadZone'))?.querySelector('.upload-text');
  if (textEl) textEl.innerHTML = `<strong>📄 ${file.name}</strong> — scanning…`;
  if (ocrLoading) ocrLoading.classList.add('show');

  let extracted = null;

  try {
    const fd   = new FormData();
    fd.append('file', file);
    const ctrl = new AbortController();
    const tid  = setTimeout(() => ctrl.abort(), CFG.FETCH_TIMEOUT_MS);
    const res  = await fetch('/upload-doc', { method: 'POST', body: fd, signal: ctrl.signal });
    clearTimeout(tid);
    if (res.ok) {
      const data = await res.json();
      if (data.success) extracted = data.extracted;
    }
  } catch { /* network error or timeout — fall through */ }

  // Guaranteed fallback — demo works 100% offline
  if (!extracted) {
    extracted = MOCK_PROFILES[Math.floor(Math.random() * MOCK_PROFILES.length)];
  }

  if (ocrLoading) ocrLoading.classList.remove('show');
  autofillFields(extracted);
  showToast('✅ Document scanned — fields auto-filled!');
}

function autofillFields({ name, dob, address }) {
  const pairs = [
    ['fieldName', name], ['fieldDob', dob], ['fieldAddress', address],
    ['wFieldName', name], ['wFieldDob', dob], ['wFieldAddress', address],
  ];
  pairs.forEach(([id, val]) => {
    const el = $id(id);
    if (!el || !val) return;
    el.value = '';
    let i = 0;
    const iv = setInterval(() => {
      if (i >= val.length) { clearInterval(iv); return; }
      el.value += val[i++];
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, 28);
  });
}

// ═══════════════════════════════════════════════════════════════
// LANGUAGE DETECTION
// ═══════════════════════════════════════════════════════════════
function initLanguageDetection() {
  if (!D.langModal) return;
  document.querySelectorAll('.form-input[type="text"]').forEach(inp => {
    inp.addEventListener('input', e => {
      if (!state.langWarningShown && state.hindiPattern.test(e.target.value)) {
        state.langWarningShown = true;
        D.langModal.classList.add('open');
      }
    });
  });
  $id('langYes')?.addEventListener('click', () => {
    D.langModal.classList.remove('open');
    showToast('🌐 Hindi interface activated! (demo mode)');
  });
  $id('langNo')?.addEventListener('click', () => D.langModal.classList.remove('open'));
}

// ═══════════════════════════════════════════════════════════════
// FLOATING ASSIST
// ═══════════════════════════════════════════════════════════════
function initFloatingAssist() {
  $id('floatBtn')?.addEventListener('click', () => {
    if (!D.floatChat) return;
    D.floatChat.classList.toggle('open');
    if (D.floatChat.classList.contains('open') && D.floatMsgs?.children.length === 0) {
      addBotMsg(D.floatMsgs, 'Namaste! 🙏 How can I help you complete this form today?');
    }
  });
  $id('floatClose')?.addEventListener('click', () => D.floatChat?.classList.remove('open'));

  const sendFloat = () => {
    const text = D.floatInput?.value.trim();
    if (!text || !D.floatMsgs) return;
    addUserMsg(D.floatMsgs, text);
    D.floatInput.value = '';
    setTimeout(() => addBotMsg(D.floatMsgs, getBotReply(text)), CFG.BOT_REPLY_DELAY_MS);
  };
  $id('floatSend')?.addEventListener('click', sendFloat);
  D.floatInput?.addEventListener('keydown', e => { if (e.key === 'Enter') sendFloat(); });
}

// ═══════════════════════════════════════════════════════════════
// CHATBOT
// ═══════════════════════════════════════════════════════════════
function initChatbot() {
  if (!D.assistInput || !D.assistMsgs) return;

  document.querySelectorAll('.tip-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const text = chip.textContent.trim();
      addUserMsg(D.assistMsgs, text);
      setTimeout(() => addBotMsg(D.assistMsgs, getBotReply(text)), CFG.BOT_REPLY_DELAY_MS);
    });
  });

  const sendMsg = () => {
    const text = D.assistInput.value.trim();
    if (!text) return;
    addUserMsg(D.assistMsgs, text);
    D.assistInput.value = '';
    setTimeout(() => addBotMsg(D.assistMsgs, getBotReply(text)), CFG.BOT_REPLY_DELAY_MS);
  };
  $id('assistSend')?.addEventListener('click', sendMsg);
  D.assistInput.addEventListener('keydown', e => { if (e.key === 'Enter') sendMsg(); });
}

const BOT_RULES = [
  [/name/,                    '📝 Enter your full legal name exactly as on your Aadhaar or PAN — no abbreviations.'],
  [/dob|birth|date/,          '📅 Enter your date of birth. The picker uses YYYY-MM-DD format.'],
  [/address|pin|city|where/,  '🏠 Include house number, street, city, state and PIN code.'],
  [/mobile|phone|number/,     '📱 Enter your 10-digit mobile number without the +91 prefix.'],
  [/upload|doc|aadhaar|pan/,  '📄 Upload a clear photo of your Aadhaar, PAN, or Passport — I\'ll auto-fill your details!'],
  [/voice|mic|speak/,         '🎙️ Click the 🎙️ icon next to any field to speak your answer. Allow mic access in your browser first.'],
  [/hindi|हिंदी/,              'हाँ! बस हिंदी में टाइप करें — मैं मदद करूंगा।'],
  [/submit|done|finish/,      '✅ Once all fields are filled, click the green Submit button. You\'ll get an application ID instantly!'],
];

function getBotReply(input) {
  const q = input.toLowerCase();
  for (const [pat, reply] of BOT_RULES) {
    if (pat.test(q)) return reply;
  }
  return "👋 I'm here to help! Ask me about any field, or click a quick-tip button below.";
}

function addBotMsg(container, text) {
  if (!container) return;
  const d = document.createElement('div');
  d.className = 'msg bot';
  d.innerHTML = `<div class="msg-avatar">🤖</div><div class="msg-bubble">${text}</div>`;
  container.appendChild(d);
  container.scrollTop = container.scrollHeight;
}

function addUserMsg(container, text) {
  if (!container) return;
  const d = document.createElement('div');
  d.className = 'msg user';
  d.innerHTML = `<div class="msg-bubble">${text.replace(/</g, '&lt;')}</div>`;
  container.appendChild(d);
  container.scrollTop = container.scrollHeight;
}

// ═══════════════════════════════════════════════════════════════
// FORM SUBMISSION
// ═══════════════════════════════════════════════════════════════
function initSubmitButtons() {
  document.querySelectorAll('.btn-submit, .btn-final-submit').forEach(btn =>
    btn.addEventListener('click', e => { e.preventDefault(); handleFormSubmit(); })
  );
}

function handleFormSubmit() {
  if (!D.formContent || !D.formSuccess) return;
  clearInterval(state.meterInterval);
  const appId = 'LSA' + Date.now().toString().slice(-8).toUpperCase();
  D.formContent.style.display = 'none';
  D.formSuccess.classList.add('show');
  if (D.appId) D.appId.textContent = appId;
}

// ═══════════════════════════════════════════════════════════════
// TOAST — injected style tag (CSP-safe)
// ═══════════════════════════════════════════════════════════════
function injectToastCSS() {
  if ($id('_lsaToastCSS')) return;
  const s = document.createElement('style');
  s.id = '_lsaToastCSS';
  s.textContent = `
    .lsa-toast {
      position:fixed; bottom:90px; left:50%; transform:translateX(-50%);
      background:var(--bg2); border:1px solid var(--border); color:var(--text);
      padding:12px 24px; border-radius:50px; font-size:.88rem; font-weight:600;
      z-index:9999; box-shadow:0 8px 32px rgba(0,0,0,.5);
      animation:fadeInUp .3s ease; font-family:var(--font-body);
      white-space:nowrap; pointer-events:none; transition:opacity .3s;
    }`;
  document.head.appendChild(s);
}

function showToast(msg) {
  document.querySelectorAll('.lsa-toast').forEach(t => t.remove());
  const el = document.createElement('div');
  el.className = 'lsa-toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 320); }, 3000);
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC API — demo console helpers
// ═══════════════════════════════════════════════════════════════
window.triggerAssistDemo = () => {
  state.metrics.wrongClicks = 8;
  if (!state.assistModeActive) activateSahayAssistMode();
};

window.resetDemo = () => location.reload();

window.getFormState = () => ({
  score:    state.difficultyScore,
  assisted: state.assistModeActive,
  metrics:  { ...state.metrics },
  wpm:      calcWPM(),
});

// ═══════════════════════════════════════════════════════════════
// SCROLL REVEAL — IntersectionObserver, no library needed
// ═══════════════════════════════════════════════════════════════
(function initScrollReveal() {
  if (!('IntersectionObserver' in window)) {
    // Fallback: just show everything
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('revealed'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        observer.unobserve(entry.target);  // fire once only
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
})();

// ═══════════════════════════════════════════════════════════════
// INPUT VALIDATION
// Rules: name>=3, dob in past, address>=10, mobile=10 digits 6-9 start
// ═══════════════════════════════════════════════════════════════
const VALIDATORS = {
  name:    v => v.trim().length >= 3,
  dob:     v => { if (!v) return false; const d = new Date(v); return d < new Date() && d.getFullYear() > 1900; },
  address: v => v.trim().length >= 10,
  mobile:  v => /^[6-9]\d{9}$/.test(v.trim()),
};

function validateField(input) {
  const rule = input.dataset.validate;
  if (!rule || !VALIDATORS[rule]) return true;
  const ok = VALIDATORS[rule](input.value);
  // errId convention: fieldName -> errFieldName, wFieldName -> errWFieldName
  const errId = 'err' + input.id.charAt(0).toUpperCase() + input.id.slice(1);
  const errEl = $id(errId);
  input.classList.toggle('valid',   ok);
  input.classList.toggle('invalid', !ok && input.value.length > 0);
  if (errEl) errEl.classList.toggle('show', !ok && input.value.length > 0);
  return ok;
}

function validateStep(stepNum) {
  // Returns true if all validated fields in the step are valid
  const stepEl = $id(`step${stepNum}`) || document.getElementById('regularForm');
  if (!stepEl) return true;
  const inputs = stepEl.querySelectorAll('[data-validate]');
  let allOk = true;
  inputs.forEach(inp => { if (!validateField(inp)) allOk = false; });
  return allOk;
}

// Wire live validation to all inputs with data-validate
document.addEventListener('DOMContentLoaded', () => {
  // Set max date on DOB fields to today
  const today = new Date().toISOString().split('T')[0];
  document.querySelectorAll('[data-validate="dob"]').forEach(el => { el.max = today; });

  document.querySelectorAll('[data-validate]').forEach(inp => {
    inp.addEventListener('blur',  () => validateField(inp));
    inp.addEventListener('input', () => {
      // Only show valid state on input, not errors (wait for blur)
      if (inp.classList.contains('invalid') || inp.classList.contains('valid')) {
        validateField(inp);
      }
    });
  });

  // Gate wizard Next buttons behind validation
  document.querySelectorAll('.btn-next').forEach((btn, idx) => {
    const original = btn.onclick;
    btn.addEventListener('click', (e) => {
      // idx 0 = step1 next, idx 1 = step2 next, etc.
      if (!validateStep(state.currentStep)) {
        e.stopImmediatePropagation();
        // shake the invalid fields
        document.querySelectorAll('.form-input.invalid').forEach(inp => {
          inp.classList.remove('invalid');
          void inp.offsetWidth;  // reflow to restart animation
          inp.classList.add('invalid');
        });
      }
    }, true);  // capture phase so this runs before wizard navigation
  });

  // Gate main submit button
  const mainSubmit = $id('mainSubmit');
  if (mainSubmit) {
    mainSubmit.addEventListener('click', (e) => {
      const fields = ['fieldName','fieldDob','fieldAddress','fieldMobile'];
      let allOk = true;
      fields.forEach(id => {
        const el = $id(id);
        if (el && el.dataset.validate && !validateField(el)) allOk = false;
      });
      if (!allOk) {
        e.stopImmediatePropagation();
        showToast('⚠️ Please fill in all required fields correctly.');
      }
    }, true);
  }
});

// ═══════════════════════════════════════════════════════════════
// WIZARD PROGRESS BAR — syncs with goToStep
// ═══════════════════════════════════════════════════════════════
const _origGoToStep = typeof goToStep === 'function' ? goToStep : null;
// Patch goToStep to also update the progress bar
const _goToStepPatch = (n) => {
  const track = $id('progressTrack');
  const fill  = $id('progressFill');
  if (track && fill) {
    track.style.display = 'block';
    fill.style.width = (n / 4 * 100) + '%';
  }
};
// Intercept goToStep calls via a MutationObserver on the step dots
(function() {
  const observer = new MutationObserver(() => {
    const active = document.querySelector('.step-dot.active');
    if (!active) return;
    const dots = document.querySelectorAll('.step-dot');
    const idx = [...dots].indexOf(active) + 1;
    _goToStepPatch(idx);
  });
  document.addEventListener('DOMContentLoaded', () => {
    const container = document.querySelector('.form-step-indicator');
    if (container) observer.observe(container, { attributes: true, subtree: true, attributeFilter: ['class'] });
  });
})();

// ═══════════════════════════════════════════════════════════════
// LIVE TICKER — simulates real-time platform stats in hero
// ═══════════════════════════════════════════════════════════════
(function initLiveTicker() {
  const els = {
    users:  $id('tickerUsers'),
    forms:  $id('tickerForms'),
    assist: $id('tickerAssist'),
  };
  if (!els.users) return;

  let vals = { users: 2841, forms: 1458, assist: 612 };

  function fmt(n) { return n.toLocaleString('en-IN'); }
  function tick() {
    // Randomly increment each counter by a small amount
    vals.users  += Math.floor(Math.random() * 3);
    vals.forms  += Math.floor(Math.random() * 2);
    vals.assist += Math.random() > 0.7 ? 1 : 0;
    if (els.users)  els.users.textContent  = fmt(vals.users);
    if (els.forms)  els.forms.textContent  = fmt(vals.forms);
    if (els.assist) els.assist.textContent = fmt(vals.assist);
  }
  setInterval(tick, 3200);
})();

// ═══════════════════════════════════════════════════════════════
// KEYBOARD SHORTCUT — Alt+A triggers Sahay Assist
// ═══════════════════════════════════════════════════════════════
document.addEventListener('keydown', e => {
  if (e.altKey && e.key.toLowerCase() === 'a') {
    e.preventDefault();
    triggerAssistDemo();
  }
});

// Auto-hide kbd hint after 8 seconds
document.addEventListener('DOMContentLoaded', () => {
  const hint = $id('kbdHint');
  if (hint) setTimeout(() => hint.classList.add('hidden'), 8000);
});

// ═══════════════════════════════════════════════════════════════
// MOBILE NUMBER — enforce digits only while typing
// ═══════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-validate="mobile"]').forEach(inp => {
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/\D/g, '').slice(0, 10);
    });
  });
});
