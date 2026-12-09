// Toasts and modal dialogs.
import { esc } from '../core/util.js';

let open = 0;
export const isModalOpen = () => open > 0;

function toastHost() {
  let h = document.getElementById('toasts');
  if (!h) {
    h = document.createElement('div');
    h.id = 'toasts';
    h.setAttribute('aria-live', 'polite');
    document.body.appendChild(h);
  }
  return h;
}

export function toast(message, kind = 'info', ms = 2800) {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = message;
  toastHost().appendChild(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => {
    t.classList.remove('in');
    setTimeout(() => t.remove(), 250);
  }, ms);
}

/**
 * openModal({ title, body (html string or Element), actions: [{label, primary, danger, keepOpen, onClick}] })
 * Returns { close, el }.
 */
export function openModal({ title = '', body = '', actions = [], onClose = null, wide = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `
    <div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      ${title ? `<h2>${esc(title)}</h2>` : ''}
      <div class="modal-body"></div>
      <div class="modal-actions"></div>
    </div>`;
  const bodyEl = wrap.querySelector('.modal-body');
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else bodyEl.appendChild(body);

  const previous = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    wrap.remove();
    open = Math.max(0, open - 1);
    if (previous && previous.focus && document.contains(previous)) previous.focus();
    if (onClose) onClose();
  };
  const bar = wrap.querySelector('.modal-actions');
  for (const a of actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn${a.primary ? ' primary' : ''}${a.danger ? ' danger' : ''}`;
    b.textContent = a.label;
    b.addEventListener('click', () => {
      const keep = a.onClick ? a.onClick({ close, el: wrap }) === false : false;
      if (!keep && !a.keepOpen) close();
    });
    bar.appendChild(b);
  }
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  document.addEventListener('keydown', onKey, true);
  wrap.addEventListener('mousedown', (e) => {
    if (e.target === wrap) close();
  });
  document.body.appendChild(wrap);
  open++;
  setTimeout(() => {
    const f = wrap.querySelector('[autofocus], input, textarea, select') || wrap.querySelector('.btn.primary') || wrap.querySelector('.btn');
    f?.focus();
    if (f && f.select && f.tagName === 'INPUT') f.select();
  }, 20);
  return { close, el: wrap };
}

export function promptNumber({ title, label, value = 0, min = 1, max = 100000, onSubmit }) {
  const body = document.createElement('div');
  body.innerHTML = `
    <label class="field">
      <span>${esc(label)}</span>
      <input type="number" inputmode="numeric" min="${min}" max="${max}" value="${value}" autofocus />
    </label>
    <p class="muted small">Between ${min} and ${max}.</p>`;
  const input = body.querySelector('input');
  const submit = ({ close }) => {
    const n = parseInt(input.value, 10);
    if (!Number.isFinite(n) || n < min || n > max) {
      input.classList.add('bad');
      input.focus();
      return false;
    }
    onSubmit(n);
    close();
    return true;
  };
  const m = openModal({
    title,
    body,
    actions: [
      { label: 'cancel' },
      { label: 'ok', primary: true, onClick: (ctx) => (submit(ctx) ? undefined : false) },
    ],
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit(m);
    }
  });
  return m;
}

export function confirmDialog({ title = 'are you sure?', message = '', confirmLabel = 'yes', danger = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    openModal({
      title,
      body: `<p>${esc(message)}</p>`,
      actions: [
        { label: 'cancel', onClick: () => { answered = true; resolve(false); } },
        { label: confirmLabel, primary: !danger, danger, onClick: () => { answered = true; resolve(true); } },
      ],
      onClose: () => { if (!answered) resolve(false); },
    });
  });
}
