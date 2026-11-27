/**
 * app.js — HADIR SKKG (PWA) v1.0.0
 * Aplikasi telefon daftar masuk/keluar staf SK Kubang Gajah.
 * Pelayan: web app Sistem Kehadiran SKKG (Apps Script) melalui Pwa.gs (?aksi=pwa).
 * Semua semakan (token, PIN, peranan, GPS, QR, swafoto) berlaku di pelayan; aplikasi ini
 * hanya paparan. Pelanggan tidak pernah menghantar masa, status atau ID guru.
 */
(function () {
  'use strict';

  /* ======================================================================
     TETAPAN & KEADAAN
     ====================================================================== */
  var C = window.HADIR_CONFIG || {};
  var Q = new URLSearchParams(location.search);
  var DEMO = Q.get('demo') === '1' || !C.API_URL || location.protocol === 'file:'; // fail dibuka terus dari komputer = pratonton
  var TZ = C.ZON_WAKTU || 'Asia/Kuala_Lumpur';
  var VERSI = C.VERSI || '1.0.0';
  var REHAT_MS = (Number(C.REHAT_MINIT) || 15) * 60000;
  var JAM_TOKEN = 8;

  var K = { MYKAD: 'hadir_mykad', NAMA: 'hadir_nama', TOKEN: 'hadir_token', AKTIF: 'hadir_aktif', DEV: 'hadir_dev_id', PASANG: 'hadir_pasang_tutup' };
  var S = {
    token: null, bundle: null, set: {}, info: null, tab: 'utama', mykad: '', pin: '', ingat: true,
    gps: null, gpsWatch: null, gpsPerm: 'prompt', offset: 0, bulan: null, rekod: {}, installEvt: null,
    dev: null, flow: null, cam: null, tick: null
  };
  var HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
  var HARI_P = ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'];
  var BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
  var PERANAN = { SUPER_ADMIN: 'Super Admin', PENTADBIR: 'Pentadbir', ADMIN: 'Pembantu Tadbir Operasi', GURU: 'Guru / PPM' };
  var STATUS = { HADIR: 'Hadir', LEWAT: 'Lewat', CUTI: 'Cuti', URUSAN_RASMI: 'Urusan rasmi', KURSUS: 'Kursus', MESYUARAT: 'Mesyuarat', TIDAK_HADIR: 'Tidak hadir', SELESAI: 'Selesai' };

  /* ======================================================================
     UTILITI
     ====================================================================== */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var app = document.getElementById('app');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, String(v)); } catch (e) { /* mod peribadi */ } }
  };
  function digit(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }
  function fmtMykad(d) { d = digit(d).slice(0, 12); return d.length > 8 ? d.slice(0, 6) + '-' + d.slice(6, 8) + '-' + d.slice(8) : d.length > 6 ? d.slice(0, 6) + '-' + d.slice(6) : d; }
  function topeng(m) { m = digit(m); return m.length === 12 ? m.slice(0, 6) + '-' + m.slice(6, 8) + '-****' : ''; }
  function inisial(n) {
    var w = String(n || '').replace(/\b(bin|binti|bt|b\.|a\/l|a\/p)\b.*$/i, '').trim().split(/\s+/).filter(Boolean);
    return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase();
  }
  function namaPendek(n) { return String(n || '').replace(/\s+(bin|binti|bt|b\.|a\/l|a\/p)\s.*$/i, '').trim() || n; }
  function hm(t) { return t ? String(t).slice(0, 5) : '--:--'; }
  function toMin(t) { var a = String(t || '').split(':'); return a.length < 2 ? NaN : (+a[0]) * 60 + (+a[1]); }
  function tempoh(a, b) { var m = toMin(b) - toMin(a); if (!isFinite(m) || m < 0) return ''; return Math.floor(m / 60) + 'j ' + (m % 60) + 'm'; }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* abaikan */ } }

  function kini() { return new Date(Date.now() + S.offset); }
  function parts(d) {
    var o = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    var wd = new Date(Date.UTC(+o.year, +o.month - 1, +o.day)).getUTCDay();
    return { y: +o.year, m: +o.month, d: +o.day, H: o.hour, M: o.minute, S: o.second, wd: wd, ds: o.year + '-' + o.month + '-' + o.day };
  }
  function salam() { var h = +parts(kini()).H; return h < 12 ? 'Selamat pagi' : h < 14 ? 'Selamat tengah hari' : h < 19 ? 'Selamat petang' : 'Selamat malam'; }
  function tarikhPanjang(p) { return HARI[p.wd] + ', ' + p.d + ' ' + BULAN[p.m - 1] + ' ' + p.y; }
  function haversine(a, b, c, d) {
    var R = 6371000, r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r;
    var x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) * Math.sin(dn / 2);
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  /* Ikon (gaya garis, 24×24) */
  var IC = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    cal: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M8 2.5v4M16 2.5v4M3 9.5h18"/><path d="m9 15 2 2 4-4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
    masuk: '<path d="M15 3h3a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-3"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
    keluar: '<path d="M9 21H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h3"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.5"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.7 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.8 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/>',
    chevL: '<path d="m15 18-6-6 6-6"/>', chevR: '<path d="m9 18 6-6-6-6"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    wifiOff: '<path d="M2 8.8a15 15 0 0 1 4.2-2.6M10.7 5.1A15 15 0 0 1 22 8.8M5 12.9a10 10 0 0 1 5.2-2.7M17.6 11.3a10 10 0 0 1 1.4 1.6M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
    back: '<path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1Z"/><path d="m17 9-6 6M11 9l6 6"/>',
    phone: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 9.2-9.2M17 6l3 3M14.5 8.5l2 2"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><circle cx="8.5" cy="12" r="2.5"/><path d="M14 10h4M14 14h3"/>',
    brief: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    loader: '<path d="M12 3a9 9 0 1 0 9 9"/>',
    gps: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/>'
  };
  function ic(n, cls) { return '<svg class="i ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (IC[n] || '') + '</svg>'; }

  /* ======================================================================
     PERANTI (log peranti pelayan: cleanDevice_ dalam Peranti.gs)
     ====================================================================== */
  function idPeranti() {
    var v = ls.get(K.DEV);
    if (!v || !/^[A-Za-z0-9._:\-]{6,64}$/.test(v)) {
      var b = new Uint8Array(10); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach(function (_, i) { b[i] = Math.random() * 256; });
      v = 'pwa-' + Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      ls.set(K.DEV, v);
      if (ls.get(K.DEV) !== v) return '';
    }
    return v;
  }
  function sediaPeranti() {
    var ua = navigator.userAgent || '';
    var os = /Android\s([\d.]+)/.test(ua) ? 'Android ' + RegExp.$1 : /(iPhone|iPad).*OS\s([\d_]+)/.test(ua) ? 'iOS ' + RegExp.$2.replace(/_/g, '.') : /Windows NT/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
    var br = /EdgA?\/(\d+)/.test(ua) ? 'Edge ' + RegExp.$1 : /SamsungBrowser\/(\d+)/.test(ua) ? 'Samsung Internet ' + RegExp.$1 : /CriOS\/(\d+)/.test(ua) ? 'Chrome ' + RegExp.$1 : /Chrome\/(\d+)/.test(ua) ? 'Chrome ' + RegExp.$1 : /Firefox\/(\d+)/.test(ua) ? 'Firefox ' + RegExp.$1 : /Version\/(\d+).*Safari/.test(ua) ? 'Safari ' + RegExp.$1 : '';
    var model = /Android[^;)]*;\s*([^;)]+?)(?:\sBuild|\))/.test(ua) ? RegExp.$1.trim() : /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : '';
    if (model === 'K') model = '';
    S.dev = { id: idPeranti(), device: model || 'Telefon', os: os, browser: (br + ' · Hadir PWA').trim(), screen: screen.width + 'x' + screen.height, tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || ''), ua: ua.slice(0, 300) };
    try {
      if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
        navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion']).then(function (h) {
          if (h.model) S.dev.device = h.model;
          if (h.platform === 'Android' && h.platformVersion) S.dev.os = 'Android ' + String(h.platformVersion).split('.')[0];
        }).catch(function () {});
      }
    } catch (e) { /* abaikan */ }
  }
  function peranti(acc) { return Object.assign({}, S.dev, { acc: isFinite(acc) ? Math.round(acc) : '' }); }

  /* ======================================================================
     SAMBUNGAN PELAYAN
     ====================================================================== */
  function panggil(op, data) {
    if (DEMO) return window.HADIR_DEMO.handle(op, data || {});
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var tm = setTimeout(function () { if (ctl) ctl.abort(); }, 35000);
    return fetch(C.API_URL + (C.API_URL.indexOf('?') < 0 ? '?' : '&') + 'aksi=pwa', {
      method: 'POST', redirect: 'follow', cache: 'no-store', credentials: 'omit',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ op: op }, data || {})),
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      clearTimeout(tm);
      if (!r.ok) throw rangkaian('HTTP_' + r.status);
      return r.text();
    }).then(function (t) {
      try { return JSON.parse(t); } catch (e) { throw rangkaian('BUKAN_JSON'); }
    }, function (e) { clearTimeout(tm); throw (e && e.kod) ? e : rangkaian(e && e.name === 'AbortError' ? 'MASA_TAMAT' : 'RANGKAIAN'); });
  }
  function rangkaian(kod) {
    var m = kod === 'MASA_TAMAT' ? 'Sistem lambat menjawab. Semak internet anda dan cuba lagi.'
      : kod === 'BUKAN_JSON' ? 'Sistem kehadiran belum bersedia untuk aplikasi ini. Maklumkan kepada Admin Sistem (pintu PWA).'
      : !navigator.onLine ? 'Tiada sambungan internet. Hidupkan data atau Wi-Fi, kemudian cuba lagi.'
      : 'Sistem kehadiran tidak dapat dihubungi. Semak internet anda dan cuba lagi.';
    var e = new Error(m); e.kod = kod; e.rangkaian = true; return e;
  }
  /** Panggil fungsi pelayan melalui api(token, fn, args). Sesi tamat → kembali ke skrin PIN. */
  function api(fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    return panggil('api', { token: S.token, fn: fn, args: args }).then(function (r) {
      r = r || {};
      if (!r.ok && (r.code === 'SESI_TAMAT' || r.code === 'AUTH_REQUIRED')) { kunci(r.message || 'Sesi anda telah tamat. Sila masukkan PIN semula.'); throw senyap(); }
      tandaAktif();
      return r;
    });
  }
  function senyap() { var e = new Error(''); e.senyap = true; return e; }

  /* ======================================================================
     SESI
     ====================================================================== */
  function simpanToken(t) { S.token = t; ls.set(K.TOKEN, JSON.stringify({ t: t, exp: Date.now() + JAM_TOKEN * 3600000 - 60000 })); tandaAktif(); }
  function tandaAktif() { ls.set(K.AKTIF, Date.now()); }
  function tokenTersimpan() {
    try {
      var o = JSON.parse(ls.get(K.TOKEN) || 'null'), a = Number(ls.get(K.AKTIF) || 0);
      if (o && o.t && o.exp > Date.now() && Date.now() - a < REHAT_MS) return o.t;
    } catch (e) { /* abaikan */ }
    return null;
  }
  function buangSesi() { S.token = null; S.bundle = null; S.rekod = {}; ls.set(K.TOKEN, null); hentiGps(); }
  /** Kunci aplikasi: buang token, minta PIN semula (No. MyKad kekal jika diingat). */
  function kunci(mesej) {
    buangSesi(); tutupSemua();
    var m = ls.get(K.MYKAD);
    if (m) { S.mykad = m; skrinPin(mesej); } else skrinMykad(mesej);
  }

  /* ======================================================================
     SKRIN LOG MASUK
     ====================================================================== */
  function kulitLogin(isi) {
    hentiJam();
    app.innerHTML =
      '<section class="login">' +
      '<div class="brand"><img src="icons/crest.png" alt="Logo SK Kubang Gajah"><h1>Hadir SKKG</h1><div class="sub">Sistem Kehadiran Guru</div><div class="sch">Sekolah Kebangsaan Kubang Gajah</div></div>' +
      '<div class="lcard" id="lcard">' + isi + '</div>' +
      '<div class="lfoot">' + (S.info && S.info.hub ? 'Lupa PIN? <a href="' + esc(S.info.hub) + '" target="_blank" rel="noopener">Tetapkan di Portal SSO</a><br>' : '') +
      'Versi ' + esc(VERSI) + (DEMO ? ' · <b style="color:#E0BE5A">MOD DEMO</b> (PIN 123456)' : '') + '</div>' +
      '</section>';
    sembunyiSplash();
  }
  function notaPintu() {
    if (S.info && S.info.ok !== false && S.info.terus === false) {
      return '<div class="lnote">' + ic('info') + '<div>Log masuk terus sedang dimatikan oleh Super Admin. Sila masuk melalui ' +
        (S.info.hub ? '<a href="' + esc(S.info.hub) + '" target="_blank" rel="noopener">Portal SSO</a>' : 'Portal SSO') + '.</div></div>';
    }
    return '';
  }

  function skrinMykad(mesej) {
    S.pin = '';
    kulitLogin(
      '<h2>Log masuk</h2><p class="lead">Gunakan No. MyKad dan PIN Portal SSO anda.</p>' + notaPintu() +
      '<div class="fld"><label for="mk">No. MyKad</label><input class="inp" id="mk" inputmode="numeric" autocomplete="username" placeholder="900101-03-1234" maxlength="14" value="' + esc(fmtMykad(S.mykad)) + '"></div>' +
      '<label class="chk"><input type="checkbox" id="ingat" ' + (S.ingat ? 'checked' : '') + '> Ingat No. MyKad pada telefon ini</label>' +
      '<div class="msg ' + (mesej ? 'err' : '') + '" id="msg">' + esc(mesej || '') + '</div>' +
      '<button class="btn block" id="terus" disabled>Teruskan ' + ic('chevR') + '</button>'
    );
    var mk = $('#mk'), b = $('#terus');
    var sah = function () { b.disabled = digit(mk.value).length !== 12; };
    mk.addEventListener('input', function () {
      var p = mk.selectionStart, pjg = mk.value.length; mk.value = fmtMykad(mk.value);
      try { mk.setSelectionRange(p + mk.value.length - pjg, p + mk.value.length - pjg); } catch (e) { /* abaikan */ }
      sah(); $('#msg').textContent = ''; $('#msg').className = 'msg';
    });
    mk.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !b.disabled) b.click(); });
    $('#ingat').onchange = function () { S.ingat = this.checked; };
    b.onclick = function () { S.mykad = digit(mk.value); skrinPin(); };
    sah();
    setTimeout(function () { try { mk.focus(); } catch (e) { /* abaikan */ } }, 250);
  }

  function skrinPin(mesej) {
    S.pin = '';
    var nama = ls.get(K.NAMA) || '';
    var diingat = ls.get(K.MYKAD) === S.mykad;
    kulitLogin(
      '<h2>' + (diingat && nama ? 'Selamat kembali' : 'Masukkan PIN') + '</h2><p class="lead">PIN 6 digit Portal SSO anda.</p>' + notaPintu() +
      '<div class="who"><div class="av">' + (nama ? esc(inisial(nama)) : ic('user')) + '</div><div><b>' + esc(nama ? namaPendek(nama) : 'No. MyKad') + '</b><span>' + esc(topeng(S.mykad)) + '</span></div>' +
      '<button id="tukar">Tukar</button></div>' +
      '<div class="dots" id="dots" aria-label="PIN">' + '<i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      '<div class="msg ' + (mesej ? 'err' : '') + '" id="msg">' + esc(mesej || '') + '</div>' +
      '<div class="keypad" id="kp">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button data-k="' + n + '">' + n + '</button>'; }).join('') +
      '<button class="fn" data-k="x">Padam</button><button data-k="0">0</button><button class="fn" data-k="b" aria-label="Undur">' + ic('back') + '</button>' +
      '</div>'
    );
    $('#tukar').onclick = function () { S.mykad = ''; skrinMykad(); };
    $('#kp').onclick = function (e) { var t = e.target.closest('button'); if (t) tekan(t.getAttribute('data-k')); };
    document.onkeydown = function (e) {
      if (!$('#kp')) { document.onkeydown = null; return; }
      if (/^\d$/.test(e.key)) tekan(e.key); else if (e.key === 'Backspace') tekan('b');
    };
  }
  function lukisDots() { var d = document.querySelectorAll('#dots i'); for (var i = 0; i < d.length; i++) d[i].className = i < S.pin.length ? 'on' : ''; }
  function tekan(k) {
    var kp = $('#kp'); if (!kp || kp.dataset.busy) return;
    if (k === 'b') S.pin = S.pin.slice(0, -1); else if (k === 'x') S.pin = ''; else if (S.pin.length < 6) { S.pin += k; vibrate(8); }
    lukisDots();
    if (S.pin.length === 6) hantarPin();
  }
  function hantarPin() {
    var kp = $('#kp'), dots = $('#dots'), msg = $('#msg');
    kp.dataset.busy = '1'; dots.classList.add('busy'); msg.className = 'msg'; msg.textContent = 'Mengesahkan…';
    var pin = S.pin; S.pin = '';
    panggil('masuk', { mykad: S.mykad, pin: pin }).then(function (r) {
      if (r && r.ok && r.token) {
        if (S.ingat || ls.get(K.MYKAD) === S.mykad) { ls.set(K.MYKAD, S.mykad); ls.set(K.NAMA, r.nama || ''); }
        else { ls.set(K.MYKAD, null); ls.set(K.NAMA, null); }
        simpanToken(r.token);
        msg.textContent = 'Berjaya. Memuatkan…';
        return mulaUtama();
      }
      gagalPin((r && (r.mesej || r.message)) || 'Log masuk tidak berjaya. Cuba lagi.', r && r.kod);
    }).catch(function (e) { gagalPin(e.message || 'Log masuk tidak berjaya.'); });
  }
  function gagalPin(m, kod) {
    var kp = $('#kp'), dots = $('#dots'), msg = $('#msg');
    if (!kp) return;
    delete kp.dataset.busy; dots.classList.remove('busy'); lukisDots();
    msg.className = 'msg err'; msg.textContent = m;
    if ((kod === 'PIN_LALAI' || kod === 'GUNA_PORTAL') && S.info && S.info.hub) {
      msg.innerHTML = esc(m) + ' <a href="' + esc(S.info.hub) + '" target="_blank" rel="noopener" style="color:inherit;font-weight:700">Buka Portal SSO</a>';
    }
    dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); vibrate([30, 40, 30]);
  }

  /* ======================================================================
     KERANGKA UTAMA
     ====================================================================== */
  function mulaUtama() {
    return api('getDashboardBundle').then(function (r) {
      if (!r.ok) { kunci(r.message || 'Sistem tidak dapat dimuatkan.'); return; }
      var d = r.data || {};
      if (!d.session) {   // tidak berdaftar / tidak aktif (authenticated:false)
        var m = d.mesej || 'Akaun anda belum aktif dalam Sistem Kehadiran. Hubungi Admin Sistem.';
        buangSesi(); S.mykad = S.mykad || ls.get(K.MYKAD) || ''; skrinPin(m); return;
      }
      terimaBundle(d);
      binaKerangka();
    }).catch(function (e) {
      if (e.senyap) return;
      if (S.bundle) { binaKerangka(); toast(e.message); return; }
      var m = ls.get(K.MYKAD); if (m) { S.mykad = m; skrinPin(e.message); } else skrinMykad(e.message);
    });
  }
  function terimaBundle(d) {
    S.bundle = d; S.set = {};
    (d.settings || []).forEach(function (s) { S.set[s.settingName] = s.value; });
    if (d.serverNow) {
      var t = Date.parse(String(d.serverNow).slice(0, 19) + '+08:00');
      if (isFinite(t)) S.offset = Math.abs(t - Date.now()) > 3000 ? t - Date.now() : 0;
    }
    if (d.session && d.session.user && ls.get(K.MYKAD)) ls.set(K.NAMA, d.session.user.name || '');
  }
  function muatSemula(senyapkan) {
    return api('getDashboardBundle').then(function (r) {
      if (r.ok && r.data && r.data.session) { terimaBundle(r.data); if (S.tab === 'utama') lukisUtama(); }
      else if (!senyapkan) toast(r.message || 'Tidak dapat memuat semula.');
    }).catch(function (e) { if (!e.senyap && !senyapkan) toast(e.message); });
  }

  function binaKerangka() {
    app.innerHTML =
      '<div class="offline" id="offline" hidden>' + ic('wifiOff') + ' Tiada sambungan internet</div>' +
      '<main id="pg"></main>' +
      '<nav class="nav" aria-label="Navigasi">' +
      '<button data-t="utama">' + ic('home') + 'Utama</button>' +
      '<button data-t="rekod">' + ic('cal') + 'Rekod</button>' +
      '<button data-t="profil">' + ic('user') + 'Profil</button></nav>';
    app.querySelector('.nav').onclick = function (e) { var b = e.target.closest('button'); if (b) pergi(b.getAttribute('data-t')); };
    statusRangkaian();
    pergi(S.tab || 'utama');
    sembunyiSplash();
  }
  function pergi(t) {
    S.tab = t;
    Array.prototype.forEach.call(app.querySelectorAll('.nav button'), function (b) { b.classList.toggle('on', b.getAttribute('data-t') === t); });
    hentiJam(); if (t !== 'utama') hentiGps();
    if (t === 'utama') lukisUtama(); else if (t === 'rekod') lukisRekod(); else lukisProfil();
    window.scrollTo(0, 0);
  }
  function kepala(isi, cls) {
    return '<header class="hd ' + (cls || '') + '"><div class="top"><img src="icons/crest.png" alt=""><div class="t"><b>Hadir SKKG</b><span>SK Kubang Gajah</span></div>' +
      '<div class="net ' + (navigator.onLine ? '' : 'off') + '" id="net"><i></i>' + (navigator.onLine ? 'Dalam talian' : 'Luar talian') + '</div></div>' + isi + '</header>';
  }

  /* ======================================================================
     UTAMA
     ====================================================================== */
  function keadaan() {
    var r = S.bundle && S.bundle.myAttendanceToday;
    if (!r || !r.CHECK_IN) return 'MASUK';
    if (!r.CHECK_OUT) return 'KELUAR';
    return 'SELESAI';
  }
  function boleh(p) { var s = S.bundle && S.bundle.session; return !!(s && (s.permissions || []).indexOf(p) !== -1); }

  function lukisUtama() {
    var b = S.bundle, u = b.session.user, r = b.myAttendanceToday || {}, sc = b.mySchedule || null;
    var st = keadaan(), p = parts(kini());
    var jadual = '';
    if (sc) {
      jadual = sc.working
        ? '<div class="sched">' + ic('clock') + '<span>Waktu kerja <b>' + esc(sc.start || '--:--') + ' – ' + esc(sc.end || '--:--') + '</b></span>' + (sc.shiftName ? '<span class="tag">' + esc(sc.shiftName) + '</span>' : '') + '</div>'
        : '<div class="sched">' + ic('cal') + '<span><b>' + esc(sc.holiday || 'Bukan hari bekerja') + '</b></span></div>';
    }
    var notis = '';
    if (sc && sc.duty) notis += '<div class="notice">' + ic('brief') + '<span>Tugas hari ini: <b>' + esc(sc.duty) + '</b></span></div>';
    if (sc && !sc.working && st === 'MASUK') notis += '<div class="notice amber">' + ic('info') + '<span>Hari ini bukan hari bekerja biasa. Jika anda bertugas, daftar masuk akan ditanda <b>urusan rasmi</b>.</span></div>';
    if (r.STATUS === 'LEWAT') notis += '<div class="notice amber">' + ic('clock') + '<span>Daftar masuk lewat <b>' + esc(r.LATE_MINUTES) + ' minit</b> hari ini.</span></div>';

    var kaedah = b.kaedahDaftar === 'QR_GPS';
    var aksi;
    if (!boleh('CHECK_IN') && !boleh('CHECK_OUT')) {
      aksi = '<div class="empty">' + ic('shield') + '<div>Akaun anda tidak merekod kehadiran harian melalui aplikasi ini.</div></div>';
    } else {
      var lbl = st === 'MASUK' ? ['masuk', 'Daftar<br>Masuk', 'Tekan untuk rekod', ''] : st === 'KELUAR' ? ['keluar', 'Daftar<br>Keluar', 'Tekan untuk rekod', 'out'] : ['check', 'Selesai', 'Hari ini direkod', 'done'];
      aksi = '<div class="actwrap"><button class="act ' + lbl[3] + '" id="act" aria-label="' + (st === 'SELESAI' ? 'Kehadiran hari ini selesai' : 'Daftar ' + st.toLowerCase()) + '"><span class="ring"></span><span class="core">' + ic(lbl[0]) + '<b>' + lbl[1] + '</b><span>' + lbl[2] + '</span></span></button>' +
        '<div class="acthint">' + (st === 'SELESAI' ? 'Terima kasih. Kehadiran anda hari ini lengkap.' : kaedah ? 'Anda perlu mengimbas kod QR sekolah, kemudian lokasi disahkan.' : 'Lokasi anda disahkan secara automatik semasa menekan butang.') + '</div>' +
        '<div class="chips">' + (st === 'SELESAI' ? '' : '<span class="chip wait" id="gpsChip">' + ic('loader') + 'Menyemak lokasi…</span>') +
        '<span class="chip">' + ic(kaedah ? 'qr' : 'shield') + (kaedah ? 'QR + GPS' : 'Disahkan GPS') + '</span></div></div>';
    }

    $('#pg').innerHTML = kepala(
      '<div class="hello"><small>' + salam() + ',</small><h2>' + esc(namaPendek(u.name)) + '</h2></div>' +
      '<div class="clock"><div class="tm" id="jam">' + p.H + ':' + p.M + '<s>' + p.S + '</s></div><div class="dt" id="tkh"><b>' + HARI[p.wd] + '</b>' + p.d + ' ' + BULAN[p.m - 1] + ' ' + p.y + '</div></div>'
    ) +
      '<div class="pg-body">' +
      '<div class="card"><div class="stats">' +
      '<div class="stat"><div class="l">' + ic('masuk') + 'Masuk</div><div class="v ' + (r.CHECK_IN ? '' : 'dim') + '">' + hm(r.CHECK_IN) + '</div></div>' +
      '<div class="stat"><div class="l">' + ic('keluar') + 'Keluar</div><div class="v ' + (r.CHECK_OUT ? '' : 'dim') + '">' + hm(r.CHECK_OUT) + '</div></div>' +
      '<div class="stat"><div class="l">' + ic('clock') + 'Tempoh</div><div class="v ' + (r.CHECK_IN ? '' : 'dim') + '" id="tempoh">' + (r.CHECK_IN ? (tempoh(r.CHECK_IN, r.CHECK_OUT || (p.H + ':' + p.M)) || '0j 0m') : '—') + '</div></div>' +
      '</div>' + jadual + notis + '</div>' +
      aksi + sepandukPasang() +
      '</div>';

    var act = $('#act'); if (act && st !== 'SELESAI') act.onclick = function () { mulaDaftar(st); };
    ikatPasang();
    mulaJam();
    if (st !== 'SELESAI' && act) mulaGps();
  }

  function mulaJam() {
    hentiJam();
    S.tick = setInterval(function () {
      var j = $('#jam'); if (!j) return hentiJam();
      var p = parts(kini());
      j.innerHTML = p.H + ':' + p.M + '<s>' + p.S + '</s>';
      if (p.S === '00') {
        var r = S.bundle && S.bundle.myAttendanceToday, t = $('#tempoh');
        if (t && r && r.CHECK_IN && !r.CHECK_OUT) t.textContent = tempoh(r.CHECK_IN, p.H + ':' + p.M) || '0j 0m';
        var d = $('#tkh'); if (d) d.innerHTML = '<b>' + HARI[p.wd] + '</b>' + p.d + ' ' + BULAN[p.m - 1] + ' ' + p.y;
        if (S.bundle && S.bundle.myAttendanceToday && S.bundle.myAttendanceToday.DATE && S.bundle.myAttendanceToday.DATE !== p.ds) muatSemula(true); // hari baharu
      }
    }, 1000);
  }
  function hentiJam() { if (S.tick) { clearInterval(S.tick); S.tick = null; } }

  /* ---------------- GPS (pra-panas supaya satu ketukan pantas) ---------------- */
  function sekolah() {
    var lat = parseFloat(S.set.GPS_LAT), lng = parseFloat(S.set.GPS_LNG), r = parseFloat(S.set.GPS_RADIUS_M) || (S.bundle && S.bundle.gpsJejari) || 150;
    return isFinite(lat) && isFinite(lng) ? { lat: lat, lng: lng, r: r } : null;
  }
  function mulaGps() {
    if (DEMO) { S.gps = demoFix(); lukisChip(); return; }
    if (!navigator.geolocation) { lukisChip('tiada'); return; }
    var go = function () {
      if (S.gpsWatch !== null) return;
      S.gpsWatch = navigator.geolocation.watchPosition(function (pos) {
        S.gpsPerm = 'granted';
        if (!S.gps || pos.coords.accuracy <= S.gps.acc + 5 || Date.now() - S.gps.t > 20000) S.gps = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy, t: Date.now() };
        lukisChip();
      }, function (err) { if (err.code === 1) { S.gpsPerm = 'denied'; lukisChip('ditolak'); } else lukisChip('gagal'); }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    };
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' }).then(function (p) {
        S.gpsPerm = p.state;
        if (p.state === 'granted') go(); else lukisChip(p.state === 'denied' ? 'ditolak' : 'tanya');
      }).catch(go);
    } else go();
    if (S.gps) lukisChip();
  }
  function hentiGps() { if (S.gpsWatch !== null && navigator.geolocation) navigator.geolocation.clearWatch(S.gpsWatch); S.gpsWatch = null; }
  function demoFix() { var s = window.HADIR_DEMO.sekolah; return { lat: s.lat + 0.00012, lng: s.lng + 0.0001, acc: 9, t: Date.now() }; }
  function lukisChip(k) {
    var c = $('#gpsChip'); if (!c) return;
    var set = function (cls, ikon, teks) { c.className = 'chip ' + cls; c.innerHTML = ic(ikon) + teks; };
    if (k === 'tanya') { set('tap', 'gps', 'Ketik untuk benarkan lokasi'); c.onclick = function () { c.onclick = null; set('wait', 'loader', 'Menyemak lokasi…'); S.gpsWatch = null; S.gpsPerm = 'granted'; mulaGpsTerus(); }; return; }
    if (k === 'ditolak') return set('warn', 'alert', 'Lokasi disekat pada pelayar');
    if (k === 'tiada') return set('warn', 'alert', 'Telefon tiada GPS');
    if (k === 'gagal' && !S.gps) return set('wait', 'loader', 'Mencari isyarat GPS…');
    if (!S.gps) return;
    var maks = (S.bundle && S.bundle.gpsKetepatanMaks) || 0, a = Math.round(S.gps.acc), sk = sekolah();
    if (maks && a > maks) return set('warn', 'gps', 'Isyarat GPS lemah ±' + a + ' m');
    if (!sk) return set('ok', 'pin', 'Lokasi sedia · ±' + a + ' m');
    var d = haversine(S.gps.lat, S.gps.lng, sk.lat, sk.lng);
    if (d <= sk.r) set('ok', 'pin', 'Dalam kawasan sekolah · ±' + a + ' m');
    else set('warn', 'pin', 'Di luar kawasan · ~' + (d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'));
  }
  function mulaGpsTerus() {
    if (!navigator.geolocation) return;
    S.gpsWatch = navigator.geolocation.watchPosition(function (pos) {
      S.gps = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy, t: Date.now() }; lukisChip();
    }, function (err) { lukisChip(err.code === 1 ? 'ditolak' : 'gagal'); }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }
  /** Bacaan GPS untuk dihantar: guna bacaan pra-panas jika segar & tepat; jika tidak tunggu ≤12 s. */
  function dapatkanGps(onUpdate) {
    return new Promise(function (ok, gagal) {
      if (DEMO) return setTimeout(function () { ok(demoFix()); }, 700);
      var maks = (S.bundle && S.bundle.gpsKetepatanMaks) || 0, sasaran = maks ? Math.min(maks, 60) : 60;
      if (S.gps && Date.now() - S.gps.t < 15000 && S.gps.acc <= sasaran) return ok(S.gps);
      if (!navigator.geolocation) return gagal(new Error('Telefon ini tidak menyokong lokasi GPS. Minta pentadbir merekod kehadiran anda.'));
      var terbaik = null, siap = false, wid = null;
      var tamat = function () {
        if (siap) return; siap = true; navigator.geolocation.clearWatch(wid); clearTimeout(tm);
        if (!terbaik) return gagal(new Error('Lokasi tidak dapat dikesan. Pergi ke kawasan terbuka atau tunggu sebentar, kemudian cuba lagi.'));
        if (maks && terbaik.acc > maks) return gagal(new Error('Bacaan GPS kurang tepat (±' + Math.round(terbaik.acc) + ' m, had ±' + maks + ' m). Hidupkan Lokasi "ketepatan tinggi", pergi dekat tingkap atau kawasan terbuka, kemudian cuba lagi.'));
        S.gps = terbaik; ok(terbaik);
      };
      wid = navigator.geolocation.watchPosition(function (pos) {
        var f = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy, t: Date.now() };
        if (!terbaik || f.acc < terbaik.acc) terbaik = f;
        if (onUpdate) onUpdate(Math.round(terbaik.acc), sasaran);
        if (terbaik.acc <= sasaran) tamat();
      }, function (err) {
        if (terbaik || siap) return; siap = true; navigator.geolocation.clearWatch(wid); clearTimeout(tm);
        gagal(new Error(err.code === 1
          ? 'Akses lokasi ditolak. Benarkan Lokasi untuk aplikasi ini (ketik ikon kunci di sebelah alamat › Permissions › Location › Allow), kemudian cuba lagi.'
          : 'Lokasi tidak dapat dikesan. Hidupkan GPS telefon, pergi ke kawasan terbuka, kemudian cuba lagi.'));
      }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
      var tm = setTimeout(tamat, 12000);
    });
  }

  /* ---------------- Aliran daftar masuk / keluar ---------------- */
  function mulaDaftar(jenis) {
    if (!navigator.onLine && !DEMO) return toast('Tiada sambungan internet. Rekod kehadiran memerlukan internet.');
    var sc = S.bundle.mySchedule;
    if (jenis === 'KELUAR' && sc && sc.working && sc.end) {
      var p = parts(kini()), awal = toMin(sc.end) - toMin(p.H + ':' + p.M);
      if (awal > 0) {
        return lembaran('Daftar keluar awal?',
          '<div class="stage"><div class="big warn">' + ic('clock') + '</div><h4>Waktu tamat hari ini ' + esc(sc.end) + '</h4>' +
          '<p>Anda akan keluar <b>' + (awal >= 60 ? Math.floor(awal / 60) + ' jam ' + (awal % 60) + ' minit' : awal + ' minit') + '</b> lebih awal. Daftar keluar hanya boleh dibuat sekali sehari.</p>' +
          '<div class="acts"><button class="btn ghost" data-tutup>Batal</button><button class="btn gold" id="yaKeluar">Ya, daftar keluar</button></div></div>',
          function (sh) { $('#yaKeluar', sh).onclick = function () { tutupSemua(); aliran(jenis); }; });
      }
    }
    aliran(jenis);
  }
  function aliran(jenis) {
    var b = S.bundle, langkah = [];
    if (b.kaedahDaftar === 'QR_GPS') langkah.push('qr');
    langkah.push('gps');
    if ((b.selfieMode || 'TIDAK') !== 'TIDAK') langkah.push('selfie');
    langkah.push('simpan');
    S.flow = { jenis: jenis, langkah: langkah, i: 0, qr: '', fix: null, selfie: '' };
    lembaran(jenis === 'MASUK' ? 'Daftar masuk' : 'Daftar keluar', '<div id="flow"></div>', null, function () { hentiKamera(); S.flow = null; });
    langkahSeterusnya();
  }
  function bar() {
    var f = S.flow; if (!f || f.langkah.length < 2) return '';
    return '<div class="steps">' + f.langkah.map(function (_, i) { return '<i class="' + (i < f.i ? 'done' : i === f.i ? 'on' : '') + '"></i>'; }).join('') + '</div>';
  }
  function isiFlow(h) { var el = $('#flow'); if (el) el.innerHTML = bar() + h; return el; }
  function langkahSeterusnya() {
    var f = S.flow; if (!f) return;
    var l = f.langkah[f.i];
    if (l === 'qr') return langkahQr();
    if (l === 'gps') return langkahGps();
    if (l === 'selfie') return langkahSelfie();
    if (l === 'simpan') return langkahSimpan();
  }
  function maju() { if (S.flow) { S.flow.i++; langkahSeterusnya(); } }
  function ralatFlow(m, ulang) {
    vibrate([40, 60, 40]);
    var el = isiFlow('<div class="stage"><div class="big err">' + ic('alert') + '</div><h4>Belum berjaya</h4><p>' + esc(m) + '</p>' +
      '<div class="acts"><button class="btn ghost" data-tutup>Tutup</button><button class="btn" id="ulang">' + ic('refresh') + 'Cuba lagi</button></div></div>');
    if (el) $('#ulang', el).onclick = ulang;
  }

  function langkahGps() {
    var el = isiFlow('<div class="stage"><div class="big ping">' + ic('pin') + '</div><h4>Mengesahkan lokasi anda</h4><p>Pastikan GPS telefon dihidupkan. Ini mengambil beberapa saat.</p><span class="acc" id="accTx" hidden></span></div>');
    if (!el) return;
    dapatkanGps(function (a, sasaran) {
      var t = $('#accTx'); if (t) { t.hidden = false; t.textContent = 'Ketepatan ±' + a + ' m' + (a > sasaran ? ' · menunggu lebih tepat…' : ''); }
    }).then(function (fix) { if (!S.flow) return; S.flow.fix = fix; maju(); })
      .catch(function (e) { if (S.flow) ralatFlow(e.message, langkahGps); });
  }

  function langkahSimpan() {
    var f = S.flow;
    isiFlow('<div class="stage"><div class="big"><span class="spin"></span></div><h4>Menyimpan kehadiran</h4><p>Masa dan lokasi disahkan oleh pelayan sekolah.</p></div>');
    var fn = f.jenis === 'MASUK' ? 'checkIn' : 'checkOut';
    api(fn, f.qr || '', f.fix.lat, f.fix.lng, f.selfie || '', peranti(f.fix.acc)).then(function (r) {
      if (!S.flow) return;
      if (r.ok) {
        S.bundle.myAttendanceToday = r.data;
        tutupSemua(); kejayaan(f.jenis, r.data); lukisUtama();
        setTimeout(function () { muatSemula(true); }, 1500);
        return;
      }
      if (/^DUPLICATE_/.test(r.code || '')) {
        tutupSemua(); toast(r.message); muatSemula(true); return;
      }
      if (r.code === 'INVALID_QR' && f.langkah.indexOf('qr') !== -1) { f.qr = ''; return ralatFlow(r.message, function () { f.i = 0; langkahSeterusnya(); }); }
      ralatFlow(r.message || 'Kehadiran tidak dapat direkod.', function () { f.i = f.langkah.indexOf('gps'); langkahSeterusnya(); });
    }).catch(function (e) {
      if (e.senyap || !S.flow) return;
      ralatFlow(e.message + ' Jika rekod sudah dihantar, aplikasi akan memaparkannya selepas dimuat semula.', function () { langkahSimpan(); });
    });
  }

  function kejayaan(jenis, r) {
    vibrate([60, 50, 120]);
    var masuk = jenis === 'MASUK', lewat = masuk && r.STATUS === 'LEWAT';
    var t = String((masuk ? r.CHECK_IN : r.CHECK_OUT) || '');
    var p = parts(kini());
    var li = [];
    if (masuk) {
      li.push([lewat ? 'clock' : 'check', r.STATUS === 'LEWAT' ? 'Lewat ' + r.LATE_MINUTES + ' minit daripada waktu mula ' + (r.schedStart || '') + '.'
        : r.STATUS === 'URUSAN_RASMI' ? 'Hari ini bukan hari bekerja biasa. Rekod ditanda urusan rasmi.'
          : 'Tepat waktu' + (r.schedStart ? '. Waktu mula ' + r.schedStart + '.' : '.')]);
      if (r.duty) li.push(['brief', 'Tugas hari ini: ' + r.duty + '.']);
    } else {
      var m = toMin(r.CHECK_OUT) - toMin(r.CHECK_IN);
      if (isFinite(m) && m >= 0) li.push(['clock', 'Tempoh di sekolah ' + Math.floor(m / 60) + ' jam ' + (m % 60) + ' minit.']);
      if (Number(r.EARLY_OUT_MINUTES) > 0) li.push(['info', 'Keluar ' + r.EARLY_OUT_MINUTES + ' minit sebelum waktu tamat ' + (r.schedEnd || '') + '.']);
    }
    li.push(['shield', 'Lokasi disahkan' + (isFinite(Number(r.DISTANCE_M)) && r.DISTANCE_M !== '' ? ' · ' + r.DISTANCE_M + ' m dari pusat sekolah' : '') + '.']);
    if (r.deviceFlags && r.deviceFlags.indexOf('PERANTI_DIKONGSI') !== -1) li.push(['alert', 'Peranti ini pernah digunakan oleh staf lain. Pentadbir dimaklumkan.']);
    var d = document.createElement('div');
    d.className = 'win' + (lewat ? ' late' : '');
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-live', 'assertive');
    d.innerHTML = '<div class="pnl"><div class="badge">' + ic(lewat ? 'clock' : 'check') + '</div>' +
      '<h2>' + (masuk ? 'DAFTAR MASUK BERJAYA' : 'DAFTAR KELUAR BERJAYA') + '</h2>' +
      '<div class="t">' + esc(t.slice(0, 5)) + '<s>' + esc(t.slice(6, 8)) + '</s></div>' +
      '<div class="d">' + tarikhPanjang(p) + '</div>' +
      '<span class="pill ' + (masuk ? esc(r.STATUS) : 'SELESAI') + '">' + esc(masuk ? (STATUS[r.STATUS] || r.STATUS) : 'Selesai') + (lewat ? ' · ' + esc(r.LATE_MINUTES) + ' min' : '') + '</span>' +
      '<ul>' + li.map(function (x) { return '<li>' + ic(x[0]) + '<span>' + esc(x[1]) + '</span></li>'; }).join('') + '</ul>' +
      '<div class="sp"></div><button class="btn" id="winOk">' + (masuk ? 'Selamat bertugas' : 'Terima kasih') + '</button></div>';
    document.body.appendChild(d);
    $('#winOk', d).onclick = function () { d.remove(); };
  }

  /* ---------------- Langkah QR ---------------- */
  function kodDari(teks) { var t = String(teks || '').trim(), m = t.toUpperCase().match(/SKKG-[A-Z0-9]{4,}/); return m ? m[0] : t.toUpperCase(); }
  function langkahQr() {
    var el = isiFlow('<div class="cam" id="cam"><video id="vid" playsinline muted autoplay></video><div class="fr"></div><div class="ln"></div></div>' +
      '<p class="camtip" id="camTip">Halakan kamera ke kod QR rasmi sekolah di kaunter.</p>' +
      '<div class="manual"><input class="inp" id="kodM" placeholder="SKKG-XXXXXXXX" autocapitalize="characters" autocomplete="off"><button class="btn" id="kodGo">Sahkan</button></div>');
    if (!el) return;
    var guna = function (kod) { if (!S.flow || !kod) return; vibrate(60); hentiKamera(); S.flow.qr = kodDari(kod); maju(); };
    $('#kodGo', el).onclick = function () { guna($('#kodM').value); };
    $('#kodM', el).onkeydown = function (e) { if (e.key === 'Enter') guna(this.value); };
    bukaKamera('environment', $('#vid', el)).then(function (v) { imbasLoop(v, guna); })
      .catch(function (e) { var t = $('#camTip'); if (t) t.innerHTML = '<b>' + esc(mesejKamera(e)) + '</b><br>Taip kod di bawah gambar QR pada poster.'; });
  }
  function bukaKamera(arah, v) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject({ name: 'NotSupported' });
    return navigator.mediaDevices.getUserMedia({ video: { facingMode: arah, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false }).then(function (st) {
      if (!S.flow) { st.getTracks().forEach(function (t) { t.stop(); }); throw { name: 'Ditutup' }; }
      S.cam = st; v.srcObject = st; return v.play().then(function () { return v; }, function () { return v; });
    });
  }
  function hentiKamera() { if (S.cam) { S.cam.getTracks().forEach(function (t) { t.stop(); }); S.cam = null; } }
  function mesejKamera(e) {
    var n = (e && e.name) || '';
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'Akses kamera ditolak. Benarkan Camera untuk aplikasi ini dalam tetapan pelayar.';
    if (n === 'NotReadableError' || n === 'AbortError') return 'Kamera sedang digunakan aplikasi lain.';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Kamera tidak dijumpai.';
    return 'Kamera tidak dapat dibuka.';
  }
  var jsqrMuat = null;
  function muatJsQR() {
    if (window.jsQR) return Promise.resolve(window.jsQR);
    if (!jsqrMuat) jsqrMuat = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'vendor/jsQR.js'; s.onload = function () { ok(window.jsQR); }; s.onerror = no; document.head.appendChild(s); });
    return jsqrMuat;
  }
  function imbasLoop(v, guna) {
    var det = null;
    try { if ('BarcodeDetector' in window) det = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { det = null; }
    var cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true }), jq = null;
    if (!det) muatJsQR().then(function (f) { jq = f; }).catch(function () {});
    var sibuk = false;
    var langkah = function () {
      if (!S.cam || !S.flow) return;
      if (sibuk || v.readyState < 2) return requestAnimationFrame(langkah);
      sibuk = true;
      var selesai = function (kod) { sibuk = false; if (kod) guna(kod); else setTimeout(function () { requestAnimationFrame(langkah); }, 120); };
      if (det) { det.detect(v).then(function (r) { selesai(r && r[0] && r[0].rawValue); }).catch(function () { det = null; muatJsQR().then(function (f) { jq = f; }); selesai(''); }); return; }
      if (!jq) return selesai('');
      var w = 480, h = Math.round(480 * v.videoHeight / v.videoWidth) || 480; cv.width = w; cv.height = h;
      cx.drawImage(v, 0, 0, w, h);
      var r = jq(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
      selesai(r && r.data);
    };
    requestAnimationFrame(langkah);
  }

  /* ---------------- Langkah swafoto ---------------- */
  function langkahSelfie() {
    var wajib = S.bundle.selfieMode === 'WAJIB';
    var el = isiFlow('<div class="cam selfie" id="cam"><video id="vid" playsinline muted autoplay></video><div class="fr"></div></div>' +
      '<p class="camtip">Swafoto ' + (wajib ? 'diperlukan' : 'pilihan') + ' sebagai bukti. Gambar kecil disimpan sementara dan dipadam automatik.</p>' +
      '<div class="stage" style="padding-top:0"><div class="acts" id="sfAct"><button class="btn gold" id="sfAmbil">' + ic('camera') + 'Ambil swafoto</button>' + (wajib ? '' : '<button class="btn ghost" id="sfLangkau">Langkau</button>') + '</div></div>' +
      '<input type="file" accept="image/*" capture="user" id="sfFail" hidden>');
    if (!el) return;
    var lk = $('#sfLangkau', el); if (lk) lk.onclick = function () { hentiKamera(); S.flow.selfie = ''; maju(); };
    var v = $('#vid', el);
    var keCanvas = function (src, sw, sh, mirror) {
      var c = document.createElement('canvas'); c.width = c.height = 160; var x = c.getContext('2d'), s = Math.min(sw, sh);
      if (mirror) { x.translate(160, 0); x.scale(-1, 1); }
      x.drawImage(src, (sw - s) / 2, (sh - s) / 2, s, s, 0, 0, 160, 160);
      return c.toDataURL('image/jpeg', 0.6);
    };
    var semak = function (data) {
      hentiKamera();
      $('#cam').innerHTML = '<img src="' + data + '" alt="Swafoto anda">';
      $('#sfAct').innerHTML = '<button class="btn ghost" id="sfSemula">Ambil semula</button><button class="btn gold" id="sfGuna">' + ic('check') + 'Guna gambar</button>';
      $('#sfSemula').onclick = langkahSelfie;
      $('#sfGuna').onclick = function () { S.flow.selfie = data; maju(); };
    };
    var fail = $('#sfFail', el);
    fail.onchange = function () {
      var f = fail.files && fail.files[0]; if (!f) return;
      var img = new Image(); img.onload = function () { semak(keCanvas(img, img.naturalWidth, img.naturalHeight, false)); URL.revokeObjectURL(img.src); };
      img.src = URL.createObjectURL(f);
    };
    bukaKamera('user', v).then(function () {
      $('#sfAmbil').onclick = function () { semak(keCanvas(v, v.videoWidth, v.videoHeight, true)); };
    }).catch(function () { $('#sfAmbil').onclick = function () { fail.click(); }; });
  }

  /* ======================================================================
     REKOD
     ====================================================================== */
  function lukisRekod() {
    var p = parts(kini());
    if (!S.bulan) S.bulan = { y: p.y, m: p.m };
    var b = S.bulan, kini_ = b.y === p.y && b.m === p.m;
    $('#pg').innerHTML = kepala('<h1 class="pg">Rekod kehadiran</h1><div class="mnav"><button id="mPrev" aria-label="Bulan sebelum">' + ic('chevL') + '</button><b>' + BULAN[b.m - 1] + ' ' + b.y + '</b><button id="mNext" aria-label="Bulan berikut" ' + (kini_ ? 'disabled' : '') + '>' + ic('chevR') + '</button></div>', 'slim') +
      '<div class="pg-body"><div class="tiles" id="tiles">' + tileHtml(null) + '</div><div class="sec">Harian</div><div class="days" id="days"><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div></div></div>';
    $('#mPrev').onclick = function () { b.m--; if (b.m < 1) { b.m = 12; b.y--; } lukisRekod(); };
    $('#mNext').onclick = function () { if (kini_) return; b.m++; if (b.m > 12) { b.m = 1; b.y++; } lukisRekod(); };
    var key = b.y + '-' + (b.m < 10 ? '0' : '') + b.m;
    var isi = function (rows) { if (S.tab !== 'rekod' || !$('#days')) return; $('#tiles').innerHTML = tileHtml(rows); $('#days').innerHTML = senaraiHtml(rows); };
    if (S.rekod[key] && !kini_) return isi(S.rekod[key]);
    if (S.rekod[key]) isi(S.rekod[key]);
    api('getMyAttendance', key + '-01', key + '-31').then(function (r) {
      if (!r.ok) { $('#days').innerHTML = '<div class="empty">' + ic('alert') + '<div>' + esc(r.message) + '</div></div>'; return; }
      S.rekod[key] = (r.data || []).slice().sort(function (a, c) { return String(c.DATE).localeCompare(String(a.DATE)); });
      isi(S.rekod[key]);
    }).catch(function (e) { if (!e.senyap && $('#days')) $('#days').innerHTML = '<div class="empty">' + ic('wifiOff') + '<div>' + esc(e.message) + '</div></div>'; });
  }
  function tileHtml(rows) {
    var v = function (x) { return rows ? x : '—'; };
    var hadir = 0, lewat = 0, sumIn = 0, nIn = 0, minit = 0;
    (rows || []).forEach(function (r) {
      if (r.CHECK_IN) { hadir++; var m = toMin(r.CHECK_IN); if (isFinite(m)) { sumIn += m; nIn++; } }
      if (r.STATUS === 'LEWAT') lewat++;
      var t = toMin(r.CHECK_OUT) - toMin(r.CHECK_IN); if (isFinite(t) && t > 0) minit += t;
    });
    var purata = nIn ? Math.round(sumIn / nIn) : NaN;
    var pf = isFinite(purata) ? (Math.floor(purata / 60) < 10 ? '0' : '') + Math.floor(purata / 60) + ':' + (purata % 60 < 10 ? '0' : '') + (purata % 60) : '--:--';
    return '<div class="tile"><div class="l"><i style="background:var(--ok)"></i>Hari hadir</div><div class="v">' + v(hadir) + '<small>hari</small></div></div>' +
      '<div class="tile"><div class="l"><i style="background:var(--gold-500)"></i>Lewat</div><div class="v">' + v(lewat) + '<small>kali</small></div></div>' +
      '<div class="tile"><div class="l"><i style="background:var(--navy-500)"></i>Purata masuk</div><div class="v">' + v(pf) + '</div></div>' +
      '<div class="tile"><div class="l"><i style="background:#7E22CE"></i>Jumlah jam</div><div class="v">' + v(Math.floor(minit / 60)) + '<small>jam</small></div></div>';
  }
  function senaraiHtml(rows) {
    if (!rows.length) return '<div class="empty">' + ic('cal') + '<div>Tiada rekod kehadiran bagi bulan ini.</div></div>';
    return rows.map(function (r) {
      var a = String(r.DATE || '').split('-'), wd = a.length === 3 ? new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])).getUTCDay() : 0;
      var st = r.STATUS || (r.CHECK_IN ? 'HADIR' : '');
      var nota = st === 'LEWAT' && r.LATE_MINUTES ? 'Lewat ' + r.LATE_MINUTES + ' minit' : r.CHECK_IN && r.CHECK_OUT ? 'Tempoh ' + tempoh(r.CHECK_IN, r.CHECK_OUT) : r.CHECK_IN ? 'Belum daftar keluar' : (r.REMARKS || '');
      return '<div class="day"><div class="dn"><b>' + (+a[2] || '') + '</b><span>' + HARI_P[wd] + '</span></div>' +
        '<div class="tt"><div class="r"><span class="' + (r.CHECK_IN ? '' : 'no') + '">' + hm(r.CHECK_IN) + '</span>' + ic('chevR') + '<span class="' + (r.CHECK_OUT ? '' : 'no') + '">' + hm(r.CHECK_OUT) + '</span></div><small>' + esc(nota) + '</small></div>' +
        (st ? '<span class="pill ' + esc(st) + '">' + esc(STATUS[st] || st) + '</span>' : '') + '</div>';
    }).join('');
  }

  /* ======================================================================
     PROFIL
     ====================================================================== */
  function lukisProfil() {
    var u = S.bundle.session.user, hub = (S.bundle.session.hub) || (S.info && S.info.hub) || '';
    var ingat = !!ls.get(K.MYKAD);
    var dv = S.dev || {};
    $('#pg').innerHTML = kepala('<h1 class="pg">Profil</h1><div class="pgsub">Akaun & tetapan aplikasi</div>', 'slim') +
      '<div class="pg-body"><div class="card prof"><div class="av">' + esc(inisial(u.name)) + '</div><h3>' + esc(u.name) + '</h3><p>' + esc(u.position || '') + '</p><span class="role">' + esc(PERANAN[u.role] || u.role) + '</span></div>' +
      '<div class="sec">Maklumat</div><div class="rows">' +
      baris('card', 'No. MyKad', u.mykad || topeng(ls.get(K.MYKAD)) || '—') +
      baris('phone', 'Peranti ini', [dv.device, dv.os].filter(Boolean).join(' · ') || '—') +
      baris('shield', 'Kaedah daftar', S.bundle.kaedahDaftar === 'QR_GPS' ? 'Imbas kod QR + lokasi GPS' : 'Lokasi GPS (satu ketukan)') +
      '</div><div class="sec">Tetapan</div><div class="rows">' +
      '<label class="row"><span class="ic">' + ic('key') + '</span><span class="tx"><b>Ingat No. MyKad</b><span>Hanya taip PIN pada kali seterusnya</span></span><span class="sw"><input type="checkbox" id="swIngat" ' + (ingat ? 'checked' : '') + '><i></i></span></label>' +
      (pasangTersedia() ? '<button class="row" id="rPasang"><span class="ic">' + ic('download') + '</span><span class="tx"><b>Pasang aplikasi</b><span>Tambah Hadir SKKG ke skrin utama</span></span>' + ic('chevR') + '</button>' : '') +
      (hub ? '<a class="row" href="' + esc(hub) + '" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><span class="ic">' + ic('key') + '</span><span class="tx"><b>Tukar PIN</b><span>Melalui Portal SSO</span></span>' + ic('ext') + '</a>' : '') +
      (C.API_URL ? '<a class="row" href="' + esc(C.API_URL) + '" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><span class="ic">' + ic('ext') + '</span><span class="tx"><b>Sistem penuh</b><span>Cuti, pergerakan, laporan & pentadbiran</span></span>' + ic('ext') + '</a>' : '') +
      '<button class="row" id="rSegar"><span class="ic">' + ic('refresh') + '</span><span class="tx"><b>Muat semula data</b><span>Ambil status terkini daripada pelayan</span></span>' + ic('chevR') + '</button>' +
      '</div><div class="rows" style="margin-top:14px"><button class="row danger" id="rKeluar"><span class="ic">' + ic('keluar') + '</span><span class="tx"><b>Log keluar</b><span>Tamatkan sesi pada telefon ini</span></span></button></div>' +
      '<p class="ver">Hadir SKKG v' + esc(VERSI) + (DEMO ? ' · Mod demo' : '') + '<br>ID peranti ' + esc(String(dv.id || '—').slice(4, 12)) + '</p></div>';
    $('#swIngat').onchange = function () {
      if (this.checked && !/^\d{12}$/.test(S.mykad)) { this.checked = false; toast('Log keluar, kemudian log masuk semula dengan pilihan "Ingat No. MyKad".'); return; }
      if (this.checked) { ls.set(K.MYKAD, S.mykad || ''); ls.set(K.NAMA, u.name); toast('No. MyKad akan diingat pada telefon ini.'); }
      else { ls.set(K.MYKAD, null); ls.set(K.NAMA, null); toast('No. MyKad tidak lagi diingat.'); }
    };
    var rp = $('#rPasang'); if (rp) rp.onclick = pasang;
    $('#rSegar').onclick = function () { toast('Memuat semula…'); muatSemula().then(function () { if (S.tab === 'profil') toast('Data terkini dimuatkan.'); }); };
    $('#rKeluar').onclick = function () {
      lembaran('Log keluar?', '<div class="stage"><div class="big">' + ic('keluar') + '</div><h4>Tamatkan sesi?</h4><p>' + (ls.get(K.MYKAD) ? 'No. MyKad anda kekal diingat. Masukkan PIN untuk masuk semula.' : 'Anda perlu memasukkan No. MyKad dan PIN untuk masuk semula.') + '</p>' +
        '<div class="acts"><button class="btn ghost" data-tutup>Batal</button><button class="btn danger" id="yaLK">Log keluar</button></div></div>',
        function (sh) { $('#yaLK', sh).onclick = function () { api('logout').catch(function () {}); S.tab = 'utama'; if (!ls.get(K.MYKAD)) S.mykad = ''; kunci(''); }; });
    };
  }
  function baris(i, t, s) { return '<div class="row"><span class="ic">' + ic(i) + '</span><span class="tx"><b>' + esc(t) + '</b><span>' + esc(s) + '</span></span></div>'; }

  /* ======================================================================
     KOMPONEN: LEMBARAN, TOAST, SPLASH
     ====================================================================== */
  function lembaran(tajuk, isi, ikat, bilaTutup) {
    tutupSemua();
    var ov = document.createElement('div');
    ov.className = 'ov'; ov.id = 'ov';
    ov.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(tajuk) + '"><div class="hdl"></div><div class="sh"><h3>' + esc(tajuk) + '</h3><button data-tutup aria-label="Tutup">' + ic('x') + '</button></div>' + isi + '</div>';
    ov._tutup = bilaTutup;
    ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('[data-tutup]')) tutupSemua(); });
    document.body.appendChild(ov);
    if (ikat) ikat(ov);
    return ov;
  }
  function tutupSemua() { var o = document.getElementById('ov'); if (o) { if (o._tutup) o._tutup(); o.remove(); } hentiKamera(); }
  var tTm = null;
  function toast(m, aksi, fn) {
    var t = document.getElementById('toast'); if (t) t.remove(); clearTimeout(tTm);
    if (!m) return;
    t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status');
    t.innerHTML = '<span>' + esc(m) + '</span>' + (aksi ? '<button>' + esc(aksi) + '</button>' : '');
    document.body.appendChild(t);
    if (aksi) t.querySelector('button').onclick = function () { t.remove(); fn(); };
    tTm = setTimeout(function () { if (t.parentNode) t.remove(); }, aksi ? 12000 : 4000);
  }
  function sembunyiSplash() { var s = document.getElementById('splash'); if (s && !s.classList.contains('hide')) { s.classList.add('hide'); setTimeout(function () { s.remove(); }, 400); } }

  /* ======================================================================
     PASANG (Add to Home Screen) & KEMAS KINI
     ====================================================================== */
  function standalone() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function ios() { return /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.MSStream; }
  function pasangTersedia() { return !standalone() && (!!S.installEvt || ios()); }
  function sepandukPasang() {
    var tutup = Number(ls.get(K.PASANG) || 0);
    if (!pasangTersedia() || Date.now() - tutup < 7 * 86400000) return '';
    return '<div class="install" id="install"><img src="icons/icon-192.png" alt=""><div><b>Pasang Hadir SKKG</b><span>Buka terus dari skrin utama telefon</span></div><button class="btn gold" id="instBtn">Pasang</button><button class="x" id="instX" aria-label="Tutup">' + ic('x') + '</button></div>';
  }
  function ikatPasang() {
    var b = $('#instBtn'); if (b) b.onclick = pasang;
    var x = $('#instX'); if (x) x.onclick = function () { ls.set(K.PASANG, Date.now()); var i = $('#install'); if (i) i.remove(); };
  }
  function pasang() {
    if (S.installEvt) {
      S.installEvt.prompt();
      S.installEvt.userChoice.then(function (c) { if (c.outcome === 'accepted') { S.installEvt = null; var i = $('#install'); if (i) i.remove(); } });
      return;
    }
    if (ios()) {
      lembaran('Pasang di iPhone', '<div class="stage"><div class="big">' + ic('download') + '</div><h4>Tambah ke Home Screen</h4>' +
        '<p>1. Buka halaman ini dalam <b>Safari</b>.<br>2. Ketik butang <b>Share</b> (petak dengan anak panah ke atas).<br>3. Pilih <b>Add to Home Screen</b>, kemudian <b>Add</b>.</p>' +
        '<div class="acts"><button class="btn" data-tutup>Faham</button></div></div>');
    }
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); S.installEvt = e;
    if (S.tab === 'utama' && $('#pg') && !$('#install') && S.bundle) lukisUtama();
  });
  window.addEventListener('appinstalled', function () { S.installEvt = null; var i = $('#install'); if (i) i.remove(); toast('Hadir SKKG telah dipasang pada skrin utama.'); });

  function daftarSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:' || Q.get('nosw') === '1') return;
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      var tawar = function (w) { toast('Versi baharu Hadir SKKG tersedia.', 'Muat semula', function () { w.postMessage('SKIP_WAITING'); }); };
      if (reg.waiting && navigator.serviceWorker.controller) tawar(reg.waiting);
      reg.addEventListener('updatefound', function () {
        var w = reg.installing; if (!w) return;
        w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) tawar(w); });
      });
      setInterval(function () { reg.update().catch(function () {}); }, 3600000);
    }).catch(function () { /* hos tanpa HTTPS */ });
    var dimuat = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (dimuat) return; dimuat = true; location.reload(); });
  }

  /* ======================================================================
     RANGKAIAN & KITARAN HAYAT
     ====================================================================== */
  function statusRangkaian() {
    var on = navigator.onLine, o = $('#offline'), n = $('#net');
    if (o) o.hidden = on;
    if (n) { n.className = 'net ' + (on ? '' : 'off'); n.innerHTML = '<i></i>' + (on ? 'Dalam talian' : 'Luar talian'); }
  }
  window.addEventListener('online', function () { statusRangkaian(); if (S.token) muatSemula(true); });
  window.addEventListener('offline', statusRangkaian);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hentiGps(); return; }
    if (!S.token) return;
    var a = Number(ls.get(K.AKTIF) || 0);
    if (Date.now() - a > REHAT_MS) { kunci('Sesi dikunci kerana tidak digunakan. Masukkan PIN untuk teruskan.'); return; }
    if (S.tab === 'utama' && S.bundle) { muatSemula(true); if (keadaan() !== 'SELESAI') mulaGps(); }
  });
  ['touchstart', 'keydown', 'click'].forEach(function (ev) {
    var last = 0;
    document.addEventListener(ev, function () { if (S.token && Date.now() - last > 30000) { last = Date.now(); tandaAktif(); } }, { passive: true });
  });

  /* ======================================================================
     MULA
     ====================================================================== */
  function mula() {
    sediaPeranti();
    daftarSW();
    var infoP = panggil('info', {}).then(function (r) { S.info = r; return r; }).catch(function () { S.info = null; });
    if (DEMO && Q.get('auto') === '1') { S.mykad = '900101031234'; simpanToken('demo-token'); mulaUtama(); return; }
    var t = tokenTersimpan();
    if (t) { S.token = t; S.mykad = ls.get(K.MYKAD) || ''; mulaUtama(); return; }
    ls.set(K.TOKEN, null);
    var m = ls.get(K.MYKAD);
    // Tunggu info pintu sebentar (≤1.5 s) supaya nota "Log Masuk Terus dimatikan" boleh dipaparkan
    Promise.race([infoP, new Promise(function (r) { setTimeout(r, 1500); })]).then(function () {
      if (m) { S.mykad = m; skrinPin(); } else skrinMykad();
    });
  }
  mula();
})();
