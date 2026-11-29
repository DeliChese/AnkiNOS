/* Walk through the real designer controls without creating or saving a layout. */
(function initDesignerTour() {
  'use strict';
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDesignerTour, {once: true});
    return;
  }

  const $ = id => document.getElementById(id);
  const app = $('nos-app');
  const tour = $('cui-tour');
  const editor = $('custom-ui-dialog');
  if (!app || !tour || !editor) return;

  const help = $('cui-tour-help');
  const card = $('cui-tour-card');
  const spotlight = $('cui-tour-spotlight');
  const picker = $('cui-presets');
  const starters = $('cui-starters');
  const body = $('cui-editor-body');
  const compose = $('cui-compose');
  const next = $('cui-tour-next');
  const back = $('cui-tour-back');
  const skip = $('cui-tour-skip');
  const jump = $('cui-tour-jump');
  const progress = $('cui-tour-progress');
  const title = $('cui-tour-title');
  const copy = $('cui-tour-copy');
  const counter = $('cui-tour-step');
  const tr = text => window.NOSI18n.t(text);
  const numbers = window.NOSI18n.numberFormat();

  const list = '#cui-components';
  const empty = '#cui-no-components';
  const selected = '#cui-inspector [data-cui-details="effects"] > summary';
  const steps = [
    {title: 'Chọn bố cục để bắt đầu', copy: 'Chọn bản đã lưu, bắt đầu trống hoặc dùng bố cục có sẵn.',
      targets: () => starters.hidden ? ['.cui-preset-picker'] : ['#cui-starters']},
    {title: 'Thêm thành phần', copy: 'Chọn Trang chủ, Thanh trên hoặc Điều hướng. Chọn một thành phần rồi nhấn Thêm.',
      targets: () => innerWidth >= 1000 ? ['.cui-zones', '.cui-add-row'] : ['.cui-add-row']},
    {title: 'Sắp xếp thành phần', copy: 'Kéo các mục để đổi thứ tự. Trong chế độ Tự do, chọn một khối rồi kéo tay nắm trên bản xem trước.',
      targets: () => [list, empty]},
    {title: 'Màu và hiệu ứng', copy: 'Chọn một thành phần, mở bảng màu hoặc hiệu ứng và xem thay đổi ngay trên bố cục.',
      targets: () => [selected, '#cui-inspector summary', list, empty]},
    {title: 'Di chuyển bảng thiết kế', copy: 'Kéo tay nắm trên đầu bảng hoặc dùng phím mũi tên khi tay nắm có tiêu điểm. Bạn có thể thu gọn bảng để ngắm bố cục.',
      targets: () => ['#cui-move', '#cui-collapse']},
    {title: 'Lưu bản thiết kế', copy: 'Nhấn Lưu & Áp dụng khi sẵn sàng. Nút hướng dẫn ở đầu bảng mở lại các bước này.',
      targets: () => ['#cui-save-apply']},
  ];
  const canContinue = () => !compose.hidden;
  const active = () => !tour.hidden;
  const shown = node => node?.getClientRects().length > 0;
  let step = 0;
  let firstOpen = true;
  let frame = 0;

  function targets() {
    if (body.hidden) return [$('cui-collapse')];
    if (!canContinue() && step !== 0) return [shown(starters) ? starters : picker];
    const nodes = steps[step].targets().map(selector => editor.querySelector(selector)).filter(shown);
    return step === 1 ? nodes : nodes.slice(0, 1);
  }

  function targetControl() {
    const nodes = targets();
    const selector = 'button:not(:disabled), select:not(:disabled), summary, [tabindex="0"]';
    for (const node of nodes) {
      if (node.matches(selector)) return node;
      const control = [...node.querySelectorAll(selector)].find(shown);
      if (control) return control;
    }
    return shown($('cui-catalog')) ? $('cui-catalog') : picker;
  }

  function viewportRect(node, zoom) {
    const {left, top, right, bottom} = node.getBoundingClientRect();
    return {left: left / zoom, top: top / zoom, right: right / zoom, bottom: bottom / zoom};
  }

  function highlightBounds(width, height, zoom) {
    const panelBody = viewportRect(body, zoom);
    const areas = targets().map(node => {
      const rect = viewportRect(node, zoom);
      const scrollClip = body.contains(node) && body.scrollHeight > body.clientHeight;
      return {
        left: Math.max(3, rect.left - 5),
        top: Math.max(3, rect.top - 5, scrollClip ? panelBody.top : 0),
        right: Math.min(width - 3, rect.right + 5),
        bottom: Math.min(height - 3, rect.bottom + 5, scrollClip ? panelBody.bottom : height),
      };
    }).filter(rect => rect.right > rect.left && rect.bottom > rect.top);
    if (!areas.length) return null;
    return {
      left: Math.min(...areas.map(rect => rect.left)),
      top: Math.min(...areas.map(rect => rect.top)),
      right: Math.max(...areas.map(rect => rect.right)),
      bottom: Math.max(...areas.map(rect => rect.bottom)),
    };
  }

  function place() {
    if (!active()) return;
    const zoom = Number(app.style.zoom) || 1;
    const width = innerWidth / zoom;
    const height = innerHeight / zoom;
    const margin = 8;
    const gap = 12;
    const {offsetWidth: cardWidth, offsetHeight: cardHeight} = card;
    const panel = viewportRect(editor, zoom);
    const anchor = highlightBounds(width, height, zoom);
    const clamp = (value, limit) => Math.max(margin, Math.min(limit - margin, value));

    let left = (width - cardWidth) / 2;
    let top = (height - cardHeight) / 2;
    spotlight.hidden = !anchor;
    if (anchor) {
      const {left: x, top: y, right, bottom} = anchor;
      for (const [key, value] of Object.entries({left: x, top: y, width: right - x, height: bottom - y})) {
        spotlight.style.setProperty(`--tour-spot-${key}`, `${value}px`);
      }

      if (panel.left >= cardWidth + gap + margin) {
        left = panel.left - cardWidth - gap;
        top = y;
      } else if (width - panel.right >= cardWidth + gap + margin) {
        left = panel.right + gap;
        top = y;
      } else {
        const below = height - bottom - gap - margin;
        const above = y - gap - margin;
        top = below >= cardHeight || below >= above ? bottom + gap : y - cardHeight - gap;
        left = (x + right - cardWidth) / 2;
      }
    }
    card.style.setProperty('--tour-card-left', `${clamp(left, width - cardWidth)}px`);
    card.style.setProperty('--tour-card-top', `${clamp(top, height - cardHeight)}px`);
  }

  function queuePlacement() {
    if (!active() || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      next.disabled = !canContinue();
      place();
    });
  }

  function paintStep({reveal = false} = {}) {
    const current = steps[step];
    counter.textContent = `${tr('Bước')} ${numbers.format(step + 1)} / ${numbers.format(steps.length)}`;
    progress.value = step + 1;
    title.textContent = tr(current.title);
    copy.textContent = tr(current.copy);
    const last = step === steps.length - 1;
    next.textContent = tr(last ? 'Hoàn tất' : 'Tiếp theo');
    next.disabled = !canContinue();
    back.disabled = step === 0;
    skip.hidden = last;
    if (reveal) targetControl().scrollIntoView({block: 'nearest', inline: 'nearest'});
    place();
  }

  const sizes = new ResizeObserver(queuePlacement);
  const changes = new MutationObserver(queuePlacement);

  function close(restoreFocus = true) {
    if (!active()) return;
    tour.hidden = true;
    help.setAttribute('aria-expanded', 'false');
    sizes.disconnect();
    changes.disconnect();
    cancelAnimationFrame(frame);
    frame = 0;
    if (restoreFocus && editor.open) help.focus({preventScroll: true});
  }

  function start() {
    if (!editor.open) return;
    if (body.hidden) $('cui-collapse').click();
    if (!window.AnkiNOS.getSettings().custom_ui_tour_seen) window.AnkiNOS.saveUI({custom_ui_tour_seen: true});
    step = 0;
    tour.hidden = false;
    help.setAttribute('aria-expanded', 'true');
    paintStep({reveal: true});
    card.focus({preventScroll: true});
    sizes.observe(editor);
    sizes.observe(card);
    changes.observe(editor, {subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'open']});
  }

  help.addEventListener('click', start);
  $('cui-tour-close').addEventListener('click', () => close());
  skip.addEventListener('click', () => close());
  jump.addEventListener('click', () => {
    const control = targetControl();
    control.scrollIntoView({block: 'nearest', inline: 'nearest'});
    control.focus({preventScroll: true});
    queuePlacement();
  });
  next.addEventListener('click', () => {
    if (!canContinue()) return;
    if (step === steps.length - 1) close();
    else {
      step++;
      paintStep({reveal: true});
    }
  });
  back.addEventListener('click', () => {
    if (step === 0) return;
    step--;
    paintStep({reveal: true});
    if (back.disabled) card.focus({preventScroll: true});
  });

  document.addEventListener('keydown', event => {
    if (!active() || event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }, true);
  document.addEventListener('scroll', queuePlacement, {capture: true, passive: true});
  document.addEventListener('nos:cui-position', queuePlacement);
  document.addEventListener('nos:language', () => { if (active()) paintStep(); });
  window.addEventListener('resize', queuePlacement, {passive: true});

  window.NOSCustomUITour = {
    opened() {
      if (!firstOpen) return;
      firstOpen = false;
      if (!window.AnkiNOS.getSettings().custom_ui_tour_seen) start();
    },
    closed() { close(false); },
  };
})();
