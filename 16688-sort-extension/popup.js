const DEFAULTS = { enabled: true, mode: 'stock-price', dimOutOfStock: true, museOnly: false };
let settings = { ...DEFAULTS };

function render() {
  document.getElementById('enabled').checked = !!settings.enabled;
  document.getElementById('dimOutOfStock').checked = !!settings.dimOutOfStock;
  document.getElementById('museOnly').checked = !!settings.museOnly;
  document.querySelectorAll('input[name="mode"]').forEach((r) => {
    r.checked = r.value === settings.mode;
  });
}

function save() {
  chrome.storage.local.set({ s16688Settings: settings });
}

chrome.storage.local.get('s16688Settings', (res) => {
  settings = { ...DEFAULTS, ...((res && res.s16688Settings) || {}) };
  render();
});

document.getElementById('enabled').addEventListener('change', (e) => { settings.enabled = e.target.checked; save(); });
document.getElementById('dimOutOfStock').addEventListener('change', (e) => { settings.dimOutOfStock = e.target.checked; save(); });
document.getElementById('museOnly').addEventListener('change', (e) => { settings.museOnly = e.target.checked; save(); });
document.querySelectorAll('input[name="mode"]').forEach((r) => {
  r.addEventListener('change', () => { settings.mode = r.value; save(); });
});
