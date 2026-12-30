/**
 * GameWindow manager: one shared modal shell that renders every dedicated
 * system interface (Economy, Government, Diplomacy, Military, Crisis, ...).
 * Definition shape:
 *   {
 *     id, title, subtitle, icon, size, tabs, defaultTab,
 *     defaultState(), title(ctx, st, params), subtitle(...), icon(...),
 *     size(...), headerTags(ctx, st, params),
 *     render(ctx, st, params, tab) -> html string,
 *     footer(ctx, st, params, tab) -> html string,
 *     actions: { name(ctx, st, dataset, el, params) -> result },
 *     inputs:  { name(ctx, st, value, el, params) -> result },
 *     changes: { name(ctx, st, value, el, params) -> result }
 *   }
 */

import { icon } from './icons.js?v=35';
import { esc, countryFlag } from './format.js?v=35';

export function createWindowManager({ backdrop, windowEl, getContext, definitions, onChange, onToast, sectionTabs }) {
  const registry = new Map(definitions.map((def) => [def.id, def]));
  const states = new Map();
  const paramsByKey = new Map();
  let current = null;
  let feedback = null;

  function stateFor(key, def) {
    if (!states.has(key)) {
      const initial = typeof def.defaultState === 'function' ? def.defaultState() : (def.defaultState || {});
      states.set(key, { tab: def.defaultTab || (Array.isArray(def.tabs) ? def.tabs[0]?.id : null) || null, ...initial });
    }
    return states.get(key);
  }

  function currentParts() {
    const def = registry.get(current.defId);
    const ctx = getContext();
    const st = stateFor(current.key, def);
    const params = paramsByKey.get(current.key) || {};
    return { def, ctx, st, params };
  }

  function fullContext(ctx) {
    return {
      ...ctx,
      openWindow: open,
      closeWindow: close
    };
  }

  function open(defId, options = {}) {
    const def = registry.get(defId);
    if (!def) return;
    const key = options.key || options.stateKey || defId;
    const st = stateFor(key, def);
    if (options.tab) st.tab = options.tab;
    if (options.state) Object.assign(st, options.state);
    if (options.params) paramsByKey.set(key, { ...(options.params || {}) });
    current = { defId, key };
    feedback = null;
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    render(true);
    onChange?.();
  }

  function close() {
    if (!current) return;
    current = null;
    feedback = null;
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    windowEl.innerHTML = '';
    onChange?.();
  }

  function isOpen() {
    return Boolean(current);
  }

  function currentId() {
    return current ? current.defId : null;
  }

  function render(focusWindow = false) {
    if (!current) {
      windowEl.innerHTML = '';
      return;
    }
    const { def, ctx, st, params } = currentParts();
    const tabs = typeof def.tabs === 'function' ? def.tabs(ctx, st, params) : (def.tabs || []);
    if (tabs.length && !tabs.some((tab) => tab.id === st.tab)) st.tab = tabs[0].id;
    const tab = tabs.length ? st.tab : null;
    const size = typeof def.size === 'function' ? def.size(ctx, st, params) : def.size;
    const title = typeof def.title === 'function' ? def.title(ctx, st, params) : def.title;
    const subtitle = typeof def.subtitle === 'function' ? def.subtitle(ctx, st, params) : def.subtitle;
    const iconName = typeof def.icon === 'function' ? def.icon(ctx, st, params) : def.icon;
    const headerTags = def.headerTags ? def.headerTags(ctx, st, params) : '';
    const body = def.render(fullContext(ctx), st, params, tab);
    const footer = def.footer ? def.footer(fullContext(ctx), st, params, tab) : '';
    const prevScroll = windowEl.querySelector('.gw-body')?.scrollTop || 0;
    const country = ctx.country;
    const sections = sectionTabs?.(current.defId) || [];

    windowEl.className = `game-window ${size ? `size-${size}` : ''}`.trim();
    windowEl.innerHTML = `
      <header class="gw-header">
        <div class="gw-header-left">
          <div class="gw-icon">${icon(iconName || 'overview', 19)}</div>
          <div class="gw-title-block">
            <div class="gw-title-row">
              <h2 class="gw-title">${esc(title || '')}</h2>
              ${headerTags || ''}
            </div>
            <p class="gw-subtitle">${esc(subtitle || '')}</p>
          </div>
        </div>
        <div class="gw-header-right">
          ${country ? `<span class="gw-country-tag">${countryFlag(country)} ${esc(country.identity.name)}</span>` : ''}
          <button class="gw-close" type="button" data-close-window aria-label="Close window">${icon('close', 13)} Close</button>
        </div>
      </header>
      ${sections.length ? `<nav class="gw-sections" aria-label="Screens in this section">
        ${sections.map((item) => `<button type="button" class="gw-section ${item.active ? 'active' : ''}" data-open-section="${esc(item.id)}" title="${esc(item.title)}"${item.active ? ' aria-current="page"' : ''}>${esc(item.label)}</button>`).join('')}
      </nav>` : ''}
      ${tabs.length ? `<nav class="gw-tabs" role="tablist">
        ${tabs.map((tabDef) => `<button type="button" class="gw-tab ${tabDef.id === tab ? 'active' : ''}" role="tab" aria-selected="${tabDef.id === tab}" data-tab="${esc(tabDef.id)}">${tabDef.icon ? icon(tabDef.icon, 14) : ''}${esc(tabDef.label)}</button>`).join('')}
      </nav>` : ''}
      <div class="gw-body">
        ${feedback ? `<div class="feedback-bar ${feedback.kind === 'err' ? 'is-err' : feedback.kind === 'ok' ? 'is-ok' : ''}" style="margin-bottom:12px">${esc(feedback.message)}</div>` : ''}
        ${body}
      </div>
      ${footer ? `<footer class="gw-footer">${footer}</footer>` : ''}
    `;
    const bodyEl = windowEl.querySelector('.gw-body');
    if (bodyEl) bodyEl.scrollTop = prevScroll;
    if (focusWindow) {
      const closeBtn = windowEl.querySelector('.gw-close');
      if (closeBtn) closeBtn.focus({ preventScroll: true });
    }
  }

  function applyResult(result, def) {
    if (!result) {
      feedback = null;
      return false;
    }
    if (result.message) feedback = { message: result.message, kind: result.kind || 'ok' };
    else if (!result.keepFeedback) feedback = null;
    if (result.toast) onToast?.(result.toast, result.kind || 'ok');
    if (result.close) {
      close();
      return true;
    }
    if (result.open) {
      open(result.open, result.openOptions || {});
      return true;
    }
    return false;
  }

  function refresh() {
    if (!current) return;
    const active = document.activeElement;
    if (active && windowEl.contains(active) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return;
    render();
  }

  backdrop.addEventListener('mousedown', (event) => {
    if (event.target === backdrop) close();
  });

  windowEl.addEventListener('click', async (event) => {
    if (!current) return;
    const { def, ctx, st, params } = currentParts();

    if (event.target.closest('[data-close-window]')) {
      close();
      return;
    }

    const sectionBtn = event.target.closest('[data-open-section]');
    if (sectionBtn) {
      open(sectionBtn.dataset.openSection);
      return;
    }

    const tabBtn = event.target.closest('.gw-tab[data-tab]');
    if (tabBtn) {
      st.tab = tabBtn.dataset.tab;
      feedback = null;
      try {
        def.onTab?.(fullContext(ctx), st, params, st.tab);
      } catch (error) {
        feedback = { message: error?.message || 'Unable to open tab.', kind: 'err' };
      }
      render();
      onChange?.();
      return;
    }

    const actionBtn = event.target.closest('[data-action]');
    if (!actionBtn || actionBtn.disabled) return;
    const handler = def.actions?.[actionBtn.dataset.action];
    if (!handler) return;
    try {
      const result = await handler(fullContext(ctx), st, actionBtn.dataset, actionBtn, params);
      const handled = applyResult(result, def);
      if (handled) {
        onChange?.();
        return;
      }
    } catch (error) {
      feedback = { message: error?.message || 'Action failed.', kind: 'err' };
    }
    render();
    onChange?.();
  });

  windowEl.addEventListener('input', (event) => {
    if (!current) return;
    const el = event.target;
    if (!el.matches('input[type="range"][data-slider]')) return;
    const { def, ctx, st, params } = currentParts();
    const out = windowEl.querySelector(`[data-slider-out="${el.dataset.out || el.dataset.slider}"]`);
    if (out) out.textContent = `${el.value}${el.dataset.suffix || ''}`;
    const handler = def.inputs?.[el.dataset.slider];
    if (handler) {
      try {
        handler(fullContext(ctx), st, Number(el.value), el, params);
      } catch (error) {
        feedback = { message: error?.message || 'Update failed.', kind: 'err' };
      }
    }
    onChange?.();
  });

  windowEl.addEventListener('change', (event) => {
    if (!current) return;
    const el = event.target;
    const { def, ctx, st, params } = currentParts();
    let result = null;
    try {
      if (el.matches('input[type="range"][data-slider]')) {
        const handler = def.inputs?.[el.dataset.slider];
        if (handler) result = handler(fullContext(ctx), st, Number(el.value), el, params);
      } else if (el.dataset.change) {
        const handler = def.changes?.[el.dataset.change];
        if (handler) result = handler(fullContext(ctx), st, el.value, el, params);
      } else {
        return;
      }
    } catch (error) {
      feedback = { message: error?.message || 'Update failed.', kind: 'err' };
      render();
      return;
    }
    if (result?.message) feedback = { message: result.message, kind: result.kind || 'ok' };
    else if (result) feedback = null;
    render();
    onChange?.();
  });

  return { open, close, refresh, isOpen, currentId, definitions: registry };
}
