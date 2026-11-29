/* Live dashboard composition with profile-local presets. */
(function initializeNOSCustomUI() {
  'use strict';
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeNOSCustomUI, {once: true});
    return;
  }

  const $ = id => document.getElementById(id);
  const app = $('nos-app');
  const editor = $('custom-ui-dialog');
  if (!app || !editor || window.NOSCustomUI) return;
  const editorGrip = $('cui-move');
  const resetEditorButton = $('cui-reset-position');
  const workspace = app.querySelector('.workspace');
  const stage = $('cui-stage');
  const grid = stage.querySelector('.home-grid');
  const greeting = stage.querySelector('.greeting');
  const coreNodes = {
    greeting: $('greeting-card'), goal: $('goal-card'), activity: $('activity-panel'), launchpad: $('study-launchpad'),
  };
  const rail = app.querySelector('.rail');
  const railMain = rail.querySelector('.rail-main');
  const topbar = workspace.querySelector('.topbar');
  const topActions = topbar.querySelector('.topbar-actions');
  const wordmark = topbar.querySelector('.wordmark');
  const wordmarkParts = Array.from(wordmark.childNodes);
  const wordmarkText = document.createElement('span');
  wordmarkText.setAttribute('data-i18n-skip', '');
  const topNodes = {
    wordmark, update: $('update-pill'), status: $('connection'), pomodoro: $('pomodoro-toggle'),
    guide: $('guide-toggle'), layout: $('layout-toggle'), fullscreen: $('fullscreen-toggle'), profile: $('profile-toggle'),
  };
  const navKeys = ['home', 'daily', 'stats', 'library', 'notebook', 'appearance', 'preferences', 'launcher'];
  const navNodes = Object.fromEntries(navKeys.map(key => [key, app.querySelector(`[data-nav-key="${key}"]`)]));
  const desktop = matchMedia('(min-width: 721px)');
  const MAX_PRESETS = 12;
  const MAX_COMPONENTS = 16;
  const MAX_TOOLS = 16;

  const BLOCKS = {
    greeting: ['Lời chào', 'spark'],
    goal: ['Mục tiêu hôm nay', 'target'],
    activity: ['Nhịp điệu học tập', 'chart'],
    launchpad: ['Chuẩn bị phiên học', 'layers'],
    quick_stats: ['Chỉ số hôm nay', 'chart'],
    clock: ['Đồng hồ', 'clock'],
    memo: ['Ghi chú nhanh', 'file'],
    toolbox: ['Nhóm nút', 'grid'],
    shortcuts: ['Lối tắt nhanh', 'bolt'],
  };
  const TOOLS = {
    home: ['Tổng quan', 'home', 'page', 'home'],
    daily: ['Lịch ôn', 'calendar', 'page', 'daily'],
    stats: ['Thống kê', 'chart', 'page', 'stats'],
    library: ['Bộ thẻ', 'layers'],
    study: ['Học ngay', 'bolt', 'edge_study_now'],
    notebook: ['Sổ tay', 'file', 'custom_notebook'],
    appearance: ['Giao diện', 'moon'],
    preferences: ['Cài đặt', 'settings'],
    launcher: ['Chức năng', 'grid'],
    add_cards: ['Thêm thẻ', 'plus'],
    browse: ['Duyệt thẻ', 'search'],
    sync: ['Đồng bộ', 'sync'],
    import: ['Nhập thẻ', 'download'],
    export: ['Xuất thẻ', 'upload'],
    studio: ['Thư viện ảnh', 'folder'],
    commands: ['Lệnh nhanh', 'bolt', 'custom_commands'],
    fullscreen: ['Toàn màn hình', 'fullscreen'],
    guide: ['Hướng dẫn', 'info'],
    changelog: ['Nhật ký cập nhật', 'spark'],
    pomodoro: ['Đồng hồ Pomodoro', 'clock'],
    profile: ['Hồ sơ', 'file'],
    layout: ['Bố cục', 'grid', 'layout_menu'],
    addons: ['Tiện ích', 'puzzle'],
    shared: ['Bộ thẻ chia sẻ', 'external'],
    about: ['Giới thiệu', 'spark'],
    designer: ['Thiết kế giao diện', 'grid', 'open_custom_ui'],
  };
  const TOP_ITEMS = {
    wordmark: ['Tên và khẩu hiệu', 'spark'], update: ['Thông báo cập nhật', 'info'],
    status: ['Trạng thái kết nối', 'sync'], pomodoro: TOOLS.pomodoro, guide: TOOLS.guide,
    layout: TOOLS.layout, fullscreen: TOOLS.fullscreen, profile: TOOLS.profile,
  };
  const ICONS = {
    star: 'Ngôi sao', bolt: 'Tia chớp', clock: 'Đồng hồ', calendar: 'Lịch', layers: 'Bộ thẻ',
    file: 'Tài liệu', grid: 'Lưới', chart: 'Thống kê', target: 'Mục tiêu',
  };
  const DEFAULT_TOOLS = ['add_cards', 'browse', 'daily', 'stats', 'notebook', 'sync'];
  const TOOLBOX_STYLES = {dock: 'Thanh ngang', rail: 'Thanh dọc', grid: 'Lưới', pill: 'Viên thuốc'};
  const SURFACES = {'': 'Theo bố cục', glass: 'Kính', solid: 'Nền đặc', clear: 'Trong suốt'};
  const HOVERS = {
    '': 'Theo bố cục', none: 'Tắt', lift: 'Nâng nhẹ', glow: 'Viền sáng', scale: 'Phóng nhẹ',
    float: 'Nổi và đổ bóng', tilt: 'Nghiêng nhẹ', press: 'Nhấn nhẹ', tint: 'Nền nhấn',
  };
  const ENTRANCES = {
    '': 'Không chuyển cảnh', fade: 'Tan dần', rise: 'Trượt lên', slide: 'Trượt ngang', zoom: 'Phóng nhẹ', spring: 'Nảy nhẹ',
    drop: 'Trượt xuống', turn: 'Xoay nhẹ', focus: 'Từ mờ đến nét', stretch: 'Mở rộng theo chiều ngang',
  };
  // Individual transform properties preserve the position of a dock or floating bar.
  const ENTRANCE_FRAMES = {
    fade: [{opacity: 0}, {opacity: 1}],
    rise: [{opacity: 0, translate: '0 14px'}, {opacity: 1, translate: '0 0'}],
    slide: [{opacity: 0, translate: '18px 0'}, {opacity: 1, translate: '0 0'}],
    zoom: [{opacity: 0, scale: '.96'}, {opacity: 1, scale: '1'}],
    spring: [
      {opacity: 0, translate: '0 12px', scale: '.98'},
      {opacity: 1, translate: '0 -3px', scale: '1.01', offset: .72},
      {opacity: 1, translate: '0 0', scale: '1'},
    ],
    drop: [{opacity: 0, translate: '0 -16px'}, {opacity: 1, translate: '0 0'}],
    turn: [{opacity: 0, rotate: 'y -26deg', scale: '.97'}, {opacity: 1, rotate: 'y 0deg', scale: '1'}],
    focus: [{opacity: 0, filter: 'blur(5px)'}, {opacity: 1, filter: 'blur(0)'}],
    stretch: [{opacity: 0, scale: '.86 1'}, {opacity: 1, scale: '1 1'}],
  };
  const EASINGS = {soft: 'Êm dần', even: 'Đều', spring: 'Nảy nhẹ'};
  const COLOR_FIELDS = {
    surface: ['Nền thành phần', '--surface'],
    text: ['Chữ và biểu tượng', '--text'],
    accent: ['Màu nhấn', '--accent'],
  };
  const LOCAL_COLOR_TOKENS = [
    '--surface', '--text', '--muted', '--faint', '--edge', '--inner', '--hover', '--glass',
    '--accent', '--accent-soft', '--blue', '--primary', '--on-primary', '--mint', '--success', '--warning', '--danger', '--focus',
    '--on-blue', '--on-success', '--on-warning', '--on-danger',
  ];
  const designerReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const ZONES = {home: 'Trang chủ', topbar: 'Thanh trên', nav: 'Điều hướng'};
  const GEOMETRY = {
    x: ['Vị trí ngang (px)', 0, 2400], y: ['Vị trí dọc (px)', 0, 2400],
    w: ['Chiều rộng (px)', 140, 1600], h: ['Chiều cao (px)', 56, 1200], z: ['Lớp hiển thị', 1, 50],
  };
  const baseChoices = Object.fromEntries(window.NOSLayout.LAYOUTS.map(({id, name}) => [id, name]));
  const owns = (values, key) => Object.hasOwn(values, key);
  const clone = value => structuredClone(value);
  const tr = value => window.NOSI18n.t(value);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = name => `<svg class="icon small" aria-hidden="true"><use href="#i-${esc(name)}"/></svg>`;
  const uid = () => `cui_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  const bounded = (value, min, max) => Math.max(min, Math.min(max, Math.round(value)));

  let settings = {};
  let snapshot;
  let drafts = [];
  let draft;
  let zone = 'home';
  let selected = '';
  let starting = false;
  let returnFocus;
  let previousPreset = '';
  let lastSwitchers = '';
  let clockTimer = 0;
  let listDrag = '';
  let pointer;
  let hoverPreview;
  let editorDrag;
  let editorPosition;
  const widgetContent = new WeakMap();
  const entryAnimations = new Map();

  function defaultRect(type, index = 0) {
    const rect = {
      greeting: [0, 0, 624, 120, 2], goal: [648, 12, 288, 96, 3],
      activity: [0, 144, 648, 336, 2], launchpad: [672, 144, 348, 336, 2],
      toolbox: [0, 0, 468, 120, 3], quick_stats: [0, 0, 648, 156, 2], button: [0, 0, 180, 56, 2],
    }[type];
    const [x, y, w, h, z] = rect || [(index % 2) * 384, 504 + Math.floor(index / 2) * 168, 360, 156, 2];
    return {x, y, w, h, z};
  }

  function defaultNav(blank) {
    const order = Object.keys(navNodes);
    return {placement: blank ? 'hidden' : 'default', orientation: 'auto', x: 20, y: 90,
      order, hidden: blank ? [...order] : [], show_brand: !blank, buttons: []};
  }

  function makePreset(blank) {
    return {
      id: uid(), name: tr(blank ? 'Trang trống' : 'Bố cục của tôi'), base: window.NOSLayout.normalize(settings.layout),
      mode: 'grid', snap: true, columns: 'auto', gap: 18, radius: 22, width: 'normal',
      home_composed: blank, show_topbar: !blank, greeting_align: 'default',
      nav: defaultNav(blank),
      ...(blank ? {topbar: {align: 'start', items: []}, background_fx: 'quiet'} : {}),
      blocks: blank ? [] : Object.keys(coreNodes).map(type => ({
        ...defaultRect(type), id: type, type, span: type === 'greeting' ? 'full' : 'auto', hidden: false,
      })),
    };
  }

  function normalize(preset) {
    const normalized = clone(preset);
    normalized.nav = {...defaultNav(false), ...normalized.nav};
    normalized.blocks ||= [];
    if (!normalized.home_composed) {
      const bases = [
        ['greeting', normalized.show_greeting === false], ['goal', normalized.show_goal === false],
        ['activity', false], ['launchpad', false],
      ];
      for (const [type, hidden] of bases) {
        if (!normalized.blocks.some(block => block.type === type)) {
          const block = {id: type, type, hidden, span: 'auto'};
          if (type === 'greeting' || type === 'goal') normalized.blocks.splice(type === 'greeting' ? 0 : 1, 0, block);
          else normalized.blocks.push(block);
        }
      }
      for (const block of normalized.blocks) {
        if ((block.type === 'greeting' && normalized.show_greeting === false) ||
            (block.type === 'goal' && normalized.show_goal === false)) block.hidden = true;
      }
    }
    normalized.blocks = normalized.blocks.map((block, index) => ({
      ...defaultRect(block.type, index), span: 'auto',
      ...(block.type === 'toolbox' ? {style: 'dock', tools: [...DEFAULT_TOOLS]} : {}),
      ...block,
    }));
    return normalized;
  }

  const savedPresets = () => settings.custom_ui_presets || [];
  function activePreset() {
    const preset = savedPresets().find(item => item.id === settings.custom_ui_active);
    return preset ? normalize(preset) : null;
  }

  function updateClocks() {
    const clocks = grid.querySelectorAll('[data-cui-clock]');
    if (!clocks.length) {
      clearInterval(clockTimer);
      clockTimer = 0;
      return;
    }
    const time = window.NOSI18n.dateFormat({hour: '2-digit', minute: '2-digit'}).format(new Date());
    clocks.forEach(clock => { clock.textContent = time; });
    if (!clockTimer) clockTimer = setInterval(updateClocks, 15_000);
  }

  function buttonMarkup(item, area) {
    const [name, glyph, action = item.tool, value] = TOOLS[item.tool] || TOOLS.library;
    const label = item.title || tr(name);
    const active = action === 'page' && value === (app.dataset.page || 'home');
    const css = area === 'nav' ? 'rail-button cui-command' : 'nos-cui-tool-btn cui-command';
    return `<button type="button" class="${css}${active ? ' active' : ''}" data-cui-button data-action="${action}"
      ${value ? `data-value="${value}"${active ? ' aria-current="page"' : ''}` : ''}
      title="${esc(label)}" aria-label="${esc(label)}"${item.title ? ' data-i18n-skip' : ''}>
      ${icon(item.icon || glyph)}<span>${esc(label)}</span></button>`;
  }

  function renderWidget(block) {
    const label = esc(block.title || tr(BLOCKS[block.type]?.[0] || ''));
    const heading = `<h3${block.title ? ' data-i18n-skip' : ''}>${label}</h3>`;
    if (block.type === 'button') return buttonMarkup(block, 'home');
    if (block.type === 'toolbox' || block.type === 'shortcuts') {
      const buttons = (block.tools || DEFAULT_TOOLS).map(tool => buttonMarkup({tool}, 'home')).join('');
      return `${block.type === 'shortcuts' || block.title ? heading : ''}<div class="nos-cui-toolbox-items">${buttons}</div>`;
    }
    if (block.type === 'clock') {
      return `${heading}<div class="nos-cui-clock-time" data-cui-clock data-i18n-skip></div>
        ${block.body ? `<p data-i18n-skip>${esc(block.body)}</p>` : ''}`;
    }
    if (block.type === 'memo') {
      return `${heading}${block.body ? `<p class="nos-cui-memo-body" data-i18n-skip>${esc(block.body)}</p>` : ''}`;
    }
    const stats = snapshot?.partial ? {} : snapshot?.stats || {};
    const num = window.NOSI18n.numberFormat();
    const format = (value, suffix = '') => value == null ? '—' : `${num.format(value)}${tr(suffix)}`;
    const metrics = [
      ['Ghi nhớ', format(stats.retention, '%')], ['Đã ôn', format(stats.reviews)],
      ['Chuỗi ngày', format(stats.streak)], ['Thời gian', stats.milliseconds == null ? '—' : `${num.format(Math.round(stats.milliseconds / 60000))} ${tr('phút')}`],
    ];
    return `${heading}<dl class="nos-cui-kpis">${metrics.map(([key, value]) => `<div><dt>${esc(tr(key))}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  }

  function colorTokens(colors = {}) {
    const {surface, text, accent} = colors;
    return window.NOSTheme.resolve({
      ...settings,
      theme_overrides: {
        ...settings.theme_overrides,
        ...(surface && {surface}),
        ...(accent && {primary: accent}),
      },
      ...(text && {text_color: 'custom', custom_text_color: text}),
      ...(accent && {accent: 'custom', custom_accent: accent}),
    }).tokens;
  }

  function applyColorTokens(node, tokens) {
    for (const key of LOCAL_COLOR_TOKENS) {
      if (tokens) node.style.setProperty(key, tokens[key]);
      else node.style.removeProperty(key);
    }
  }

  function applyEffects(node, effects, parentColors, inheritsParent = true) {
    for (const key of ['surface', 'hover']) {
      const attr = `data-cui-${key}`;
      if (effects?.[key]) node.setAttribute(attr, effects[key]);
      else node.removeAttribute(attr);
    }
    if (effects?.duration) node.style.setProperty('--cui-motion-time', `${effects.duration}ms`);
    else node.style.removeProperty('--cui-motion-time');
    const ownColors = effects?.colors;
    const hasColors = Object.keys(ownColors || {}).length > 0 ||
      (!inheritsParent && Object.keys(parentColors || {}).length > 0);
    if (hasColors) applyColorTokens(node, colorTokens({...parentColors, ...ownColors}));
    else if (node.hasAttribute('data-cui-colors')) applyColorTokens(node, null);
    node.toggleAttribute('data-cui-colors', hasColors);
    node.toggleAttribute('data-cui-color-surface', Boolean(ownColors?.surface || (!inheritsParent && parentColors?.surface)));
  }

  function decorate(node, item, area, visible = true, parentColors) {
    if (item) {
      node.dataset.cuiItem = item.id;
      node.dataset.cuiArea = area;
    } else {
      delete node.dataset.cuiItem;
      delete node.dataset.cuiArea;
    }
    node.toggleAttribute('data-cui-hidden', !visible);
    applyEffects(node, item?.effects, parentColors, area !== 'nav' || rail.contains(node));
  }

  function syncSelection() {
    const selectedMarker = app.querySelector('[data-cui-chosen]');
    selectedMarker?.removeAttribute('data-cui-chosen');
    const marker = selected && app.querySelector(`[data-cui-area="${zone}"][data-cui-item="${CSS.escape(selected)}"]`);
    if (marker && editor.open) marker.setAttribute('data-cui-chosen', '');
    const grip = stage.querySelector('.cui-grip');
    const size = stage.querySelector('.cui-size-grip');
    if (marker && zone === 'home' && draft?.mode === 'freeform' && app.dataset.cuiCanvas === 'roomy') {
      const knobs = [['cui-grip', grip], ['cui-size-grip', size]];
      for (const [css, existing] of knobs) {
        const node = existing || document.createElement('span');
        node.className = css;
        node.setAttribute('aria-hidden', 'true');
        if (node.parentElement !== marker) marker.append(node);
      }
    } else {
      grip?.remove();
      size?.remove();
    }
  }

  function placeBlock(node, block) {
    for (const [key, value] of Object.entries(GEOMETRY)) {
      const n = block?.[key];
      if (n == null) node.style.removeProperty(`--cui-${key}`);
      else node.style.setProperty(`--cui-${key}`, key === 'z' ? n : n === 0 && value[1] > 0 ? 'auto' : `${n}px`);
    }
  }

  function updateCanvas(preset) {
    const roomy = desktop.matches && workspace.clientWidth >= 860;
    app.dataset.cuiCanvas = roomy ? 'roomy' : 'compact';
    if (preset.mode !== 'freeform' || !roomy) {
      stage.style.removeProperty('--cui-stage-h');
      return;
    }
    let bottom = 0;
    for (const node of grid.querySelectorAll('[data-cui-block]:not([data-cui-hidden])')) {
      bottom = Math.max(bottom, node.offsetTop + node.offsetHeight);
    }
    for (const node of [coreNodes.greeting, coreNodes.goal]) {
      if (node.parentElement === greeting && !node.hasAttribute('data-cui-hidden')) {
        bottom = Math.max(bottom, node.offsetTop + node.offsetHeight);
      }
    }
    stage.style.setProperty('--cui-stage-h', `${Math.max(410, bottom + preset.gap)}px`);
  }

  function mountHome(preset) {
    const composed = !!preset?.home_composed;
    if (composed && coreNodes.greeting.parentElement !== grid) grid.prepend(coreNodes.greeting, coreNodes.goal);
    if (!composed && coreNodes.greeting.parentElement !== greeting) greeting.append(coreNodes.greeting, coreNodes.goal);
    greeting.hidden = composed || !!preset && ['greeting', 'goal'].every(type => !preset.blocks.some(block => block.type === type && !block.hidden));
    const widgets = new Map(Array.from(grid.querySelectorAll(':scope > [data-cui-widget]'), node => [node.dataset.cuiBlock, node]));
    const blocks = new Map((preset?.blocks || []).map(block => [block.type, block]));
    for (const [type, node] of Object.entries(coreNodes)) {
      const block = blocks.get(type);
      decorate(node, block, 'home', !preset || !!block && !block.hidden);
      if (!block) {
        delete node.dataset.cuiBlock;
        delete node.dataset.cuiSpan;
        node.style.removeProperty('order');
        placeBlock(node);
      }
    }
    preset?.blocks.forEach((block, index) => {
      let node = coreNodes[block.type];
      if (!node) {
        node = widgets.get(block.id) || document.createElement('section');
        widgets.delete(block.id);
        node.dataset.cuiWidget = '';
        node.className = block.type === 'toolbox' ? 'nos-cui-toolbox glass panel' :
          block.type === 'button' ? 'cui-button-block' : 'nos-cui-widget glass panel';
        if (block.type === 'toolbox') node.dataset.toolboxStyle = block.style || 'dock';
        const relevantStats = block.type === 'quick_stats' ? [snapshot?.partial, snapshot?.stats] : null;
        const signature = JSON.stringify([block.type, block.title, block.body, block.tools, block.tool, block.icon, window.NOSI18n.language(), relevantStats]);
        if (widgetContent.get(node) !== signature) {
          node.innerHTML = renderWidget(block);
          widgetContent.set(node, signature);
        }
        if (!node.isConnected) grid.append(node);
      }
      decorate(node, block, 'home', !block.hidden);
      node.dataset.cuiBlock = block.id;
      node.dataset.cuiSpan = block.span;
      node.style.order = index;
      placeBlock(node, preset.mode === 'freeform' ? block : null);
    });
    widgets.forEach(node => node.remove());
    if (preset) updateCanvas(preset);
    else {
      delete app.dataset.cuiCanvas;
      stage.style.removeProperty('--cui-stage-h');
    }
    const empty = !preset?.blocks.some(block => !block.hidden);
    $('cui-empty-stage').hidden = !editor.open || !preset || !empty;
    updateClocks();
  }

  function mountButtons(parent, items, area) {
    const previous = new Map(Array.from(parent.querySelectorAll(':scope > [data-cui-button]'), node => [node.dataset.cuiItem, node]));
    const nodes = new Map();
    for (const item of items.filter(item => item.type === 'button')) {
      let node = previous.get(item.id);
      previous.delete(item.id);
      const signature = JSON.stringify([item.tool, item.title, item.icon, window.NOSI18n.language()]);
      if (widgetContent.get(node) !== signature) {
        const fragment = document.createElement('template');
        fragment.innerHTML = buttonMarkup(item, area);
        const replacement = fragment.content.firstElementChild;
        if (node) node.replaceWith(replacement);
        else parent.append(replacement);
        node = replacement;
        widgetContent.set(node, signature);
      }
      nodes.set(item.id, node);
    }
    previous.forEach(node => node.remove());
    return nodes;
  }

  function mountTopbar(preset) {
    const custom = preset?.topbar;
    const positions = new Map(custom?.items.map((item, index) => [item.id, {item, index}]));
    const nodes = {...topNodes, ...Object.fromEntries(mountButtons(topActions, custom?.items || [], 'topbar'))};
    for (const [key, node] of Object.entries(nodes)) {
      const position = positions.get(key);
      const item = position?.item || (preset && !custom && preset.show_topbar !== false ? {id: key} : null);
      decorate(node, item, 'topbar', !custom || !!position, custom?.effects?.colors);
      if (position) node.style.order = position.index;
      else node.style.removeProperty('order');
    }
    const title = positions.get('wordmark')?.item.title;
    if (title) {
      wordmarkText.textContent = title;
      if (wordmarkText.parentElement !== wordmark) wordmark.replaceChildren(wordmarkText);
    } else if (wordmarkText.parentElement === wordmark) {
      wordmark.replaceChildren(...wordmarkParts);
    }
    applyEffects(topbar, custom?.effects);
  }

  function mountNav(preset) {
    const nav = preset?.nav;
    const buttons = nav?.buttons || [];
    const nodes = {...navNodes, ...Object.fromEntries(mountButtons(railMain, buttons, 'nav'))};
    const order = nav?.order || navKeys;
    const custom = !!nav && (nav.placement !== 'default' || nav.orientation !== 'auto' || nav.show_brand === false ||
      nav.hidden.length > 0 || order.some((key, index) => key !== navKeys[index]));
    const hidden = new Set(nav?.hidden);
    const actions = new Map(buttons.map(item => [item.id, item]));
    app.toggleAttribute('data-cui-nav-custom', custom);
    app.toggleAttribute('data-cui-nav-no-brand', nav?.show_brand === false);
    if (nav?.orientation && nav.orientation !== 'auto') app.dataset.cuiNavOrient = nav.orientation;
    else delete app.dataset.cuiNavOrient;
    if (nav?.placement === 'floating') {
      app.style.setProperty('--cui-nav-x', `${nav.x}px`);
      app.style.setProperty('--cui-nav-y', `${nav.y}px`);
    }
    for (const [key, node] of Object.entries(nodes)) {
      const item = preset ? actions.get(key) || {id: key, effects: nav.item_effects?.[key]} : null;
      decorate(node, item, 'nav', !hidden.has(key), nav?.effects?.colors);
      if (custom) node.style.order = order.indexOf(key) + 1;
      else node.style.removeProperty('order');
    }
    applyEffects(rail, nav?.effects);
  }

  function applyPreset(preset) {
    const layout = preset?.base || window.NOSLayout.normalize(settings.layout);
    const placement = preset?.nav.placement === 'default' ? '' : preset?.nav.placement || '';
    const hideTopbar = preset?.show_topbar === false || preset?.topbar?.items.length === 0;
    const topbarState = hideTopbar ? 'hidden' : preset?.topbar?.align || '';
    const structural = layout !== app.dataset.layout || placement !== (app.dataset.cuiNavPlacement || '') ||
      topbarState !== (app.dataset.cuiTopbar || '');
    app.dataset.layout = layout;
    if (placement) app.dataset.cuiNavPlacement = placement;
    else delete app.dataset.cuiNavPlacement;
    if (topbarState) app.dataset.cuiTopbar = topbarState;
    else delete app.dataset.cuiTopbar;
    app.toggleAttribute('data-custom-ui', !!preset);
    app.toggleAttribute('data-cui-composed', !!preset?.home_composed);
    if (preset) {
      app.dataset.cuiMode = preset.mode;
      app.dataset.cuiCols = preset.columns;
      app.dataset.cuiWidth = preset.width;
      app.dataset.cuiGreetingAlign = preset.greeting_align;
      app.dataset.cuiScene = preset.background_fx || 'layout';
      app.style.setProperty('--cui-gap', `${preset.gap}px`);
      app.style.setProperty('--cui-radius', `${preset.radius}px`);
    } else {
      for (const key of ['cuiMode', 'cuiCols', 'cuiWidth', 'cuiGreetingAlign', 'cuiScene']) delete app.dataset[key];
      app.style.removeProperty('--cui-gap');
      app.style.removeProperty('--cui-radius');
    }
    if (structural) window.NOSLayout.changed();
    mountTopbar(preset);
    mountNav(preset);
    mountHome(preset);
    const nav = preset?.nav;
    $('cui-recovery').hidden = !preset || (nav.placement !== 'hidden' && !nav.hidden.includes('home') && !topbarState);
    syncSelection();
    syncPageButtons();
    window.NOSLayout.updateDockItems();
  }

  function syncPageButtons() {
    for (const button of app.querySelectorAll('[data-cui-button][data-action="page"]')) {
      const active = button.dataset.value === (app.dataset.page || 'home');
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
  }

  function playEntry(node, effects) {
    if (!node || !owns(ENTRANCE_FRAMES, effects?.enter) || !node.getClientRects().length) return;
    entryAnimations.get(node)?.cancel();
    const animation = window.AnkiNOS.playMotion(node, ENTRANCE_FRAMES[effects.enter], effects.duration || 460, effects.easing);
    if (!animation) return;
    entryAnimations.set(node, animation);
    const cleanup = () => {
      if (entryAnimations.get(node) === animation) entryAnimations.delete(node);
    };
    animation.finished.then(cleanup, cleanup);
  }

  function designerMotionOff() {
    return designerReducedMotion.matches || window.NOSLayout.motionOff();
  }

  function clearHoverPreview() {
    if (!hoverPreview) return;
    clearTimeout(hoverPreview.timer);
    hoverPreview.node.removeAttribute('data-cui-hover-preview');
    hoverPreview = undefined;
  }

  function playPreset(preset) {
    if (!preset) return;
    for (const [area, items] of [
      ['home', preset.blocks], ['topbar', preset.topbar?.items || []],
      ['nav', [...preset.nav.buttons, ...Object.entries(preset.nav.item_effects || {}).map(([id, effects]) => ({id, effects}))]],
    ]) {
      for (const item of items) {
        if (!item.effects?.enter) continue;
        const node = app.querySelector(`[data-cui-area="${area}"][data-cui-item="${CSS.escape(item.id)}"]`);
        playEntry(node, item.effects);
      }
    }
    playEntry(topbar, preset.topbar?.effects);
    playEntry(rail, preset.nav.effects);
  }

  function syncSwitchers() {
    const presets = savedPresets();
    const active = settings.custom_ui_active;
    const signature = JSON.stringify([active, window.NOSI18n.language(), presets.map(preset => [preset.id, preset.name, preset.base])]);
    if (lastSwitchers === signature) return;
    lastSwitchers = signature;
    const chips = $('cui-appearance-presets');
    chips.hidden = !presets.length;
    chips.innerHTML = presets.map(preset => `<button type="button" class="cui-preset-chip" data-cui-activate="${esc(preset.id)}"
      aria-pressed="${preset.id === active}"><span data-i18n-skip>${esc(preset.name)}</span></button>`).join('');
    const menu = $('layout-menu');
    let section = menu.querySelector('.nos-layout-custom-section');
    if (!section) {
      section = document.createElement('div');
      section.className = 'nos-layout-custom-section';
      menu.append(section);
    }
    section.innerHTML = `<button type="button" class="subtle-button" data-action="open_custom_ui">${icon('grid')}${esc(tr('Thiết kế giao diện'))}</button>
      ${presets.map(preset => `<button type="button" class="nos-layout-option" role="menuitemradio" aria-checked="${preset.id === active}"
        data-cui-activate="${esc(preset.id)}"><strong data-i18n-skip>${esc(preset.name)}</strong>
        <span class="nos-layout-check" aria-hidden="true"></span></button>`).join('')}`;
  }

  function topItems(preset) {
    return preset.topbar?.items || (preset.show_topbar === false ? [] : Object.keys(TOP_ITEMS).map(id => ({id})));
  }

  function editTopbar() {
    draft.topbar ||= {align: 'spread', items: topItems(draft)};
    return draft.topbar;
  }

  function getItems() {
    if (zone === 'home') return draft.blocks.filter(item => !item.hidden);
    if (zone === 'topbar') return topItems(draft);
    const {buttons, order, hidden, item_effects} = draft.nav;
    const custom = new Map(buttons.map(item => [item.id, item]));
    return order.filter(id => !hidden.includes(id)).map(id => custom.get(id) || {id, effects: item_effects?.[id]});
  }

  function itemMeta(item) {
    if (item.type === 'button') return TOOLS[item.tool] || TOOLS.library;
    if (zone === 'home') return BLOCKS[item.type];
    return zone === 'topbar' ? TOP_ITEMS[item.id] : TOOLS[item.id];
  }

  function itemLabel(item) {
    return item.title || tr(itemMeta(item)[0]);
  }

  function editSelected() {
    if (zone === 'topbar') return editTopbar().items.find(item => item.id === selected);
    if (zone === 'home') return draft.blocks.find(item => item.id === selected);
    return draft.nav.buttons.find(item => item.id === selected);
  }

  function option(key, label, selectedKey, userText = false) {
    return `<option value="${esc(key)}"${selectedKey === key ? ' selected' : ''}${userText ? ' data-i18n-skip' : ''}>${esc(userText ? label : tr(label))}</option>`;
  }

  function options(choices, value) {
    return Object.entries(choices).map(([key, label]) => option(key, label, String(value ?? ''))).join('');
  }

  function field(label, content, wide = false) {
    return `<label class="cui-field${wide ? ' cui-wide' : ''}"><span>${esc(tr(label))}</span>${content}</label>`;
  }

  function selectField(kind, key, label, choices, value) {
    return field(label, `<select class="nos-select" data-cui-field="${kind}.${key}">${options(choices, value)}</select>`);
  }

  function textField(kind, key, label, value, length) {
    return field(label, `<input class="nos-text-input" data-cui-field="${kind}.${key}" type="text" maxlength="${length}" value="${esc(value)}">`, true);
  }

  function numberField(kind, key, label, min, max, value, step = 1, optional = false) {
    return field(label, `<input class="nos-text-input" data-cui-field="${kind}.${key}" type="number"
      min="${min}" max="${max}" step="${step}" value="${esc(value)}"
      ${optional ? `placeholder="${esc(tr('Tự động'))}"` : ''}>`);
  }

  function checkField(kind, key, label, checked) {
    return `<label class="cui-check"><input type="checkbox" data-cui-field="${kind}.${key}"${checked ? ' checked' : ''}>
      <span>${esc(tr(label))}</span></label>`;
  }

  function renderCatalog(items) {
    const catalog = $('cui-catalog');
    const current = catalog.value;
    const used = new Set(items.map(item => item.type === 'button' ? item.id : item.type || item.id));
    const available = zone === 'home' ? BLOCKS : zone === 'topbar' ? TOP_ITEMS :
      Object.fromEntries(Object.keys(navNodes).map(key => [key, TOOLS[key]]));
    const capacity = zone === 'home' ? draft.blocks.length : zone === 'nav' ? draft.nav.buttons.length : items.length;
    const canAdd = capacity < MAX_COMPONENTS;
    const hidden = zone === 'home' ? draft.blocks.filter(item => item.hidden) : [];
    const group = canAdd || zone === 'nav' ? Object.entries(available).filter(([key]) =>
      (!used.has(key) && !hidden.some(item => item.type === key)) || zone === 'home' && !owns(coreNodes, key)) : [];
    const entries = group.map(([key, [label]]) => option(`part:${key}`, label)).join('');
    const restored = hidden.map(item => option(`restore:${item.id}`, itemLabel(item), null, !!item.title)).join('');
    const actions = canAdd ? Object.entries(TOOLS).map(([key, [label]]) => option(`button:${key}`, label)).join('') : '';
    const choices = (label, html) => html ? `<optgroup label="${esc(tr(label))}">${html}</optgroup>` : '';
    catalog.innerHTML = option('', 'Chọn thành phần') + choices('Thành phần có sẵn', entries) +
      choices('Khôi phục phần tử đã tắt', restored) + choices('Nút chức năng', actions);
    if (Array.from(catalog.options).some(opt => opt.value === current)) catalog.value = current;
    catalog.disabled = catalog.options.length < 2;
    $('cui-add').disabled = !catalog.value;
  }

  function renderList(items) {
    $('cui-components').innerHTML = items.map(item => {
      const [, glyph] = itemMeta(item);
      return `<li draggable="true" data-cui-row="${esc(item.id)}"><button type="button" data-cui-select="${esc(item.id)}"
        aria-pressed="${item.id === selected}">${icon(item.icon || glyph)}<span${item.title ? ' data-i18n-skip' : ''}>${esc(itemLabel(item))}</span>
        <span class="cui-list-grip" aria-hidden="true">⠿</span></button></li>`;
    }).join('');
    $('cui-no-components').hidden = items.length > 0;
  }

  function renderEffects(kind, effects) {
    const fx = effects || {};
    const motionOff = designerMotionOff();
    return `${selectField(kind, 'surface', 'Kiểu nền', SURFACES, fx.surface)}
      ${selectField(kind, 'hover', 'Khi rê chuột', HOVERS, fx.hover)}
      ${selectField(kind, 'enter', 'Khi xuất hiện', ENTRANCES, fx.enter)}
      ${selectField(kind, 'easing', 'Nhịp chuyển động', EASINGS, fx.easing || 'soft')}
      ${numberField(kind, 'duration', 'Thời lượng hiệu ứng (ms)', 180, 1000, fx.duration || 460, 20)}
      <div class="cui-wide cui-motion-actions">
        <button type="button" class="subtle-button" data-cui-play-hover="${kind}"${fx.hover && fx.hover !== 'none' && !motionOff ? '' : ' disabled'}>${esc(tr('Thử rê chuột'))}</button>
        <button type="button" class="subtle-button" data-cui-play="${kind}"${fx.enter && !motionOff ? '' : ' disabled'}>${esc(tr('Phát thử'))}</button>
      </div>`;
  }

  function inheritedColors(kind) {
    if (kind !== 'effects') return {};
    if (zone === 'topbar') return draft.topbar?.effects?.colors || {};
    if (zone === 'nav') return draft.nav.effects?.colors || {};
    return {};
  }

  function renderColors(kind, effects) {
    const colors = effects?.colors || {};
    const tokens = colorTokens({...inheritedColors(kind), ...colors});
    const fields = Object.entries(COLOR_FIELDS).map(([key, [label, token]]) =>
      field(label, `<input type="color" data-cui-color="${key}" value="${esc(colors[key] || tokens[token])}">`)).join('');
    const vars = ['--surface', '--text', '--muted', '--edge', '--accent-soft', '--blue']
      .map(key => `${key}:${tokens[key]}`).join(';');
    return `<div class="cui-color-panel" data-cui-colors-for="${kind}">
      <div class="cui-color-sample" style="${esc(vars)}">
        <div><strong>${esc(tr('Xem trước màu'))}</strong><small>${esc(tr('Tự điều chỉnh độ tương phản cho chữ'))}</small></div>
        <span>${esc(tr('Màu nhấn'))}</span>
      </div>
      <div class="cui-color-fields">${fields}</div>
      <button type="button" class="subtle-button cui-color-reset" data-cui-reset-colors${Object.keys(colors).length ? '' : ' disabled'}>${esc(tr('Đặt lại màu'))}</button>
    </div>`;
  }

  function renderZoneFields() {
    const section = $('cui-zone-settings');
    section.hidden = zone === 'home';
    if (zone === 'home') return;
    const box = $('cui-zone-fields');
    const expanded = new Set([...box.querySelectorAll('details[open]')].map(node => node.dataset.cuiDetails));
    const options = (key, label, body) => `<details class="cui-details cui-wide" data-cui-details="${key}"${expanded.has(key) ? ' open' : ''}>
      <summary>${esc(tr(label))}</summary>${body}</details>`;
    const effects = zone === 'topbar' ? draft.topbar?.effects : draft.nav.effects;
    const styleOptions = options('region-colors', 'Bảng màu', renderColors('barEffects', effects)) +
      options('region-effects', 'Hiệu ứng', `<div class="cui-fields">${renderEffects('barEffects', effects)}</div>`);
    if (zone === 'topbar') {
      box.innerHTML = selectField('topbar', 'align', 'Căn thanh trên',
        {start: 'Căn trái', center: 'Căn giữa', end: 'Căn phải', spread: 'Dàn đều'}, draft.topbar?.align || 'spread') +
        checkField('layout', 'show_topbar', 'Hiện thanh trên cùng', draft.show_topbar !== false) +
        styleOptions;
      return;
    }
    const nav = draft.nav;
    box.innerHTML = selectField('nav', 'placement', 'Vị trí thanh điều hướng',
      {default: 'Theo bố cục', left: 'Bên trái', right: 'Bên phải', top: 'Bên trên', bottom: 'Bên dưới', floating: 'Nổi', hidden: 'Ẩn'}, nav.placement) +
      selectField('nav', 'orientation', 'Hướng sắp xếp', {auto: 'Tự động', vertical: 'Dọc', horizontal: 'Ngang'}, nav.orientation) +
      (nav.placement === 'floating' ? numberField('nav', 'x', GEOMETRY.x[0], 0, 2400, nav.x) +
        numberField('nav', 'y', GEOMETRY.y[0], 0, 1600, nav.y) : '') +
      checkField('nav', 'show_brand', 'Hiện biểu tượng AnkiNOS', nav.show_brand !== false) +
      styleOptions;
  }

  function renderLayoutFields() {
    $('cui-layout-fields').innerHTML =
      textField('layout', 'name', 'Tên bản giao diện', draft.name, 48) +
      selectField('layout', 'base', 'Bố cục nền', baseChoices, draft.base) +
      selectField('layout', 'mode', 'Cách sắp xếp', {grid: 'Lưới tự động', freeform: 'Tự do'}, draft.mode) +
      selectField('layout', 'background_fx', 'Hiệu ứng nền', {layout: 'Theo bố cục', aurora: 'Cực quang', spotlight: 'Ánh sáng theo con trỏ', quiet: 'Tĩnh'}, draft.background_fx || 'layout') +
      selectField('layout', 'width', 'Bề rộng trang', {compact: 'Gọn', normal: 'Vừa', wide: 'Rộng'}, draft.width) +
      (draft.mode === 'freeform' ? checkField('layout', 'snap', 'Hít lưới khi kéo', draft.snap !== false) :
        selectField('layout', 'columns', 'Số cột', {auto: 'Tự động', 1: 'Một cột', 2: 'Hai cột'}, draft.columns)) +
      numberField('layout', 'gap', 'Khoảng cách khối', 8, 32, draft.gap, 2) +
      numberField('layout', 'radius', 'Bo góc thẻ', 10, 30, draft.radius, 2);
    $('cui-duplicate').disabled = drafts.length >= MAX_PRESETS;
  }

  function renderInspector(items) {
    const box = $('cui-inspector');
    const index = items.findIndex(item => item.id === selected);
    box.hidden = index < 0;
    if (index < 0) return;
    const item = items[index];
    const current = zone + ':' + selected;
    const expanded = box.dataset.current === current ? [...box.querySelectorAll('details[open]')].map(el => el.dataset.cuiDetails) : [];
    box.dataset.current = current;
    const controls = [
      ['up', 'Đưa lên', 'chevron', index === 0],
      ['down', 'Đưa xuống', 'chevron', index === items.length - 1],
      ['remove', 'Gỡ thành phần', 'close', false],
    ].map(([key, label, glyph, disabled]) => `<button type="button" class="icon-button" data-cui-edit="${key}"
      title="${esc(tr(label))}" aria-label="${esc(tr(label))}"${disabled ? ' disabled' : ''}>${icon(glyph)}</button>`).join('');
    const content = (item.type === 'button' || zone === 'home' && !owns(coreNodes, item.type) || zone === 'topbar' && item.id === 'wordmark')
      ? textField('item', 'title', 'Nhãn hiển thị', item.title, 60) : '';
    const command = item.type === 'button' ?
      selectField('item', 'tool', 'Chức năng của nút', Object.fromEntries(Object.entries(TOOLS).map(([key, [label]]) => [key, label])), item.tool) +
      selectField('item', 'icon', 'Biểu tượng', {'': 'Mặc định', ...ICONS}, item.icon) : '';
    const note = ['memo', 'clock'].includes(item.type) ?
      field('Nội dung', `<textarea class="nos-text-input" rows="2" maxlength="320" data-cui-field="item.body">${esc(item.body)}</textarea>`, true) : '';
    const toolbox = item.type === 'toolbox' ? selectField('item', 'style', 'Cách xếp nút', TOOLBOX_STYLES, item.style) : '';
    const span = zone === 'home' && draft.mode !== 'freeform' ?
      selectField('item', 'span', 'Độ rộng khối', {auto: 'Tự động', half: 'Nửa dòng', full: 'Toàn dòng'}, item.span) : '';
    const greetingAlign = item.type === 'greeting' ? selectField('layout', 'greeting_align', 'Căn lời chào',
      {default: 'Theo bố cục', center: 'Căn giữa'}, draft.greeting_align) : '';
    const fields = content + command + note + toolbox + span + greetingAlign;
    const details = (key, label, body, gridClass = 'cui-fields') => `<details class="cui-details" data-cui-details="${key}"${expanded.includes(key) ? ' open' : ''}>
      <summary>${esc(tr(label))}</summary><div class="${gridClass}">${body}</div></details>`;
    const geometry = zone === 'home' && draft.mode === 'freeform' ? details('geometry', 'Vị trí và kích thước',
      Object.entries(GEOMETRY).map(([key, [label, min, max]]) =>
        numberField('item', key, label, min, max, (key === 'w' || key === 'h') && item[key] === 0 ? '' : item[key], 1, key === 'w' || key === 'h')).join('')) : '';
    const tools = item.type === 'toolbox' ? details('tools', 'Các nút trong nhóm',
      Object.entries(TOOLS).map(([key, [label]]) => checkField('tools', key, label, item.tools.includes(key))).join(''), 'cui-tool-picks') : '';
    box.innerHTML = `<div class="cui-inspector-head"><strong${item.title ? ' data-i18n-skip' : ''}>${esc(itemLabel(item))}</strong>${controls}</div>
      ${fields ? `<div class="cui-fields">${fields}</div>` : ''}
      ${tools}${geometry}
      ${details('colors', 'Bảng màu', renderColors('effects', item.effects), 'cui-color-content')}
      ${details('effects', 'Hiệu ứng', renderEffects('effects', item.effects))}`;
  }

  function renderEditor() {
    const current = draft?.id || '';
    const presetPicker = $('cui-presets');
    presetPicker.innerHTML = option('', 'Dùng bố cục mặc định', current) +
      drafts.map(preset => option(preset.id, preset.name, current, true)).join('');
    $('cui-compose').hidden = !draft;
    $('cui-starters').hidden = !starting;
    $('cui-new-preset').disabled = drafts.length >= MAX_PRESETS;
    for (const button of $('cui-starters').querySelectorAll('button')) button.disabled = drafts.length >= MAX_PRESETS;
    $('cui-save-apply').disabled = !draft && !savedPresets().length;
    if (!draft) return;
    for (const button of editor.querySelectorAll('[data-cui-zone]')) {
      button.setAttribute('aria-pressed', String(button.dataset.cuiZone === zone));
    }
    const items = getItems();
    renderCatalog(items);
    renderList(items);
    renderInspector(items);
    renderZoneFields();
    renderLayoutFields();
  }

  function refresh() {
    applyPreset(draft);
    renderEditor();
  }

  function selectZone(area, id = '') {
    if (!draft) return;
    if (zone !== area) $('cui-catalog').value = '';
    zone = area;
    selected = id;
    renderEditor();
    syncSelection();
  }

  function setDraft(value) {
    draft = value;
    starting = !value;
    zone = 'home';
    selected = '';
    $('cui-catalog').value = '';
    refresh();
  }

  function addItem() {
    const [kind, key] = $('cui-catalog').value.split(':');
    if (!draft || !key) return;
    const isButton = kind === 'button';
    let id = key;
    if (zone === 'home') {
      const block = kind === 'restore' && draft.blocks.find(item => item.id === key && item.hidden);
      if (block) {
        block.hidden = false;
        draft.home_composed = true;
      } else {
        if (draft.blocks.length >= MAX_COMPONENTS) return;
        const type = isButton ? 'button' : key;
        id = owns(coreNodes, type) ? type : uid();
        const bottom = Math.max(0, ...draft.blocks.filter(item => !item.hidden).map(item => item.y + (item.h || 150)));
        const next = {id, type, span: type === 'greeting' ? 'full' : 'auto', hidden: false,
          ...defaultRect(type), x: 0, y: bottom ? Math.min(GEOMETRY.y[2], bottom + draft.gap) : 0};
        if (type === 'toolbox') Object.assign(next, {style: 'dock', tools: [...DEFAULT_TOOLS]});
        if (isButton) next.tool = key;
        draft.blocks.push(next);
      }
    } else if (zone === 'topbar') {
      const {items} = editTopbar();
      if (items.length >= MAX_COMPONENTS) return;
      draft.show_topbar = true;
      if (isButton) {
        id = uid();
        items.push({id, type: 'button', tool: key});
      } else {
        items.push({id});
      }
    } else {
      const nav = draft.nav;
      if (isButton) {
        if (nav.buttons.length >= MAX_COMPONENTS) return;
        id = uid();
        nav.buttons.push({id, type: 'button', tool: key});
        nav.order.push(id);
      } else {
        nav.hidden = nav.hidden.filter(item => item !== id);
      }
      if (nav.placement === 'hidden') nav.placement = 'bottom';
    }
    selected = id;
    $('cui-catalog').value = '';
    refresh();
    editor.querySelector(`[data-cui-select="${CSS.escape(id)}"]`)?.focus({preventScroll: true});
  }

  function removeItem() {
    if (zone === 'home') {
      draft.home_composed = true;
      draft.blocks = draft.blocks.filter(item => item.id !== selected);
    } else if (zone === 'topbar') {
      const top = editTopbar();
      top.items = top.items.filter(item => item.id !== selected);
    } else if (owns(navNodes, selected)) {
      if (!draft.nav.hidden.includes(selected)) draft.nav.hidden.push(selected);
    } else {
      draft.nav.buttons = draft.nav.buttons.filter(item => item.id !== selected);
      draft.nav.order = draft.nav.order.filter(key => key !== selected);
      draft.nav.hidden = draft.nav.hidden.filter(key => key !== selected);
    }
    selected = '';
    refresh();
    $('cui-catalog').focus({preventScroll: true});
  }

  function moveItem(from, to) {
    if (!from || !to || from === to) return;
    let order;
    if (zone === 'nav') order = draft.nav.order;
    else if (zone === 'topbar') order = editTopbar().items;
    else {
      order = draft.blocks;
      draft.home_composed = true;
    }
    const id = item => item.id || item;
    const start = order.findIndex(item => id(item) === from);
    const finish = order.findIndex(item => id(item) === to);
    if (start < 0 || finish < 0) return;
    const [item] = order.splice(start, 1);
    order.splice(finish, 0, item);
    selected = from;
    refresh();
    editor.querySelector(`[data-cui-select="${CSS.escape(from)}"]`)?.focus({preventScroll: true});
  }

  function commit(presets, active) {
    const patch = {custom_ui_presets: clone(presets), custom_ui_active: active?.id || ''};
    if (active) patch.layout = active.base;
    window.AnkiNOS.saveUI(patch);
  }

  function setCollapsed(collapsed) {
    $('cui-editor-body').hidden = collapsed;
    $('cui-collapse').setAttribute('aria-expanded', String(!collapsed));
    editor.classList.toggle('is-collapsed', collapsed);
    const label = tr(collapsed ? 'Mở bảng thiết kế' : 'Thu gọn bảng thiết kế');
    $('cui-collapse').setAttribute('aria-label', label);
    $('cui-collapse').title = label;
  }

  function placeEditor(x, y) {
    if (!editor.open) return;
    editor.classList.add('is-floating');
    resetEditorButton.hidden = false;
    const margin = 12;
    const box = editor.getBoundingClientRect();
    x = bounded(x, margin, innerWidth - margin - box.width);
    y = bounded(y, margin, innerHeight - margin - box.height);
    const zoom = Number(app.style.zoom) || 1;
    if (editorPosition?.x === x && editorPosition?.y === y && editorPosition?.zoom === zoom) return;
    editorPosition = {x, y, zoom};
    editor.style.setProperty('--cui-editor-x', `${x / zoom}px`);
    editor.style.setProperty('--cui-editor-y', `${y / zoom}px`);
    document.dispatchEvent(new Event('nos:cui-position'));
  }

  function resetEditorPosition() {
    finishEditorDrag();
    editorPosition = null;
    editor.classList.remove('is-floating');
    editor.style.removeProperty('--cui-editor-x');
    editor.style.removeProperty('--cui-editor-y');
    resetEditorButton.hidden = true;
    editorGrip.focus({preventScroll: true});
    document.dispatchEvent(new Event('nos:cui-position'));
  }

  function finishEditorDrag(event) {
    if (!editorDrag || (event && event.pointerId !== editorDrag.id)) return;
    const {id} = editorDrag;
    editorDrag = null;
    editor.classList.remove('is-moving');
    if (editorGrip.hasPointerCapture(id)) editorGrip.releasePointerCapture(id);
  }

  editorGrip.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || editorDrag) return;
    const {left, top} = editor.getBoundingClientRect();
    editorDrag = {id: event.pointerId, x: event.clientX, y: event.clientY, left, top};
    editorGrip.setPointerCapture(event.pointerId);
  });
  editorGrip.addEventListener('pointermove', event => {
    if (editorDrag?.id !== event.pointerId) return;
    const dx = event.clientX - editorDrag.x;
    const dy = event.clientY - editorDrag.y;
    if (!editor.classList.contains('is-moving') && Math.hypot(dx, dy) < 4) return;
    editor.classList.add('is-moving');
    placeEditor(editorDrag.left + dx, editorDrag.top + dy);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    editorGrip.addEventListener(event, finishEditorDrag);
  }
  editorGrip.addEventListener('keydown', event => {
    if (event.key === 'Home') {
      event.preventDefault();
      resetEditorPosition();
      return;
    }
    const direction = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 64 : 24;
    const {left, top} = editor.getBoundingClientRect();
    placeEditor(left + direction[0] * step, top + direction[1] * step);
  });
  resetEditorButton.addEventListener('click', resetEditorPosition);
  const keepEditorVisible = () => {
    if (editorPosition) placeEditor(editorPosition.x, editorPosition.y);
  };
  addEventListener('resize', keepEditorVisible, {passive: true});
  new ResizeObserver(keepEditorVisible).observe(editor);

  function open(trigger = document.activeElement) {
    if (editor.open) {
      setCollapsed(false);
      $('cui-close').focus({preventScroll: true});
      return;
    }
    drafts = savedPresets().map(normalize);
    returnFocus = trigger;
    setCollapsed(false);
    $('cui-zone-settings').open = false;
    $('cui-layout-settings').open = false;
    editor.show();
    app.classList.add('nos-ui-editing');
    setDraft(drafts.find(preset => preset.id === settings.custom_ui_active));
    if (draft) $('cui-catalog').focus({preventScroll: true});
    else editor.querySelector('[data-cui-start="blank"]').focus({preventScroll: true});
    editor.scrollIntoView({block: 'nearest'});
    keepEditorVisible();
    window.NOSCustomUITour?.opened();
  }

  function close(save = false) {
    if (!editor.open) return;
    finishPointer();
    finishEditorDrag();
    window.NOSCustomUITour?.closed();
    editor.close();
    app.classList.remove('nos-ui-editing');
    if (save) {
      if (draft) draft.name = draft.name.trim() || tr('Bố cục tùy chỉnh');
      commit(drafts, draft);
    } else {
      applyPreset(activePreset());
    }
    draft = undefined;
    drafts = [];
    selected = '';
    const recovery = $('cui-recovery').querySelector('[data-action="open_custom_ui"]');
    [returnFocus, recovery, $('layout-toggle'), $('appearance-toggle')]
      .find(el => el?.getClientRects().length)?.focus({preventScroll: true});
  }

  function styleFor(kind, write = false) {
    if (kind === 'barEffects') {
      const bar = zone === 'topbar' ? (write ? editTopbar() : draft.topbar) : draft.nav;
      return write ? bar.effects ||= {} : bar?.effects;
    }
    if (zone === 'nav' && owns(navNodes, selected)) {
      if (!write) return draft.nav.item_effects?.[selected];
      const effects = draft.nav.item_effects ||= {};
      return effects[selected] ||= {};
    }
    const item = write ? editSelected() : getItems().find(candidate => candidate.id === selected);
    return write ? item.effects ||= {} : item?.effects;
  }

  function previewEffect(kind, hover = false) {
    const node = kind === 'barEffects' ? (zone === 'topbar' ? topbar : rail) :
      app.querySelector(`[data-cui-area="${zone}"][data-cui-item="${CSS.escape(selected)}"]`);
    const effects = styleFor(kind);
    if (!hover) return playEntry(node, effects);
    if (!node?.getClientRects().length || designerMotionOff() || !effects?.hover || effects.hover === 'none') return;
    clearHoverPreview();
    node.setAttribute('data-cui-hover-preview', '');
    hoverPreview = {node, timer: setTimeout(clearHoverPreview, 700 + (effects.duration || 360))};
  }

  function refreshColorPanels(editedInput) {
    for (const panel of editor.querySelectorAll('[data-cui-colors-for]')) {
      const kind = panel.dataset.cuiColorsFor;
      const colors = styleFor(kind)?.colors || {};
      const tokens = colorTokens({...inheritedColors(kind), ...colors});
      applyColorTokens(panel.querySelector('.cui-color-sample'), tokens);
      for (const input of panel.querySelectorAll('[data-cui-color]')) {
        if (input === editedInput) continue;
        const role = input.dataset.cuiColor;
        input.value = colors[role] || tokens[COLOR_FIELDS[role][1]];
      }
      panel.querySelector('[data-cui-reset-colors]').disabled = !Object.keys(colors).length;
    }
  }

  function setColor(input) {
    const kind = input.closest('[data-cui-colors-for]')?.dataset.cuiColorsFor;
    if (!draft || !kind || !editor.contains(input)) return;
    const role = input.dataset.cuiColor;
    const value = input.value.toLowerCase();
    if (!owns(COLOR_FIELDS, role) || !/^#[0-9a-f]{6}$/.test(value) || styleFor(kind)?.colors?.[role] === value) return;
    const effects = styleFor(kind, true);
    (effects.colors ||= {})[role] = value;
    applyPreset(draft);
    refreshColorPanels(input);
  }

  function resetColors(button) {
    const panel = button.closest('[data-cui-colors-for]');
    const effects = styleFor(panel.dataset.cuiColorsFor);
    if (!effects?.colors) return;
    delete effects.colors;
    applyPreset(draft);
    refreshColorPanels();
    panel.querySelector('[data-cui-color]').focus({preventScroll: true});
  }

  function handleField(input) {
    const [kind, key] = input.dataset.cuiField.split('.');
    const item = ['item', 'tools'].includes(kind) ? editSelected() : null;
    if (kind === 'tools') {
      if (input.checked && item.tools.length < MAX_TOOLS) item.tools.push(key);
      else if (!input.checked) item.tools = item.tools.filter(tool => tool !== key);
      input.checked = item.tools.includes(key);
      applyPreset(draft);
      return;
    }
    const owner = {
      layout: draft, nav: draft.nav, topbar: kind === 'topbar' ? editTopbar() : null, item,
      effects: kind === 'effects' ? styleFor(kind, true) : null,
      barEffects: kind === 'barEffects' ? styleFor(kind, true) : null,
    }[kind];
    let value = input.value;
    if (input.type === 'number') {
      const auto = kind === 'item' && (key === 'w' || key === 'h');
      if (value === '' || !Number.isFinite(input.valueAsNumber)) value = auto ? 0 : owner[key] ?? Number(input.defaultValue);
      else value = bounded(input.valueAsNumber, Number(input.min), Number(input.max));
      input.value = auto && value === 0 ? '' : value;
    } else if (input.type === 'checkbox') value = input.checked;
    owner[key] = value;
    applyPreset(draft);
    if (input.type === 'text' || input instanceof HTMLTextAreaElement) {
      if (key === 'name') {
        $('cui-presets').selectedOptions[0].textContent = value;
      } else if (key === 'title') {
        const label = itemLabel(item);
        const labelNodes = [$('cui-inspector').querySelector('strong'),
          editor.querySelector(`[data-cui-select="${CSS.escape(selected)}"] > span`)];
        labelNodes.forEach(node => {
          node.textContent = label;
          node.toggleAttribute('data-i18n-skip', !!value);
        });
      }
      return;
    }
    if (key === 'enter' && value) previewEffect(kind);
    if (['mode', 'placement', 'show_topbar', 'tool', 'enter', 'hover'].includes(key)) {
      renderEditor();
      editor.querySelector(`[data-cui-field="${input.dataset.cuiField}"]`)?.focus({preventScroll: true});
    }
  }

  editor.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !editor.contains(button)) return;
    const {cuiStart, cuiZone, cuiSelect, cuiEdit, cuiPlay, cuiPlayHover} = button.dataset;
    if (cuiStart) {
      if (drafts.length >= MAX_PRESETS) return;
      const preset = makePreset(cuiStart === 'blank');
      drafts.push(preset);
      setDraft(preset);
      $('cui-catalog').focus({preventScroll: true});
    } else if (cuiZone) {
      selectZone(cuiZone);
    } else if (cuiSelect) {
      selectZone(zone, selected === cuiSelect ? '' : cuiSelect);
      editor.querySelector(`[data-cui-select="${CSS.escape(cuiSelect)}"]`)?.focus({preventScroll: true});
    } else if (cuiEdit === 'remove') {
      removeItem();
    } else if (cuiEdit) {
      const items = getItems();
      const index = items.findIndex(item => item.id === selected);
      moveItem(selected, items[index + (cuiEdit === 'up' ? -1 : 1)]?.id);
    } else if (cuiPlay) {
      previewEffect(cuiPlay);
    } else if (cuiPlayHover) {
      previewEffect(cuiPlayHover, true);
    } else if (button.hasAttribute('data-cui-reset-colors')) {
      resetColors(button);
    } else if (button.id === 'cui-new-preset') {
      starting = true;
      $('cui-starters').hidden = false;
      $('cui-starters').querySelector('button').focus({preventScroll: true});
    } else if (button.id === 'cui-add') {
      addItem();
    } else if (button.id === 'cui-duplicate') {
      if (drafts.length >= MAX_PRESETS) return;
      const name = draft.name.slice(0, 44);
      const copy = {...clone(draft), id: uid(), name: `${name} (2)`};
      drafts.push(copy);
      setDraft(copy);
      $('cui-presets').focus({preventScroll: true});
    } else if (button.id === 'cui-delete') {
      if (!window.confirm(tr('Xóa bản giao diện này?'))) return;
      drafts = drafts.filter(preset => preset !== draft);
      setDraft(drafts[0]);
      $('cui-presets').focus({preventScroll: true});
    } else if (button.id === 'cui-collapse') {
      setCollapsed(!$('cui-editor-body').hidden);
    } else if (button.id === 'cui-save-apply') {
      close(true);
    } else if (button.id === 'cui-close' || button.id === 'cui-cancel') {
      close();
    }
  });

  editor.addEventListener('change', event => {
    const input = event.target;
    if (input.id === 'cui-presets') setDraft(drafts.find(preset => preset.id === input.value));
    else if (input.id === 'cui-catalog') $('cui-add').disabled = !input.value;
    else if (input.dataset.cuiColor) setColor(input);
    else if (input.dataset.cuiField && input.type !== 'text' && !(input instanceof HTMLTextAreaElement)) handleField(input);
  });
  editor.addEventListener('input', event => {
    const input = event.target;
    if (input.dataset.cuiColor) setColor(input);
    else if (input.dataset.cuiField && (input.type === 'text' || input instanceof HTMLTextAreaElement)) handleField(input);
  });

  const list = $('cui-components');
  list.addEventListener('dragstart', event => {
    listDrag = event.target.closest('[data-cui-row]')?.dataset.cuiRow || '';
    if (!listDrag || !event.dataTransfer) return;
    event.dataTransfer.setData('text/plain', listDrag);
    event.dataTransfer.effectAllowed = 'move';
  });
  list.addEventListener('dragover', event => {
    if (listDrag && event.target.closest('[data-cui-row]')) event.preventDefault();
  });
  list.addEventListener('drop', event => {
    if (!listDrag) return;
    event.preventDefault();
    moveItem(listDrag, event.target.closest('[data-cui-row]')?.dataset.cuiRow);
    listDrag = '';
  });
  list.addEventListener('dragend', () => { listDrag = ''; });

  function finishPointer() {
    if (!pointer) return;
    const {id} = pointer;
    pointer = null;
    if (app.hasPointerCapture(id)) app.releasePointerCapture(id);
    if (draft && editor.open) renderEditor();
  }

  app.addEventListener('pointerdown', event => {
    if (!editor.open || event.button !== 0 || !draft) return;
    const grip = event.target.closest('.cui-grip, .cui-size-grip');
    if (!grip) return;
    const node = grip.parentElement;
    const block = draft.blocks.find(item => item.id === node.dataset.cuiItem);
    if (!block) return;
    event.preventDefault();
    app.setPointerCapture(event.pointerId);
    pointer = {
      id: event.pointerId, node, block, startX: event.clientX, startY: event.clientY,
      x: node.offsetLeft, y: node.offsetTop, w: node.offsetWidth, h: node.offsetHeight,
      resize: grip.classList.contains('cui-size-grip'), scale: Number(app.style.zoom) || 1,
    };
  });

  app.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    const {block, node, resize, scale, x, y, w, h, startX, startY} = pointer;
    const dx = (event.clientX - startX) / scale;
    const dy = (event.clientY - startY) / scale;
    const snap = n => draft.snap ? Math.round(n / 12) * 12 : n;
    if (resize) {
      block.w = bounded(snap(w + dx), 140, Math.min(1600, stage.clientWidth - x));
      block.h = bounded(snap(h + dy), 56, 1200);
    } else {
      block.x = bounded(snap(x + dx), 0, Math.min(2400, stage.clientWidth - Math.min(w, stage.clientWidth)));
      block.y = bounded(snap(y + dy), 0, 2400);
    }
    placeBlock(node, block);
    updateCanvas(draft);
  });

  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    app.addEventListener(event, e => { if (pointer?.id === e.pointerId) finishPointer(); });
  }

  app.addEventListener('click', event => {
    if (editor.contains(event.target) || event.target.closest('#cui-tour')) return;
    const activate = event.target.closest('[data-cui-activate]');
    if (activate) {
      const preset = savedPresets().find(item => item.id === activate.dataset.cuiActivate);
      if (preset) {
        $('layout-menu').hidden = true;
        $('layout-toggle').setAttribute('aria-expanded', 'false');
        commit(savedPresets(), preset);
      }
      return;
    }
    if (!editor.open) return;
    const node = event.target.closest('[data-cui-item]');
    if (!node && !event.target.closest('button, a, input, select')) return;
    event.preventDefault();
    event.stopPropagation();
    if (draft && node) {
      setCollapsed(false);
      selectZone(node.dataset.cuiArea, node.dataset.cuiItem);
    } else if (event.target.closest('#cui-empty-stage')) {
      setCollapsed(false);
      selectZone('home');
      $('cui-catalog').focus({preventScroll: true});
    }
  }, true);

  function cancelAnimations() {
    clearHoverPreview();
    for (const animation of entryAnimations.values()) animation.cancel();
    entryAnimations.clear();
  }

  function sync(next, data) {
    settings = next;
    if (data) snapshot = data;
    syncSwitchers();
    if (settings.animations === false || settings.lite_mode) cancelAnimations();
    const preset = editor.open ? draft : activePreset();
    if (preset || app.hasAttribute('data-custom-ui') || editor.open) applyPreset(preset);
    if (!editor.open && previousPreset !== (preset?.id || '')) {
      previousPreset = preset?.id || '';
      cancelAnimations();
      playPreset(preset);
    }
  }

  new ResizeObserver(() => {
    if (app.dataset.page && app.dataset.page !== 'home') return;
    const preset = editor.open ? draft : activePreset();
    if (!preset) return;
    const compactBefore = app.dataset.cuiCanvas;
    updateCanvas(preset);
    if (app.dataset.cuiCanvas !== compactBefore) {
      finishPointer();
      syncSelection();
    }
  }).observe(workspace);

  new ResizeObserver(() => {
    if (app.dataset.cuiNavPlacement !== 'floating') return;
    app.style.setProperty('--cui-nav-w', `${rail.offsetWidth}px`);
    app.style.setProperty('--cui-nav-h', `${rail.offsetHeight}px`);
  }).observe(rail);

  designerReducedMotion.addEventListener('change', () => {
    cancelAnimations();
    if (editor.open) renderEditor();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (settings.theme !== 'system') return;
    const preset = editor.open ? draft : activePreset();
    if (preset) applyPreset(preset);
    if (draft && editor.open) refreshColorPanels();
  });
  document.addEventListener('nos:language', () => {
    sync(settings, snapshot);
    if (editor.open) {
      setCollapsed($('cui-editor-body').hidden);
      renderEditor();
    }
  });

  window.NOSCustomUI = {
    open, close, sync,
    isLiveEditing: () => editor.open,
    deactivate() {
      close();
      commit(savedPresets());
    },
    pageChanged(page) {
      syncPageButtons();
      if (page === 'home') playPreset(activePreset());
    },
  };
  sync(window.AnkiNOS.getSettings(), window.AnkiNOS.getSnapshot());
})();
