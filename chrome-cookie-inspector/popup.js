'use strict';

// This popup never sends network requests and does not persist cookie values.
const $ = (id) => document.getElementById(id);
const ui = { read: $('read'), refresh: $('refresh'), revoke: $('revoke'), search: $('search'), list: $('list'), hostname: $('hostname'), permission: $('permission'), message: $('message'), count: $('count') };
let tab = null;
let siteUrl = null;
let originPattern = null;
let cookies = [];
let loaded = false;
let busy = false;

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}
function notify(text, error = false) {
  ui.message.textContent = text;
  ui.message.classList.toggle('error', error);
  ui.message.hidden = !text;
}
function setGranted(granted) {
  ui.permission.textContent = granted ? '已授权' : '未授权';
  ui.permission.classList.toggle('granted', granted);
  ui.read.textContent = granted ? '读取 Cookie' : '授权并读取';
  ui.read.disabled = busy || !siteUrl;
  ui.refresh.disabled = busy || !granted;
  ui.revoke.disabled = busy || !granted;
}
async function authorized() {
  return originPattern ? chrome.permissions.contains({origins: [originPattern]}) : false;
}
async function updatePermission() { setGranted(await authorized()); }
function empty(title, desc) {
  const box = node('div', 'empty');
  box.append(node('div','empty-icon','◎'), node('strong','',title),node('p','',desc));
  ui.list.replaceChildren(box);
}
function clearResults() {
  cookies = [];
  loaded = false;
  ui.search.value = '';
  ui.search.disabled = true;
  ui.count.textContent = '未读取';
  empty('尚未读取 Cookie','点击授权并读取，仅查看此网页可匹配的 Cookie。');
}
function expiration(cookie) {
  if (cookie.session || !cookie.expirationDate) return '会话 Cookie';
  const date = new Date(cookie.expirationDate * 1000);
  return Number.isFinite(date.getTime()) ? date.toLocaleString('zh-CN') : '未知';
}
function renderCookie(cookie) {
  const card = node('article','cookie');
  const head = node('div','cookie-head');
  const badges = node('div','badges');
  if (cookie.httpOnly) badges.append(node('span','badge','HttpOnly'));
  if (cookie.secure) badges.append(node('span','badge secure','Secure'));
  if (cookie.session) badges.append(node('span','badge','Session'));
  head.append(node('div','cookie-name',cookie.name || '（空名称）'),badges);
  const meta = node('div','meta',cookie.domain + ' · ' + cookie.path);
  const line = node('div','value-line');
  const value = node('div','value','••••••••••••');
  const toggle = node('button','','显示');
  const copy = node('button','','复制');
  let revealed = false;
  toggle.addEventListener('click', () => {
    revealed = !revealed;
    value.textContent = revealed ? (cookie.value || '（空值）') : '••••••••••••';
    toggle.textContent = revealed ? '隐藏' : '显示';
  });
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(cookie.value);
      copy.textContent = '已复制';
      setTimeout(() => { copy.textContent = '复制'; }, 1200);
      notify('已复制单个 Cookie 值。请勿向他人发送登录凭证。');
    } catch {
      notify('复制失败，请点击显示后手动复制。', true);
    }
  });
  line.append(value,toggle,copy);
  const detail = node('div','details','SameSite: ' + cookie.sameSite + '  ·  有效期: ' + expiration(cookie));
  card.append(head,meta,line,detail);
  return card;
}
function render() {
  if (!loaded) return;
  const query = ui.search.value.trim().toLowerCase();
  const filtered = cookies.filter(c => [c.name,c.domain,c.path].some(v => String(v).toLowerCase().includes(query)));
  ui.count.textContent = filtered.length === cookies.length ? cookies.length + ' 个 Cookie' : filtered.length + ' / ' + cookies.length + ' 个 Cookie';
  if (!filtered.length) {
    empty(cookies.length ? '没有匹配的 Cookie' : '此网页没有匹配的 Cookie',cookies.length ? '试试其他名称、域名或路径。' : '此网页可能尚未设置 Cookie，或该 Cookie 属于其他分区。');
    return;
  }
  const frag = document.createDocumentFragment();
  for (const cookie of filtered) frag.append(renderCookie(cookie));
  ui.list.replaceChildren(frag);
}
async function readCookies() {
  if (busy || !siteUrl || !originPattern) return;
  busy = true;
  setGranted(false);
  try {
    // Re-check immediately before reading; never read other tabs or domains.
    if (!await authorized()) {
      notify('需要先授权此网站。',true);
      clearResults();
      return;
    }
    const current = await chrome.tabs.get(tab.id);
    if (current.url !== tab.url) {
      clearResults();
      notify('当前网页已变化，请关闭并重新打开插件。', true);
      return;
    }
    const stores = await chrome.cookies.getAllCookieStores();
    const store = stores.find(s => s.tabIds.includes(tab.id));
    const filter = {url: siteUrl.href};
    if (store) filter.storeId = store.id;
    cookies = await chrome.cookies.getAll(filter);
    cookies.sort((a,b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path));
    loaded = true;
    ui.search.disabled = false;
    render();
    notify('');
  } catch (error) {
    clearResults();
    notify('读取失败：' + (error?.message || String(error)),true);
  } finally {
    busy = false;
    await updatePermission();
  }
}
ui.read.addEventListener('click', async () => {
  if (!originPattern || busy) return;
  try {
    // Call directly from the user click; Chrome owns the permission prompt.
    const granted = await chrome.permissions.request({origins:[originPattern]});
    if (!granted) { notify('未授予网站访问权限。',true); return; }
    await readCookies();
  } catch(error) {
    notify('授权失败：'+(error?.message || String(error)),true);
  } finally { await updatePermission(); }
});
ui.refresh.addEventListener('click', readCookies);
ui.revoke.addEventListener('click', async () => {
  if (!originPattern || busy) return;
  try {
    const removed = await chrome.permissions.remove({origins:[originPattern]});
    clearResults();
    await updatePermission();
    notify(removed ? '已撤销此网站授权。' : '未找到可撤销的权限。');
  } catch(error) { notify('撤销失败：'+(error?.message || String(error)),true); }
});
ui.search.addEventListener('input', render);

async function init() {
  try {
    const [active] = await chrome.tabs.query({active:true,currentWindow:true});
    if (!active?.url) throw new Error('无法获取当前网页。');
    const parsed = new URL(active.url);
    if (!['http:','https:'].includes(parsed.protocol)) throw new Error('此插件仅支持普通 HTTP/HTTPS 网站。');
    tab = active;
    siteUrl = parsed;
    // Chrome match patterns grant a host for the scheme, including all paths.
    originPattern = parsed.protocol + '//' + parsed.hostname + '/*';
    ui.hostname.textContent = parsed.host;
    await updatePermission();
  } catch(error) {
    ui.hostname.textContent = '当前页面不受支持';
    ui.permission.textContent = '不可用';
    notify(error?.message || String(error),true);
  }
}
init();
