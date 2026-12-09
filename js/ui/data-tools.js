// Backup / restore / reset helpers used by the settings page and the command palette.
import { store } from '../core/storage.js';
import { config } from '../core/config.js';
import { records } from '../core/records.js';
import { bus } from '../core/bus.js';
import { dayKey } from '../core/util.js';
import { toast, confirmDialog } from './overlay.js';

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function exportData() {
  const blob = new Blob([JSON.stringify(store.exportAll(), null, 2)], { type: 'application/json' });
  download(blob, `wukong-typing-backup-${dayKey()}.json`);
  toast('backup downloaded', 'good');
}

export function exportCsv() {
  const head = 'date,mode,setting,language,punctuation,numbers,difficulty,wpm,raw,accuracy,consistency,seconds,correct,incorrect,extra,missed';
  const rows = records.history.map((h) =>
    [new Date(h.ts).toISOString(), h.mode, h.m2, h.lang, h.p, h.n, h.d, h.wpm, h.raw, h.acc, h.cons, h.time, ...h.ch].join(',')
  );
  download(new Blob([[head, ...rows].join('\n')], { type: 'text/csv' }), `wukong-typing-history-${dayKey()}.csv`);
  toast(`exported ${rows.length} results`, 'good');
}

export function importData() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.onchange = async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const obj = JSON.parse(await file.text());
      if (!obj || obj.app !== 'wukong-typing') throw new Error('this file is not a Wukong Typing backup');
      const ok = await confirmDialog({
        title: 'import backup',
        message: 'This replaces your current settings and history with the contents of the backup file.',
        confirmLabel: 'import',
      });
      if (!ok) return;
      store.importAll(obj);
      toast('backup imported - reloading', 'good');
      setTimeout(() => location.reload(), 700);
    } catch (e) {
      toast(e.message || 'could not read that file', 'bad');
    }
  };
  input.click();
}

export async function resetSettings() {
  const ok = await confirmDialog({ title: 'reset settings', message: 'All settings go back to their defaults. Your history and badges are kept.', confirmLabel: 'reset', danger: true });
  if (!ok) return false;
  config.reset();
  toast('settings reset', 'good');
  return true;
}

export async function deleteHistory() {
  const ok = await confirmDialog({
    title: 'delete history',
    message: 'This permanently deletes your results, personal bests, key statistics and XP. Badges are kept. Consider exporting a backup first.',
    confirmLabel: 'delete',
    danger: true,
  });
  if (!ok) return false;
  records.clearHistory();
  bus.emit('profile:changed');
  toast('history deleted', 'good');
  return true;
}
