'use strict';
const LIMIT = 12 * 1024 * 1024;
function allowed(url) {
  try { const u = new URL(url); return u.protocol === 'https:' && u.hostname === 'pbs.twimg.com' && !u.username && !u.password && /^\/(media|card_img|article_cover_img|article_media|ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//.test(u.pathname); } catch { return false; }
}
async function fetchImage(url) {
  if (!allowed(url)) throw new Error('不支持的图片地址');
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, {credentials:'omit', redirect:'error', signal:ctrl.signal});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = (res.headers.get('content-type') || '').split(';')[0].toLowerCase();
    if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) throw new Error('不支持的图片格式');
    if (Number(res.headers.get('content-length')) > LIMIT) throw new Error('图片超过12MB');
    const reader = res.body.getReader(); const chunks = []; let size = 0;
    while (true) { const {done,value} = await reader.read(); if (done) break; size += value.length; if (size > LIMIT) { await reader.cancel(); throw new Error('图片超过12MB'); } chunks.push(value); }
    const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.length; }
    let binary = ''; for (let i=0; i<bytes.length; i+=16384) binary += String.fromCharCode(...bytes.subarray(i,i+16384));
    return {data:`data:${type};base64,${btoa(binary)}`,size};
  } finally { clearTimeout(timer); }
}
chrome.runtime.onMessage.addListener((message,sender,respond) => {
  if (message?.type !== 'xcopy-image') return;
  try { if (!['x.com','www.x.com','twitter.com','www.twitter.com'].includes(new URL(sender.url).hostname)) return; } catch { return; }
  fetchImage(message.url).then(result=>respond({ok:true,...result}), err=>respond({ok:false,error:String(err.message||err)}));
  return true;
});
