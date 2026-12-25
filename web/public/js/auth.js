/* ConstructFlow login on this device: talks to the server's login, and keeps the PIN and fingerprint lock.
   The server login protects the records. The PIN and fingerprint only lock the screen of a device that is already logged in. */
(function (root) {
  'use strict';
  const KEY = 'cf-auth'; const PIN_TRIES = 5; const ROUNDS = 310000;
  const NO_NET = 'No internet connection. Connect and try again.';
  const enc = new TextEncoder();
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } };
  const save = (a) => localStorage.setItem(KEY, JSON.stringify(a));
  const update = (fields) => { const a = read(); if (a) save({ ...a, ...fields }); };
  let onEnd = () => {}; // called with (erase) when the server says this device is logged out

  async function api(path, body) {
    let res;
    try {
      res = await fetch(`/api/${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined });
    } catch (e) { return { ok: false, offline: true, error: NO_NET }; }
    let data = null; try { data = await res.json(); } catch (e) { /* not an answer from our server, for example a Wi-Fi sign-in page */ }
    if (!data) return { ok: false, offline: true, error: NO_NET };
    if (res.status === 401 && data.login && read()) onEnd(!!data.erase);
    return { ...data, ok: res.ok, status: res.status };
  }

  // one part of a photo or document: sends it, or fetches it when there is no body
  async function raw(path, body) {
    let res; let blob = null; let data = null;
    try {
      res = await fetch(`/api/${path}`, { method: body ? 'PUT' : 'GET', headers: body ? { 'Content-Type': 'application/octet-stream' } : {}, body, cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(120000) : undefined });
      if (res.ok && res.headers.get('X-File-Part')) blob = await res.blob(); else data = await res.json();
    } catch (e) { return { ok: false, offline: true, error: NO_NET }; }
    if (res.status === 401 && data && data.login && read()) onEnd(!!data.erase);
    return { ...(data || {}), blob, ok: res.ok && (body ? !!(data && data.saved) : !!blob), status: res.status };
  }

  // next: the owner's own PIN, sent together with a temporary one. Without it, a temporary PIN only gets { temporary: true }.
  async function login(phone, pin, next) {
    const r = await api('auth/login', { phone, pin, next }); if (!r.ok || r.temporary) return r;
    const last = read(); save({ phone: r.phone, name: r.name, fails: 0 }); await setPin(next || pin); // the same PIN opens the app on this device
    return { ...r, other: !!last && last.phone !== r.phone };
  }

  // ---------- PIN ----------
  async function digest(pin, salt) {
    const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, key, 256));
  }
  async function setPin(pin) { const salt = crypto.getRandomValues(new Uint8Array(16)); update({ pin: { salt: b64(salt), hash: await digest(pin, salt) }, fails: 0 }); }
  // the try is counted before the check, so closing the app in between does not give a free try
  async function checkPin(pin) {
    const a = read(); if (!a || !a.pin || (a.fails || 0) >= PIN_TRIES) return { ok: false, left: 0 };
    const fails = (a.fails || 0) + 1; update({ fails });
    const ok = (await digest(pin, bytes(a.pin.salt))) === a.pin.hash;
    if (ok) update({ fails: 0 });
    return { ok, left: PIN_TRIES - fails };
  }

  // ---------- fingerprint or face ----------
  async function bioSupported() { try { return !!root.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; } }
  async function bioOn() {
    const a = read(); if (!a) return false;
    try {
      const c = await navigator.credentials.create({ publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'ConstructFlow' }, timeout: 60000,
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: a.phone, displayName: a.name },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      } });
      update({ bio: b64(c.rawId) }); return true;
    } catch (e) { return false; }
  }
  async function bioCheck() {
    const a = read(); if (!a || !a.bio || !a.pin || (a.fails || 0) >= PIN_TRIES) return false;
    try {
      const c = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), timeout: 60000, userVerification: 'required', allowCredentials: [{ type: 'public-key', id: bytes(a.bio), transports: ['internal'] }] } });
      const verified = (new Uint8Array(c.response.authenticatorData)[32] & 4) === 4; // the phone confirmed the person, not just a touch
      if (verified) update({ fails: 0 }); return verified;
    } catch (e) { return false; }
  }

  root.AUTH = {raw, 
    api, login, setPin, checkPin, bioSupported, bioOn, bioCheck, NO_NET,
    account: read,
    bioOff: () => update({ bio: null }),
    // true when the PIN screen may be shown; otherwise the full login is needed
    canUsePin: () => { const a = read(); return !!(a && a.pin && !a.ended && (a.fails || 0) < PIN_TRIES); },
    end: () => update({ ended: true, pin: null, bio: null }),
    forget: () => localStorage.removeItem(KEY),
    check: () => { const a = read(); return a && !a.ended ? api('auth/me').then((r) => { if (r.ok) update({ name: r.name }); }) : Promise.resolve(); },
    onEnd: (fn) => { onEnd = fn; },
  };
})(window);
