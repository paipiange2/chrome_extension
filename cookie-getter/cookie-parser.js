(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.CookieParser = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MAX_COOKIE_COUNT = 2000;
  // RFC 6265 cookie-name token characters (visible ASCII except separators)
  const COOKIE_NAME_RE = /^[\x21\x23-\x27\x2A\x2B\x2D\x2E\x30-\x39\x41-\x5A\x5E-\x7A\x7C\x7E]+$/;
  // Control characters disallowed in cookie values (0x00-0x1F, 0x7F)
  const CTRL_CHAR_RE = /[\x00-\x1F\x7F]/;

  function normalizeTargetUrl(input) {
    let raw = String(input || "").trim();
    if (!raw) {
      return { ok: false, error: "目标网站 URL 不能为空" };
    }
    raw = raw.replace(/^\.+/, "");
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
      raw = "https://" + raw;
    }
    let parsed;
    try {
      parsed = new URL(raw);
    } catch (e) {
      return { ok: false, error: "目标网站 URL 格式无效" };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, error: "仅支持 http:// 或 https:// 协议的网站" };
    }
    if (!parsed.hostname) {
      return { ok: false, error: "目标 URL 缺少有效域名" };
    }
    const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
    const origin = `${parsed.protocol}//${parsed.host}`;
    return {
      ok: true,
      url: parsed.href,
      origin,
      protocol: parsed.protocol,
      hostname,
      isHttps: parsed.protocol === "https:"
    };
  }

  function normalizeSameSite(raw) {
    if (raw === undefined || raw === null || raw === "") {
      return "unspecified";
    }
    const s = String(raw).trim().toLowerCase();
    if (s === "none" || s === "no_restriction" || s === "norestriction") {
      return "no_restriction";
    }
    if (s === "lax") return "lax";
    if (s === "strict") return "strict";
    if (s === "unspecified" || s === "default") return "unspecified";
    return "unspecified";
  }

  function normalizeExpiration(raw, isSession) {
    if (isSession === true) return undefined;
    if (raw === undefined || raw === null || raw === "") return undefined;

    let num;
    if (typeof raw === "number") {
      num = raw;
    } else if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (!trimmed || trimmed === "0" || trimmed === "-1" || trimmed.toLowerCase() === "session") {
        return undefined;
      }
      if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
        num = Number(trimmed);
      } else {
        const parsedMs = Date.parse(trimmed);
        if (Number.isFinite(parsedMs)) {
          num = parsedMs / 1000;
        } else {
          return undefined;
        }
      }
    } else {
      return undefined;
    }

    if (!Number.isFinite(num) || num <= 0) {
      return undefined;
    }
    // Convert millisecond timestamps (> year 5138 in seconds) to seconds
    if (num > 1e11) {
      num = num / 1000;
    }
    return Math.floor(num);
  }

  function normalizeDomain(raw) {
    if (raw === undefined || raw === null) return "";
    let d = String(raw).trim().toLowerCase();
    if (!d) return "";
    d = d.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
    d = d.split("/")[0].split(":")[0];
    d = d.replace(/\.$/, "");
    return d;
  }

  function isIpOrLocalhost(host) {
    const h = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
    if (!h || h === "localhost" || !h.includes(".")) return true;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true;
    if (h.includes(":")) return true;
    return false;
  }

  function isCookieDomainMatchingHost(cookieDomain, targetHost) {
    const cleanTarget = targetHost.toLowerCase().replace(/^\.+/, "");
    const cleanCookie = cookieDomain.toLowerCase().replace(/^\.+/, "");
    if (!cleanCookie || !cleanTarget) return false;
    return (
      cleanTarget === cleanCookie ||
      cleanTarget.endsWith("." + cleanCookie) ||
      cleanCookie.endsWith("." + cleanTarget)
    );
  }

  function looksLikeNetscape(text) {
    const lines = text.split(/\r?\n/);
    let tabRows = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (line.startsWith("# Netscape HTTP Cookie File") || line.startsWith("# HTTP Cookie File")) {
        return true;
      }
      if (line.startsWith("#") && !line.startsWith("#HttpOnly_")) continue;
      const cols = line.split("\t");
      if (cols.length >= 6 && (cols[1] === "TRUE" || cols[1] === "FALSE")) {
        tabRows++;
      }
    }
    return tabRows > 0;
  }

  function parseNetscape(text) {
    const cookies = [];
    const warnings = [];
    const lines = text.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      let httpOnly = false;
      let line = rawLine;
      if (trimmed.startsWith("#HttpOnly_")) {
        httpOnly = true;
        line = trimmed.slice("#HttpOnly_".length);
      } else if (trimmed.startsWith("#")) {
        continue;
      }

      const parts = line.split("\t");
      if (parts.length < 6) {
        warnings.push(`第 ${i + 1} 行字段不足，已跳过`);
        continue;
      }

      const rawDomain = parts[0].trim();
      const includeSubdomains = parts[1].trim().toUpperCase() === "TRUE";
      const path = parts[2].trim() || "/";
      const secure = parts[3].trim().toUpperCase() === "TRUE";
      const expirationDate = normalizeExpiration(parts[4].trim(), false);
      const name = parts[5].trim();
      const value = parts.slice(6).join("\t").replace(/\r$/, "");

      if (!name) {
        warnings.push(`第 ${i + 1} 行 Cookie 名称为空，已跳过`);
        continue;
      }

      cookies.push({
        name,
        value,
        domain: rawDomain,
        hostOnly: !includeSubdomains && !rawDomain.startsWith("."),
        path,
        secure,
        httpOnly,
        sameSite: "unspecified",
        expirationDate,
        explicitDomain: Boolean(rawDomain)
      });
    }

    return { format: "netscape", cookies, warnings };
  }

  function normalizeJsonCookieObject(obj, index, warnings) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
      warnings.push(`第 ${index + 1} 项不是有效的 Cookie 对象，已跳过`);
      return null;
    }
    const name = obj.name !== undefined ? String(obj.name).trim() : "";
    if (!name) {
      warnings.push(`第 ${index + 1} 项缺少 name 字段，已跳过`);
      return null;
    }
    const value = obj.value !== undefined && obj.value !== null ? String(obj.value) : "";
    const domain = normalizeDomain(obj.domain);
    const path = typeof obj.path === "string" && obj.path.trim() ? obj.path.trim() : "/";
    const hostOnly = typeof obj.hostOnly === "boolean" ? obj.hostOnly : undefined;
    const secure = typeof obj.secure === "boolean" ? obj.secure : undefined;
    const httpOnly = typeof obj.httpOnly === "boolean" ? obj.httpOnly : undefined;
    const sameSite = normalizeSameSite(obj.sameSite);
    const rawExp =
      obj.expirationDate !== undefined
        ? obj.expirationDate
        : obj.expires !== undefined
          ? obj.expires
          : obj.expiry;
    const expirationDate = normalizeExpiration(rawExp, obj.session === true);

    return {
      name,
      value,
      domain,
      hostOnly,
      path,
      secure,
      httpOnly,
      sameSite,
      expirationDate,
      explicitDomain: Boolean(domain)
    };
  }

  function parseJsonInput(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      return null;
    }

    const warnings = [];
    const cookies = [];

    if (Array.isArray(parsed)) {
      parsed.forEach((item, idx) => {
        const c = normalizeJsonCookieObject(item, idx, warnings);
        if (c) cookies.push(c);
      });
      return { format: "json-array", cookies, warnings };
    }

    if (parsed && typeof parsed === "object") {
      if (Array.isArray(parsed.cookies)) {
        parsed.cookies.forEach((item, idx) => {
          const c = normalizeJsonCookieObject(item, idx, warnings);
          if (c) cookies.push(c);
        });
        return { format: "json-wrapper", cookies, warnings };
      }

      if (typeof parsed.name === "string" && "value" in parsed) {
        const c = normalizeJsonCookieObject(parsed, 0, warnings);
        if (c) cookies.push(c);
        return { format: "json-single", cookies, warnings };
      }

      // Plain key-value object: { "session": "abc", "csrf": "123" }
      const entries = Object.entries(parsed);
      let primitiveCount = 0;
      entries.forEach(([k, v]) => {
        if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
          primitiveCount++;
          const name = String(k).trim();
          if (name) {
            cookies.push({
              name,
              value: String(v),
              domain: "",
              hostOnly: undefined,
              path: "/",
              secure: undefined,
              httpOnly: undefined,
              sameSite: "unspecified",
              expirationDate: undefined,
              explicitDomain: false
            });
          }
        }
      });
      if (primitiveCount > 0) {
        return { format: "json-map", cookies, warnings };
      }
      return { format: "json-unknown", cookies: [], warnings: ["JSON 中未找到有效的 Cookie 数据"] };
    }

    return null;
  }

  function parseHeaderString(text) {
    const warnings = [];
    const cookies = [];
    // Strip optional "Cookie:" or "Set-Cookie:" header prefix per line
    const lines = text.split(/\r?\n/);
    const seenIndex = new Map();

    for (let li = 0; li < lines.length; li++) {
      let line = lines[li].trim();
      if (!line) continue;
      if (/^set-cookie\s*:/i.test(line)) {
        line = line.replace(/^set-cookie\s*:/i, "").trim();
        const segs = line.split(";");
        const first = (segs[0] || "").trim();
        const eqIdx = first.indexOf("=");
        if (eqIdx <= 0) {
          warnings.push(`第 ${li + 1} 行 Set-Cookie 无法解析，已跳过`);
          continue;
        }
        const name = first.slice(0, eqIdx).trim();
        const value = first.slice(eqIdx + 1).trim();
        const item = {
          name,
          value,
          domain: "",
          hostOnly: undefined,
          path: "/",
          secure: undefined,
          httpOnly: undefined,
          sameSite: "unspecified",
          expirationDate: undefined,
          explicitDomain: false
        };
        for (let si = 1; si < segs.length; si++) {
          const attr = segs[si].trim();
          if (!attr) continue;
          const aEq = attr.indexOf("=");
          const aKey = (aEq === -1 ? attr : attr.slice(0, aEq)).trim().toLowerCase();
          const aVal = aEq === -1 ? "" : attr.slice(aEq + 1).trim();
          if (aKey === "domain" && aVal) {
            item.domain = normalizeDomain(aVal);
            item.explicitDomain = Boolean(item.domain);
          } else if (aKey === "path" && aVal) {
            item.path = aVal;
          } else if (aKey === "secure") {
            item.secure = true;
          } else if (aKey === "httponly") {
            item.httpOnly = true;
          } else if (aKey === "samesite") {
            item.sameSite = normalizeSameSite(aVal);
          } else if (aKey === "expires") {
            item.expirationDate = normalizeExpiration(aVal, false);
          } else if (aKey === "max-age") {
            const sec = Number(aVal);
            if (Number.isFinite(sec) && sec > 0) {
              item.expirationDate = Math.floor(Date.now() / 1000 + sec);
            }
          }
        }
        cookies.push(item);
        continue;
      }

      if (/^cookie\s*:/i.test(line)) {
        line = line.replace(/^cookie\s*:/i, "").trim();
      }

      const pairs = line.split(";");
      for (let pi = 0; pi < pairs.length; pi++) {
        const pair = pairs[pi].trim();
        if (!pair) continue;
        const eqIdx = pair.indexOf("=");
        if (eqIdx <= 0) {
          warnings.push(`片段 "${pair.slice(0, 30)}" 不包含有效键值对，已跳过`);
          continue;
        }
        const name = pair.slice(0, eqIdx).trim();
        const value = pair.slice(eqIdx + 1).trim();
        if (!name) continue;

        const entry = {
          name,
          value,
          domain: "",
          hostOnly: undefined,
          path: "/",
          secure: undefined,
          httpOnly: undefined,
          sameSite: "unspecified",
          expirationDate: undefined,
          explicitDomain: false
        };

        if (seenIndex.has(name)) {
          cookies[seenIndex.get(name)] = entry;
        } else {
          seenIndex.set(name, cookies.length);
          cookies.push(entry);
        }
      }
    }

    return { format: "header-string", cookies, warnings };
  }

  function parseCookieInput(rawInput) {
    const text = String(rawInput || "").trim();
    if (!text) {
      return {
        ok: false,
        format: "empty",
        cookies: [],
        warnings: [],
        error: "请输入或粘贴 Cookie 内容"
      };
    }

    let result = null;
    if (text.startsWith("[") || text.startsWith("{")) {
      result = parseJsonInput(text);
    }
    if (!result && looksLikeNetscape(text)) {
      result = parseNetscape(text);
    }
    if (!result) {
      result = parseHeaderString(text);
    }

    if (result.cookies.length > MAX_COOKIE_COUNT) {
      return {
        ok: false,
        format: result.format,
        cookies: [],
        warnings: result.warnings,
        error: `单次最多支持导入 ${MAX_COOKIE_COUNT} 条 Cookie（当前 ${result.cookies.length} 条）`
      };
    }

    if (result.cookies.length === 0) {
      return {
        ok: false,
        format: result.format,
        cookies: [],
        warnings: result.warnings,
        error: result.warnings[0] || "未能解析出任何有效 Cookie，请检查输入格式"
      };
    }

    return {
      ok: true,
      format: result.format,
      cookies: result.cookies,
      warnings: result.warnings,
      error: null
    };
  }

  /**
   * Build validated chrome.cookies.set() details objects.
   * options:
   * - targetUrl: string (required, e.g. https://example.com/)
   * - shareSubdomains: boolean (for cookies without explicit domain/hostOnly, default true -> ".example.com")
   * - overrideDomain: boolean (force all imported cookies onto targetUrl domain, default false)
   * - storeId: string | undefined
   * - nowSeconds: number | undefined (for deterministic testing)
   */
  function buildChromeSetPayloads(parsedCookies, options) {
    const opts = options || {};
    const targetInfo = normalizeTargetUrl(opts.targetUrl);
    if (!targetInfo.ok) {
      return { ok: false, error: targetInfo.error, payloads: [], skipped: [], warnings: [] };
    }

    const shareSubdomains = opts.shareSubdomains !== false;
    const overrideDomain = opts.overrideDomain === true;
    const nowSec = typeof opts.nowSeconds === "number" ? opts.nowSeconds : Math.floor(Date.now() / 1000);
    const payloads = [];
    const skipped = [];
    const warnings = [];

    for (let i = 0; i < parsedCookies.length; i++) {
      const c = parsedCookies[i];
      if (!c || typeof c.name !== "string" || !c.name.trim()) {
        skipped.push({ name: "(空)", reason: "Cookie 名称为空" });
        continue;
      }

      const name = c.name.trim();
      const value = c.value !== undefined && c.value !== null ? String(c.value) : "";

      if (!COOKIE_NAME_RE.test(name)) {
        skipped.push({ name, reason: "Cookie 名称包含非法字符" });
        continue;
      }
      if (CTRL_CHAR_RE.test(value)) {
        skipped.push({ name, reason: "Cookie 值包含不可见控制字符" });
        continue;
      }

      // Skip already-expired cookies so Chrome doesn't immediately drop them silently
      if (typeof c.expirationDate === "number" && c.expirationDate <= nowSec) {
        skipped.push({ name, reason: "Cookie 已过期，已跳过" });
        continue;
      }

      const isHostPrefix = name.startsWith("__Host-");
      const isSecurePrefix = name.startsWith("__Secure-");

      let cookieDomain = "";
      let hostOnly = false;

      if (isHostPrefix) {
        hostOnly = true;
        cookieDomain = "";
      } else if (overrideDomain || !c.explicitDomain) {
        if (shareSubdomains && !isIpOrLocalhost(targetInfo.hostname)) {
          hostOnly = false;
          cookieDomain = "." + targetInfo.hostname;
        } else {
          hostOnly = true;
          cookieDomain = "";
        }
      } else {
        // Explicit domain came from JSON / Netscape / Set-Cookie
        const rawDomain = normalizeDomain(c.domain);
        const cleanDomain = rawDomain.replace(/^\.+/, "");
        if (!cleanDomain) {
          const canShare = shareSubdomains && !isIpOrLocalhost(targetInfo.hostname);
          hostOnly = !canShare;
          cookieDomain = canShare ? "." + targetInfo.hostname : "";
        } else {
          if (c.hostOnly === true || isIpOrLocalhost(cleanDomain)) {
            hostOnly = true;
            cookieDomain = "";
          } else {
            hostOnly = false;
            cookieDomain = rawDomain.startsWith(".") ? rawDomain : "." + cleanDomain;
          }
          if (!isCookieDomainMatchingHost(cleanDomain, targetInfo.hostname)) {
            warnings.push(`Cookie "${name}" 的域名 (${rawDomain}) 与目标站 (${targetInfo.hostname}) 不一致，将按其自身域名写入`);
          }
        }
      }

      const urlHost =
        !overrideDomain && c.explicitDomain && c.domain
          ? normalizeDomain(c.domain).replace(/^\.+/, "") || targetInfo.hostname
          : targetInfo.hostname;

      let path = typeof c.path === "string" && c.path.startsWith("/") ? c.path : "/";
      if (isHostPrefix && path !== "/") {
        path = "/";
        warnings.push(`__Host- Cookie "${name}" 要求 path="/"，已自动修正`);
      }

      const sameSite = normalizeSameSite(c.sameSite);
      let secure =
        typeof c.secure === "boolean"
          ? c.secure
          : targetInfo.isHttps;

      if (isHostPrefix || isSecurePrefix || sameSite === "no_restriction") {
        secure = true;
      }

      const scheme = secure || targetInfo.isHttps ? "https:" : targetInfo.protocol;
      const detailUrl = `${scheme}//${urlHost}${path}`;

      const detail = {
        url: detailUrl,
        name,
        value,
        path,
        secure,
        httpOnly: Boolean(c.httpOnly),
        sameSite
      };

      if (!hostOnly && cookieDomain) {
        detail.domain = cookieDomain;
      }
      if (typeof c.expirationDate === "number" && Number.isFinite(c.expirationDate)) {
        detail.expirationDate = c.expirationDate;
      }
      if (opts.storeId) {
        detail.storeId = String(opts.storeId);
      }

      payloads.push(detail);
    }

    return {
      ok: true,
      target: targetInfo,
      payloads,
      skipped,
      warnings
    };
  }

  function formatCookiesAsHeader(cookies) {
    if (!Array.isArray(cookies) || cookies.length === 0) return "";
    return cookies.map(c => `${c.name}=${c.value}`).join("; ");
  }

  return {
    normalizeTargetUrl,
    normalizeSameSite,
    normalizeExpiration,
    normalizeDomain,
    parseCookieInput,
    buildChromeSetPayloads,
    formatCookiesAsHeader
  };
});
