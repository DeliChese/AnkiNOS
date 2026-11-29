/* AnkiNOS Pomodoro — cross-surface timer, offline alert sounds and floating window. */
(function initNOSPomodoro() {
  'use strict';
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNOSPomodoro, {once: true});
    return;
  }
  if (window.NOSPomodoro) return;

  const isFloatWindow = !!document.getElementById('nos-pomo-float-root');
  const isReviewer = !!document.getElementById('nos-review-shell');
  const isOverview = !!document.getElementById('overview-hero');
  const isDashboard = !!document.getElementById('nos-app') && !isOverview;
  if (!isFloatWindow && !isReviewer && !isOverview && !isDashboard) return;

  const tr = text => (window.NOSI18n ? window.NOSI18n.t(text) : text);
  const clamp = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : d);
  const assetsURL = document.querySelector('script[src$="/pomodoro.js"]')?.src || new URL('assets/pomodoro.js', document.baseURI);
  const MAX_ALERT_MS = 15000;
  const DEFAULT_SOUNDS = Object.freeze({study: 'afterstudy', break: 'afterrest'});
  const FLOAT_UI_MODES = ['pill', 'ring', 'flip', 'candle'];
  const UI_MODES = [...FLOAT_UI_MODES, 'frame'];
  const NOS_SPARK_PATH = 'm12 2 2.7 7.3L22 12l-7.3 2.7L12 22l-2.7-7.3L2 12l7.3-2.7Z';
  const COLOR_ROLES = {
    surface: ['Nền Pomodoro', '--surface'],
    text: ['Chữ Pomodoro', '--text'],
    study: ['Màu giờ học', '--blue'],
    break: ['Màu giờ nghỉ', '--success'],
  };
  const themeMedia = matchMedia('(prefers-color-scheme: dark)');
  const motionMedia = matchMedia('(prefers-reduced-motion: reduce)');
  const bootSource = document.getElementById('nos-pomo-float-bootstrap')
    || document.getElementById('nos-review-bootstrap')
    || document.getElementById('nos-overview-bootstrap')
    || document.getElementById('nos-dashboard-bootstrap');
  let boot = {};
  try { boot = JSON.parse(bootSource?.textContent || '{}'); } catch {}
  const appearance = isReviewer ? boot : boot.settings || {theme: 'system'};

  const DEFAULT_CONFIG = {
    mode: 'classic',
    ui_mode: 'pill',
    study_minutes: 25,
    break_minutes: 5,
    long_break_minutes: 15,
    cycles_before_long: 4,
    long_break_enabled: false,
    auto_start_break: false,
    auto_start_study: false,
    pause_on_blur: false,
    sound_study_end: DEFAULT_SOUNDS.study,
    sound_break_end: DEFAULT_SOUNDS.break,
    sound_volume: 75,
    custom_study_sound: null,
    custom_break_sound: null,
    widget_corner: 'bottom-right',
    widget_position: null,
    colors: {},
  };

  const DEFAULT_STATE = {
    active: false,
    paused: false,
    phase: 'study',
    mode: 'classic',
    seconds: 0,
    target_seconds: 1500,
    cards: 0,
    cycle_count: 0,
    deck_id: '',
    deck_name: '',
    awaiting_phase: null,
    awaiting_target_seconds: 0,
    awaiting_mode: 'classic',
    last_session: null,
    last_event: null,
  };

  let config = {...DEFAULT_CONFIG};
  let state = {...DEFAULT_STATE};
  let floatOpen = false;
  let floatMinimized = false;
  let anchorMs = performance.now();
  let lastPlayedEventId = 0;
  let completionSent = false;
  let popoverOpen = false;
  let zenOpen = false;
  let dockCollapsed = false;
  let returnWidgetMode = '';
  let renderSurface = () => {};

  const isNative = () => {
    if (isFloatWindow) return boot.native === true && typeof window.pycmd === 'function';
    if (isReviewer) return typeof window.pycmd === 'function';
    return document.getElementById('nos-app')?.dataset.native === 'true' && typeof window.pycmd === 'function';
  };

  function normalizeConfig(raw) {
    const next = {...DEFAULT_CONFIG, ...raw};
    if (!UI_MODES.includes(next.ui_mode)) next.ui_mode = 'pill';
    next.colors = Object.fromEntries(Object.keys(COLOR_ROLES)
      .filter(role => typeof next.colors?.[role] === 'string' && /^#[0-9a-f]{6}$/i.test(next.colors[role]))
      .map(role => [role, next.colors[role].toLowerCase()]));
    return next;
  }

  function widgetUI() {
    if (config.ui_mode !== 'frame') return config.ui_mode;
    return state.active && state.target_seconds > 0 && returnWidgetMode ? returnWidgetMode : 'pill';
  }

  function applyPalette(nodes) {
    const base = window.AnkiNOS?.getSettings?.() || appearance;
    const {surface, text, study, break: rest} = config.colors;
    const {tokens} = window.NOSTheme.resolve({
      ...base,
      ...(text ? {text_color: 'custom', custom_text_color: text} : {}),
      ...(study ? {accent: 'custom', custom_accent: study} : {}),
      theme_overrides: {
        ...base.theme_overrides,
        ...(surface ? {surface} : {}),
        ...(study ? {primary: study} : {}),
        ...(rest ? {success: rest} : {}),
      },
    });
    const contrast = window.NOSTheme.contrast;
    const light = contrast('#000000', tokens['--surface']) > contrast('#ffffff', tokens['--surface']);
    for (const node of nodes.filter(Boolean)) {
      for (const key of ['--surface', '--text', '--muted', '--edge', '--inner', '--hover', '--blue', '--primary',
        '--accent-soft', '--focus', '--on-primary', '--success', '--warning', '--danger', '--nos-font',
        '--glass-blur', '--panel-shadow']) {
        node.style.setProperty(key, tokens[key]);
      }
      node.style.colorScheme = light ? 'light' : 'dark';
      node.dataset.pomoMotion = motionMedia.matches || base.animations === false || base.lite_mode ? 'off' : 'on';
    }
    return tokens;
  }

  /* ---------- Offline Audio Alerts ---------- */
  let audioCtx = null;
  let decoded = null;
  let stopAlert = () => {};
  let stopSoundTest = () => {};
  const customSoundKey = slot => `custom_${slot}_sound`;
  const soundKey = slot => `sound_${slot}_end`;
  const soundVolume = () => clamp(config.sound_volume, 0, 100, 75) / 100;

  function loadSound(url) {
    if (decoded?.url === url) return decoded.buffer;
    const buffer = (async () => {
      audioCtx ||= new AudioContext();
      const response = await fetch(url);
      if (!response.ok) throw new Error('Audio fetch failed');
      return audioCtx.decodeAudioData(await response.arrayBuffer());
    })();
    decoded = {url, buffer};
    buffer.catch(() => { if (decoded?.buffer === buffer) decoded = null; });
    return buffer;
  }

  function playClip(entry, volume, onError) {
    let stopped = false;
    let source;
    const buffer = loadSound(entry.url);
    const ready = audioCtx?.state === 'suspended' ? audioCtx.resume() : undefined;
    Promise.all([buffer, ready]).then(([audio]) => {
      if (stopped) return;
      const start = (entry.start_ms || 0) / 1000;
      const duration = Math.min(entry.duration_ms || MAX_ALERT_MS, MAX_ALERT_MS) / 1000;
      if (start >= audio.duration) throw new Error('Audio offset exceeds file duration');
      const gain = audioCtx.createGain();
      gain.gain.value = volume;
      gain.connect(audioCtx.destination);
      source = audioCtx.createBufferSource();
      source.buffer = audio;
      source.connect(gain);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        source = null;
      };
      source.start(0, start, Math.min(duration, audio.duration - start));
    }).catch(() => { if (!stopped) onError?.(); });
    return () => {
      stopped = true;
      if (source) source.stop();
    };
  }

  function playDefault(kind, volume) {
    const url = new URL(`${kind}.mp3`, assetsURL);
    if (url.protocol !== 'file:') {
      return playClip({url: url.href}, volume);
    }
    // File previews can load local media even when fetch() cannot read file URLs.
    url.hash = `t=0,${MAX_ALERT_MS / 1000}`;
    const audio = new Audio(url);
    audio.volume = volume;
    audio.play().catch(() => {});
    return () => audio.pause();
  }

  function playSound(slot) {
    const selected = config[soundKey(slot)];
    const entry = config[customSoundKey(slot)];
    const volume = soundVolume();
    if (selected === 'none' || !volume) return () => {};
    const preset = Object.values(DEFAULT_SOUNDS).includes(selected) ? selected : DEFAULT_SOUNDS[slot];
    if (selected !== 'custom' || !entry?.url) return playDefault(preset, volume);
    let stop = playClip(entry, volume, () => { stop = playDefault(preset, volume); });
    return () => stop();
  }

  function playAlert(slot) {
    stopSoundTest();
    stopAlert();
    stopAlert = playSound(slot);
  }

  /* ---------- Command Bridge + Standalone Offline Simulator ---------- */
  function modeTargetSeconds(mode, phase) {
    if (mode === 'stopwatch') return 0;
    const longNow = !!config.long_break_enabled && state.cycle_count > 0 && (state.cycle_count % Math.max(2, config.cycles_before_long || 4) === 0);
    if (mode === 'classic') return (phase === 'study' ? 25 : (longNow ? 15 : 5)) * 60;
    if (mode === 'long') return (phase === 'study' ? 50 : (longNow ? 20 : 10)) * 60;
    return (phase === 'study' ? config.study_minutes : (longNow ? config.long_break_minutes : config.break_minutes)) * 60;
  }

  function sendCommand(payload) {
    if (isNative()) {
      if (isFloatWindow) window.pycmd('nospomo:' + JSON.stringify(payload));
      else if (isReviewer) window.pycmd('nos-review:pomodoro:' + JSON.stringify(payload));
      else window.pycmd('nos:' + JSON.stringify({action: 'pomodoro', ...payload}));
      return;
    }
    simulateOffline(payload);
  }

  function simulateOffline(payload) {
    const op = payload.op;
    const nowSec = liveElapsedSeconds();
    if (op === 'start') {
      const m = payload.mode || config.mode;
      const ph = payload.phase || 'study';
      config = {
        ...config,
        mode: m,
        study_minutes: payload.study_minutes ?? config.study_minutes,
        break_minutes: payload.break_minutes ?? config.break_minutes,
      };
      returnWidgetMode = '';
      state = {
        ...state,
        active: true,
        paused: false,
        phase: ph,
        mode: m,
        seconds: 0,
        target_seconds: modeTargetSeconds(m, ph),
        cards: 0,
        awaiting_phase: null,
        awaiting_target_seconds: 0,
      };
      anchorMs = performance.now();
    } else if (op === 'pause' && state.active && !state.paused) {
      state = {...state, seconds: nowSec, paused: true};
      anchorMs = performance.now();
    } else if (op === 'resume' && state.active && state.paused) {
      state = {...state, paused: false};
      anchorMs = performance.now();
    } else if (op === 'stop') {
      state = {
        ...state,
        active: false,
        paused: false,
        seconds: 0,
        awaiting_phase: null,
        awaiting_target_seconds: 0,
        target_seconds: modeTargetSeconds(config.mode, 'study'),
      };
      zenOpen = false;
      returnWidgetMode = '';
      anchorMs = performance.now();
    } else if (op === 'switch') {
      const nextPh = payload.phase || state.awaiting_phase || (state.phase === 'study' ? 'break' : 'study');
      const m = state.awaiting_phase ? state.awaiting_mode : state.mode;
      state = {
        ...state,
        active: true,
        paused: false,
        phase: nextPh,
        mode: m,
        seconds: 0,
        target_seconds: modeTargetSeconds(m, nextPh),
        awaiting_phase: null,
        awaiting_target_seconds: 0,
      };
      anchorMs = performance.now();
    } else if (op === 'extend') {
      const add = (payload.minutes || 5) * 60;
      if (state.active && state.target_seconds > 0) {
        state = {...state, seconds: nowSec, target_seconds: state.target_seconds + add};
      } else {
        state = {...state, active: true, paused: false, phase: 'study', mode: 'custom', seconds: 0, target_seconds: add, awaiting_phase: null};
      }
      anchorMs = performance.now();
    } else if (op === 'dismiss') {
      state = {...state, awaiting_phase: null, awaiting_target_seconds: 0};
    } else if (op === 'complete' && state.active && state.target_seconds > 0) {
      const finishedPhase = state.phase;
      const nextPhase = finishedPhase === 'study' ? 'break' : 'study';
      const nextCycle = finishedPhase === 'study' ? state.cycle_count + 1 : state.cycle_count;
      const nextTarget = modeTargetSeconds(state.mode, nextPhase);
      const evtId = (state.last_event?.event_id || 0) + 1;
      state = {
        ...state,
        active: false,
        paused: false,
        seconds: 0,
        cycle_count: nextCycle,
        awaiting_phase: nextPhase,
        awaiting_target_seconds: nextTarget,
        awaiting_mode: state.mode,
        last_event: {
          event_id: evtId,
          kind: finishedPhase === 'study' ? 'study_done' : 'break_done',
          phase: finishedPhase,
          mode: state.mode,
          seconds: state.target_seconds,
          cards: state.cards,
          next_phase: nextPhase,
          next_target_seconds: nextTarget,
        },
      };
      anchorMs = performance.now();
      handleCompletionEvent(state.last_event);
    } else if (op === 'config' && payload.values) {
      if (UI_MODES.includes(payload.values.ui_mode)) returnWidgetMode = '';
      config = normalizeConfig({...config, ...payload.values});
      if (!state.active) {
        state = {...state, mode: config.mode, target_seconds: modeTargetSeconds(config.mode, 'study')};
      }
    } else if (op === 'trim_sound') {
      const entry = config[customSoundKey(payload.slot)];
      if (entry?.id === payload.id) {
        config = {...config, [customSoundKey(payload.slot)]: {
          ...entry, start_ms: payload.start_ms, duration_ms: payload.duration_ms,
        }};
      }
    } else if (op === 'clear_sound') {
      const {slot} = payload;
      discardPreviewSound(slot);
      const selected = config[soundKey(slot)];
      config = {...config, [soundKey(slot)]: selected === 'custom' ? DEFAULT_SOUNDS[slot] : selected, [customSoundKey(slot)]: null};
    } else if (op === 'toggle_float') {
      floatOpen = !floatOpen;
    } else if (isFloatWindow && (op === 'minimize' || op === 'restore')) {
      floatMinimized = op === 'minimize';
    }
    renderSurface();
    document.dispatchEvent(new CustomEvent('nos:pomodoro', {detail: {state, config}}));
  }

  /* ---------- Time & Formatting ---------- */
  function liveElapsedSeconds() {
    if (!state.active) return 0;
    const raw = (state.seconds || 0) + (state.paused ? 0 : Math.max(0, (performance.now() - anchorMs) / 1000));
    return state.target_seconds > 0 ? Math.min(state.target_seconds, raw) : raw;
  }

  function displayClock() {
    const isStopwatch = (state.active ? state.mode : config.mode) === 'stopwatch' || (state.active && state.target_seconds === 0);
    if (!state.active) {
      if (isStopwatch) return {mm: '00', ss: '00', text: '00:00', progress: 0, remaining: 0, isStopwatch: true};
      const tgt = modeTargetSeconds(config.mode, 'study');
      const m = Math.floor(tgt / 60);
      const s = tgt % 60;
      const mm = String(m).padStart(2, '0');
      const ss = String(s).padStart(2, '0');
      return {mm, ss, text: `${mm}:${ss}`, progress: 0, remaining: tgt, isStopwatch: false};
    }
    const elapsed = liveElapsedSeconds();
    if (isStopwatch) {
      const total = Math.floor(elapsed);
      const hrs = Math.floor(total / 3600);
      const mins = Math.floor((total % 3600) / 60);
      const secs = total % 60;
      const mm = hrs > 0 ? String(hrs * 60 + mins).padStart(2, '0') : String(mins).padStart(2, '0');
      const ss = String(secs).padStart(2, '0');
      const pulse = (elapsed % 60) / 60;
      return {mm, ss, text: hrs > 0 ? `${hrs}:${String(mins).padStart(2, '0')}:${ss}` : `${mm}:${ss}`, progress: pulse, remaining: 1, isStopwatch: true};
    }
    const rem = Math.max(0, state.target_seconds - elapsed);
    const ceilRem = Math.ceil(rem);
    const mm = String(Math.floor(ceilRem / 60)).padStart(2, '0');
    const ss = String(ceilRem % 60).padStart(2, '0');
    const prog = state.target_seconds > 0 ? Math.min(1, Math.max(0, elapsed / state.target_seconds)) : 0;
    return {mm, ss, text: `${mm}:${ss}`, progress: prog, remaining: rem, isStopwatch: false};
  }

  function phaseLabel(ph = state.phase) {
    return tr(ph === 'break' ? 'Nghỉ ngơi' : 'Đang học');
  }

  function modeShortLabel(m = config.mode) {
    if (m === 'classic') return '25/5';
    if (m === 'long') return '50/10';
    if (m === 'stopwatch') return tr('Timer đếm');
    return `${config.study_minutes}/${config.break_minutes}`;
  }

  const ringOffset = clk => clk.isStopwatch ? 1 - clk.progress : clk.progress;

  function frameHTML() {
    // Use the same four-point mark as the dashboard brand across WebViews.
    return `<svg class="nos-pomo-frame-outline" aria-hidden="true">
      <path class="nos-pomo-frame-track"/><path class="nos-pomo-frame-fill" pathLength="1"/>
    </svg>
    <div class="nos-pomo-frame-flight" aria-hidden="true">
      <svg class="nos-pomo-sticker nos-pomo-sticker-star" viewBox="0 0 24 24"><path d="${NOS_SPARK_PATH}"/></svg>
      <svg class="nos-pomo-sticker nos-pomo-sticker-planet" viewBox="0 0 20 20">
        <circle cx="10" cy="10" r="5"/><ellipse cx="10" cy="10" rx="9" ry="3.1" transform="rotate(-32 10 10)"/>
      </svg>
      <svg class="nos-pomo-sticker nos-pomo-sticker-diamond" viewBox="0 0 12 12"><path d="M6 0 12 6 6 12 0 6Z"/></svg>
      <svg class="nos-pomo-sticker nos-pomo-sticker-glint" viewBox="0 0 24 24"><path d="${NOS_SPARK_PATH}"/></svg>
    </div>`;
  }

  function layoutFrame(frame, width, height) {
    if (!width || !height) return;
    const edge = Math.min(12, width / 8, height / 8);
    const right = width - edge;
    const bottom = height - edge;
    const radius = Math.min(24, (width - 2 * edge) / 5, (height - 2 * edge) / 5);
    // Begin at the top center and consume the stroke toward the left, then down and around.
    const path = `M ${width / 2} ${edge} H ${edge + radius}
      A ${radius} ${radius} 0 0 0 ${edge} ${edge + radius} V ${bottom - radius}
      A ${radius} ${radius} 0 0 0 ${edge + radius} ${bottom} H ${right - radius}
      A ${radius} ${radius} 0 0 0 ${right} ${bottom - radius} V ${edge + radius}
      A ${radius} ${radius} 0 0 0 ${right - radius} ${edge} Z`.replace(/\s+/g, ' ');
    const outline = frame.querySelector('.nos-pomo-frame-outline');
    outline.setAttribute('viewBox', `0 0 ${width} ${height}`);
    for (const segment of outline.children) segment.setAttribute('d', path);
    frame.style.setProperty('--pomo-frame-route', `path("${path}")`);
  }

  function paintFrame(frame, clk) {
    const progress = clk.isStopwatch ? 0 : clk.progress;
    const elapsed = progress.toFixed(6);
    const previous = frame.style.getPropertyValue('--pomo-frame-elapsed');
    if (elapsed !== previous) {
      frame.toggleAttribute('data-pomo-reset', Number(elapsed) < Number(previous));
      frame.style.setProperty('--pomo-frame-elapsed', elapsed);
    }
    frame.toggleAttribute('data-ending', progress >= .8 && clk.remaining <= 60);
  }

  /* Clock faces share a time source across the menu, dock and detached window. */
  function buildClockHTML(uiMode, clk, ph, paused) {
    const p = ph || 'study';
    if (uiMode === 'frame') {
      return `<div class="nos-pomo-clock-frame" data-phase="${p}" data-paused="${paused}">
        ${frameHTML()}
        <span class="pomo-digits" data-i18n-skip>${clk.text}</span>
      </div>`;
    }
    if (uiMode === 'ring') {
      const r = 62;
      const c = 2 * Math.PI * r;
      const offset = c * ringOffset(clk);
      return `<div class="nos-pomo-clock-ring" data-phase="${p}" data-paused="${paused}">
        <svg viewBox="0 0 148 148" aria-hidden="true">
          <circle class="ring-bg" cx="74" cy="74" r="${r}"></circle>
          <circle class="ring-fg" cx="74" cy="74" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"></circle>
        </svg>
        <div class="nos-pomo-ring-center">
          <span class="pomo-digits" data-i18n-skip>${clk.text}</span>
          <small>${state.active ? (paused ? tr('Tạm dừng') : phaseLabel(p)) : tr('Sẵn sàng')}</small>
        </div>
      </div>`;
    }
    if (uiMode === 'flip') {
      return `<div class="nos-pomo-clock-flip" data-phase="${p}" data-paused="${paused}">
        <div class="nos-pomo-flip-card"><span data-i18n-skip>${clk.mm}</span></div>
        <span class="nos-pomo-flip-sep">:</span>
        <div class="nos-pomo-flip-card"><span data-i18n-skip>${clk.ss}</span></div>
      </div>`;
    }
    if (uiMode === 'candle') {
      const left = clk.isStopwatch ? 1 : 1 - clk.progress;
      return `<div class="nos-pomo-clock-candle" data-phase="${p}" data-paused="${paused}" data-active="${state.active}" style="--pomo-left:${left.toFixed(4)}">
        <div class="nos-pomo-candle" aria-hidden="true">
          <i class="nos-pomo-candle-plate"></i>
          <div class="nos-pomo-candle-wax">
            <i class="nos-pomo-candle-wick"></i>
            <span class="nos-pomo-candle-halo"></span>
            <span class="nos-pomo-candle-flame"></span>
            <span class="nos-pomo-candle-ember"></span><span class="nos-pomo-candle-ember small"></span>
          </div>
        </div>
        <span class="pomo-digits" data-i18n-skip>${clk.text}</span>
      </div>`;
    }
    return `<div class="nos-pomo-clock-pill" data-phase="${p}" data-paused="${paused}">
      <span class="nos-pomo-chip-dot"></span>
      <span class="pomo-digits" data-i18n-skip>${clk.text}</span>
    </div>`;
  }

  function updateClock(container, clk) {
    const digits = container.querySelector('.pomo-digits');
    if (digits && digits.textContent !== clk.text) digits.textContent = clk.text;
    const ring = container.querySelector('.nos-pomo-clock-ring .ring-fg');
    if (ring) ring.setAttribute('stroke-dashoffset', (2 * Math.PI * 62 * ringOffset(clk)).toFixed(1));
    const frame = container.querySelector('.nos-pomo-clock-frame');
    if (frame) paintFrame(frame, clk);
    const candle = container.querySelector('.nos-pomo-clock-candle');
    if (candle) candle.style.setProperty('--pomo-left', (clk.isStopwatch ? 1 : 1 - clk.progress).toFixed(4));
    const flip = container.querySelectorAll('.nos-pomo-flip-card span');
    if (flip.length === 2) {
      if (flip[0].textContent !== clk.mm) flip[0].textContent = clk.mm;
      if (flip[1].textContent !== clk.ss) flip[1].textContent = clk.ss;
    }
  }

  /* ---------- Dedicated Floating Window (ankios-pomodoro.html) ---------- */
  if (isFloatWindow) {
    const root = document.getElementById('nos-pomo-float-root');
    const lang = appearance.language || new URLSearchParams(location.search).get('lang') || 'vi';
    window.NOSI18n?.set(lang);
    let floatSignature = '';

    function renderFloat() {
      const clk = displayClock();
      const ui = widgetUI();
      const label = state.active ? (state.paused ? tr('Tạm dừng') : phaseLabel()) : modeShortLabel();
      const action = state.active ? (state.paused ? 'resume' : 'pause') : 'start';
      const actionLabel = tr(action === 'resume' ? 'Tiếp tục' : action === 'pause' ? 'Tạm dừng' : 'Bắt đầu');
      const icon = action === 'pause' ? '⏸' : '▶';
      const signature = JSON.stringify([ui, action, label, floatMinimized, state.phase, window.NOSI18n?.language()]);
      if (signature !== floatSignature) {
        floatSignature = signature;
        root.dataset.uiMode = ui;
        root.dataset.minimized = String(floatMinimized);
        root.dataset.phase = state.phase;
        const switchLabel = tr(state.phase === 'study' ? 'Chuyển sang nghỉ' : 'Quay lại học');
        const close = `<button type="button" class="nos-pomo-icon-btn" data-pomo-op="close_float" title="${tr('Đóng cửa sổ nổi')}" aria-label="${tr('Đóng cửa sổ nổi')}">×</button>`;
        const cycle = `<button type="button" class="nos-pomo-icon-btn" data-pomo-cycle-ui title="${tr('Đổi kiểu đồng hồ')}" aria-label="${tr('Đổi kiểu đồng hồ')}">◷</button>`;
        const mini = `<button type="button" class="nos-pomo-icon-btn" data-pomo-float="minimize" title="${tr('Thu vào góc')}" aria-label="${tr('Thu vào góc')}">–</button>`;
        if (floatMinimized || ui === 'pill') {
          root.innerHTML = `<span class="nos-pomo-chip-dot"></span>
            <div class="nos-pomo-float-readout"><strong class="pomo-digits" data-i18n-skip></strong><small>${label}</small></div>
            <button type="button" class="nos-pomo-icon-btn" data-pomo-op="${action}" title="${actionLabel}" aria-label="${actionLabel}">${icon}</button>
            ${floatMinimized
              ? `<button type="button" class="nos-pomo-icon-btn" data-pomo-float="restore" title="${tr('Mở rộng')}" aria-label="${tr('Mở rộng')}">⤢</button>`
              : `<button type="button" class="nos-pomo-icon-btn" data-pomo-op="switch" title="${switchLabel}" aria-label="${switchLabel}">⇄</button>${cycle}${mini}${close}`}`;
        } else {
          root.innerHTML = `<header class="nos-pomo-widget-head">
              <span class="nos-pomo-phase-badge" data-phase="${state.phase}">${label}</span>
              <div class="nos-pomo-widget-tools">${cycle}${mini}${close}</div>
            </header>
            <div class="nos-pomo-float-face">${buildClockHTML(ui, clk, state.phase, state.paused)}</div>
            <div class="nos-pomo-controls">
              <button type="button" class="nos-pomo-btn small primary" data-pomo-op="${action}">${actionLabel}</button>
              <button type="button" class="nos-pomo-btn small" data-pomo-op="switch">${tr(state.phase === 'study' ? 'Nghỉ' : 'Học')}</button>
              ${state.active ? `<button type="button" class="nos-pomo-btn small danger" data-pomo-op="stop">${tr('Kết thúc')}</button>` : ''}
            </div>`;
        }
      }
      updateClock(root, clk);
      if (!isNative() && state.active && !state.paused && state.target_seconds > 0 && clk.remaining <= 0) {
        sendCommand({op: 'complete'});
      }
    }

    function receiveFloat(payload, initial = false) {
      if (payload.config) {
        const previousUi = config.ui_mode;
        config = normalizeConfig(payload.config);
        if (previousUi !== config.ui_mode) returnWidgetMode = '';
      }
      if (FLOAT_UI_MODES.includes(payload.widget_mode)) returnWidgetMode = payload.widget_mode;
      if (payload.state) {
        state = {...DEFAULT_STATE, ...payload.state};
        anchorMs = performance.now();
        if (state.last_event) handleCompletionEvent(state.last_event, !initial && payload.play_alert !== false);
      }
      renderSurface();
    }

    root.addEventListener('mousedown', event => {
      if (event.button === 0 && !event.target.closest('button') && isNative()) sendCommand({op: 'drag_start'});
    });
    root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      const op = button.dataset.pomoOp || button.dataset.pomoFloat;
      if (op) sendCommand({op});
      else if (button.hasAttribute('data-pomo-cycle-ui')) {
        const next = FLOAT_UI_MODES[(FLOAT_UI_MODES.indexOf(widgetUI()) + 1) % FLOAT_UI_MODES.length];
        sendCommand({op: 'config', values: {ui_mode: next}});
      }
    });

    renderSurface = () => {
      applyPalette([root]);
      renderFloat();
    };
    themeMedia.addEventListener('change', renderSurface);
    motionMedia.addEventListener('change', renderSurface);
    document.addEventListener('nos:language', renderFloat);
    window.NOSPomodoroFloat = {
      setMinimized(payload) {
        floatMinimized = !!payload?.minimized;
        renderFloat();
      },
      setSettings(settings) {
        if (!settings) return;
        Object.assign(appearance, settings);
        if (settings.language) window.NOSI18n?.set(settings.language);
        renderSurface();
      },
    };
    window.NOSPomodoro = {receive: receiveFloat};
    receiveFloat(boot.pomodoro || {}, true);
    setInterval(renderFloat, 1000);
    return;
  }

  /* ---------- Main Surfaces (Dashboard, Overview, Reviewer) ---------- */
  const hostContainer = isReviewer
    ? document.getElementById('nos-review-shell')
    : document.getElementById('nos-app') || document.body;

  const frameObserver = new ResizeObserver(entries => {
    for (const {target, contentRect} of entries) layoutFrame(target, contentRect.width, contentRect.height);
  });
  let previewFrame = null;
  // The review frame is an overlay sibling of the card stage.
  const reviewFrame = isReviewer ? document.createElement('div') : null;
  if (reviewFrame) {
    reviewFrame.id = 'nos-pomo-review-frame';
    reviewFrame.className = 'nos-pomo-review-frame';
    reviewFrame.setAttribute('aria-hidden', 'true');
    reviewFrame.hidden = true;
    reviewFrame.innerHTML = frameHTML();
    frameObserver.observe(reviewFrame);
  }

  const banner = document.createElement('section');
  banner.id = 'nos-pomo-banner';
  banner.className = 'nos-pomo-banner';
  banner.setAttribute('role', 'status');
  banner.hidden = true;

  const dockWidget = document.createElement('aside');
  dockWidget.id = 'nos-pomo-dock-widget';
  dockWidget.className = 'nos-pomo-dock-widget';
  dockWidget.hidden = true;
  dockWidget.tabIndex = 0;
  dockWidget.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight Home');

  const popover = document.createElement('section');
  popover.id = 'nos-pomo-popover';
  popover.className = 'nos-pomo-popover';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-labelledby', 'nos-pomo-heading');
  popover.hidden = true;

  const zenOverlay = document.createElement('div');
  zenOverlay.id = 'nos-pomo-zen-overlay';
  zenOverlay.className = 'nos-pomo-zen-overlay';
  zenOverlay.setAttribute('role', 'dialog');
  zenOverlay.setAttribute('aria-modal', 'true');
  zenOverlay.hidden = true;

  const trimDialog = document.createElement('dialog');
  trimDialog.className = 'nos-pomo-trim';
  trimDialog.setAttribute('aria-labelledby', 'nos-pomo-trim-title');
  trimDialog.innerHTML = `
    <h2 id="nos-pomo-trim-title">Cắt âm báo</h2>
    <p class="nos-pomo-trim-name" data-i18n-skip></p>
    <p class="nos-pomo-trim-status" role="status"></p>
    <fieldset disabled>
      <label for="nos-pomo-trim-start">
        <span>Điểm bắt đầu</span><output for="nos-pomo-trim-start" aria-hidden="true" data-i18n-skip></output>
        <input type="range" id="nos-pomo-trim-start" min="0" step="1">
      </label>
      <label for="nos-pomo-trim-duration">
        <span>Độ dài (tối đa 15 giây)</span><output for="nos-pomo-trim-duration" aria-hidden="true" data-i18n-skip></output>
        <input type="range" id="nos-pomo-trim-duration" step="1">
      </label>
    </fieldset>
    <div class="nos-pomo-trim-actions">
      <button type="button" class="nos-pomo-btn" data-trim-action="preview" disabled>Nghe thử</button>
      <button type="button" class="nos-pomo-btn" data-trim-action="cancel" autofocus>Hủy</button>
      <button type="button" class="nos-pomo-btn primary" data-trim-action="save" disabled>Lưu đoạn báo</button>
    </div>`;
  const trimFields = trimDialog.querySelector('fieldset');
  const trimStart = trimDialog.querySelector('#nos-pomo-trim-start');
  const trimDuration = trimDialog.querySelector('#nos-pomo-trim-duration');
  const trimStatus = trimDialog.querySelector('.nos-pomo-trim-status');
  const trimPreview = trimDialog.querySelector('[data-trim-action="preview"]');
  const trimSave = trimDialog.querySelector('[data-trim-action="save"]');
  const previewPicker = document.createElement('input');
  previewPicker.type = 'file';
  previewPicker.accept = '.mp3,.wav,.ogg';
  previewPicker.hidden = true;
  let previewSlot;
  let trimDraft = null;
  let stopTrimPreview = () => {};
  let previewUploadError = '';

  if (reviewFrame) hostContainer.append(reviewFrame);
  hostContainer.append(banner, dockWidget, popover, zenOverlay, trimDialog, previewPicker);

  function setTrimReady(ready, message = '') {
    trimStatus.textContent = tr(message);
    trimFields.disabled = trimPreview.disabled = trimSave.disabled = !ready;
  }

  function syncTrimFields(start, duration) {
    const minDuration = Math.min(100, trimDraft.totalMs);
    trimDraft.start_ms = Math.min(start, trimDraft.totalMs - minDuration);
    trimStart.max = trimDraft.totalMs - minDuration;
    trimStart.value = trimDraft.start_ms;
    trimDuration.min = minDuration;
    trimDuration.max = Math.min(MAX_ALERT_MS, trimDraft.totalMs - trimDraft.start_ms);
    trimDraft.duration_ms = Math.max(minDuration, Math.min(Number(trimDuration.max), duration));
    trimDuration.value = trimDraft.duration_ms;
    const format = window.NOSI18n?.numberFormat({style: 'unit', unit: 'second', maximumFractionDigits: 3});
    for (const input of [trimStart, trimDuration]) {
      const value = Number(input.value) / 1000;
      const label = format?.format(value) || `${value} s`;
      input.closest('label').querySelector('output').textContent = label;
      input.setAttribute('aria-valuetext', label);
    }
  }

  function openTrim(slot) {
    const entry = config[customSoundKey(slot)];
    if (!entry?.url) return;
    stopSoundTest();
    stopTrimPreview();
    const draft = trimDraft = {slot, id: entry.id, url: entry.url};
    trimDialog.querySelector('.nos-pomo-trim-name').textContent = entry.name;
    setTrimReady(false, 'Đang tải âm thanh…');
    if (!trimDialog.open) trimDialog.showModal();
    loadSound(entry.url).then(buffer => {
      if (trimDraft !== draft) return;
      draft.totalMs = Math.floor(buffer.duration * 1000);
      if (draft.totalMs < 1) throw new Error('Empty audio');
      syncTrimFields(entry.start_ms ?? 0, entry.duration_ms ?? MAX_ALERT_MS);
      setTrimReady(true);
    }).catch(() => {
      if (trimDraft === draft) setTrimReady(false, 'Tệp âm thanh không phát được.');
    });
  }

  function closeTrim(restoreFocus = true) {
    if (!trimDraft) return;
    const {slot} = trimDraft;
    trimDraft = null;
    stopTrimPreview();
    trimDialog.close();
    if (restoreFocus && popoverOpen) {
      popover.querySelector(`[data-pomo-edit-sound="${slot}"]`)?.focus({preventScroll: true});
    }
  }

  trimDialog.addEventListener('cancel', e => {
    e.preventDefault();
    closeTrim();
  });
  trimFields.addEventListener('input', () => {
    stopTrimPreview();
    syncTrimFields(Number(trimStart.value), Number(trimDuration.value));
  });
  trimDialog.addEventListener('click', e => {
    const action = e.target.closest('[data-trim-action]')?.dataset.trimAction;
    if (action === 'cancel') closeTrim();
    if (!trimDraft || trimFields.disabled) return;
    const {slot, id, start_ms, duration_ms} = trimDraft;
    if (action === 'preview') {
      stopTrimPreview();
      stopTrimPreview = playClip(trimDraft, soundVolume());
    } else if (action === 'save') {
      closeTrim();
      sendCommand({op: 'trim_sound', slot, id, start_ms, duration_ms});
    }
  });

  function discardPreviewSound(slot) {
    const url = config[customSoundKey(slot)]?.url;
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    if (decoded?.url === url) decoded = null;
  }

  previewPicker.addEventListener('change', () => {
    const file = previewPicker.files[0];
    previewPicker.value = '';
    if (!file) return;
    const problem = !/\.(mp3|wav|ogg)$/i.test(file.name) ? 'Chỉ hỗ trợ tệp âm thanh MP3, WAV hoặc OGG.'
      : !file.size || file.size > 4 * 1024 * 1024 ? 'Tệp âm thanh phải nhỏ hơn 4 MB.' : '';
    previewUploadError = problem;
    if (problem) { renderPopover(); return; }
    discardPreviewSound(previewSlot);
    const url = URL.createObjectURL(file);
    config = {
      ...config,
      [soundKey(previewSlot)]: 'custom',
      [customSoundKey(previewSlot)]: {id: url, url, name: file.name, start_ms: 0, duration_ms: MAX_ALERT_MS},
    };
    renderPopover();
    if (popoverOpen) openTrim(previewSlot);
  });

  // Reviewer & Overview micro-chip mounting
  let chipBtn = document.getElementById('pomodoro-toggle') || document.getElementById('nos-pomo-chip');
  if (!chipBtn && isReviewer) {
    const tools = document.getElementById('nos-review-tools');
    if (tools) {
      chipBtn = document.createElement('button');
      chipBtn.type = 'button';
      chipBtn.id = 'nos-pomo-chip';
      chipBtn.className = 'nos-pomo-chip';
      chipBtn.setAttribute('aria-haspopup', 'dialog');
      chipBtn.setAttribute('aria-expanded', 'false');
      chipBtn.setAttribute('aria-controls', 'nos-pomo-popover');
      const moreBtn = tools.querySelector('[data-nos-review="more"]');
      tools.insertBefore(chipBtn, moreBtn || null);
    }
  } else if (!chipBtn && isOverview) {
    const top = document.querySelector('.overview-topbar .topbar-actions') || document.querySelector('.overview-topbar');
    if (top) {
      chipBtn = document.createElement('button');
      chipBtn.type = 'button';
      chipBtn.id = 'nos-pomo-chip';
      chipBtn.className = 'nos-pomo-chip';
      chipBtn.setAttribute('aria-haspopup', 'dialog');
      chipBtn.setAttribute('aria-expanded', 'false');
      top.append(chipBtn);
    }
  }

  function bindTrigger(btn) {
    if (!btn || btn.dataset.pomoBound) return;
    btn.dataset.pomoBound = 'true';
    btn.addEventListener('click', e => {
      e.stopPropagation();
      togglePopover(btn);
    });
  }
  bindTrigger(chipBtn);

  let popoverTrigger = null;
  let preparedStart = null;
  let popoverSignature = '';
  const zoom = () => Number(hostContainer.style.zoom) || 1;
  function positionPopover() {
    if (!popoverOpen) return;
    const scale = zoom();
    const vw = innerWidth / scale;
    const vh = innerHeight / scale;
    const margin = 10;
    popover.style.setProperty('--pomo-zoom', scale);
    const anchor = popoverTrigger?.getBoundingClientRect();
    const collapsed = !anchor?.width || !anchor?.height;
    const left = collapsed ? vw - popover.offsetWidth - margin : anchor.right / scale - popover.offsetWidth;
    const under = collapsed ? margin : anchor.bottom / scale + 8;
    const above = collapsed ? margin : anchor.top / scale - popover.offsetHeight - 8;
    const top = under + popover.offsetHeight <= vh - margin || above < margin ? under : above;
    popover.style.left = `${Math.max(margin, Math.min(vw - popover.offsetWidth - margin, left))}px`;
    popover.style.top = `${Math.max(margin, Math.min(vh - popover.offsetHeight - margin, top))}px`;
  }

  function togglePopover(triggerEl, force, restoreFocus = false) {
    const next = typeof force === 'boolean' ? force : !popoverOpen;
    const wasOpen = popoverOpen;
    popoverOpen = next;
    popover.hidden = !popoverOpen;
    if (chipBtn) chipBtn.setAttribute('aria-expanded', String(popoverOpen));
    if (popoverOpen) {
      if (popoverTrigger !== triggerEl) popoverTrigger?.setAttribute('aria-expanded', 'false');
      popoverTrigger = triggerEl || chipBtn;
      popoverTrigger?.setAttribute('aria-expanded', 'true');
      renderAll();
      positionPopover();
      if (!wasOpen) popover.querySelector('[data-pomo-close]')?.focus({preventScroll: true});
    } else {
      popoverTrigger?.setAttribute('aria-expanded', 'false');
      stopSoundTest();
      closeTrim(false);
      preparedStart = null;
      if (restoreFocus) {
        const returnFocus = popoverTrigger?.getClientRects().length ? popoverTrigger : chipBtn;
        returnFocus?.focus({preventScroll: true});
      }
      popoverTrigger = null;
    }
  }
  new ResizeObserver(positionPopover).observe(popover);
  window.addEventListener('resize', positionPopover, {passive: true});

  document.addEventListener('click', e => {
    if (!popoverOpen) return;
    const path = e.composedPath();
    if (path.includes(popover) || path.includes(trimDialog) || path.includes(previewPicker)) return;
    if (popoverTrigger?.contains(e.target) || chipBtn?.contains(e.target)) return;
    if (dockWidget.contains(e.target)) return;
    if (e.target.closest('[data-action="pomodoro"]')) return;
    togglePopover(null, false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !trimDialog.open) {
      if (zenOpen) { zenOpen = false; renderZen(); return; }
      if (popoverOpen) togglePopover(null, false, true);
    }
  });

  function handleCompletionEvent(evt, play = true) {
    if (!evt || !evt.event_id || evt.event_id <= lastPlayedEventId) return;
    lastPlayedEventId = evt.event_id;
    if (play) playAlert(evt.kind === 'break_done' ? 'break' : 'study');
  }

  /* ---------- Renderers ---------- */
  function renderChip(clk) {
    if (!chipBtn) return;
    const active = !!state.active;
    const awaiting = !!state.awaiting_phase;
    if (chipBtn.id === 'pomodoro-toggle') {
      chipBtn.classList.toggle('is-live', active || awaiting);
      chipBtn.dataset.phase = state.phase;
      chipBtn.dataset.active = String(active);
      const timeSpan = chipBtn.querySelector('.pomo-btn-time');
      if (timeSpan) {
        timeSpan.hidden = !active && !awaiting;
        timeSpan.textContent = awaiting ? (state.awaiting_phase === 'break' ? tr('Nghỉ') : tr('Học')) : clk.text;
      }
      const label = active
        ? `Pomodoro · ${phaseLabel()} · ${clk.text}`
        : tr('Đồng hồ Pomodoro');
      chipBtn.title = label;
      chipBtn.setAttribute('aria-label', label);
      return;
    }
    // Reviewer / Overview micro-chip
    chipBtn.dataset.active = String(active);
    chipBtn.dataset.phase = state.phase;
    chipBtn.dataset.paused = String(!!state.paused);
    chipBtn.dataset.awaiting = String(awaiting);
    const r = 6;
    const c = 2 * Math.PI * r;
    const offset = c * ringOffset(clk);
    const shortText = awaiting
      ? tr(state.awaiting_phase === 'break' ? 'Đến giờ nghỉ' : 'Hết giờ nghỉ')
      : active
        ? clk.text
        : 'Pomodoro';
    const subPhase = active ? (state.paused ? tr('Tạm dừng') : (state.phase === 'break' ? tr('Nghỉ') : tr('Học'))) : '';
    chipBtn.innerHTML = active
      ? `<svg class="nos-pomo-chip-ring" viewBox="0 0 16 16" aria-hidden="true"><circle class="pomo-ring-track" cx="8" cy="8" r="${r}"/><circle class="pomo-ring-fill" cx="8" cy="8" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"/></svg><span class="nos-pomo-chip-time" data-i18n-skip>${shortText}</span><span class="nos-pomo-chip-phase">${subPhase}</span>`
      : `<span class="nos-pomo-chip-dot"></span><span class="nos-pomo-chip-time">${shortText}</span>`;
    chipBtn.title = tr('Mở điều khiển Pomodoro');
  }

  function renderReviewFrame(clk) {
    if (!reviewFrame) return;
    const show = config.ui_mode === 'frame' && state.active && !clk.isStopwatch && state.target_seconds > 0;
    if (show) {
      reviewFrame.dataset.phase = state.phase;
      reviewFrame.dataset.paused = String(!!state.paused);
      paintFrame(reviewFrame, clk);
    }
    reviewFrame.hidden = !show;
  }

  function renderBanner() {
    const awaiting = state.awaiting_phase;
    const evt = state.last_event;
    const show = !!awaiting && !state.active;
    banner.hidden = !show;
    if (!show) return;
    const isStudyDone = awaiting === 'break';
    banner.dataset.kind = isStudyDone ? 'study_done' : 'break_done';
    const minsDone = evt ? Math.max(1, Math.round((evt.seconds || 0) / 60)) : config.study_minutes;
    const cardsDone = evt?.cards || 0;
    const nextMins = Math.max(1, Math.round((state.awaiting_target_seconds || 300) / 60));
    const msg = isStudyDone
      ? tr(`Hoàn thành ${minsDone} phút học · ${cardsDone} lượt ôn. Sẵn sàng nghỉ ${nextMins} phút?`)
      : tr(`Hết giờ nghỉ (${minsDone} phút). Sẵn sàng bắt đầu phiên học tiếp theo?`);
    banner.innerHTML = `
      <p class="nos-pomo-banner-text" data-i18n-skip>${msg}</p>
      <div class="nos-pomo-banner-actions">
        <button type="button" class="nos-pomo-btn small primary" data-pomo-op="switch" data-pomo-phase="${awaiting}">${isStudyDone ? tr(`Nghỉ ${nextMins} phút`) : tr('Tiếp tục học')}</button>
        ${isStudyDone ? `<button type="button" class="nos-pomo-btn small" data-pomo-op="extend" data-pomo-minutes="5">${tr('+5 phút')}</button>` : ''}
        <button type="button" class="nos-pomo-btn small" data-pomo-op="dismiss">${tr('Đóng')}</button>
      </div>`;
  }

  let dockSignature = '';
  let dockDrag = null;

  function dockBounds() {
    const margin = 12;
    return {
      margin,
      x: Math.max(0, innerWidth / zoom() - dockWidget.offsetWidth - 2 * margin),
      y: Math.max(0, innerHeight / zoom() - dockWidget.offsetHeight - 2 * margin),
    };
  }

  function positionDock(position = config.widget_position) {
    if (dockWidget.hidden) return;
    dockWidget.toggleAttribute('data-positioned', !!position);
    if (!position) return;
    const bounds = dockBounds();
    dockWidget.style.setProperty('--pomo-dock-x', `${bounds.margin + bounds.x * position.x / 1000}px`);
    dockWidget.style.setProperty('--pomo-dock-y', `${bounds.margin + bounds.y * position.y / 1000}px`);
  }

  function relativeDockPosition(x, y) {
    const bounds = dockBounds();
    return {
      x: clamp((x / zoom() - bounds.margin) * 1000 / Math.max(1, bounds.x), 0, 1000, 0),
      y: clamp((y / zoom() - bounds.margin) * 1000 / Math.max(1, bounds.y), 0, 1000, 0),
    };
  }

  function saveDockPosition(position) {
    config = {...config, widget_position: position};
    positionDock(position);
    sendCommand({op: 'config', values: {widget_position: position}});
  }

  dockWidget.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || event.target.closest('button, input, select, a') || dockDrag) return;
    const rect = dockWidget.getBoundingClientRect();
    dockDrag = {id: event.pointerId, x: event.clientX - rect.left, y: event.clientY - rect.top, position: null};
    dockWidget.setPointerCapture(event.pointerId);
    dockWidget.focus({preventScroll: true});
  });
  dockWidget.addEventListener('pointermove', event => {
    if (dockDrag?.id !== event.pointerId) return;
    dockDrag.position = relativeDockPosition(event.clientX - dockDrag.x, event.clientY - dockDrag.y);
    positionDock(dockDrag.position);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    dockWidget.addEventListener(name, event => {
      if (dockDrag?.id !== event.pointerId) return;
      const {position} = dockDrag;
      dockDrag = null;
      if (position && name === 'pointerup') saveDockPosition(position);
      else positionDock();
    });
  }
  dockWidget.addEventListener('keydown', event => {
    if (event.target !== dockWidget) return;
    if (event.key === 'Home') {
      event.preventDefault();
      saveDockPosition(null);
      return;
    }
    const direction = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    if (!direction) return;
    event.preventDefault();
    const {left, top} = dockWidget.getBoundingClientRect();
    const step = event.shiftKey ? 48 : 18;
    saveDockPosition(relativeDockPosition(left + step * direction[0], top + step * direction[1]));
  });
  new ResizeObserver(() => positionDock(dockDrag?.position || config.widget_position)).observe(dockWidget);
  addEventListener('resize', () => positionDock(dockDrag?.position || config.widget_position), {passive: true});

  function renderDockWidget(clk) {
    const ui = widgetUI();
    const show = state.active && !floatOpen && !dockCollapsed && (!reviewFrame || reviewFrame.hidden);
    dockWidget.hidden = !show;
    if (!show) return;
    dockWidget.dataset.corner = config.widget_corner || 'bottom-right';
    dockWidget.dataset.phase = state.phase;
    dockWidget.dataset.uiMode = ui;
    dockWidget.style.setProperty('--pomo-zoom', zoom());
    const signature = JSON.stringify([ui, state.phase, state.paused, modeShortLabel(state.mode), window.NOSI18n?.language()]);
    if (signature !== dockSignature) {
      dockSignature = signature;
      dockWidget.setAttribute('aria-label', tr('Đồng hồ nổi. Kéo để di chuyển hoặc dùng phím mũi tên.'));
      dockWidget.innerHTML = `
        <div class="nos-pomo-widget-head">
          <span>${state.paused ? tr('Tạm dừng') : phaseLabel()} · ${modeShortLabel(state.mode)}</span>
          <div class="nos-pomo-widget-tools">
            <button type="button" class="nos-pomo-icon-btn" data-dock-corner title="${tr('Đổi góc đặt')}" aria-label="${tr('Đổi góc đặt')}">⌖</button>
            <button type="button" class="nos-pomo-icon-btn" data-dock-collapse title="${tr('Thu gọn về thanh trên')}" aria-label="${tr('Thu gọn về thanh trên')}">–</button>
          </div>
        </div>
        ${buildClockHTML(ui, clk, state.phase, state.paused)}
        <div class="nos-pomo-controls">
          <button type="button" class="nos-pomo-btn small primary" data-pomo-op="${state.paused ? 'resume' : 'pause'}">${tr(state.paused ? 'Tiếp tục' : 'Tạm dừng')}</button>
          <button type="button" class="nos-pomo-btn small" data-pomo-op="switch">${tr(state.phase === 'study' ? 'Nghỉ' : 'Học')}</button>
        </div>`;
    }
    updateClock(dockWidget, clk);
    positionDock(dockDrag?.position || config.widget_position);
  }

  function renderZen(clk = displayClock()) {
    const show = zenOpen && state.active && state.phase === 'break';
    if (!show) zenOpen = false;
    zenOverlay.hidden = !show;
    if (!show) return;
    zenOverlay.innerHTML = `
      <div class="nos-pomo-zen-card">
        <span class="nos-pomo-phase-badge" data-phase="break">${tr('Giờ nghỉ Zen · Thư giãn mắt')}</span>
        <h2>${tr('Nghỉ ngơi một chút nhé')}</h2>
        <div class="nos-pomo-zen-time" data-i18n-skip>${clk.text}</div>
        <p>${tr('Nhìn ra xa khoảng 6 mét trong 20 giây, thả lỏng vai và uống một ngụm nước trước khi quay lại ôn thẻ.')}</p>
        <div class="nos-pomo-controls">
          <button type="button" class="nos-pomo-btn primary" data-pomo-op="switch" data-pomo-phase="study">${tr('Quay lại học ngay')}</button>
          <button type="button" class="nos-pomo-btn" data-pomo-zen="close">${tr('Thu gọn màn hình nghỉ')}</button>
        </div>
      </div>`;
  }

  let paletteTokens = {};
  function syncColorControls() {
    for (const input of popover.querySelectorAll('[data-pomo-color]')) {
      const role = input.dataset.pomoColor;
      const resolved = config.colors[role] || paletteTokens[COLOR_ROLES[role][1]];
      if (resolved && input.value !== resolved) input.value = resolved;
    }
    const reset = popover.querySelector('[data-pomo-reset-colors]');
    if (reset) reset.disabled = Object.keys(config.colors).length === 0;
  }

  function themeChanged() {
    paletteTokens = applyPalette([popover, banner, dockWidget, zenOverlay, reviewFrame, trimDialog, !isDashboard && chipBtn]);
    if (popoverOpen) {
      syncColorControls();
      positionPopover();
    }
  }

  function renderPopover() {
    if (!popoverOpen) return;
    const {colors, widget_position: position, widget_corner: corner, ...controls} = config;
    const signature = JSON.stringify([controls, state.active, state.paused, state.phase, state.mode,
      state.target_seconds, state.awaiting_phase, floatOpen, previewUploadError, !!preparedStart, window.NOSI18n?.language()]);
    if (signature === popoverSignature) return;
    popoverSignature = signature;
    const clk = displayClock();
    const ui = config.ui_mode;
    const durations = [
      ['classic', 'Tiêu chuẩn', '25 / 5'],
      ['long', 'Dài', '50 / 10'],
      ['custom', 'Tùy chỉnh', `${config.study_minutes} / ${config.break_minutes}`],
      ['stopwatch', 'Timer đếm', '00:00 ↑'],
    ];
    const uiModes = [
      ['pill', 'Gọn', '⎯'], ['ring', 'Vòng tròn', '◯'], ['flip', 'Lật số', '◫'], ['frame', 'Viền', '✦'], ['candle', 'Nến', '♨'],
    ];

    const soundRow = slot => {
      const study = slot === 'study';
      const key = soundKey(slot);
      const entry = config[customSoundKey(slot)];
      const selected = config[key] === 'custom' && !entry ? DEFAULT_SOUNDS[slot] : config[key];
      const defaultOptions = Object.values(DEFAULT_SOUNDS).map(name =>
        `<option value="${name}"${selected === name ? ' selected' : ''} data-i18n-skip>${name}.mp3</option>`).join('');
      const label = study ? 'Hết giờ học' : 'Hết giờ nghỉ';
      const selectionLabel = study ? 'Âm báo hết giờ học' : 'Âm báo hết giờ nghỉ';
      const previewLabel = study ? 'Nghe thử âm báo hết giờ học' : 'Nghe thử âm báo hết giờ nghỉ';
      return `
        <div class="nos-pomo-label">${tr(label)}</div>
        <div class="nos-pomo-sound-row">
          <select data-pomo-sound-select="${key}" aria-label="${tr(selectionLabel)}">
            ${defaultOptions}
            ${entry ? `<option value="custom"${selected === 'custom' ? ' selected' : ''}>${tr('Âm thanh tùy chỉnh')}</option>` : ''}
            <option value="none"${selected === 'none' ? ' selected' : ''}>${tr('Im lặng (chỉ hiện chữ)')}</option>
          </select>
          <button type="button" class="nos-pomo-btn small" data-pomo-test-sound="${slot}" title="${tr(previewLabel)}" aria-label="${tr(previewLabel)}">▶</button>
          <button type="button" class="nos-pomo-btn small" data-pomo-op="pick_sound" data-pomo-slot="${slot}" title="${tr('Chọn tệp âm thanh MP3/WAV/OGG')}" aria-label="${tr('Chọn tệp âm thanh MP3/WAV/OGG')}">+</button>
        </div>
        ${entry ? `<div class="nos-pomo-custom-file">
          <span data-pomo-filename="${slot}" data-i18n-skip></span>
          <button type="button" class="nos-pomo-btn small" data-pomo-edit-sound="${slot}">${tr('Cắt âm báo')}</button>
          <button type="button" class="nos-pomo-btn small" data-pomo-op="clear_sound" data-pomo-slot="${slot}">${tr('Gỡ')}</button>
        </div>` : ''}`;
    };

    const scrollTop = popover.scrollTop;
    const expanded = new Set([...popover.querySelectorAll('details[open]')].map(el => el.dataset.pomoSection));
    const fields = 'button, input, select, summary';
    const controlKey = node => node?.id || (node && JSON.stringify([node.tagName, node.parentElement?.dataset.pomoSection, node.dataset]));
    const focused = popover.contains(document.activeElement) ? controlKey(document.activeElement) : null;
    const colorFields = Object.entries(COLOR_ROLES).map(([role, [label]]) => `
      <label class="nos-pomo-color"><span>${tr(label)}</span><input type="color" data-pomo-color="${role}"></label>`).join('');
    const open = key => expanded.has(key) ? ' open' : '';
    if (previewFrame) frameObserver.unobserve(previewFrame);
    popover.innerHTML = `
      <header class="nos-pomo-head">
        <div class="nos-pomo-head-title">
          <span class="nos-pomo-phase-badge" data-phase="${state.phase}">${state.active
            ? (state.paused ? tr('Tạm dừng') : phaseLabel()) : 'Pomodoro'}</span>
          <h2 id="nos-pomo-heading">${state.active ? tr('Điều khiển Pomodoro') : tr('Đặt giờ Pomodoro')}</h2>
        </div>
        <div class="nos-pomo-head-tools">
          <button type="button" class="nos-pomo-icon-btn" data-pomo-op="toggle_float" aria-pressed="${floatOpen}"
            title="${tr('Tách đồng hồ nổi xuyên mọi màn hình Anki')}" aria-label="${tr('Tách đồng hồ nổi xuyên mọi màn hình Anki')}">⧉</button>
          <button type="button" class="nos-pomo-icon-btn" data-pomo-close title="${tr('Đóng')}" aria-label="${tr('Đóng')}">×</button>
        </div>
      </header>

      <div class="nos-pomo-stage" data-phase="${state.phase}">
        ${buildClockHTML(ui, clk, state.phase, state.paused)}
        <div class="nos-pomo-stage-label" data-i18n-skip></div>
      </div>

      <div class="nos-pomo-section nos-pomo-timing">
        <span class="nos-pomo-label">${tr('Chế độ Pomodoro')}</span>
        <div class="nos-pomo-seg nos-pomo-mode-choices" role="group" aria-label="${tr('Chọn chế độ Pomodoro')}">
          ${durations.map(([key, label, duration]) => `
            <button type="button" data-pomo-mode="${key}" aria-pressed="${config.mode === key}">
              <span>${tr(label)}</span><small data-i18n-skip>${duration}</small>
            </button>`).join('')}
        </div>
        <div class="nos-pomo-custom-grid" ${config.mode === 'custom' ? '' : 'hidden'}>
          <label class="nos-pomo-field">${tr('Thời gian học (phút)')}
            <input type="number" id="nos-pomo-study-min" min="1" max="180" value="${config.study_minutes}">
          </label>
          <label class="nos-pomo-field">${tr('Thời gian nghỉ (phút)')}
            <input type="number" id="nos-pomo-break-min" min="1" max="60" value="${config.break_minutes}">
          </label>
        </div>
      </div>

      <div class="nos-pomo-controls nos-pomo-main-controls">
        ${!state.active
          ? `<button type="button" class="nos-pomo-btn primary" id="nos-pomo-start-btn" data-pomo-op="start">${tr('Bắt đầu học')}</button>
             <button type="button" class="nos-pomo-btn" data-pomo-op="start" data-pomo-phase="break">${tr('Bắt đầu nghỉ')}</button>`
          : `<button type="button" class="nos-pomo-btn primary" data-pomo-op="${state.paused ? 'resume' : 'pause'}">${tr(state.paused ? 'Tiếp tục' : 'Tạm dừng')}</button>
             <button type="button" class="nos-pomo-btn" data-pomo-op="switch">${tr(state.phase === 'study' ? 'Chuyển nghỉ' : 'Quay lại học')}</button>
             ${state.target_seconds > 0 ? `<button type="button" class="nos-pomo-btn" data-pomo-op="extend" data-pomo-minutes="5">${tr('+5p')}</button>` : ''}
             <button type="button" class="nos-pomo-btn danger" data-pomo-op="stop">${tr('Kết thúc')}</button>`}
        ${state.active && state.phase === 'break' ? `<button type="button" class="nos-pomo-btn" data-pomo-zen="open">${tr('Màn hình nghỉ Zen')}</button>` : ''}
      </div>

      <div class="nos-pomo-section">
        <span class="nos-pomo-label">${tr('Giao diện đồng hồ (UI Mode)')}</span>
        <div class="nos-pomo-seg nos-pomo-ui-choices" role="group" aria-label="${tr('Chọn giao diện đồng hồ')}">
          ${uiModes.map(([key, label, glyph]) => `<button type="button" data-pomo-ui="${key}" aria-pressed="${ui === key}">
            <span class="nos-pomo-mode-mark" aria-hidden="true">${glyph}</span><span>${tr(label)}</span></button>`).join('')}
        </div>
        <p class="nos-pomo-hint">${tr('Chọn Viền để sao ANOS chạy quanh phiên ôn ngược chiều kim đồng hồ khi đếm ngược.')}</p>
      </div>

      <details class="nos-pomo-detail" data-pomo-section="colors"${open('colors')}>
        <summary>${tr('Màu Pomodoro')}</summary>
        <div class="nos-pomo-color-grid">${colorFields}</div>
        <button type="button" class="nos-pomo-btn small" data-pomo-reset-colors>${tr('Đặt lại màu')}</button>
      </details>
      <details class="nos-pomo-detail" data-pomo-section="sound"${open('sound')}>
        <summary>${tr('Âm thanh báo hết giờ')}</summary>
        <div class="nos-pomo-sound-box">
          ${soundRow('study')}
          ${soundRow('break')}
          ${previewUploadError ? `<p class="nos-pomo-trim-status" role="status">${tr(previewUploadError)}</p>` : ''}
          <div class="nos-pomo-vol-row">
            <span>${tr('Âm lượng')}</span>
            <input type="range" id="nos-pomo-volume" min="0" max="100" value="${config.sound_volume}" aria-label="${tr('Âm lượng âm báo Pomodoro')}">
            <strong id="nos-pomo-vol-val" data-i18n-skip>${config.sound_volume}%</strong>
          </div>
        </div>
      </details>
      <details class="nos-pomo-detail" data-pomo-section="session"${open('session')}>
        <summary>${tr('Tùy chọn phiên')}</summary>
        <div class="nos-pomo-toggles">
          <label class="nos-pomo-toggle"><span>${tr('Nghỉ dài sau mỗi 4 vòng')}</span><input type="checkbox" data-pomo-bool="long_break_enabled"${config.long_break_enabled ? ' checked' : ''}></label>
          <label class="nos-pomo-toggle"><span>${tr('Tự động chuyển sang giờ nghỉ')}</span><input type="checkbox" data-pomo-bool="auto_start_break"${config.auto_start_break ? ' checked' : ''}></label>
          <label class="nos-pomo-toggle"><span>${tr('Tạm dừng khi rời cửa sổ Anki (pha học)')}</span><input type="checkbox" data-pomo-bool="pause_on_blur"${config.pause_on_blur ? ' checked' : ''}></label>
        </div>
      </details>`;
    for (const label of popover.querySelectorAll('[data-pomo-filename]')) {
      label.textContent = config[customSoundKey(label.dataset.pomoFilename)].name;
    }
    previewFrame = popover.querySelector('.nos-pomo-clock-frame');
    if (previewFrame) {
      paintFrame(previewFrame, clk);
      frameObserver.observe(previewFrame);
    }
    syncColorControls();
    popover.scrollTop = scrollTop;
    if (focused) [...popover.querySelectorAll(fields)]
      .find(node => controlKey(node) === focused && node.getClientRects().length)?.focus({preventScroll: true});
  }

  function renderAll() {
    const clk = displayClock();
    renderChip(clk);
    renderReviewFrame(clk);
    renderBanner();
    renderDockWidget(clk);
    renderZen(clk);
    if (popoverOpen) {
      renderPopover();
      updateClock(popover, clk);
      const label = popover.querySelector('.nos-pomo-stage-label');
      const mode = modeShortLabel(state.active ? state.mode : config.mode);
      const phaseSummary = state.active
        ? `${mode} · ${tr(`Vòng ${state.cycle_count}`)}${state.phase === 'study' ? ` · ${tr(`${state.cards} lượt ôn`)}` : ''}`
        : mode;
      if (label.textContent !== phaseSummary) label.textContent = phaseSummary;
    }
    if (state.active && !state.paused && state.target_seconds > 0 && clk.remaining <= 0 && !completionSent) {
      completionSent = true;
      sendCommand({op: 'complete'});
    }
  }

  /* ---------- Event Delegation ---------- */
  function handleActionClick(e) {
    if (e.target.closest('[data-pomo-close]')) { togglePopover(null, false, true); return; }
    if (e.target.closest('[data-pomo-reset-colors]')) {
      config = {...config, colors: {}};
      themeChanged();
      sendCommand({op: 'config', values: {colors: {}}});
      popover.querySelector('[data-pomo-color]')?.focus({preventScroll: true});
      return;
    }
    const zenBtn = e.target.closest('[data-pomo-zen]');
    if (zenBtn) {
      zenOpen = zenBtn.dataset.pomoZen === 'open';
      if (zenOpen) togglePopover(null, false);
      renderZen();
      return;
    }
    const modeBtn = e.target.closest('[data-pomo-mode]');
    if (modeBtn) {
      const m = modeBtn.dataset.pomoMode;
      config = {...config, mode: m};
      sendCommand({op: 'config', values: {mode: m}});
      renderPopover();
      return;
    }
    const uiBtn = e.target.closest('[data-pomo-ui]');
    if (uiBtn) {
      const u = uiBtn.dataset.pomoUi;
      dockCollapsed = false;
      config = {...config, ui_mode: u};
      returnWidgetMode = '';
      sendCommand({op: 'config', values: {ui_mode: u}});
      renderPopover();
      renderAll();
      return;
    }
    const testBtn = e.target.closest('[data-pomo-test-sound]');
    if (testBtn) {
      stopSoundTest();
      stopSoundTest = playSound(testBtn.dataset.pomoTestSound);
      return;
    }
    const editBtn = e.target.closest('[data-pomo-edit-sound]');
    if (editBtn) {
      openTrim(editBtn.dataset.pomoEditSound);
      return;
    }
    if (e.target.closest('[data-dock-collapse]')) {
      dockCollapsed = true;
      renderAll();
      return;
    }
    if (e.target.closest('[data-dock-corner]')) {
      const order = ['bottom-right', 'bottom-left', 'top-left', 'top-right'];
      const next = order[(order.indexOf(config.widget_corner || 'bottom-right') + 1) % order.length];
      config = {...config, widget_corner: next, widget_position: null};
      sendCommand({op: 'config', values: {widget_corner: next, widget_position: null}});
      renderAll();
      return;
    }
    const opBtn = e.target.closest('[data-pomo-op]');
    if (opBtn) {
      const op = opBtn.dataset.pomoOp;
      const payload = {op};
      if (opBtn.dataset.pomoPhase) payload.phase = opBtn.dataset.pomoPhase;
      if (opBtn.dataset.pomoMinutes) payload.minutes = Number(opBtn.dataset.pomoMinutes);
      if (opBtn.dataset.pomoSlot) payload.slot = opBtn.dataset.pomoSlot;
      if (op === 'pick_sound' && !isNative()) {
        previewSlot = payload.slot;
        previewPicker.click();
        return;
      }
      if (op === 'start') {
        dockCollapsed = false;
        payload.mode = config.mode;
        payload.study_minutes = config.study_minutes;
        payload.break_minutes = config.break_minutes;
        if (preparedStart && opBtn.id === 'nos-pomo-start-btn') {
          const start = preparedStart;
          togglePopover(null, false);
          start({mode: payload.mode, study_minutes: payload.study_minutes, break_minutes: payload.break_minutes});
          return;
        }
      }
      sendCommand(payload);
      if (op === 'switch' && payload.phase === 'study') zenOpen = false;
      if (popoverOpen) renderPopover();
    }
  }

  [popover, banner, dockWidget, zenOverlay].forEach(el => el.addEventListener('click', handleActionClick));

  function previewColor(input, save) {
    const role = input.dataset.pomoColor;
    if (!Object.hasOwn(COLOR_ROLES, role)) return;
    config = {...config, colors: {...config.colors, [role]: input.value}};
    themeChanged();
    if (save) sendCommand({op: 'config', values: {colors: config.colors}});
  }
  popover.addEventListener('change', e => {
    const target = e.target;
    if (target.dataset.pomoColor) {
      previewColor(target, true);
    } else if (target.id === 'nos-pomo-study-min') {
      const val = clamp(target.value, 1, 180, 25);
      target.value = String(val);
      config = {...config, study_minutes: val};
      sendCommand({op: 'config', values: {study_minutes: val}});
      renderPopover();
    } else if (target.id === 'nos-pomo-break-min') {
      const val = clamp(target.value, 1, 60, 5);
      target.value = String(val);
      config = {...config, break_minutes: val};
      sendCommand({op: 'config', values: {break_minutes: val}});
      renderPopover();
    } else if (target.dataset.pomoSoundSelect) {
      const key = target.dataset.pomoSoundSelect;
      config = {...config, [key]: target.value};
      sendCommand({op: 'config', values: {[key]: target.value}});
    } else if (target.dataset.pomoBool) {
      const key = target.dataset.pomoBool;
      config = {...config, [key]: !!target.checked};
      sendCommand({op: 'config', values: {[key]: !!target.checked}});
    } else if (target.id === 'nos-pomo-volume') {
      const val = clamp(target.value, 0, 100, 75);
      config = {...config, sound_volume: val};
      sendCommand({op: 'config', values: {sound_volume: val}});
    }
  });
  popover.addEventListener('input', e => {
    if (e.target.dataset.pomoColor) {
      previewColor(e.target, false);
    } else if (e.target.id === 'nos-pomo-volume') {
      const out = popover.querySelector('#nos-pomo-vol-val');
      if (out) out.textContent = `${e.target.value}%`;
    }
  });

  function receive(payload, playCompletion = true) {
    if (!payload) return;
    if (payload.config) {
      const previousUi = config.ui_mode;
      config = normalizeConfig(payload.config);
      if (previousUi !== config.ui_mode) returnWidgetMode = '';
      themeChanged();
    }
    if (FLOAT_UI_MODES.includes(payload.widget_mode)) returnWidgetMode = payload.widget_mode;
    if (typeof payload.float_open === 'boolean') floatOpen = payload.float_open;
    if (payload.state) {
      if (!state.active && payload.state.active) dockCollapsed = false;
      state = {...DEFAULT_STATE, ...payload.state};
      anchorMs = performance.now();
      completionSent = false;
      if (state.last_event) handleCompletionEvent(state.last_event, playCompletion);
    }
    if (trimDraft && config[customSoundKey(trimDraft.slot)]?.id !== trimDraft.id) closeTrim();
    renderAll();
    if (popoverOpen && payload.edit_sound && !trimDialog.open) {
      const sound = popover.querySelector('[data-pomo-section="sound"]');
      if (sound) sound.open = true;
      openTrim(payload.edit_sound);
    }
    document.dispatchEvent(new CustomEvent('nos:pomodoro', {detail: {state, config}}));
  }

  renderSurface = () => { themeChanged(); renderAll(); };
  themeMedia.addEventListener('change', themeChanged);
  motionMedia.addEventListener('change', themeChanged);
  document.addEventListener('nos:language', renderAll);
  if (boot.pomodoro) receive(boot.pomodoro, false);
  else if (boot.settings?.pomodoro) receive({config: boot.settings.pomodoro});
  else renderSurface();

  setInterval(renderAll, 1000);

  window.NOSPomodoro = {
    receive,
    open: trigger => togglePopover(trigger, true),
    prepare(trigger, start) {
      preparedStart = start;
      togglePopover(trigger, true);
    },
    close: () => togglePopover(null, false),
    toggle: trigger => togglePopover(trigger),
    getState: () => ({...state}),
    getConfig: () => ({...config}),
    command: sendCommand,
    playAlert,
    themeChanged,
  };
})();
