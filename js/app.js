/**
 * app.js — SKKG eHADIR (PWA) v1.2.0
 * Aplikasi telefon daftar masuk/keluar staf SK Kubang Gajah.
 * Pelayan: web app SKKG eHadir (Apps Script) melalui Pwa.gs (?aksi=pwa).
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

  var K = { MYKAD: 'hadir_mykad', NAMA: 'hadir_nama', TOKEN: 'hadir_token', AKTIF: 'hadir_aktif', DEV: 'hadir_dev_id', PASANG: 'hadir_pasang_tutup', TEMA: 'hadir_tema', BUNYI: 'hadir_bunyi', UMUM: 'hadir_umum_dibaca', BIO: 'hadir_bio' };
  var S = {
    token: null, bundle: null, set: {}, info: null, tab: 'utama', mykad: '', pin: '', ingat: true,
    gps: null, gpsWatch: null, gpsPerm: 'prompt', offset: 0, bulan: null, rekod: {}, installEvt: null,
    dev: null, flow: null, cam: null, tick: null, minggu: null, pilihTarikh: null,
    tangguh: {}, e1Tm: null, kec: null, kecTm: null, umumBuka: false   // v1.6
  };
  var HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
  var HARI_P = ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'];
  var BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
  var PERANAN = { SUPER_ADMIN: 'Super Admin', PENTADBIR: 'Pentadbir', ADMIN: 'Pembantu Tadbir Operasi', GURU: 'Guru', PPM: 'PPM' };
  /** v1.5.1: pelayan v4.9 ada peranan PPM sendiri. Pelayan lama: GURU berjawatan PPM masih dipaparkan sebagai PPM (ikut kata kunci jawatan). */
  function labelPeranan(u) {
    if (u && u.role === 'GURU' && padanPpm(u.position)) return 'PPM';
    return PERANAN[u && u.role] || (u && u.role) || '';
  }
  function padanPpm(pos) {
    var kata = String(tetapan('PWA_KATA_PPM', 'Pembantu Pengurusan Murid, PPM')).split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
    pos = String(pos || '').toLowerCase();
    return kata.some(function (k) { return k.length <= 4 ? new RegExp('\\b' + k.replace(/[^a-z0-9]/g, '') + '\\b').test(pos) : pos.indexOf(k) !== -1; });
  }
  var STATUS = { HADIR: 'Hadir', LEWAT: 'Lewat', CUTI: 'Cuti', URUSAN_RASMI: 'Urusan rasmi', KURSUS: 'Kursus', MESYUARAT: 'Mesyuarat', TIDAK_HADIR: 'Tidak hadir', SELESAI: 'Selesai' };

  /* ======================================================================
     UTILITI
     ====================================================================== */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var app = document.getElementById('app');
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.hd .rf'); if (b) segarSkrin(b); });   // v1.8: muat semula di kepala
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
  /** v1.2.2: saiz fon ikut panjang nama penuh. t = [[panjangMaks, px], ...] */
  function saizNama(n, t) { var l = String(n || '').trim().length; for (var i = 0; i < t.length; i++) if (l <= t[i][0]) return t[i][1]; return t[t.length - 1][1]; }
  function gayaNama(n, t) { return ' style="font-size:' + saizNama(n, t) + 'px"'; }
  var SZ_HELLO = [[16, 22], [22, 20], [30, 18], [40, 16], [999, 14.5]], SZ_WHO = [[22, 14.5], [32, 13.5], [999, 12.5]], SZ_PROF = [[22, 18], [32, 16.5], [42, 15], [999, 14]];
  function namaPendek(n) { return String(n || '').replace(/\s+(bin|binti|bt|b\.|a\/l|a\/p)\s.*$/i, '').trim() || n; }
  function hm(t) { if (!t) return '--:--'; var m = String(t).match(/(\d{1,2}):(\d{2})/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : String(t).slice(0, 5); } // v1.2.1: '9:01:05' → 09:01
  function toMin(t) { var a = String(t || '').split(':'); return a.length < 2 ? NaN : (+a[0]) * 60 + (+a[1]); }
  function tempoh(a, b) { var m = toMin(hm(b)) - toMin(hm(a)); if (!isFinite(m) || m < 0) return ''; return Math.floor(m / 60) + 'j ' + (m % 60) + 'm'; }
  /** v1.9: tempoh hari ini — masuk→keluar (atau →sekarang); jika masa tidak dapat dibaca, guna WORKING_HOURS dari pelayan */
  function tempohRekod(r, p) {
    var t = tempoh(r.CHECK_IN, r.CHECK_OUT || (p.H + ':' + p.M));
    if (t) return t;
    var j = parseFloat(r.WORKING_HOURS);
    if (r.CHECK_OUT && isFinite(j) && j > 0) { var m = Math.round(j * 60); return Math.floor(m / 60) + 'j ' + (m % 60) + 'm'; }
    return '0j 0m';
  }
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
  /** v1.2.3: ucapan salam ikut tetapan PWA_SALAM (ARAB / RUMI) */
  var SALAM_AR = '\u0627\u064e\u0644\u0633\u0651\u064e\u0644\u064e\u0627\u0645\u064f \u0639\u064e\u0644\u064e\u064a\u0652\u0643\u064f\u0645\u0652 \u0648\u064e\u0631\u064e\u062d\u0652\u0645\u064e\u0629\u064f \u0627\u0644\u0644\u0647\u0650 \u0648\u064e\u0628\u064e\u0631\u064e\u0643\u064e\u0627\u062a\u064f\u0647\u064f';
  function salamHtml() {
    return String(tetapan('PWA_SALAM', 'ARAB')).toUpperCase() === 'RUMI'
      ? '<small class="salam">Assalamualaikum warahmatullahi wabarakatuh</small>'
      : '<small class="salam ar" dir="rtl" lang="ar">' + SALAM_AR + '</small>';
  }
  function tarikhPanjang(p) { return HARI[p.wd] + ', ' + p.d + ' ' + BULAN[p.m - 1] + ' ' + p.y; }

  /* ---------------- Tarikh Hijrah (Umm al-Qura, boleh dilaras ±hari dalam config.js) ---------------- */
  var BULAN_H = ['Muharam', 'Safar', 'Rabiulawal', 'Rabiulakhir', 'Jamadilawal', 'Jamadilakhir', 'Rejab', 'Syaaban', 'Ramadan', 'Syawal', 'Zulkaedah', 'Zulhijah'];
  var fmtH = (function () {
    var cal = ['islamic-umalqura', 'islamic'];
    for (var i = 0; i < cal.length; i++) {
      try {
        var f = new Intl.DateTimeFormat('en-u-ca-' + cal[i] + '-nu-latn', { timeZone: TZ, day: 'numeric', month: 'numeric', year: 'numeric' });
        if (/islamic/.test(f.resolvedOptions().calendar)) return f;
      } catch (e) { /* cuba seterusnya */ }
    }
    return null;
  })();
  /** ds = 'yyyy-mm-dd' (tarikh Masihi tempatan) → '18 Jamadilakhir 1448H' */
  /** v1.2: tarikh Hijrah ikut jadual takwim JAKIM (disegerak oleh pelayan, tetapan HIJRAH_JADUAL). */
  function hijrahJakim(ds) {
    if (String(tetapan('HIJRAH_SUMBER', 'JAKIM')).toUpperCase() !== 'JAKIM') return '';
    var raw = tetapan('HIJRAH_JADUAL', '');
    if (!raw) return '';
    if (S._jhRaw !== raw) { S._jhRaw = raw; try { S._jh = JSON.parse(raw); } catch (e) { S._jh = null; } }
    var j = S._jh;
    if (!j || !j.mula || !j.mula.length || ds < j.mula[0][0] || ds > j.hingga) return '';
    var pilih = null;
    for (var i = 0; i < j.mula.length; i++) { if (j.mula[i][0] <= ds) pilih = j.mula[i]; else break; }
    if (!pilih) return '';
    var a = String(ds).split('-'), b = String(pilih[0]).split('-');
    var hk = Math.round((Date.UTC(+a[0], +a[1] - 1, +a[2]) - Date.UTC(+b[0], +b[1] - 1, +b[2])) / 864e5) + 1;
    var bl = parseInt(String(pilih[1]).slice(5, 7), 10), th = parseInt(String(pilih[1]).slice(0, 4), 10);
    if (hk < 1 || hk > 30 || !(bl >= 1 && bl <= 12)) return '';
    return hk + ' ' + BULAN_H[bl - 1] + ' ' + th + 'H';
  }
  function hijrah(ds) {
    if (!ds || tetapan('PWA_HIJRAH', 'YA') === 'TIDAK') return '';
    var dj = hijrahJakim(ds);
    if (dj) return dj;
    if (!fmtH) return '';
    var a = String(ds).split('-'), laras = Number(tetapan('PWA_HIJRAH_LARAS', C.HIJRAH_LARAS || 0)) || 0;
    var d = new Date(Date.UTC(+a[0], +a[1] - 1, +a[2] + laras, 4));   // 12:00 waktu Malaysia
    var o = {}; fmtH.formatToParts(d).forEach(function (x) { o[x.type] = x.value; });
    var m = parseInt(o.month, 10), hy = parseInt(String(o.year || o.relatedYear || '').replace(/\D/g, ''), 10);
    if (!(m >= 1 && m <= 12) || !hy) return '';
    return parseInt(o.day, 10) + ' ' + BULAN_H[m - 1] + ' ' + hy + 'H';
  }
  function jamHtml(p) { return p.H + '<i class="col">:</i>' + p.M + '<s>' + p.S + '</s>'; }
  function tarikhHtml(p) { var h = hijrah(p.ds); return '<b>' + HARI[p.wd] + '</b><span>' + p.d + ' ' + BULAN[p.m - 1] + ' ' + p.y + '</span>' + (h ? '<em>' + h + '</em>' : ''); }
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
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
    bell: '<path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    grid: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    wa: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8.1 19z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .9a4 4 0 0 1-2.8-2.8l.9-1-1-2z"/>',
    swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h13a4 4 0 0 1 4 4"/><path d="m17 20 4-4-4-4"/><path d="M21 16H8a4 4 0 0 1-4-4"/>',
    speaker: '<path d="M3 10v4a1 1 0 0 0 1 1h2l5 4V5L6 9H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
    list: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1.2"/><circle cx="4" cy="12" r="1.2"/><circle cx="4" cy="18" r="1.2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    fp: '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M9 6.8a6 6 0 0 1 9 5.2v2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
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
  /** v1.8.1: pelayan lambat (cth Apps Script "sejuk" pada awal pagi) → cuba sekali lagi secara automatik,
   *  HANYA untuk permintaan yang selamat diulang (baca sahaja & log masuk). Daftar masuk/keluar & simpan tidak diulang. */
  var CUBA_SEMULA_FN = /^(get|senarai|list|cari)/i;
  function bolehUlang(op, data) {
    return op === 'info' || op === 'masuk' || op === 'bio' || (op === 'api' && CUBA_SEMULA_FN.test(String((data || {}).fn || '')));
  }
  function panggil(op, data) {
    if (DEMO) return window.HADIR_DEMO.handle(op, data || {});
    if (!bolehUlang(op, data)) return panggilSekali(op, data, 35000);
    return panggilSekali(op, data, 25000).catch(function (e) {
      if (!e || !e.rangkaian || (e.kod !== 'MASA_TAMAT' && e.kod !== 'RANGKAIAN') || !navigator.onLine) throw e;
      try { toast('Pelayan lambat. Mencuba semula…'); } catch (x) {}
      return new Promise(function (ok) { setTimeout(ok, 1200); }).then(function () { return panggilSekali(op, data, 40000); });
    });
  }
  function panggilSekali(op, data, ms) {
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var tm = setTimeout(function () { if (ctl) ctl.abort(); }, ms);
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
      '<div class="brand"><img src="icons/crest.png" alt="Logo SK Kubang Gajah"><h1>SKKG eHadir</h1><div class="sub">Sistem Keberadaan Guru &amp; Staff</div><div class="sch">Sekolah Kebangsaan Kubang Gajah</div></div>' +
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
    var diingat = ls.get(K.MYKAD) === S.mykad;
    var nama = diingat ? (ls.get(K.NAMA) || '') : '';   // v1.9.1: nama tersimpan hanya untuk No. MyKad yang sama (selepas Tukar)
    kulitLogin(
      '<h2>' + (diingat && nama ? 'Selamat kembali' : 'Masukkan PIN') + '</h2><p class="lead">PIN 6 digit Portal SSO anda.</p>' + notaPintu() +
      '<div class="who"><div class="av">' + (nama ? esc(inisial(nama)) : ic('user')) + '</div><div><b' + (nama ? gayaNama(nama, SZ_WHO) : '') + '>' + esc(nama || 'No. MyKad') + '</b><span>' + esc(topeng(S.mykad)) + '</span></div>' +
      '<button id="tukar">Tukar</button></div>' +
      '<div class="dots" id="dots" aria-label="PIN">' + '<i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      '<div class="msg ' + (mesej ? 'err' : '') + '" id="msg">' + esc(mesej || '') + '</div>' +
      '<div class="keypad" id="kp">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button data-k="' + n + '">' + n + '</button>'; }).join('') +
      '<button class="fn" data-k="x">Padam</button><button data-k="0">0</button><button class="fn" data-k="b" aria-label="Undur">' + ic('back') + '</button>' +
      '</div>'
    );
    $('#tukar').onclick = function () { S.mykad = ''; skrinMykad(); };
    $('#kp').onclick = function (e) { var t = e.target.closest('button'); if (!t) return; if (t.getAttribute('data-k') === 'bio') { mulaBio(); return; } tekan(t.getAttribute('data-k')); };
    pasangKunciBio();   // v1.7: cap jari / Face ID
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
    muatKebSaya();
    muatReliefSaya();
  }
  function muatSemula(senyapkan) {
    return api('getDashboardBundle').then(function (r) {
      if (r.ok && r.data && r.data.session) { terimaBundle(r.data); if (S.tab === 'utama') lukisUtama(); return true; }
      if (!senyapkan) toast(r.message || 'Tidak dapat memuat semula.');
      return false;
    }).catch(function (e) { if (!e.senyap && !senyapkan) toast(e.message); return false; });
  }

  function binaKerangka() {
    app.innerHTML =
      '<div class="offline" id="offline" hidden>' + ic('wifiOff') + ' Tiada sambungan internet</div>' +
      '<main id="pg"></main>' +
      '<nav class="nav" aria-label="Navigasi">' +
      '<button data-t="utama">' + ic('home') + 'Utama</button>' +
      '<button data-t="rekod">' + ic('cal') + 'Rekod</button>' +
      (bolehKeb() ? '<button data-t="keb">' + ic('brief') + 'Keberadaan</button>' : '') +
      (bolehRelief() ? '<button data-t="relief">' + ic('grid') + 'Relief</button>' : '') +
      '<button data-t="profil">' + ic('user') + 'Profil</button></nav>';
    app.querySelector('.nav').style.gridTemplateColumns = 'repeat(' + app.querySelectorAll('.nav button').length + ',1fr)';
    app.querySelector('.nav').onclick = function (e) { var b = e.target.closest('button'); if (b) pergi(b.getAttribute('data-t')); };
    statusRangkaian();
    if (S.tab === 'keb' && !bolehKeb()) S.tab = 'utama';
    if (S.tab === 'relief' && !bolehRelief()) S.tab = 'utama';
    pergi(S.tab || 'utama');
    sembunyiSplash();
    notisPrivasi();
  }
  function pergi(t) {
    S.tab = t;
    var pgx = $('#pg'); if (pgx) pgx.onclick = null;
    var tn = (t === 'tetapan' || t === 'lapbulan' || t === 'bukukec') ? 'profil' : t === 'rekkeb' ? 'keb' : t;
    Array.prototype.forEach.call(app.querySelectorAll('.nav button'), function (b) { b.classList.toggle('on', b.getAttribute('data-t') === tn); });
    hentiJam(); if (t !== 'utama') { hentiGps(); hentiE1(); }
    if (t === 'utama') lukisUtama(); else if (t === 'rekod') lukisRekod(); else if (t === 'keb') lukisKeb(); else if (t === 'rekkeb') lukisRekKeb(); else if (t === 'relief') lukisRelief(); else if (t === 'tetapan') lukisTetapan(); else if (t === 'lapbulan') lukisLapBulan(); else if (t === 'bukukec') lukisBukuKec(); else lukisProfil();
    window.scrollTo(0, 0);
    var pg = $('#pg'); if (pg) { pg.classList.remove('enter'); void pg.offsetWidth; pg.classList.add('enter'); setTimeout(function () { pg.classList.remove('enter'); }, 600); }
  }
  function kepala(isi, cls) {
    return '<header class="hd ' + (cls || '') + '"><div class="top"><img src="icons/crest.png" alt=""><div class="t"><b>SKKG eHadir</b><span>SK Kubang Gajah</span></div>' +
      '<div class="net ' + (navigator.onLine ? '' : 'off') + '" id="net"><i></i>' + (navigator.onLine ? 'Dalam talian' : 'Luar talian') + '</div>' +
      (S.bundle ? '<button class="rf" type="button" aria-label="Muat semula data" title="Muat semula">' + ic('refresh') + '</button>' : '') + '</div>' + isi + '</header>';   // v1.8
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
    var kebHariIni = kebUntuk(p.ds), kebPenuh = !!(kebHariIni && !kebHariIni.MASA_MULA && kebHariIni.KATEGORI !== 'DALAM' && st === 'MASUK');   // v1.8: tugas dalam sekolah → daftar masuk kekal
    var jadual = '<div class="sched">' + ic('clock') + '<span>Waktu kerja <b>belum ditetapkan</b></span></div>';   // v1.9: baris sentiasa dipapar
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
      var lbl = st === 'MASUK' ? ['masuk', 'Daftar Masuk', 'Sentuh untuk rekod', 'in'] : st === 'KELUAR' ? ['keluar', 'Daftar Keluar', 'Sentuh untuk rekod', 'out'] : ['check', 'Selesai', 'Hari ini direkod', 'done'];
      aksi = '<div class="actwrap"><button class="act ' + lbl[3] + '" id="act" aria-label="' + (st === 'SELESAI' ? 'Kehadiran hari ini selesai' : 'Daftar ' + st.toLowerCase()) + '"><svg class="prog" viewBox="0 0 212 212" aria-hidden="true"><circle class="trk" cx="106" cy="106" r="101"/><circle class="arc" cx="106" cy="106" r="101" pathLength="100" stroke-dasharray="' + (kemajuan() * 100).toFixed(1) + ' 100"/></svg><span class="core">' + (st === 'SELESAI' ? ic('check') : cap()) + '<b>' + lbl[1] + '</b><span>' + lbl[2] + '</span></span></button>' +
        '<div class="when" id="hint">' + teksMasa() + '</div>' + (kaedah && st !== 'SELESAI' ? '<div class="acthint">Imbas kod QR sekolah, kemudian lokasi disahkan.</div>' : '') +
        '<div class="chips">' + (st === 'SELESAI' ? '' : '<span class="chip wait" id="gpsChip">' + ic('loader') + 'Menyemak lokasi…</span>') +
        '</div></div>';   // v1.9.2: label tetap "Disahkan GPS" / "QR + GPS" dibuang (mengelirukan; status lokasi pada cip gpsChip)
    }

    $('#pg').innerHTML = kepala(
      '<div class="hello">' + salamHtml() + '<h2' + gayaNama(u.name, SZ_HELLO) + '>' + esc(u.name) + '</h2></div>' +
      '<div class="clock"><div class="tm" id="jam">' + jamHtml(p) + '</div><div class="dt" id="tkh">' + tarikhHtml(p) + '</div></div>'
    ) +
      // v1.7.2: Pengumuman → butang daftar → kad masa (Masuk / Keluar / Tempoh berwarna) → Hari ini anda → lain-lain
      '<div class="pg-body">' + '<div id="umumA"></div>' +
      (kebPenuh ? kadKeb(kebHariIni) : aksi) +
      '<div class="card statc"><div class="stats">' +
      '<div class="stat sm"><div class="l">' + ic('masuk') + 'Masuk</div><div class="v ' + (r.CHECK_IN ? '' : 'dim') + '">' + hm(r.CHECK_IN) + '</div></div>' +
      '<div class="stat sk"><div class="l">' + ic('keluar') + 'Keluar</div><div class="v ' + (r.CHECK_OUT ? '' : 'dim') + '">' + hm(r.CHECK_OUT) + '</div></div>' +
      '<div class="stat st"><div class="l">' + ic('clock') + 'Tempoh</div><div class="v ' + (r.CHECK_IN ? '' : 'dim') + '" id="tempoh">' + (r.CHECK_IN ? tempohRekod(r, p) : '—') + '</div></div>' +
      '</div>' + jadual + notis + '</div>' +
      (!kebPenuh && kebHariIni ? kadKeb(kebHariIni) : '') + kadReliefSaya() +
      '<div id="umumB"></div><div id="e2"></div><div id="e1"></div>' + mingguSeksyen() + sepandukPasang() +
      '</div>';

    var act = $('#act'); if (act && st !== 'SELESAI') act.onclick = function () { mulaDaftar(st); };
    var kr = $('#keRekod'); if (kr) kr.onclick = function () { pergi('rekod'); };
    lukisUmum(); lukisE2(); lukisE1(); mulaE1();   // v1.6
    var e2 = $('#e2'); if (e2) e2.onclick = klikE2;
    muatMinggu();
    ikatPasang();
    mulaJam();
    if (st !== 'SELESAI' && act) mulaGps();
  }

  /* ---------------- v1.1: cincin kemajuan, kiraan masa, 7 hari terakhir ---------------- */
  function nowMin() { var p = parts(kini()); return (+p.H) * 60 + (+p.M); }
  function fmtDur(m) { m = Math.max(0, Math.round(m)); var h = Math.floor(m / 60), n = m % 60; return h ? h + 'j ' + n + 'm' : n + ' min'; }
  function kemajuan() {
    var st = keadaan(), sc = S.bundle && S.bundle.mySchedule, r = (S.bundle && S.bundle.myAttendanceToday) || {};
    if (st !== 'KELUAR') return 1;
    var a = toMin(r.CHECK_IN), b = sc && sc.end ? toMin(sc.end) : NaN;
    if (!isFinite(a) || !isFinite(b) || b <= a) return 0.5;
    return Math.max(0.03, Math.min(1, (nowMin() - a) / (b - a)));
  }
  function teksMasa() {
    var st = keadaan(), sc = S.bundle && S.bundle.mySchedule, r = (S.bundle && S.bundle.myAttendanceToday) || {}, n = nowMin();
    if (st === 'SELESAI') { var t = tempohRekod(r, parts(kini())); return ic('check') + '<span>Kehadiran hari ini lengkap' + (t && t !== '0j 0m' ? ' · <b>' + t + '</b>' : '') + '</span>'; }
    if (!sc || !sc.working) return ic('cal') + '<span>' + esc(sc && sc.holiday ? sc.holiday : 'Bukan hari bekerja biasa') + '</span>';
    if (st === 'MASUK') {
      var s = toMin(sc.start), g = Number(sc.grace) || 0;
      if (!isFinite(s)) return ic('clock') + '<span>Sedia untuk daftar masuk</span>';
      if (n < s) return ic('clock') + '<span>Waktu mula <b>' + esc(sc.start) + '</b> · dalam ' + fmtDur(s - n) + '</span>';
      if (n <= s + g) return ic('clock') + '<span>Waktu mula <b>' + esc(sc.start) + '</b> · dalam tempoh ihsan</span>';
      return '<span class="late">' + ic('alert') + '<span>Waktu mula <b>' + esc(sc.start) + '</b> · sudah ' + fmtDur(n - s) + '</span></span>';
    }
    var e = toMin(sc.end);
    if (!isFinite(e)) return ic('clock') + '<span>Sedang bertugas</span>';
    if (n < e) return ic('clock') + '<span>Waktu tamat <b>' + esc(sc.end) + '</b> · lagi ' + fmtDur(e - n) + '</span>';
    return ic('check') + '<span>Waktu kerja tamat · <b>boleh daftar keluar</b></span>';
  }
  /** Cap jari (lukisan asal SVG) sebagai latar butang daftar */
  function cap() {
    return '<span class="scan" aria-hidden="true"></span><svg class="fp" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="fpg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s1"/><stop offset=".5" class="s2"/><stop offset=".86" class="s3"/></linearGradient></defs>' +
      '<g fill="none" stroke="url(#fpg)" stroke-width="1.45" stroke-linecap="round"><path d="M48.2 60 C47.6 54 48 49.5 50.2 49 C52.6 48.6 53.4 52 53.2 56 C53 59.5 52.4 62 51.6 64.5"/><path d="M44.00 58.81 C43.75 55.68 43.75 53.49 43.75 52.55 A6.25 7.38 0 0 1 56.25 52.55 C56.25 54.84 55.95 56.61 55.27 57.63"/><path d="M40.75 63.17 C40.40 58.14 40.40 54.61 40.40 53.10 A9.60 11.33 0 0 1 59.60 53.10 C59.60 56.11 59.30 58.46 58.54 59.80" pathLength="100" stroke-dasharray="30 4.5 100"/><path d="M37.48 64.87 C37.05 59.26 37.05 55.33 37.05 53.65 A12.95 15.28 0 0 1 62.95 53.65 C62.95 57.68 62.65 60.82 61.81 62.61"/><path d="M34.20 66.85 C33.70 60.53 33.70 56.10 33.70 54.20 A16.30 19.23 0 0 1 66.30 54.20 C66.30 58.99 66.00 62.71 65.08 64.84" pathLength="100" stroke-dasharray="70 5 100"/><path d="M30.91 71.14 C30.35 62.94 30.35 57.21 30.35 54.75 A19.65 23.19 0 0 1 69.65 54.75 C69.65 60.77 69.35 65.45 68.35 68.13" pathLength="100" stroke-dasharray="44 4.5 100"/><path d="M27.61 72.48 C27.00 63.89 27.00 57.88 27.00 55.30 A23.00 27.14 0 0 1 73.00 55.30 C73.00 61.51 72.70 66.35 71.62 69.11"/><path d="M24.31 75.42 C23.65 65.64 23.65 58.79 23.65 55.85 A26.35 31.09 0 0 1 76.35 55.85 C76.35 63.60 76.05 69.63 74.89 73.08" pathLength="100" stroke-dasharray="63 5 100"/><path d="M21.01 80.18 C20.30 68.29 20.30 59.97 20.30 56.40 A29.70 35.05 0 0 1 79.70 56.40 C79.70 63.97 79.40 69.86 78.16 73.23" pathLength="100" stroke-dasharray="44 4.5 100"/><path d="M17.70 84.00 C16.95 70.47 16.95 61.01 16.95 56.95 A33.05 39.00 0 0 1 83.05 56.95 C83.05 66.62 82.75 74.15 81.43 78.44"/><path d="M14.39 85.96 C13.60 71.73 13.60 61.77 13.60 57.50 A36.40 42.95 0 0 1 86.40 57.50 C86.40 67.56 86.10 75.38 84.70 79.85" pathLength="100" stroke-dasharray="36 4.5 100"/><path d="M11.08 87.42 C10.25 72.74 10.25 62.46 10.25 58.05 A39.75 46.90 0 0 1 89.75 58.05 C89.75 68.15 89.45 76.01 87.97 80.50" pathLength="100" stroke-dasharray="66 5 100"/><path d="M7.77 91.49 C6.90 75.04 6.90 63.53 6.90 58.60 A43.10 50.86 0 0 1 93.10 58.60 C93.10 69.62 92.80 78.18 91.24 83.08" pathLength="100" stroke-dasharray="37 4.5 100"/><path d="M4.45 93.42 C3.55 76.29 3.55 64.29 3.55 59.15 A46.45 54.81 0 0 1 96.45 59.15 C96.45 71.27 96.15 80.69 94.51 86.08" pathLength="100" stroke-dasharray="68 5 100"/></g></svg>';
  }
  function kemasMasa() {
    var h = $('#hint'); if (h) h.innerHTML = teksMasa();
    var a = document.querySelector('#act .arc'); if (a) a.setAttribute('stroke-dasharray', (kemajuan() * 100).toFixed(1) + ' 100');
  }
  function tarikhTambah(ds, n) { var a = ds.split('-'); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2] + n)).toISOString().slice(0, 10); }
  function wdOf(ds) { var a = String(ds).split('-'); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])).getUTCDay(); }
  function statusRekod(r) { return r ? (r.STATUS || (r.CHECK_IN ? 'HADIR' : '')) : ''; }
  function mingguSeksyen() {
    return '<div class="sec sec-row"><span>7 hari terakhir</span><button class="link" id="keRekod">Lihat rekod' + ic('chevR') + '</button></div><div class="card week" id="week">' + mingguHtml() + '</div>';
  }
  function mingguHtml() {
    var today = parts(kini()).ds, peta = {}, sedia = !!(S.minggu && S.minggu.hari === today);
    ((S.minggu && S.minggu.rows) || []).forEach(function (r) { peta[r.DATE] = r; });
    var t = S.bundle && S.bundle.myAttendanceToday; if (t && t.CHECK_IN) peta[today] = t;
    var h = '';
    for (var i = 6; i >= 0; i--) {
      var ds = tarikhTambah(today, -i), st = statusRekod(peta[ds]);
      h += '<div class="wd' + (i === 0 ? ' today' : '') + '" title="' + esc(STATUS[st] || 'Tiada rekod') + '"><span>' + HARI_P[wdOf(ds)] + '</span><b>' + (+ds.slice(8)) + '</b><i class="dot ' + (st || (sedia || i === 0 ? 'NONE' : 'LOAD')) + '"></i></div>';
    }
    return h;
  }
  function muatMinggu() {
    var today = parts(kini()).ds;
    if (S.minggu && S.minggu.hari === today) return;
    api('getMyAttendance', tarikhTambah(today, -6), today).then(function (r) {
      var w = $('#week');
      if (!r.ok) { if (w) { if (w.previousElementSibling) w.previousElementSibling.remove(); w.remove(); } return; }
      S.minggu = { hari: today, rows: r.data || [] };
      if (w) w.innerHTML = mingguHtml();
    }).catch(function () { /* senyap: kad minggu ialah tambahan */ });
  }

  function mulaJam() {
    hentiJam();
    S.tick = setInterval(function () {
      var j = $('#jam'); if (!j) return hentiJam();
      var p = parts(kini());
      j.innerHTML = jamHtml(p);
      if (p.S === '00') {
        kemasMasa();
        var r = S.bundle && S.bundle.myAttendanceToday, t = $('#tempoh');
        if (t && r && r.CHECK_IN && !r.CHECK_OUT) t.textContent = tempoh(r.CHECK_IN, p.H + ':' + p.M) || '0j 0m';
        var d = $('#tkh'); if (d) d.innerHTML = tarikhHtml(p);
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
    if (DEMO) { if (Q.get('gps') === 'tanya') { lukisChip('tanya'); return; } S.gps = demoFix(); lukisChip(); return; }   // ?gps=tanya: pratonton cip izin lokasi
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
    if (k === 'tanya') { set('tap', 'gps', '<span>Klik untuk benarkan lokasi<small>Wajib untuk daftar masuk / keluar</small></span>'); c.setAttribute('role', 'button'); c.onclick = function () { c.onclick = null; set('wait', 'loader', 'Menyemak lokasi…'); S.gpsWatch = null; S.gpsPerm = 'granted'; mulaGpsTerus(); }; return; }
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
          ? 'Akses lokasi ditolak. Benarkan Lokasi untuk aplikasi ini (klik ikon kunci di sebelah alamat › Permissions › Location › Allow), kemudian cuba lagi.'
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
      if (r.code === 'PERANTI_BELUM_DILULUS') { return ralatFlow((r.message || 'Telefon ini belum diluluskan untuk daftar kehadiran.') + ' ID peranti: ' + String((S.dev || {}).id || '').slice(4, 12).toUpperCase() + '.', function () { tutupSemua(); }); }
      if (r.code === 'INVALID_QR' && f.langkah.indexOf('qr') !== -1) { f.qr = ''; return ralatFlow(r.message, function () { f.i = 0; langkahSeterusnya(); }); }
      ralatFlow(r.message || 'Kehadiran tidak dapat direkod.', function () { f.i = f.langkah.indexOf('gps'); langkahSeterusnya(); });
    }).catch(function (e) {
      if (e.senyap || !S.flow) return;
      ralatFlow(e.message + ' Jika rekod sudah dihantar, aplikasi akan memaparkannya selepas dimuat semula.', function () { langkahSimpan(); });
    });
  }

  function kejayaan(jenis, r) {
    vibrate([60, 50, 120]);
    S.rekod = {};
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
    d.innerHTML = '<div class="pnl"><div class="fx">' + [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(function (a) { return '<i style="--a:' + a + 'deg"></i>'; }).join('') + '<div class="badge">' + ic(lewat ? 'clock' : 'check') + '</div></div>' +
      '<h2>' + (lewat && tetapan('PWA_UCAPAN_LEWAT', 'TIDAK') !== 'YA' ? '' : '<span class="tq">' + esc(tetapan(masuk ? 'PWA_UCAPAN_MASUK' : 'PWA_UCAPAN_KELUAR', 'TAHNIAH!')) + '</span>') + (masuk ? 'DAFTAR MASUK BERJAYA' : 'DAFTAR KELUAR BERJAYA') + '</h2>' +
      '<div class="t">' + esc(t.slice(0, 5)) + '<s>' + esc(t.slice(6, 8)) + '</s></div>' +
      '<div class="d">' + tarikhPanjang(p) + (hijrah(p.ds) ? '<br><span class="hj">' + hijrah(p.ds) + '</span>' : '') + '</div>' +
      '<span class="pill ' + (masuk ? esc(r.STATUS) : 'SELESAI') + '">' + esc(masuk ? (STATUS[r.STATUS] || r.STATUS) : 'Selesai') + (lewat ? ' · ' + esc(r.LATE_MINUTES) + ' min' : '') + '</span>' +
      '<ul>' + li.map(function (x) { return '<li>' + ic(x[0]) + '<span>' + esc(x[1]) + '</span></li>'; }).join('') + '</ul>' +
      '<div class="sp"></div><button class="btn" id="winOk">' + esc(tetapan(masuk ? 'PWA_BUTANG_MASUK' : 'PWA_BUTANG_KELUAR', masuk ? 'Selamat bertugas' : 'Terima kasih')) + '</button></div>';
    document.body.appendChild(d);
    bunyi(lewat);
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
    var sekolah_ = S.rekodMod === 'SEKOLAH' && ciriOn('CIRI_KALENDAR'), b = S.bulan, ix = function (o) { return o.y * 12 + o.m; };
    if (!sekolah_ && ix(b) > ix(p)) { b.y = p.y; b.m = p.m; }   // v1.7: rekod peribadi tidak melepasi bulan semasa
    var kini_ = b.y === p.y && b.m === p.m, hadNext = sekolah_ ? ix(b) >= ix(p) + 12 : kini_;   // kalendar sekolah: 12 bulan ke hadapan
    var key = b.y + '-' + (b.m < 10 ? '0' : '') + b.m;
    $('#pg').innerHTML = kepala('<h1 class="pg">Rekod kehadiran</h1><div class="mnav"><button id="mPrev" aria-label="Bulan sebelum">' + ic('chevL') + '</button><b>' + BULAN[b.m - 1] + ' ' + b.y + '</b><button id="mNext" aria-label="Bulan berikut" ' + (hadNext ? 'disabled' : '') + '>' + ic('chevR') + '</button></div>', 'slim') +
      '<div class="pg-body">' + rekodAtas(key) + (S.rekodMod === 'SEKOLAH' && ciriOn('CIRI_KALENDAR') ? '<div id="rkSek"></div></div>' :
      '<div class="tiles" id="tiles">' + tileHtml(null) + '</div>' +
      '<div class="card cal" id="cal">' + kalendarHtml(key, null) + '</div>' +
      '<div class="card daydet" id="det"><div class="none">' + ic('cal') + 'Memuatkan rekod…</div></div>' + rekodBawah(key) + '</div>');
    $('#mPrev').onclick = function () { b.m--; if (b.m < 1) { b.m = 12; b.y--; } lukisRekod(); };
    $('#mNext').onclick = function () { if (hadNext) return; b.m++; if (b.m > 12) { b.m = 1; b.y++; } lukisRekod(); };
    ikatRekodF3(key);   // v1.7
    if (S.rekodMod === 'SEKOLAH' && ciriOn('CIRI_KALENDAR')) { lukisKalSekolah(key); return; }
    var isi = function (rows) {
      if (S.tab !== 'rekod' || !$('#cal')) return;
      if (!S.pilihTarikh || S.pilihTarikh.slice(0, 7) !== key) S.pilihTarikh = kini_ ? p.ds : ((rows[0] && rows[0].DATE) || key + '-01');
      $('#tiles').innerHTML = tileHtml(rows); $('#cal').innerHTML = kalendarHtml(key, rows);
      pilihHari(S.pilihTarikh, rows);
      $('#cal').onclick = function (e) { var c = e.target.closest('[data-d]'); if (!c || c.disabled) return; S.pilihTarikh = c.getAttribute('data-d'); pilihHari(S.pilihTarikh, rows); vibrate(6); };
    };
    if (S.rekod[key] && !kini_) return isi(S.rekod[key]);
    if (S.rekod[key]) isi(S.rekod[key]);
    api('getMyAttendance', key + '-01', key + '-31').then(function (r) {
      if (!r.ok) { if ($('#det')) $('#det').innerHTML = '<div class="none">' + ic('alert') + esc(r.message) + '</div>'; return; }
      S.rekod[key] = (r.data || []).slice().sort(function (a, c) { return String(c.DATE).localeCompare(String(a.DATE)); });
      isi(S.rekod[key]);
    }).catch(function (e) { if (!e.senyap && $('#det')) $('#det').innerHTML = '<div class="none">' + ic('wifiOff') + esc(e.message) + '</div>'; });
  }
  function kalendarHtml(key, rows) {
    var a = key.split('-'), y = +a[0], m = +a[1], jum = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var mula = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, today = parts(kini()).ds, peta = {};
    (rows || []).forEach(function (r) { peta[r.DATE] = r; });
    var h = '<div class="cg hdr">' + ['Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Ahd'].map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div><div class="cg">';
    for (var i = 0; i < mula; i++) h += '<span></span>';
    for (var d = 1; d <= jum; d++) {
      var ds = key + '-' + (d < 10 ? '0' : '') + d, st = statusRekod(peta[ds]);
      h += '<button class="cd' + (st ? ' s-' + st : '') + (ds === today ? ' today' : '') + (ds > today ? ' fut' : '') + (ds === S.pilihTarikh ? ' sel' : '') + (rows ? '' : ' ld') + '" data-d="' + ds + '"' + (ds > today ? ' disabled' : '') + ' aria-label="' + d + ' ' + esc(STATUS[st] || 'tiada rekod') + '">' + d + '</button>';
    }
    return h + '</div><div class="lg"><span><i class="dot HADIR"></i>Hadir</span><span><i class="dot LEWAT"></i>Lewat</span><span><i class="dot CUTI"></i>Cuti</span><span><i class="dot URUSAN_RASMI"></i>Rasmi</span></div>';
  }
  function pilihHari(ds, rows) {
    Array.prototype.forEach.call(document.querySelectorAll('#cal .cd'), function (c) { c.classList.toggle('sel', c.getAttribute('data-d') === ds); });
    var el = $('#det'); if (!el) return;
    var r = null; (rows || []).forEach(function (x) { if (x.DATE === ds) r = x; });
    var a = ds.split('-'), st = statusRekod(r), tajuk = HARI[wdOf(ds)] + ', ' + (+a[2]) + ' ' + BULAN[+a[1] - 1] + ' ' + a[0] + (hijrah(ds) ? '<small>' + hijrah(ds) + '</small>' : '');
    if (!r) { el.innerHTML = '<div class="dh"><b>' + tajuk + '</b></div><div class="none">' + ic('info') + 'Tiada rekod kehadiran pada tarikh ini.</div>'; return; }
    var nota = st === 'LEWAT' && r.LATE_MINUTES ? 'Lewat ' + r.LATE_MINUTES + ' minit daripada waktu mula' : r.CHECK_IN && !r.CHECK_OUT ? 'Belum daftar keluar' : (r.REMARKS || '');
    el.innerHTML = '<div class="dh"><b>' + tajuk + '</b>' + (st ? '<span class="pill ' + esc(st) + '">' + esc(STATUS[st] || st) + '</span>' : '') + '</div>' +
      '<div class="stats"><div class="stat"><div class="l">' + ic('masuk') + 'Masuk</div><div class="v ' + (r.CHECK_IN ? '' : 'dim') + '">' + hm(r.CHECK_IN) + '</div></div>' +
      '<div class="stat"><div class="l">' + ic('keluar') + 'Keluar</div><div class="v ' + (r.CHECK_OUT ? '' : 'dim') + '">' + hm(r.CHECK_OUT) + '</div></div>' +
      '<div class="stat"><div class="l">' + ic('clock') + 'Tempoh</div><div class="v ' + (r.CHECK_OUT ? '' : 'dim') + '">' + (tempoh(r.CHECK_IN, r.CHECK_OUT) || '—') + '</div></div></div>' +
      (nota ? '<div class="sched">' + ic('info') + '<span>' + esc(nota) + '</span></div>' : '') + butangPembetulan(r);
    ikatPembetulan(r);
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
  /* ======================================================================
     PROFIL
     ====================================================================== */
  function lukisProfil() {
    var u = S.bundle.session.user, hub = (S.bundle.session.hub) || (S.info && S.info.hub) || '';
    var ingat = !!ls.get(K.MYKAD);
    var dv = S.dev || {};
    $('#pg').innerHTML = kepala('<h1 class="pg">Profil</h1><div class="pgsub">Akaun & tetapan aplikasi</div>', 'slim') +
      '<div class="pg-body"><div class="card prof"><div class="av">' + esc(inisial(u.name)) + '</div><h3' + gayaNama(u.name, SZ_PROF) + '>' + esc(u.name) + '</h3><p>' + esc(u.position || '') + '</p><span class="role">' + esc(labelPeranan(u)) + '</span></div>' +
      '<div class="sec">Maklumat</div><div class="rows">' +
      baris('card', 'No. MyKad', u.mykad || topeng(ls.get(K.MYKAD)) || '—') +
      baris('phone', 'Peranti ini', [dv.device, dv.os].filter(Boolean).join(' · ') || '—') +
      baris('shield', 'Kaedah daftar', S.bundle.kaedahDaftar === 'QR_GPS' ? 'Imbas kod QR + lokasi GPS' : 'Lokasi GPS (satu ketukan)') +
      '</div><div class="sec">Paparan</div><div class="rows">' +
      '<div class="row"><span class="ic">' + ic('moon') + '</span><span class="tx"><b>Tema</b><span id="temaTx">' + temaLabel() + '</span></span><span class="seg" id="seg">' +
      [['auto', 'Auto'], ['light', 'Cerah'], ['dark', 'Gelap']].map(function (x) { return '<button data-v="' + x[0] + '" class="' + ((ls.get(K.TEMA) || 'auto') === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</span></div>' +
      '<label class="row"><span class="ic">' + ic('bell') + '</span><span class="tx"><b>Bunyi kejayaan</b><span>Nada pendek selepas daftar berjaya</span></span><span class="sw"><input type="checkbox" id="swBunyi" ' + (ls.get(K.BUNYI) === '0' ? '' : 'checked') + '><i></i></span></label>' +
      '</div><div class="sec">Tetapan</div><div class="rows">' +
      barisCapJari() +
      '<label class="row"><span class="ic">' + ic('key') + '</span><span class="tx"><b>Ingat No. MyKad</b><span>Hanya taip PIN pada kali seterusnya</span></span><span class="sw"><input type="checkbox" id="swIngat" ' + (ingat ? 'checked' : '') + '><i></i></span></label>' +
      (pasangTersedia() ? '<button class="row" id="rPasang"><span class="ic">' + ic('download') + '</span><span class="tx"><b>Pasang aplikasi</b><span>Tambah SKKG eHadir ke skrin utama</span></span>' + ic('chevR') + '</button>' : '') +
      (hub ? '<a class="row" href="' + esc(hub) + '" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><span class="ic">' + ic('key') + '</span><span class="tx"><b>Tukar PIN</b><span>Melalui Portal SSO</span></span>' + ic('ext') + '</a>' : '') +
      (C.API_URL ? '<a class="row" href="' + esc(C.API_URL) + '" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><span class="ic">' + ic('ext') + '</span><span class="tx"><b>Sistem penuh</b><span>Cuti, pergerakan, laporan & pentadbiran</span></span>' + ic('ext') + '</a>' : '') +
      (bolehLapBulan() ? '<button class="row" id="rLapBulan"><span class="ic">' + ic('chart') + '</span><span class="tx"><b>Laporan bulanan</b><span>Kehadiran sekolah: papar, muat turun, cetak, e-mel</span></span>' + ic('chevR') + '</button>' : '') +
      (bolehBukuKec() ? '<button class="row" id="rBukuKec"><span class="ic">' + ic('print') + '</span><span class="tx"><b>Buku kecemasan</b><span>Borang bercetak & isi semula sehingga 7 hari</span></span>' + ic('chevR') + '</button>' : '') +
      (peranan() === 'SUPER_ADMIN' ? '<button class="row" id="rTetapan"><span class="ic">' + ic('shield') + '</span><span class="tx"><b>Tetapan aplikasi</b><span>Super Admin: suis ciri, ucapan, pengumuman, jenis keberadaan</span></span>' + ic('chevR') + '</button>' : '') +
      (DEMO ? '<div class="row"><span class="ic">' + ic('user') + '</span><span class="tx"><b>Peranan demo</b><span>Pratonton sahaja</span></span><span class="seg" id="segPeranan">' + [['GURU', 'Guru'], ['PENTADBIR', 'Pentadbir'], ['SUPER_ADMIN', 'S. Admin']].map(function (x) { return '<button data-v="' + x[0] + '" class="' + (peranan() === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</span></div>' : '') +
      '<button class="row" id="rSegar"><span class="ic">' + ic('refresh') + '</span><span class="tx"><b>Muat semula data</b><span>Ambil status terkini daripada pelayan</span></span>' + ic('chevR') + '</button>' +
      '</div><div class="rows" style="margin-top:14px"><button class="row danger" id="rKeluar"><span class="ic">' + ic('keluar') + '</span><span class="tx"><b>Log keluar</b><span>Tamatkan sesi pada telefon ini</span></span></button></div>' +
      '<p class="ver">SKKG eHadir v' + esc(VERSI) + (DEMO ? ' · Mod demo' : '') + '<br>ID peranti ' + esc(String(dv.id || '—').slice(4, 12)) + '</p></div>';
    $('#swIngat').onchange = function () {
      if (this.checked && !/^\d{12}$/.test(S.mykad)) { this.checked = false; toast('Log keluar, kemudian log masuk semula dengan pilihan "Ingat No. MyKad".'); return; }
      if (this.checked) { ls.set(K.MYKAD, S.mykad || ''); ls.set(K.NAMA, u.name); toast('No. MyKad akan diingat pada telefon ini.'); }
      else { ls.set(K.MYKAD, null); ls.set(K.NAMA, null); toast('No. MyKad tidak lagi diingat.'); }
    };
    $('#seg').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; ls.set(K.TEMA, b.getAttribute('data-v')); terapTema();
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); $('#temaTx').textContent = temaLabel(); };
    ikatCapJari();   // v1.7
    $('#swBunyi').onchange = function () { ls.set(K.BUNYI, this.checked ? '1' : '0'); if (this.checked) bunyi(false); };
    var rp = $('#rPasang'); if (rp) rp.onclick = pasang;
    var rt = $('#rTetapan'); if (rt) rt.onclick = function () { pergi('tetapan'); };
    var rl = $('#rLapBulan'); if (rl) rl.onclick = function () { pergi('lapbulan'); };
    var rb = $('#rBukuKec'); if (rb) rb.onclick = function () { pergi('bukukec'); };
    var sp = $('#segPeranan'); if (sp) sp.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; window.HADIR_DEMO.tukarPeranan(b.getAttribute('data-v')); S.kebSaya = null; muatSemula(true).then(function () { binaKerangka(); pergi('profil'); toast('Peranan demo: ' + b.textContent); }); };
    $('#rSegar').onclick = function () { toast('Memuat semula…'); muatSemula().then(function () { if (S.tab === 'profil') toast('Data terkini dimuatkan.'); }); };
    $('#rKeluar').onclick = function () {
      lembaran('Log keluar?', '<div class="stage"><div class="big">' + ic('keluar') + '</div><h4>Tamatkan sesi?</h4><p>' + (ls.get(K.MYKAD) ? 'No. MyKad anda kekal diingat. Masukkan PIN untuk masuk semula.' : 'Anda perlu memasukkan No. MyKad dan PIN untuk masuk semula.') + '</p>' +
        '<div class="acts"><button class="btn ghost" data-tutup>Batal</button><button class="btn danger" id="yaLK">Log keluar</button></div></div>',
        function (sh) { $('#yaLK', sh).onclick = function () { api('logout').catch(function () {}); S.tab = 'utama'; S.bioAuto = false; if (!ls.get(K.MYKAD)) S.mykad = ''; kunci(''); }; });
    };
  }
  function temaLabel() { var t = ls.get(K.TEMA) || 'auto'; return t === 'dark' ? 'Gelap sepanjang masa' : t === 'light' ? 'Cerah sepanjang masa' : 'Automatik ikut tetapan telefon'; }
  function terapTema() {
    var t = ls.get(K.TEMA) || 'auto', gelap = t === 'dark' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', gelap ? '#070F22' : '#0F2246');
  }
  function bunyi(lewat) {
    if (ls.get(K.BUNYI) === '0') return;
    try {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      var c = new A(), t0 = c.currentTime;
      (lewat ? [659.25, 783.99] : [783.99, 1046.5, 1318.51]).forEach(function (f, i) {
        var o = c.createOscillator(), g = c.createGain(), t = t0 + i * 0.11;
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.42);
      });
      setTimeout(function () { if (c.close) c.close(); }, 1500);
    } catch (e) { /* tiada bunyi */ }
  }
  function baris(i, t, s) { return '<div class="row"><span class="ic">' + ic(i) + '</span><span class="tx"><b>' + esc(t) + '</b><span>' + esc(s) + '</span></span></div>'; }

  /* ======================================================================
     v1.2 — TETAPAN SUPER ADMIN, KEBERADAAN, PEMBETULAN, PRIVASI, PERANTI
     ====================================================================== */
  /** Nilai tetapan daripada sheet SETTINGS (dihantar dalam getDashboardBundle), atau lalai. */
  function tetapan(k, lalai) {
    var v = S.set && S.set[k];
    return (v === undefined || v === null || String(v).trim() === '') ? lalai : String(v);
  }
  function peranan() { return (S.bundle && S.bundle.session && S.bundle.session.user && S.bundle.session.user.role) || ''; }
  /** v1.7.1: seragamkan masa kepada JJ:MM ('08:15:00', '8:15', '0.34375' → '08:15'); '' jika bukan masa. */
  function jamN(v) {
    var t = String(v == null ? '' : v).trim(), m;
    if (/^0?\.\d+$/.test(t)) { var x = Math.round(parseFloat(t) * 1440) % 1440; return ('0' + Math.floor(x / 60)).slice(-2) + ':' + ('0' + x % 60).slice(-2); }
    m = t.match(/^(\d{1,2})[:.](\d{2})(?::\d{2}(?:\.\d+)?)?\s*(AM|PM|PG|PTG)?$/i); if (!m) return '';
    var h = +m[1], ap = (m[3] || '').toUpperCase(); if ((ap === 'PM' || ap === 'PTG') && h < 12) h += 12; if ((ap === 'AM' || ap === 'PG') && h === 12) h = 0;
    return h > 23 || +m[2] > 59 ? '' : ('0' + h).slice(-2) + ':' + m[2];
  }
  function ciri(k, lalai) { return tetapan(k, lalai || 'MATI').toUpperCase(); }
  /** Tab Keberadaan: dibuka untuk semua bila suis HIDUP; dalam percubaan hanya Super Admin. */
  function bolehKeb() { return ciri('CIRI_KEBERADAAN_GURU') === 'HIDUP' || peranan() === 'SUPER_ADMIN' || (kebV2() && (pelulus() || peranan() === 'ADMIN')); }   // v1.8: K3 — penyelaras / PT isi bagi pihak
  function saya() { var u = S.bundle && S.bundle.session && S.bundle.session.user; return u ? (u.userId || u.USER_ID || '') : ''; }   // v1.9
  function pelulus() { return peranan() === 'SUPER_ADMIN' || peranan() === 'PENTADBIR'; }
  function senaraiJenis(kat) {
    if (KAT2[kat] && kebV2()) return jenis2(kat);   // v1.8: Keberadaan v2
    var lalai = kat === 'CUTI' ? 'Cuti' : 'Kursus, Taklimat, Mesyuarat luar, Urusan rasmi, Lawatan, Persiapan program';
    return tetapan(kat === 'CUTI' ? 'JENIS_CUTI' : 'JENIS_BERTUGAS_LUAR', lalai).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  }
  var ST_KEB = { MENUNGGU: ['Menunggu', 'LEWAT'], DILULUSKAN: ['Diluluskan', 'HADIR'], DITOLAK: ['Ditolak', 'TIDAK_HADIR'], DIBATALKAN: ['Dibatalkan', 'off'] };
  function pillKeb(st) { var x = ST_KEB[st] || [st, '']; return '<span class="pill ' + x[1] + '">' + esc(x[0]) + '</span>'; }
  function julatTarikh(a, b) {
    var f = function (ds) { var x = String(ds).split('-'); return (+x[2]) + ' ' + BULAN[+x[1] - 1].slice(0, 3); };
    return a === b || !b ? HARI_P[wdOf(a)] + ', ' + f(a) : f(a) + ' – ' + f(b);
  }
  function masaKeb(r) { return r.MASA_MULA ? r.MASA_MULA + ' – ' + (r.MASA_TAMAT || '') : 'Sepanjang hari'; }

  /* ---------------- v1.9 (pelayan v5.3): pinda / batal selepas lulus ---------------- */
  function teksJulat(v) { return v && v.START_DATE ? julatTarikh(v.START_DATE, v.END_DATE) + (v.MASA_MULA ? ' · ' + v.MASA_MULA + '–' + (v.MASA_TAMAT || '') : '') : ''; }
  function bolehPinda(r) { return r.STATUS === 'DILULUSKAN' && !r.MOVEMENT_ID && (r.END_DATE || r.START_DATE) >= tarikhTambah(parts(kini()).ds, -30); }
  function notaPinda(r) {
    if (r.STATUS === 'DILULUSKAN' && r.PINDA_STATUS === 'MENUNGGU') return '<span class="pnd q">' + ic('clock') + '<span>' + (r.PINDA_JENIS === 'BATAL' ? 'Mohon batal' : 'Mohon pinda → <b>' + esc(teksJulat(r.PINDA_MINTA)) + '</b>') + ' · menunggu kelulusan</span></span>';
    if (r.STATUS === 'DILULUSKAN' && r.PINDA_STATUS === 'DITOLAK') return '<span class="pnd no">' + ic('x') + '<span>' + (r.PINDA_JENIS === 'BATAL' ? 'Permohonan batal' : 'Permohonan pinda') + ' ditolak' + (r.PINDA_OLEH ? ' · ' + esc(r.PINDA_OLEH) : '') + '</span></span>';
    if (r.PINDA_STATUS === 'DILULUSKAN' && r.PINDA_JENIS === 'PINDA' && r.PINDA_ASAL) return '<span class="pnd ok">' + ic('check') + '<span>Dipinda daripada ' + esc(teksJulat(r.PINDA_ASAL)) + '</span></span>';
    return '';
  }
  function aksiSaya(r) {
    var id = esc(r.REQUEST_ID), dtg = (r.END_DATE || r.START_DATE) >= parts(kini()).ds;
    if (r.STATUS === 'MENUNGGU') return dtg && !r.MOVEMENT_ID ? '<button class="lnk" data-batal="' + id + '" data-asal="Tarik balik">Tarik balik</button>' : '';
    if (!bolehPinda(r)) return '';
    if (r.PINDA_STATUS === 'MENUNGGU') return '<button class="lnk" data-tpinda="' + id + '">Tarik balik</button>';
    return '<span class="lnks"><button class="lnk pd" data-pinda="' + id + '">Pinda</button><button class="lnk" data-mbatal="' + id + '">Batal</button></span>';
  }
  function klikSaya(e) {
    var b = e.target.closest('[data-batal]'); if (b) { batalKeb(b.getAttribute('data-batal'), b); return; }
    b = e.target.closest('[data-tpinda]'); if (b) { tarikPinda(b.getAttribute('data-tpinda'), b); return; }
    var cari = function (id) { return (S.kebSaya || []).filter(function (x) { return x.REQUEST_ID === id; })[0]; };
    b = e.target.closest('[data-pinda]'); if (b) { var r = cari(b.getAttribute('data-pinda')); if (r) borangPinda(r, 'PINDA', false); return; }
    b = e.target.closest('[data-mbatal]'); if (b) { var r2 = cari(b.getAttribute('data-mbatal')); if (r2) borangPinda(r2, 'BATAL', false); }
  }
  function tarikPinda(id, btn) {
    if (!btn._sah) { btn._sah = 1; btn.textContent = 'Sahkan tarik balik?'; btn.classList.add('x'); setTimeout(function () { if (btn.isConnected) { btn._sah = 0; btn.textContent = 'Tarik balik'; btn.classList.remove('x'); } }, 4000); return; }
    btn.disabled = true; btn.textContent = '…';
    api('tarikBalikPinda', id).then(function (r) {
      if (!r.ok) { btn.disabled = false; btn.textContent = 'Tarik balik'; toast(r.message); return; }
      vibrate(20); toast('Permohonan ditarik balik. Rekod asal kekal.'); muatKebSaya();
    }).catch(function (e) { btn.disabled = false; btn.textContent = 'Tarik balik'; if (!e.senyap) toast(e.message); });
  }
  /** Borang pinda / batal. terus = Pentadbir pinda bagi pihak staf (tanpa kelulusan). */
  function borangPinda(r, jenis, terus) {
    var hari = parts(kini()).ds, batal = jenis === 'BATAL', mulaKunci = r.START_DATE < hari;
    var tajuk = batal ? 'Mohon batal' : terus ? 'Pinda keberadaan' : 'Mohon pinda';
    lembaran(tajuk, '<div class="frm">' +
      '<div class="asal"><small>REKOD ' + (terus ? (esc(r.NAMA || '')).toUpperCase() : 'ASAL') + '</small><b>' + esc(r.TYPE) + '</b><span>' + esc(teksJulat(r)) + '</span></div>' +
      (batal ? '' :
        '<label class="lb">Tarikh baharu</label><div class="row2"><input class="inp sm" type="date" id="pMula" value="' + esc(r.START_DATE) + '"' + (mulaKunci ? ' disabled' : ' min="' + hari + '"') + '><input class="inp sm" type="date" id="pTamat" value="' + esc(r.END_DATE || r.START_DATE) + '" min="' + esc(r.START_DATE) + '"></div>' +
        (mulaKunci ? '<p class="fnote" style="margin-top:6px">Tarikh mula sudah berlalu. Hanya tarikh tamat boleh dipendekkan.</p>' : '') +
        '<div id="pMasaW"><label class="lb">Masa</label><div class="seg2" id="pMasa"><button data-v="PENUH" class="' + (r.MASA_MULA ? '' : 'on') + '">Sepanjang hari</button><button data-v="MASA" class="' + (r.MASA_MULA ? 'on' : '') + '">Ikut masa</button></div>' +
        '<div class="row2" id="pJam"' + (r.MASA_MULA ? '' : ' hidden') + ' style="margin-top:8px"><input class="inp sm" type="time" id="pJ1" value="' + esc(r.MASA_MULA || '08:00') + '"><input class="inp sm" type="time" id="pJ2" value="' + esc(r.MASA_TAMAT || '10:00') + '"></div></div>') +
      '<label class="lb" for="pSebab">' + (terus ? 'Catatan' : 'Sebab') + '</label><input class="inp sm" id="pSebab" maxlength="140" placeholder="' + (batal ? 'cth Program ditangguhkan' : 'cth Urusan selesai lebih awal') + '">' +
      '<div class="msg err" id="pErr"></div><button class="btn block' + (batal ? ' danger' : '') + '" id="pGo">' + ic(batal ? 'x' : 'check') + (terus ? 'Simpan pindaan' : 'Hantar permohonan') + '</button>' +
      '<p class="fnote">' + (terus ? 'Pindaan terus direkod. Staf dimaklumkan dan nilai asal disimpan dalam log audit.' : 'Rekod asal kekal sehingga Guru Besar / PK meluluskan. Anda akan dimaklumkan keputusannya.') + '</p></div>', function (sh) {
        var satuHari = function () { var a = $('#pMula', sh), z = $('#pTamat', sh); return !a || a.value === z.value; };
        var segar = function () { var w = $('#pMasaW', sh); if (w) w.hidden = !satuHari(); };
        if (!batal) {
          segar();
          $('#pMula', sh).onchange = function () { if ($('#pTamat', sh).value < this.value) $('#pTamat', sh).value = this.value; $('#pTamat', sh).min = this.value; segar(); };
          $('#pTamat', sh).onchange = segar;
          $('#pMasa', sh).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); $('#pJam', sh).hidden = b.getAttribute('data-v') !== 'MASA'; };
        }
        $('#pGo', sh).onclick = function () {
          var err = $('#pErr', sh), btn = this, sebab = $('#pSebab', sh).value.trim();
          var p = { jenis: jenis, sebab: sebab };
          if (!batal) {
            p.mula = $('#pMula', sh).value; p.tamat = $('#pTamat', sh).value || p.mula;
            var ikut = satuHari() && $('#pMasa .on', sh).getAttribute('data-v') === 'MASA';
            p.masaMula = ikut ? $('#pJ1', sh).value : ''; p.masaTamat = ikut ? $('#pJ2', sh).value : '';
            if (!p.mula || p.tamat < p.mula) { err.textContent = 'Tarikh tidak sah.'; return; }
            if (ikut && (!p.masaMula || !p.masaTamat || p.masaTamat <= p.masaMula)) { err.textContent = 'Masa tamat mesti selepas masa mula.'; return; }
            if (p.mula === r.START_DATE && p.tamat === (r.END_DATE || r.START_DATE) && (p.masaMula || '') === (r.MASA_MULA || '') && (p.masaTamat || '') === (r.MASA_TAMAT || '')) { err.textContent = 'Tiada perubahan. Ubah tarikh atau masa dahulu.'; return; }
          }
          if (!terus && sebab.length < 3) { err.textContent = 'Sila nyatakan sebab.'; return; }
          btn.disabled = true; btn.innerHTML = '<span class="spin sm"></span>Menghantar…';
          api(terus ? 'pindaKeberadaanTerus' : 'mohonPindaKeberadaan', r.REQUEST_ID, p).then(function (x) {
            if (!x.ok) { btn.disabled = false; btn.innerHTML = ic(batal ? 'x' : 'check') + (terus ? 'Simpan pindaan' : 'Hantar permohonan'); err.textContent = x.message; return; }
            tutupSemua(); vibrate(30);
            toast(terus ? 'Pindaan direkod. Staf dimaklumkan.' : batal ? 'Permohonan batal dihantar untuk kelulusan.' : 'Permohonan pinda dihantar untuk kelulusan.');
            muatKebSaya(); if (pelulus()) { muatSemua(parts(kini()).ds, 1); if ($('#kSenarai')) muatPentadbir2(); }
          }).catch(function (e) { btn.disabled = false; btn.innerHTML = ic(batal ? 'x' : 'check') + (terus ? 'Simpan pindaan' : 'Hantar permohonan'); if (!e.senyap) err.textContent = e.message; });
        };
      });
  }
  function putuskanPinda(id, keputusan, btn) {
    btn.disabled = true;
    api('putuskanPermohonan', 'PINDA', id, keputusan).then(function (r) {
      if (!r.ok) { btn.disabled = false; toast(r.message); return; }
      if (S.bundle && r.data) S.bundle.menunggu = r.data;
      vibrate(20); toast(keputusan === 'DILULUSKAN' ? 'Diluluskan. Staf dimaklumkan.' : 'Ditolak. Rekod asal kekal; staf dimaklumkan.');
      muatSemua(parts(kini()).ds, 1); if ($('#kSenarai')) muatPentadbir2(); muatKebSaya();
    }).catch(function (e) { btn.disabled = false; if (!e.senyap) toast(e.message); });
  }
  /* ---------------- Keberadaan saya (untuk kad di Utama) ---------------- */
  function muatKebSaya() {
    if (!bolehKeb() && ciri('CIRI_KEBERADAAN_GURU') !== 'HIDUP') { /* staf biasa: masih papar kad jika Super Admin daftar bagi pihak */ }
    return api('getKeberadaanSaya').then(function (r) {
      if (!r.ok) return;
      S.kebSaya = r.data || [];
      if (S.tab === 'utama' && $('#pg') && S.bundle) lukisUtama();
      var ks = $('#kSaya'); if (S.tab === 'keb' && ks) ks.innerHTML = senaraiSayaHtml();
    }).catch(function () { /* senyap */ });
  }
  function kebUntuk(ds) {
    var hit = (S.kebSaya || []).filter(function (r) { return r.STATUS === 'DILULUSKAN' && r.START_DATE <= ds && (r.END_DATE || r.START_DATE) >= ds; });
    hit.sort(function (a, b) { return (a.MASA_MULA ? 1 : 0) - (b.MASA_MULA ? 1 : 0); });
    return hit[0] || null;
  }
  function kadKeb(r) {
    var cuti = r.KATEGORI === 'CUTI', penuh = !r.MASA_MULA && r.KATEGORI !== 'DALAM';
    return '<div class="kebcard ' + (cuti ? 'cuti' : '') + '"><div class="ic">' + ic(cuti ? 'cal' : 'brief') + '</div><div><small>HARI INI ANDA</small><b>' + esc(r.TYPE) + ' · ' + (r.KATEGORI === 'DALAM' ? 'Tugas dalam sekolah' : 'Diluluskan') + '</b>' +
      '<span>' + (cuti || !r.REASON ? '' : esc(r.REASON) + '<br>') + esc(masaKeb(r)) + (penuh ? ' · Tidak perlu daftar masuk' : ' · Daftar masuk seperti biasa selepas kembali') + '</span></div></div>';
  }
  /* ======================================================================
     v1.6.0 (pelayan v5.0): PENGUMUMAN BERBILANG
     Satu kad gaya "Penting" (biru-emas). Ikon speaker sentiasa berkelip selagi ada
     pengumuman aktif; Maklum → kad kekal tanpa butang (v1.7). Status dibaca disimpan
     pada telefon ini (id → versi); pengumuman disunting muncul semula sebagai BARU.
     ====================================================================== */
  function hashTeks(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function senaraiUmum() {
    var hari = parts(kini()).ds, s = [];
    if (ciri('CIRI_PENGUMUMAN', 'HIDUP') === 'MATI') return [];   // v1.7: suis
    if (S.set && ('PWA_PENGUMUMAN_SENARAI' in S.set)) {
      try { s = JSON.parse(tetapan('PWA_PENGUMUMAN_SENARAI', '') || '[]'); } catch (e) { s = []; }
      if (!Array.isArray(s)) s = [];
      return s.filter(function (x) { return x && x.id && x.teks && (!x.tamat || x.tamat >= hari); })
        .sort(function (a, b) { return String(b.v || b.masa).localeCompare(String(a.v || a.masa)); });
    }
    var t = tetapan('PWA_PENGUMUMAN', '');                       // pelayan ≤ v4.9: satu pengumuman
    return t ? [{ id: 'lama', teks: t, v: 'h' + hashTeks(t) }] : [];
  }
  function umumDibaca() { try { return JSON.parse(ls.get(K.UMUM) || '{}') || {}; } catch (e) { return {}; } }
  function umumBaharu(sen) { var d = umumDibaca(); return sen.filter(function (x) { return d[x.id] !== x.v; }); }
  function tandaUmumDibaca(sen) { var d = {}; sen.forEach(function (x) { d[x.id] = x.v; }); ls.set(K.UMUM, JSON.stringify(d)); }
  function bilaUmum(iso) {
    var ds = String(iso || '').slice(0, 10), hari = parts(kini()).ds;
    if (!ds) return '';
    if (ds === hari) return 'hari ini ' + masa12(String(iso).slice(11, 16));
    if (ds === tarikhTambah(hari, -1)) return 'semalam';
    return ds.slice(8, 10) + '/' + ds.slice(5, 7);
  }
  function htmlUmum(sen, baru, penuh) {
    if (!penuh) {
      return '<button class="umumS" id="umumS"><span class="spk">' + ic('speaker') + '</span><span class="tx">' +
        (sen.length === 1 ? esc(sen[0].teks) : '<b>' + sen.length + ' pengumuman aktif</b>') + '</span><span class="lk">Lihat</span></button>';
    }
    var idB = {}; baru.forEach(function (x) { idB[x.id] = 1; });
    var banyak = sen.length > 1;
    return '<section class="umum" aria-label="Pengumuman"><div class="uh"><span class="spk bk">' + ic('speaker') + '</span><b>Pengumuman</b>' +
      (banyak ? '<small>' + sen.length + ' aktif</small>' : '') + '</div>' +
      sen.map(function (x, i) {
        var meta = [x.oleh ? esc(x.oleh) : '', x.masa ? esc(bilaUmum(x.masa)) : '', x.tamat ? 'hingga ' + esc(x.tamat.slice(8, 10) + '/' + x.tamat.slice(5, 7)) : ''].filter(Boolean).join(' · ');
        return '<div class="ui">' + (banyak ? '<span class="n">' + (i + 1) + '</span>' : '') + '<div class="ut"><p>' + esc(x.teks) + (idB[x.id] ? '<em>BARU</em>' : '') + '</p>' + (meta ? '<span>' + meta + '</span>' : '') + '</div></div>';
      }).join('') +
      (baru.length ? '<button class="btn block gold sm" id="umumOk">Maklum</button>' : '') + '</section>';   // v1.7: selepas Maklum, kad kekal tanpa butang
  }
  function lukisUmum() {
    var a = $('#umumA'), b = $('#umumB'); if (!a || !b) return;
    var sen = senaraiUmum(), baru = umumBaharu(sen);
    a.innerHTML = sen.length ? htmlUmum(sen, baru, true) : '';   // v1.7: kad sentiasa dipapar selagi pengumuman aktif
    b.innerHTML = '';
    var ok = $('#umumOk'); if (ok) ok.onclick = function () { vibrate(15); tandaUmumDibaca(sen); lukisUmum(); };
  }
  function kadPengumuman() { return ''; } // v1.6: diganti #umumA / #umumB (lukisUmum)

  /* ======================================================================
     v1.6.0 (pelayan v5.0): E2 LULUS SATU KETUKAN (Batal 5 saat)
     Keputusan hanya dihantar ke pelayan selepas 5 saat. Aplikasi ditutup /
     disembunyikan dalam tempoh itu → dihantar serta-merta.
     ====================================================================== */
  var LBL_E2 = { CUTI: ['c', 'CUTI'], LUAR: ['k', 'LUAR'], PERIBADI: ['k', 'PERIBADI'], PEMBETULAN: ['p', 'PEMBETULAN'], PINDA: ['p', 'MOHON PINDA'], BATAL: ['c', 'MOHON BATAL'] };   // v1.9
  function bolehE2() { return !!(S.bundle && S.bundle.menunggu) && ciri('CIRI_LULUS_UTAMA', 'HIDUP') !== 'MATI'; }
  function cariE2(id) { return ((S.bundle && S.bundle.menunggu && S.bundle.menunggu.senarai) || []).filter(function (x) { return x.id === id; })[0]; }
  function barisE2(x) {
    var tg = S.tangguh[x.id], l = LBL_E2[x.label] || LBL_E2.CUTI, tolak = tg && tg.kep === 'DITOLAK';
    if (tg) {
      return '<div class="lu done' + (tolak ? ' no' : '') + '"><div class="av">' + esc(inisial(x.nama)) + '</div><div class="tx"><b>' + esc(x.nama) + '</b><span class="st">' +
        ic(tolak ? 'x' : 'check') + (tolak ? 'Ditolak' : 'Diluluskan') + ' · ' + esc(x.ringkas) + '</span></div>' +
        '<button class="undo" data-batal="' + esc(x.id) + '"' + (tg.dihantar ? ' disabled' : '') + '>' + (tg.dihantar ? 'Menghantar…' : 'Batal · <span data-n="' + esc(x.id) + '">' + tg.n + '</span>') + '</button></div>';
    }
    return '<div class="lu"><div class="av">' + esc(inisial(x.nama)) + '</div><button class="tx" data-info="' + esc(x.id) + '"><b>' + esc(x.nama) + '</b><span><em class="' + l[0] + '">' + l[1] + '</em>' + esc(x.ringkas) + '</span></button>' +
      '<button class="tak" data-k="DITOLAK" data-id="' + esc(x.id) + '" aria-label="Tolak permohonan ' + esc(x.nama) + '">' + ic('x') + '</button>' +
      '<button class="ya" data-k="DILULUSKAN" data-id="' + esc(x.id) + '" aria-label="Lulus permohonan ' + esc(x.nama) + '">' + ic('check') + '</button></div>';
  }
  function notaGb() {
    var m = S.bundle.menunggu;
    return m.gb && !m.sayaGb && (m.senarai || []).some(function (x) { return x.jenis === 'CUTI'; })
      ? '<div class="e2n">' + ic('info') + '<span>Pelulus utama cuti: <b>' + esc(m.gb.n) + '</b> (' + esc(m.gb.j) + '). Kelulusan anda direkod <b>bagi pihak Guru Besar</b>.</span></div>' : '';
  }
  function lukisE2() {
    var el = $('#e2'); if (!el) return;
    if (!bolehE2() || !(S.bundle.menunggu.senarai || []).length) { el.innerHTML = ''; return; }
    var m = S.bundle.menunggu;
    el.innerHTML = '<div class="f3sec"><span>Menunggu kelulusan<span class="cnt">' + m.jumlah + '</span></span>' +
      (m.jumlah > 3 ? '<button id="e2Semua">Semua ' + ic('chevR') + '</button>' : '') + '</div>' +
      '<div class="lulus">' + m.senarai.slice(0, 3).map(barisE2).join('') + '</div>' + notaGb();
    var s = $('#e2Semua'); if (s) s.onclick = function () { lembaranE2(); };
  }
  function lukisE2Semua() {
    lukisE2();
    var sh = $('#e2Sh'); if (!sh) return;
    var sen = (S.bundle.menunggu && S.bundle.menunggu.senarai) || [];
    sh.innerHTML = sen.length ? sen.map(barisE2).join('') : '<div class="empty">' + ic('check') + '<div>Tiada permohonan menunggu.</div></div>';
  }
  function klikE2(e) {
    var b = e.target.closest('[data-k][data-id]'); if (b) { mulaTangguh(b.getAttribute('data-id'), b.getAttribute('data-k')); return; }
    b = e.target.closest('[data-batal]'); if (b) { batalTangguh(b.getAttribute('data-batal')); return; }
    b = e.target.closest('[data-info]'); if (b) infoE2(b.getAttribute('data-info'));
  }
  function lembaranE2() {
    lembaran('Menunggu kelulusan', '<div class="lulus flat" id="e2Sh"></div>' + notaGb(), function (ov) { $('#e2Sh', ov).onclick = klikE2; lukisE2Semua(); });
  }
  function infoE2(id) {
    var x = cariE2(id); if (!x) return;
    var l = LBL_E2[x.label] || LBL_E2.CUTI;
    lembaran(x.nama, '<div class="e2i"><em class="lb2 ' + l[0] + '">' + l[1] + '</em><p class="big">' + esc(x.ringkas) + '</p>' +
      (x.jenis === 'PINDA' ? '<div class="pindaq"><span class="ab"><em>Asal</em>' + esc(x.asal || '') + '</span><span class="ab ' + (x.label === 'BATAL' ? 'bt' : 'nw') + '"><em>Diminta</em>' + esc(x.minta || '') + '</span></div>' : '') +
      (x.sebab ? '<p>' + esc(x.sebab) + '</p>' : '') + '<p class="mut">Dihantar ' + esc(bilaUmum(x.dicipta)) + '</p></div>' + notaGb() +
      '<div class="row2 e2a"><button class="btn danger" data-k="DITOLAK">' + ic('x') + 'Tolak</button><button class="btn" data-k="DILULUSKAN">' + ic('check') + 'Lulus</button></div>', function (ov) {
        ov.querySelector('.e2a').onclick = function (e) { var b = e.target.closest('[data-k]'); if (!b) return; tutupSemua(); mulaTangguh(id, b.getAttribute('data-k')); };
      });
  }
  function mulaTangguh(id, kep) {
    var x = cariE2(id); if (!x || S.tangguh[id]) return;
    vibrate(15);
    var tg = S.tangguh[id] = { kep: kep, jenis: x.jenis, n: 5 };
    tg.iv = setInterval(function () {
      tg.n--;
      [].forEach.call(document.querySelectorAll('[data-n="' + id + '"]'), function (z) { z.textContent = tg.n; });
      if (tg.n <= 0) hantarTangguh(id);
    }, 1000);
    lukisE2Semua();
  }
  function batalTangguh(id) { var tg = S.tangguh[id]; if (!tg || tg.dihantar) return; clearInterval(tg.iv); delete S.tangguh[id]; lukisE2Semua(); }
  function hantarTangguh(id) {
    var tg = S.tangguh[id]; if (!tg || tg.dihantar) return;
    clearInterval(tg.iv); tg.dihantar = true; lukisE2Semua();
    api('putuskanPermohonan', tg.jenis, id, tg.kep).then(function (r) {
      delete S.tangguh[id];
      if (!r.ok) { toast(r.message); muatE2(); return; }
      S.bundle.menunggu = r.data; vibrate(20);
      toast(tg.kep === 'DILULUSKAN' ? 'Diluluskan. Pemohon dimaklumkan.' : 'Ditolak. Pemohon dimaklumkan.');
      lukisE2Semua();
    }).catch(function (e) { delete S.tangguh[id]; if (!e.senyap) toast(e.message); lukisE2Semua(); });
  }
  function flushTangguh() { Object.keys(S.tangguh).forEach(hantarTangguh); }
  function muatE2() { api('getMenungguKelulusan').then(function (r) { if (r.ok) { S.bundle.menunggu = r.data; lukisE2Semua(); } }).catch(function () { /* abaikan */ }); }

  /* ======================================================================
     v1.6.0 (pelayan v5.0): E1 SIAPA DI SEKOLAH + MOD KECEMASAN
     Super Admin & Pentadbir sahaja. Dikemas kini setiap minit di skrin Utama.
     ====================================================================== */
  var KAT_E1 = [['SEKOLAH', 'Di sekolah'], ['DALAM', 'Tugas dalam'], ['KELUAR', 'Keluar'], ['TIADA', 'Cuti / luar'], ['BELUM', 'Belum'], ['BALIK', 'Balik']];
  function adminSekolah() { var r = peranan(); return r === 'SUPER_ADMIN' || r === 'PENTADBIR'; }
  function lukisE1() {
    var el = $('#e1'); if (!el) return;
    var d = S.bundle && S.bundle.siapa;
    if (!d && adminSekolah() && S.bundle && S.bundle.kecemasan) { lukisKecSahaja(el); return; }   // v1.7: Siapa dimatikan, kecemasan hidup
    if (!d || !adminSekolah()) { el.innerHTML = ''; return; }
    var k = d.kiraan, j = Math.max(1, k.jumlah), kec = d.kecemasan || {}, pc = function (n) { return (n / j * 100).toFixed(1) + '%'; };
    el.innerHTML = '<div class="f3sec"><span>Siapa di sekolah sekarang</span><span class="tm">' + esc(masa12(d.masa)) + '</span></div><div class="wsk">' +
      (kec.aktif ? '<button class="kecon" id="e1Kec">' + ic('alert') + '<span><b>Mod kecemasan aktif</b><span>Dimulakan ' + esc(masa12(kec.mula)) + ' · klik untuk semakan berkumpul</span></span>' + ic('chevR') + '</button>' : '') +
      '<div class="tl"><button class="a" data-f="SEKOLAH"><b>' + k.sekolah + '</b><span>Di sekolah</span></button><button class="b" data-f="KELUAR"><b>' + k.keluar + '</b><span>Keluar</span></button>' +
      '<button class="c" data-f="TIADA"><b>' + k.tiada + '</b><span>Cuti / luar</span></button><button class="d" data-f="BELUM"><b>' + k.belum + '</b><span>Belum daftar</span></button></div>' +
      '<div class="bar" aria-hidden="true"><i style="width:' + pc(k.sekolah) + ';background:var(--ok)"></i><i style="width:' + pc(k.keluar) + ';background:var(--amber)"></i><i style="width:' + pc(k.tiada) + ';background:var(--info)"></i><i style="width:' + pc(k.belum) + ';background:var(--bad)"></i></div>' +
      '<div class="upd">' + k.jumlah + ' staf bertugas hari ini' + (k.balik ? ' · ' + k.balik + ' sudah balik' : '') + ' · dikemas kini setiap minit</div>' +
      '<div class="ft"><button class="btn ghost sm" id="e1Senarai">' + ic('list') + 'Lihat senarai</button>' +
      (!kec.aktif && ciri('CIRI_KECEMASAN', 'HIDUP') !== 'MATI' ? '<button class="btn sos sm" id="e1Sos">' + ic('alert') + 'Kecemasan</button>' : '') + '</div></div>';
    el.querySelector('.tl').onclick = function (e) { var b = e.target.closest('[data-f]'); if (b) lembaranSiapa(b.getAttribute('data-f')); };
    $('#e1Senarai').onclick = function () { lembaranSiapa('SEKOLAH'); };
    var sos = $('#e1Sos'); if (sos) sos.onclick = function () { sahMulaKec(); };
    var kb = $('#e1Kec'); if (kb) kb.onclick = function () { bukaKec(); };
  }
  function lukisKecSahaja(el) {
    var kec = S.bundle.kecemasan || {};
    el.innerHTML = '<div class="f3sec"><span>Kecemasan</span></div><div class="wsk">' + (kec.aktif
      ? '<button class="kecon" id="e1Kec" style="margin-bottom:0">' + ic('alert') + '<span><b>Mod kecemasan aktif</b><span>Dimulakan ' + esc(masa12(kec.mula)) + ' · klik untuk semakan berkumpul</span></span>' + ic('chevR') + '</button>'
      : '<div class="ft" style="margin-top:0"><button class="btn sos sm" id="e1Sos">' + ic('alert') + 'Mulakan mod kecemasan</button></div>') + '</div>';
    var sos = $('#e1Sos'); if (sos) sos.onclick = function () { sahMulaKec(); };
    var kb = $('#e1Kec'); if (kb) kb.onclick = function () { bukaKec(); };
  }
  function mulaE1() {
    hentiE1();
    if (!adminSekolah() || !(S.bundle && S.bundle.siapa)) return;
    S.e1Tm = setInterval(segarE1, 60000);
  }
  function hentiE1() { if (S.e1Tm) { clearInterval(S.e1Tm); S.e1Tm = null; } }
  function segarE1() {
    if (document.hidden) return;
    api('getSiapaDiSekolah').then(function (r) { if (r.ok && S.bundle) { S.bundle.siapa = r.data; lukisE1(); isiSiapa(); } }).catch(function () { /* abaikan */ });
  }
  function lembaranSiapa(f) {
    S.e1f = f || 'SEKOLAH'; S.e1q = '';
    lembaran('Siapa di sekolah', '<div class="pgsub2" id="e1Sub"></div><div class="seg4" id="e1Seg"></div><label class="srch">' + ic('search') + '<input id="e1Q" placeholder="Cari nama" autocomplete="off" aria-label="Cari nama staf"></label><div class="org" id="e1Sh"></div>', function (ov) {
      $('#e1Seg', ov).onclick = function (e) { var b = e.target.closest('button[data-f]'); if (b) { S.e1f = b.getAttribute('data-f'); isiSiapa(); } };
      $('#e1Q', ov).oninput = function () { S.e1q = this.value.trim().toLowerCase(); isiSiapa(); };
      isiSiapa();
    });
  }
  function isiSiapa() {
    var d = S.bundle && S.bundle.siapa, seg = $('#e1Seg'), sh = $('#e1Sh'); if (!seg || !sh || !d) return;
    var padan = function (x, c) { return x.k === c || (c === 'SEKOLAH' && x.k === 'DALAM'); };   // v1.8: tugas dalam = berada di sekolah
    var kira = function (c) { return d.staf.filter(function (x) { return padan(x, c); }).length; };
    var kats = KAT_E1.filter(function (k) { return (k[0] !== 'BALIK' && k[0] !== 'DALAM') || kira(k[0]); });   // v1.8: Tugas dalam (Keberadaan v2)
    $('#e1Sub').textContent = HARI[new Date(d.tarikh + 'T12:00:00Z').getUTCDay()] + ' ' + d.tarikh.slice(8, 10) + '/' + d.tarikh.slice(5, 7) + ' · ' + masa12(d.masa) + ' · ' + d.kiraan.jumlah + ' staf bertugas';
    seg.style.gridTemplateColumns = 'repeat(' + kats.length + ',1fr)';
    seg.innerHTML = kats.map(function (k) { return '<button data-f="' + k[0] + '" class="' + (S.e1f === k[0] ? 'on' : '') + '"><b>' + kira(k[0]) + '</b>' + k[1] + '</button>'; }).join('');
    var rows = d.staf.filter(function (x) { return padan(x, S.e1f) && (!S.e1q || x.n.toLowerCase().indexOf(S.e1q) !== -1); });
    rows.sort(function (a, b) { return bandingRank(a, b, a.rk, b.rk, a.n, b.n); });   // v1.7.3: hierarki jawatan
    sh.innerHTML = rows.length ? rows.map(function (x) {
      var kanan = (x.k === 'SEKOLAH' || (x.k === 'DALAM' && x.m)) ? '<div class="tm' + (x.l ? ' late' : '') + '">' + esc(x.m) + '<small>' + (x.l ? 'lewat' : 'masuk') + '</small></div>'
        : x.k === 'BALIK' ? '<div class="tm">' + esc(x.o) + '<small>balik</small></div>' : '';
      var sub = (x.k === 'KELUAR' || x.k === 'TIADA' || x.k === 'DALAM') && x.d ? x.d : (x.j || labelPeranan({ role: x.r, position: x.j }));
      return '<div class="og"><div class="av">' + esc(inisial(x.n)) + '</div><div class="tx"><b>' + esc(x.n) + '</b><span>' + esc(sub) + '</span></div>' + kanan + '</div>';
    }).join('') : '<div class="empty">' + ic('check') + '<div>' + (S.e1q ? 'Tiada nama sepadan.' : 'Tiada staf dalam kategori ini.') + '</div></div>';
  }
  /* ---------------- Mod kecemasan ---------------- */
  function sahMulaKec() {
    var pil = ['Latihan kebakaran', 'Kebakaran', 'Banjir', 'Ribut / bangunan', 'Lain-lain'];
    lembaran('Mulakan mod kecemasan?', '<div class="frm"><p class="lead">Semua Pentadbir dimaklumkan. Staf yang berada di sekolah disenaraikan untuk ditanda <b>selamat</b> di tempat berkumpul.</p>' +
      '<label class="lb">Jenis</label><div class="chips" id="kJ">' + pil.map(function (x, i) { return '<button class="cp' + (i === 0 ? ' on' : '') + '" data-v="' + x + '">' + x + '</button>'; }).join('') + '</div>' +
      '<div class="msg err" id="kErr"></div><button class="btn block sos" id="kGo">' + ic('alert') + 'Mula semakan berkumpul</button></div>', function (ov) {
        $('#kJ', ov).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); };
        $('#kGo', ov).onclick = function () {
          var btn = this, j = $('#kJ .on', ov).getAttribute('data-v');
          btn.disabled = true; btn.innerHTML = '<span class="spin sm"></span>Memulakan…';
          api('mulaKecemasan', j).then(function (r) {
            if (!r.ok) { btn.disabled = false; btn.innerHTML = ic('alert') + 'Mula semakan berkumpul'; $('#kErr', ov).textContent = r.message; return; }
            vibrate([60, 40, 60]); S.kec = r.data; kemasKecBundle(); bukaKec();
          }).catch(function (e) { btn.disabled = false; btn.innerHTML = ic('alert') + 'Mula semakan berkumpul'; if (!e.senyap) $('#kErr', ov).textContent = e.message; });
        };
      });
  }
  function kemasKecBundle() {
    var kn = S.kec && S.kec.aktif ? { aktif: true, id: S.kec.id, mula: S.kec.mula } : { aktif: false };
    if (S.bundle && S.bundle.siapa) S.bundle.siapa.kecemasan = kn;
    if (S.bundle && S.bundle.kecemasan) S.bundle.kecemasan = kn;
    lukisE1();
  }
  function bukaKec() {
    lembaran('Mod kecemasan', '<div id="kecIsi"></div>', function (ov) {
      $('#kecIsi', ov).onclick = klikKec;
      isiKec(); muatKec();
      S.kecTm = setInterval(function () { if (!document.hidden) muatKec(); }, 20000);
    }, function () { clearInterval(S.kecTm); S.kecTm = null; });
  }
  function muatKec() { api('getKecemasan').then(function (r) { if (r.ok) { S.kec = r.data; isiKec(); kemasKecBundle(); } }).catch(function () { /* abaikan */ }); }
  function isiKec() {
    var el = $('#kecIsi'), d = S.kec; if (!el) return;
    if (!d) { el.innerHTML = '<div class="none">' + ic('loader') + 'Memuatkan…</div>'; return; }
    if (!d.aktif) { el.innerHTML = '<div class="empty">' + ic('check') + '<div>Mod kecemasan telah tamat.</div></div>'; return; }
    var pct = d.jumlah ? Math.round(d.selamat / d.jumlah * 100) : 0, belum = d.jumlah - d.selamat;
    el.innerHTML = '<div class="sosban"><small>MOD KECEMASAN · DIMULAKAN ' + esc(masa12(d.mula).toUpperCase()) + '</small><h3>Semakan berkumpul</h3><p>' + esc((d.catatan ? d.catatan + ' · ' : '') + 'dimulakan oleh ' + d.oleh) + '</p>' +
      '<div class="pr"><i style="width:' + pct + '%"></i></div><div class="pn"><span>' + d.selamat + ' / ' + d.jumlah + ' selamat</span><span>' + belum + ' belum</span></div></div>' +
      '<div class="f3sec"><span>Di sekolah (' + d.jumlah + ')</span>' + (belum ? '<button data-semua="1">Tanda semua</button>' : '') + '</div>' +
      '<div class="org">' + (d.dalam.length ? d.dalam.map(function (x) {
        return '<button class="og' + (x.s ? ' ok' : '') + '" data-u="' + esc(x.id) + '" data-s="' + (x.s ? 1 : 0) + '" aria-pressed="' + (x.s ? 'true' : 'false') + '"><span class="ck' + (x.s ? ' on' : '') + '">' + (x.s ? ic('check') : '') + '</span><span class="tx"><b>' + esc(x.n) + '</b><span>' + (x.s ? 'Selamat · ' + esc(x.t) : 'Belum disahkan') + '</span></span></button>';
      }).join('') : '<div class="empty">' + ic('info') + '<div>Tiada staf berdaftar di sekolah sekarang.</div></div>') + '</div>' +
      (d.luar.length ? '<div class="f3sec"><span>Di luar kawasan (' + d.luar.length + ')</span></div><div class="org">' + d.luar.map(function (x) {
        return '<button class="og" data-u="' + esc(x.id) + '" data-s="0"><span class="av">' + esc(inisial(x.n)) + '</span><span class="tx"><b>' + esc(x.n) + '</b><span>' + esc(x.d) + '</span></span><span class="tg ' + (x.k === 'KELUAR' ? 'out' : 'no') + '">' + (x.k === 'KELUAR' ? 'KELUAR' : 'BELUM') + '</span></button>';
      }).join('') + '</div><div class="note">' + ic('info') + '<span>Klik nama staf di luar kawasan jika mereka sebenarnya berada di tempat berkumpul.</span></div>' : '') +
      (d.tiada ? '<div class="note">' + ic('info') + '<span>' + d.tiada + ' staf bercuti / bertugas di luar hari ini (tidak dikira).</span></div>' : '') +
      '<div class="sosbar"><button class="btn wa" data-kongsi="1">' + ic('wa') + 'Kongsi status</button><button class="btn ghost" data-tamat="1">Tamat</button></div>';
  }
  function klikKec(e) {
    var d = S.kec; if (!d || !d.aktif) return;
    var b = e.target.closest('[data-u]');
    if (b) { tandaKec([b.getAttribute('data-u')], b.getAttribute('data-s') !== '1'); return; }
    if (e.target.closest('[data-semua]')) { tandaKec(d.dalam.filter(function (x) { return !x.s; }).map(function (x) { return x.id; }), true); return; }
    if (e.target.closest('[data-kongsi]')) { kongsiKec(); return; }
    b = e.target.closest('[data-tamat]');
    if (b) {
      if (!b.classList.contains('sah')) { b.classList.add('sah'); b.textContent = 'Klik lagi untuk tamat'; setTimeout(function () { if (b.isConnected) { b.classList.remove('sah'); b.textContent = 'Tamat'; } }, 3500); return; }
      b.disabled = true; b.textContent = 'Menamatkan…';
      api('tamatKecemasan', d.id).then(function (r) {
        if (!r.ok) { toast(r.message); muatKec(); return; }
        S.kec = { aktif: false }; kemasKecBundle(); tutupSemua(); toast('Mod kecemasan tamat · ' + r.data.ringkasan + '.');
      }).catch(function (x) { if (!x.senyap) toast(x.message); });
    }
  }
  function tandaKec(ids, sel) {
    var d = S.kec; if (!ids.length) return;
    vibrate(12);
    var t = parts(kini()), jam = t.H + ':' + t.M, set = {}; ids.forEach(function (u) { set[u] = 1; });
    d.dalam.forEach(function (x) { if (set[x.id]) { x.s = sel; x.t = sel ? jam : ''; } });                 // paparan segera
    d.luar = d.luar.filter(function (x) { if (set[x.id] && sel) { d.dalam.push({ id: x.id, n: x.n, s: true, t: jam }); return false; } return true; });
    d.selamat = d.dalam.filter(function (x) { return x.s; }).length; d.jumlah = d.dalam.length;
    isiKec();
    api('tandaSelamat', d.id, ids, sel).then(function (r) { if (r.ok) { S.kec = r.data; isiKec(); } else { toast(r.message); muatKec(); } }).catch(function (x) { if (!x.senyap) toast(x.message); muatKec(); });
  }
  function kongsiKec() {
    var d = S.kec, t = parts(kini());
    var belum = d.dalam.filter(function (x) { return !x.s; });
    var L = ['*MOD KECEMASAN · SK KUBANG GAJAH*', 'Semakan berkumpul ' + masa12(d.mula) + (d.catatan ? ' (' + d.catatan + ')' : ''), '', '✅ Selamat: *' + d.selamat + '/' + d.jumlah + '*'];
    if (belum.length) { L.push(''); L.push('⏳ *Belum disahkan (' + belum.length + '):*'); belum.forEach(function (x, i) { L.push((i + 1) + '. ' + x.n); }); }
    if (d.luar.length) { L.push(''); L.push('🚪 *Di luar kawasan (' + d.luar.length + '):*'); d.luar.forEach(function (x, i) { L.push((i + 1) + '. ' + x.n + ' – ' + (x.k === 'KELUAR' ? 'keluar sekolah' : 'belum daftar masuk')); }); }
    L.push(''); L.push('_SKKG eHadir · ' + masa12(t.H + ':' + t.M) + '_');
    kongsiWa(L.join('\n'));
  }

  /* ---------------- Tetapan aplikasi › Pentadbir (Super Admin) ---------------- */
  function barisUmumTetapan() {
    var sen = senaraiUmum();
    return '<div class="sec sec-row"><span>Pengumuman skrin Utama</span><span class="cnt">' + sen.length + '/5</span></div><div class="rows" id="tUmum">' +
      (sen.length ? sen.map(function (x) {
        return '<div class="row umr"><span class="ic">' + ic('speaker') + '</span><span class="tx"><b>' + esc(x.teks) + '</b><span>' + esc(bilaUmum(x.v || x.masa)) + (x.tamat ? ' · hingga ' + esc(x.tamat.slice(8, 10) + '/' + x.tamat.slice(5, 7)) : ' · tiada tarikh tamat') + '</span></span>' +
          '<button class="ib" data-ubah="' + esc(x.id) + '" aria-label="Sunting pengumuman">' + ic('edit') + '</button><button class="ib bad" data-padam="' + esc(x.id) + '" aria-label="Padam pengumuman">' + ic('trash') + '</button></div>';
      }).join('') : '<div class="empty">' + ic('speaker') + '<div>Tiada pengumuman aktif.</div></div>') +
      (sen.length < 5 ? '<button class="row addr" id="tUmumBaru"><span class="ic">' + ic('plus') + '</span><span class="tx"><b>Tambah pengumuman</b><span>Ikon speaker berkelip pada semua telefon selagi pengumuman aktif</span></span></button>' : '') + '</div>';
  }
  function editorUmum(x) {
    var p = parts(kini());
    lembaran(x ? 'Sunting pengumuman' : 'Pengumuman baharu', '<div class="frm"><label class="lb" for="uT">Teks</label><textarea class="inp sm ta" id="uT" maxlength="240" rows="4" placeholder="Taklimat kokurikulum 2.30 petang di Bilik Mesyuarat.">' + esc(x ? x.teks : '') + '</textarea><div class="cntr" id="uN"></div>' +
      '<label class="lb" for="uTm">Tarikh tamat <small>(pilihan; hilang sendiri selepas tarikh ini)</small></label><input class="inp sm" type="date" id="uTm" min="' + p.ds + '" value="' + esc(x ? x.tamat || '' : '') + '">' +
      '<div class="msg err" id="uErr"></div><button class="btn block gold" id="uGo">' + ic('check') + (x ? 'Simpan & tanda BARU' : 'Terbitkan') + '</button></div>', function (ov) {
        var ta = $('#uT', ov), n = $('#uN', ov), up = function () { n.textContent = ta.value.length + '/240'; }; ta.oninput = up; up();
        $('#uGo', ov).onclick = function () {
          var btn = this; btn.disabled = true;
          api('simpanPengumuman', { id: x ? x.id : '', teks: ta.value, tamat: $('#uTm', ov).value }).then(function (r) {
            btn.disabled = false;
            if (!r.ok) { $('#uErr', ov).textContent = r.message; return; }
            S.set.PWA_PENGUMUMAN_SENARAI = JSON.stringify(r.data); tutupSemua(); pergi('tetapan'); toast(x ? 'Pengumuman dikemas kini.' : 'Pengumuman diterbitkan.');
          }).catch(function (e) { btn.disabled = false; if (!e.senyap) $('#uErr', ov).textContent = e.message; });
        };
        setTimeout(function () { try { ta.focus(); } catch (e) { /* abaikan */ } }, 200);
      });
  }
  function ikatUmumTetapan() {
    var el = $('#tUmum'); if (!el) return;
    el.onclick = function (e) {
      var b = e.target.closest('#tUmumBaru'); if (b) { editorUmum(null); return; }
      b = e.target.closest('[data-ubah]'); if (b) { editorUmum(senaraiUmum().filter(function (x) { return x.id === b.getAttribute('data-ubah'); })[0]); return; }
      b = e.target.closest('[data-padam]');
      if (b) {
        if (!b.classList.contains('sah')) { b.classList.add('sah'); toast('Klik ikon padam sekali lagi untuk sahkan.'); setTimeout(function () { b.classList.remove('sah'); }, 3500); return; }
        b.disabled = true;
        api('padamPengumuman', b.getAttribute('data-padam')).then(function (r) {
          if (!r.ok) { toast(r.message); b.disabled = false; return; }
          S.set.PWA_PENGUMUMAN_SENARAI = JSON.stringify(r.data); pergi('tetapan'); toast('Pengumuman dipadam.');
        }).catch(function (x) { b.disabled = false; if (!x.senyap) toast(x.message); });
      }
    };
  }
  function barisPentadbir(swH, segH) {
    if (!S.set || !('RINGKASAN_AKTIF' in S.set)) return '';
    return '<div data-bila="RINGKASAN_AKTIF=YA"><div class="sec">Ringkasan harian Pentadbir</div><div class="rows">' +
      '<div class="row col"><div class="rhd"><span class="tx"><b>Saluran</b><span>E-mel: ke e-mel penerima · App: notifikasi loceng</span></span></div>' + segH('RINGKASAN_SALURAN', [['EMEL', 'E-mel'], ['APP', 'App'], ['KEDUA', 'Kedua']], 'KEDUA') + '</div>' +
      '<div class="row"><span class="ic">' + ic('clock') + '</span><label class="tx" for="t_RINGKASAN_MASA"><b>Masa hantar</b><span>Selepas waktu masuk tamat</span></label><input class="inp sm jamw" type="time" id="t_RINGKASAN_MASA" data-k="RINGKASAN_MASA" value="' + esc(jamN(tetapan('RINGKASAN_MASA', '08:15')) || '08:15') + '"></div>' +
      '<div class="row col"><span class="tx"><b>Penerima</b><span>Klik untuk pilih. Tiada pilihan = semua Pentadbir</span></span><div class="pen" id="tPen"><span class="off">Memuatkan…</span></div>' +
      '<input type="hidden" class="inp" data-k="RINGKASAN_PENERIMA" id="t_RINGKASAN_PENERIMA" value="' + esc(tetapan('RINGKASAN_PENERIMA', '')) + '"></div>' +
      '<div class="row col"><span class="tx"><b>Pratonton & ujian</b><span id="tRingSt">Ujian dihantar kepada anda sahaja, ikut saluran yang disimpan.</span></span><div class="row2"><button class="btn sm ghost" id="tRingPra">' + ic('chart') + 'Pratonton</button><button class="btn sm" id="tRingUji">' + ic('mail') + 'Hantar ujian</button></div></div>' +
      '</div></div>';
  }
  function ikatPentadbirTetapan() {
    var pen = $('#tPen'); if (!pen) return;
    var hid = $('#t_RINGKASAN_PENERIMA');
    api('getRingkasanHarian').then(function (r) {
      if (!r.ok) { pen.innerHTML = '<span class="off">' + esc(r.message) + '</span>'; return; }
      var d = r.data, pilih = {}; (d.penerima || []).forEach(function (x) { pilih[x] = 1; });
      S.ringkas = d;
      pen.innerHTML = d.calon.map(function (c) { return '<button class="' + (pilih[c.id] ? 'on' : '') + '" data-id="' + esc(c.id) + '">' + esc(namaPendek(c.n)) + '<small>' + esc(c.j || labelPeranan({ role: c.r })) + (c.e ? '' : ' · tiada e-mel') + '</small></button>'; }).join('');
      pen.onclick = function (e) {
        var b = e.target.closest('button[data-id]'); if (!b) return;
        b.classList.toggle('on');
        hid.value = [].map.call(pen.querySelectorAll('button.on'), function (x) { return x.getAttribute('data-id'); }).join(',');
      };
      var st = d.status || {};
      if (st.masa) $('#tRingSt').textContent = 'Terakhir dihantar ' + st.masa.slice(8, 10) + '/' + st.masa.slice(5, 7) + ' ' + masa12(st.masa.slice(11, 16)) + ' (' + (st.jenis === 'AUTOMATIK' ? 'automatik' : 'manual') + ') · ' + (st.baris || d.baris);
    }).catch(function (e) { if (!e.senyap) pen.innerHTML = '<span class="off">' + esc(e.message) + '</span>'; });
    $('#tRingPra').onclick = function () { pratontonRingkasan(); };
    $('#tRingUji').onclick = function () {
      var btn = this; btn.disabled = true;
      api('hantarRingkasanSekarang', true).then(function (r) {
        btn.disabled = false;
        toast(r.ok ? 'Ujian dihantar kepada anda' + (r.data.emel ? ' (e-mel' + (r.data.app ? ' + notifikasi' : '') + ')' : r.data.app ? ' (notifikasi)' : '') + '.' : r.message);
      }).catch(function (e) { btn.disabled = false; if (!e.senyap) toast(e.message); });
    };
  }
  function pratontonRingkasan() {
    var x = S.ringkas; if (!x) return;
    var d = x.data, sen = function (t, a, f) { return a.length ? '<h4>' + t + '</h4><ul>' + a.slice(0, 30).map(function (y) { return '<li>' + esc(f(y)) + '</li>'; }).join('') + '</ul>' : ''; };
    lembaran('Pratonton ringkasan', '<div class="emel"><div class="eh"><small>SKKG eHADIR · RINGKASAN HARIAN</small><b>' + esc(d.hari + ', ' + d.tarikhPanjang) + '</b><span>' + esc((d.hijrah ? d.hijrah + ' · ' : '') + 'keadaan pada ' + masa12(d.masa)) + '</span></div>' +
      '<div class="eb"><table><tr><td>Hadir</td><td>' + d.hadir + ' / ' + d.jumlah + '</td></tr><tr><td>Lewat (selepas ' + esc(d.mulaSekolah) + ')</td><td>' + d.lewat.length + '</td></tr><tr><td>Cuti</td><td>' + d.cuti.length + '</td></tr><tr><td>Bertugas di luar</td><td>' + d.luar.length + '</td></tr><tr><td>Belum daftar masuk</td><td>' + d.belum.length + '</td></tr><tr><td>Relief ditetapkan hari ini</td><td>' + d.relief + '</td></tr></table>' +
      sen('Belum daftar masuk', d.belum, function (y) { return y.n; }) + sen('Lewat', d.lewat, function (y) { return y.n + ' · ' + y.m; }) + sen('Cuti', d.cuti, function (y) { return y.n + ' · ' + y.d; }) + sen('Bertugas di luar', d.luar, function (y) { return y.n + ' · ' + y.d; }) +
      (d.menunggu ? '<div class="e2n">' + ic('info') + '<span>' + d.menunggu + ' permohonan menunggu kelulusan.</span></div>' : '') + '</div>' +
      '<div class="ef">Notifikasi app: ' + esc(x.baris) + '</div></div>');
  }

  /* ======================================================================
     v1.7.0 (pelayan v5.1): SUIS CIRI, STATISTIK, KALENDAR SEKOLAH, PDF, CAP JARI
     ====================================================================== */
  function ciriOn(k, lalai) { return ciri(k, lalai || 'MATI') === 'HIDUP'; }
  /* ---------- Tetapan › Suis ciri baharu (bahagian tetapan hanya dipapar bila Hidup) ---------- */
  var SUIS_F3 = [
    ['CIRI_PENGUMUMAN', 'Pengumuman skrin Utama', 'Kad pengumuman dalam app & web app', 'HIDUP'],
    ['CIRI_SIAPA', 'Siapa di sekolah', 'Kad kehadiran langsung untuk Pentadbir', 'HIDUP'],
    ['CIRI_KECEMASAN', 'Mod kecemasan', 'Semakan berkumpul oleh Pentadbir', 'HIDUP'],
    ['CIRI_LULUS_UTAMA', 'Lulus satu ketukan', 'Di skrin Utama, dengan Batal 5 saat', 'HIDUP'],
    ['RINGKASAN_AKTIF', 'Ringkasan harian Pentadbir', 'E-mel / notifikasi setiap hari bekerja', 'TIDAK', ['TIDAK', 'YA']],
    ['CIRI_KEBENARAN_KELUAR', 'Kebenaran keluar sekolah', 'Wajib pilih Pentadbir (GB / PK)', 'HIDUP'],
    ['CIRI_STATISTIK', 'Statistik peribadi', 'Tab Rekod: prestasi bulanan setiap staf', 'MATI'],
    ['CIRI_KALENDAR', 'Kalendar sekolah', 'Tab Rekod › Sekolah: cuti & program', 'MATI'],
    ['CIRI_PDF_BULANAN', 'PDF bulanan peribadi', 'Muat turun rekod sebulan dengan tandatangan', 'MATI'],
    ['CIRI_CAP_JARI', 'Cap jari / Face ID', 'Staf hidupkan sendiri di Profil', 'MATI'],
    ['CIRI_LAPORAN_BULANAN', 'Laporan bulanan Guru Besar', 'PDF ke e-mel setiap bulan · papar di Profil', 'MATI'],
    ['CIRI_PDPA', 'Simpan data ikut PDPA', 'Notis privasi & arkib automatik', 'MATI'],
    ['CIRI_BUKU_KEC', 'Buku kedatangan kecemasan', 'Cetak & isi semula bila sistem tidak dapat dicapai', 'MATI'],
    ['CIRI_KEBERADAAN_V2', 'Keberadaan v2 (4 kategori)', 'Tugas luar · Tugas dalam · Cuti · Urusan peribadi', 'MATI']
  ];
  function barisSuisF3(segH) {
    var ada = SUIS_F3.filter(function (x) { return S.set && (x[0] in S.set); });
    if (!ada.length) return '';
    return '<div class="sec">Suis ciri baharu</div><div class="rows">' + ada.map(function (x) {
      var v = x[4] || ['MATI', 'HIDUP'];
      return '<div class="row col"><div class="rhd"><span class="tx"><b>' + x[1] + '</b><span>' + x[2] + '</span></span></div>' + segH(x[0], [[v[0], 'Mati'], [v[1], 'Hidup']], x[3]) + '</div>';
    }).join('') + '</div><div class="note">' + ic('info') + '<span>Tetapan bagi setiap ciri dipaparkan di bawah apabila suisnya <b>Hidup</b>. Tekan <b>Simpan tetapan</b> untuk berkuat kuasa.</span></div>';
  }
  /** Tunjuk / sembunyi bahagian tetapan ikut suis yang dipilih (sebelum disimpan). */
  function kemasBila() {
    [].forEach.call(document.querySelectorAll('#pg [data-bila]'), function (el) {
      var p = el.getAttribute('data-bila').split('='), sg = document.querySelector('#pg .seg[data-k="' + p[0] + '"] .on');
      el.hidden = !!sg && sg.getAttribute('data-v') !== p[1];
    });
  }
  function barisPdfTetapan() {
    if (!S.set || !('PDF_TTD_1' in S.set)) return '';
    return '<div data-bila="CIRI_PDF_BULANAN=HIDUP"><div class="sec">PDF bulanan peribadi</div><div class="rows">' +
      '<div class="row col"><label class="tx" for="t_PDF_TTD_1"><b>Baris tandatangan kiri</b></label><input class="inp sm" id="t_PDF_TTD_1" data-k="PDF_TTD_1" maxlength="60" value="' + esc(tetapan('PDF_TTD_1', 'Tandatangan pegawai')) + '"></div>' +
      '<div class="row col"><label class="tx" for="t_PDF_TTD_2"><b>Baris tandatangan kanan</b></label><input class="inp sm" id="t_PDF_TTD_2" data-k="PDF_TTD_2" maxlength="60" value="' + esc(tetapan('PDF_TTD_2', 'Disahkan oleh Guru Besar')) + '"></div></div></div>';
  }

  /* ---------- Rekod: Saya / Sekolah, statistik, PDF ---------- */
  function rekodAtas(key) {
    var h = '';
    if (ciriOn('CIRI_KALENDAR')) h += '<div class="seg2r" id="rkMod"><button data-v="SAYA" class="' + (S.rekodMod !== 'SEKOLAH' ? 'on' : '') + '">Saya</button><button data-v="SEKOLAH" class="' + (S.rekodMod === 'SEKOLAH' ? 'on' : '') + '">Sekolah</button></div>';
    return h;
  }
  function rekodBawah(key) {
    var h = '';
    if (ciriOn('CIRI_STATISTIK')) h += '<div id="rkStat"><div class="f3sec"><span>Prestasi bulan ini</span></div><div class="pres"><div class="none">' + ic('loader') + 'Memuatkan statistik…</div></div></div>';
    else if (ciriOn('CIRI_PDF_BULANAN')) h += '<button class="btn block ghost pdfb" data-pdf="' + key + '">' + ic('download') + 'Muat turun PDF ' + esc(BULAN[+key.slice(5, 7) - 1] + ' ' + key.slice(0, 4)) + '</button>';
    return h;
  }
  function ikatRekodF3(key) {
    var m = $('#rkMod'); if (m) m.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; S.rekodMod = b.getAttribute('data-v'); lukisRekod(); };
    var pg = $('#pg'); if (pg) pg.addEventListener('click', function (e) { var b = e.target.closest('[data-pdf]'); if (b) muatPdfBulanan(b, b.getAttribute('data-pdf')); });
    if (ciriOn('CIRI_STATISTIK')) muatStatistik(key);
  }
  function muatStatistik(key) {
    S.stat = S.stat || {};
    var lukis = function (d) { var el = $('#rkStat'); if (el && S.tab === 'rekod') el.innerHTML = statistikHtml(d, key); };
    if (S.stat[key]) lukis(S.stat[key]);
    api('getStatistikSaya', key).then(function (r) {
      if (!r.ok) { var el = $('#rkStat'); if (el) el.innerHTML = r.code === 'TIDAK_DIKENALI' ? '' : '<div class="pres"><div class="none">' + ic('alert') + esc(r.message) + '</div></div>'; return; }
      S.stat[key] = r.data; lukis(r.data);
    }).catch(function () { /* abaikan */ });
  }
  function delta(n, lama, songsang, unit) {
    var d = n - lama; if (!lama && !n) return '';
    if (d === 0) return '<span class="eq">sama</span>';
    var baik = songsang ? d < 0 : d > 0;
    return '<span class="' + (baik ? 'up' : 'dn') + '">' + (d > 0 ? '▲' : '▼') + Math.abs(d) + (unit || '') + '</span>';
  }
  function statistikHtml(d, key) {
    var a = d.ini, b = d.lalu, p = Math.max(0, Math.min(100, a.ketepatan || 0)), C = 97.4;
    var mm = function (t) { var x = String(t || '').split(':'); return x.length > 1 ? (+x[0]) * 60 + (+x[1]) : null; };
    var pm = mm(a.purataMasuk), pl = mm(b.purataMasuk);
    var dPurata = pm !== null && pl !== null ? (pm === pl ? '<span class="eq">sama</span>' : '<span class="' + (pm < pl ? 'up' : 'dn') + '">' + (pm < pl ? '−' : '+') + Math.abs(pm - pl) + ' min</span>') : '';
    return '<div class="f3sec"><span>Prestasi ' + esc(d.label) + '</span>' + (d.pdf ? '<button data-pdf="' + key + '">' + ic('download') + ' PDF</button>' : '') + '</div>' +
      '<div class="pres"><div class="top"><div class="ring"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--line-2)" stroke-width="4"/><circle cx="18" cy="18" r="15.5" fill="none" stroke="url(#rgG)" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + (C * p / 100).toFixed(1) + ' ' + C + '"/><defs><linearGradient id="rgG"><stop offset="0" stop-color="#E0BE5A"/><stop offset="1" stop-color="#B08A1C"/></linearGradient></defs></svg><b>' + p + '%<small>tepat masa</small></b></div>' +
      '<div class="cmp"><div><span>Hari hadir</span><em>' + a.hadir + ' ' + delta(a.hadir, b.hadir) + '</em></div><div><span>Lewat</span><em>' + a.lewat + ' ' + delta(a.lewat, b.lewat, true) + '</em></div>' +
      '<div><span>Purata masuk</span><em>' + esc(a.purataMasuk || '—') + ' ' + dPurata + '</em></div><div class="vs">Berbanding ' + esc(d.labelLalu) + '</div></div></div>' +
      (d.harian.length ? '<h5>Waktu masuk harian <span>garis ' + esc(d.mulaSekolah) + '</span></h5><div class="chart">' + cartaMasuk(d) + '</div><div class="clg"><span><i style="background:#29508A"></i>Tepat masa</span><span><i style="background:#B7791F"></i>Lewat</span><span><i class="gr"></i>Waktu mula</span></div>' : '<div class="none" style="margin-top:12px">' + ic('cal') + 'Tiada rekod masuk bulan ini.</div>') +
      '<div class="tri"><div><b>' + d.relief + '</b><span>Relief diberi</span></div><div><b>' + d.keluar + '</b><span>Keluar sekolah</span></div><div><b>' + a.cuti + '</b><span>Hari cuti</span></div></div></div>';
  }
  function cartaMasuk(d) {
    var w = 330, h = 116, xs = d.harian, mula = (function (t) { var x = t.split(':'); return (+x[0]) * 60 + (+x[1]); })(d.mulaSekolah || '07:30');
    var vals = xs.map(function (x) { return x.m; }), lo = Math.min.apply(null, vals.concat([mula - 30])), hi = Math.max.apply(null, vals.concat([mula + 15]));
    var y = function (m) { return 10 + (h - 26) * (m - lo) / Math.max(1, hi - lo); };
    var hari = function (t) { return +t.slice(8, 10); }, x0 = 12, x1 = w - 12, xf = function (t) { return x0 + (x1 - x0) * (hari(t) - 1) / 30; };
    var pts = xs.map(function (x) { return xf(x.t).toFixed(1) + ',' + y(x.m).toFixed(1); }).join(' ');
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="Carta waktu masuk harian">' +
      '<line x1="0" x2="' + w + '" y1="' + y(mula).toFixed(1) + '" y2="' + y(mula).toFixed(1) + '" stroke="#D92D20" stroke-dasharray="4 4" stroke-width="1.2"/>' +
      (xs.length > 1 ? '<polyline points="' + pts + '" fill="none" stroke="#29508A" stroke-width="2" stroke-linejoin="round"/>' : '') +
      xs.map(function (x) { return '<circle cx="' + xf(x.t).toFixed(1) + '" cy="' + y(x.m).toFixed(1) + '" r="3.3" fill="' + (x.l ? '#B7791F' : '#29508A') + '"/>'; }).join('') +
      '<text x="' + x0 + '" y="' + (h - 1) + '" font-size="9.5" fill="#94A3B8">1</text><text x="' + x1 + '" y="' + (h - 1) + '" font-size="9.5" fill="#94A3B8" text-anchor="end">31</text></svg>';
  }
  function muatPdfBulanan(btn, key) {   // v1.8: muat turun · cetak · e-mel
    var label = BULAN[+key.slice(5, 7) - 1] + ' ' + key.slice(0, 4);
    aksiFail({ tajuk: 'Rekod kehadiran ' + label, api: 'getPdfBulananSaya', args: [key], emel: 'PERIBADI', nota: 'PDF rekod kehadiran anda dengan ruang tandatangan.' });
  }
  function muatPdfBulananLama(btn, key) {
    btn.disabled = true;
    api('getPdfBulananSaya', key).then(function (r) {
      btn.disabled = false;
      if (!r.ok) { toast(r.message); return; }
      var bin = atob(r.data.b64), u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' }));
      var a = document.createElement('a'); a.href = url; a.download = r.data.nama; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      toast('PDF ' + r.data.nama + ' dimuat turun.');
    }).catch(function (e) { btn.disabled = false; if (!e.senyap) toast(e.message); });
  }
  /* ---------- Kalendar sekolah ---------- */
  function lukisKalSekolah(key) {
    var el = $('#rkSek'); if (!el) return;
    S.kalSek = S.kalSek || {};
    var lukis = function (d) {
      if (!$('#rkSek')) return;
      var a = key.split('-'), y = +a[0], m = +a[1], mula = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, today = parts(kini()).ds;
      var acaraBy = {}; d.acara.forEach(function (x) { acaraBy[x.id] = x; });
      var sel = S.kalPilih && S.kalPilih.slice(0, 7) === key ? S.kalPilih : (today.slice(0, 7) === key ? today : key + '-01');
      var g = '<div class="kal"><div class="hd7">' + ['ISN', 'SEL', 'RAB', 'KHA', 'JUM', 'SAB', 'AHD'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div><div class="gd">';
      for (var i = 0; i < mula; i++) g += '<span class="d em"></span>';
      d.hari.forEach(function (h) {
        var ac = h.acara.map(function (id) { return acaraBy[id]; }).filter(Boolean);
        var cls = 'd' + (h.cuti ? ' cu' : !h.kerja ? ' we' : '') + (ac.length && !h.cuti ? ' pg' : '') + (h.t === today ? ' td' : '') + (h.t === sel ? ' sel' : '');
        var sub = h.cuti ? 'Cuti' : ac.length ? ac[0].tajuk : '';
        g += '<button class="' + cls + '" data-h="' + h.t + '">' + (+h.t.slice(8, 10)) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</button>';
      });
      g += '</div><div class="lg"><span><i style="background:var(--bad-bg);box-shadow:inset 0 0 0 1px var(--bad)"></i>Cuti</span><span><i style="background:var(--info-bg);box-shadow:inset 0 0 0 1px var(--info)"></i>Program / acara</span><span><i style="box-shadow:inset 0 0 0 2px var(--gold-500)"></i>Hari ini</span></div></div>';
      var hs = d.hari.filter(function (h) { return h.t === sel; })[0] || d.hari[0];
      var acHari = hs.acara.map(function (id) { return acaraBy[id]; }).filter(Boolean);
      var det = '<div class="hdet"><b>' + esc(HARI[new Date(hs.t + 'T12:00:00Z').getUTCDay()] + ', ' + (+hs.t.slice(8, 10)) + ' ' + BULAN[+hs.t.slice(5, 7) - 1] + ' ' + hs.t.slice(0, 4)) + '</b><small>' + (hs.cuti ? esc(hs.cuti.j + ' · ' + hs.cuti.n) : hs.kerja ? 'Hari bekerja' : 'Hujung minggu') + '</small>' +
        (acHari.length ? '<ul>' + acHari.map(function (x) { return '<li><span>' + esc(x.tajuk) + '</span><em>' + esc(x.jenis) + '</em></li>'; }).join('') + '</ul>' : '') + '</div>';
      var senarai = (d.acara.length || d.hari.some(function (h) { return h.cuti; })) ? '<div class="f3sec"><span>Acara & cuti ' + esc(d.label) + '</span></div><div class="rows">' +
        d.hari.filter(function (h) { return h.cuti; }).map(function (h) { return '<div class="row kr"><span class="ic bad">' + ic('cal') + '</span><span class="tx"><b>' + esc(h.cuti.n) + '</b><span>' + esc(h.t.slice(8, 10) + '/' + h.t.slice(5, 7) + ' · ' + h.cuti.j) + '</span></span></div>'; }).join('') +
        d.acara.map(function (x) { return '<div class="row kr"><span class="ic">' + ic('star') + '</span><span class="tx"><b>' + esc(x.tajuk) + '</b><span>' + esc(julatTarikh(x.mula, x.tamat) + ' · ' + x.jenis) + '</span></span>' + (d.boleh ? '<button class="ib bad" data-padamac="' + esc(x.id) + '" aria-label="Padam acara">' + ic('trash') + '</button>' : '') + '</div>'; }).join('') + '</div>' : '';
      el.innerHTML = g + det + senarai + (d.boleh ? '<button class="btn block ghost addb" id="kalTambah">' + ic('plus') + 'Tambah cuti / program</button>' : '');
      el.querySelector('.gd').onclick = function (e) { var b = e.target.closest('[data-h]'); if (!b) return; S.kalPilih = b.getAttribute('data-h'); vibrate(6); lukis(d); };
      var t = $('#kalTambah'); if (t) t.onclick = function () { borangAcara(key, d); };
      [].forEach.call(el.querySelectorAll('[data-padamac]'), function (b) { b.onclick = function () {
        if (!b.classList.contains('sah')) { b.classList.add('sah'); toast('Klik ikon padam sekali lagi untuk sahkan.'); setTimeout(function () { b.classList.remove('sah'); }, 3500); return; }
        b.disabled = true; api('padamAcara', b.getAttribute('data-padamac')).then(function (r) { if (!r.ok) { toast(r.message); b.disabled = false; return; } delete S.kalSek[key]; toast('Acara dipadam.'); lukisKalSekolah(key); });
      }; });
    };
    if (S.kalSek[key]) lukis(S.kalSek[key]); else el.innerHTML = '<div class="kal"><div class="none">' + ic('loader') + 'Memuatkan kalendar…</div></div>';
    api('getKalendarSekolah', key).then(function (r) {
      if (!r.ok) { if ($('#rkSek')) $('#rkSek').innerHTML = '<div class="kal"><div class="none">' + ic('alert') + esc(r.message) + '</div></div>'; return; }
      S.kalSek[key] = r.data; lukis(r.data);
    }).catch(function (e) { if (!e.senyap && $('#rkSek')) $('#rkSek').innerHTML = '<div class="kal"><div class="none">' + ic('wifiOff') + esc(e.message) + '</div></div>'; });
  }
  function borangAcara(key, d) {
    var awal = S.kalPilih && S.kalPilih.slice(0, 7) === key ? S.kalPilih : parts(kini()).ds;
    lembaran('Tambah cuti / program', '<div class="frm"><label class="lb" for="aT">Nama</label><input class="inp sm" id="aT" maxlength="80" placeholder="Hari Sukan Sekolah">' +
      '<label class="lb">Jenis</label><div class="chips" id="aJ">' + d.jenis.map(function (x, i) { return '<button class="cp' + (i === 0 ? ' on' : '') + '" data-v="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
      '<label class="lb">Tarikh</label><div class="row2"><input class="inp sm" type="date" id="aM" value="' + awal + '"><input class="inp sm" type="date" id="aZ" value="' + awal + '"></div>' +
      '<p class="fnote">Cuti sekolah / cuti umum menjadikan hari itu <b>bukan hari bekerja</b> (tiada daftar masuk, tiada relief).</p>' +
      '<div class="msg err" id="aErr"></div><button class="btn block gold" id="aGo">' + ic('check') + 'Simpan</button></div>', function (ov) {
        $('#aJ', ov).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); };
        $('#aM', ov).onchange = function () { if ($('#aZ', ov).value < this.value) $('#aZ', ov).value = this.value; };
        $('#aGo', ov).onclick = function () {
          var btn = this; btn.disabled = true;
          api('simpanAcara', { tajuk: $('#aT', ov).value, jenis: $('#aJ .on', ov).getAttribute('data-v'), mula: $('#aM', ov).value, tamat: $('#aZ', ov).value }).then(function (r) {
            btn.disabled = false;
            if (!r.ok) { $('#aErr', ov).textContent = r.message; return; }
            tutupSemua(); S.kalSek = {}; S.kalPilih = $('#aM', ov) ? $('#aM', ov).value : S.kalPilih; toast('Disimpan dalam kalendar sekolah.'); lukisKalSekolah(key);
          }).catch(function (e) { btn.disabled = false; if (!e.senyap) $('#aErr', ov).textContent = e.message; });
        };
      });
  }

  /* ---------- Cap jari / Face ID (WebAuthn, peranti platform) ---------- */
  function b64u(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function ub64(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }
  function rawak(n) { var a = new Uint8Array(n); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; }); return a; }
  function bioSedia() {
    if (!window.PublicKeyCredential || !navigator.credentials || !PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) return Promise.resolve(false);
    return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; });
  }
  function bioSimpanan() { try { var o = JSON.parse(ls.get(K.BIO) || 'null'); return o && o.bioId && o.rahsia && o.credId ? o : null; } catch (e) { return null; } }
  function bioUntuk(mykad) { var o = bioSimpanan(); return o && o.mykad === mykad ? o : null; }
  function bioCipta(nama) {
    return navigator.credentials.create({ publicKey: {
      challenge: rawak(32), rp: { name: 'SKKG eHadir', id: location.hostname },
      user: { id: rawak(16), name: topeng(S.mykad) || 'staf', displayName: nama || 'Staf SKKG' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000, attestation: 'none' } });
  }
  function bioSahkan(o) {
    return navigator.credentials.get({ publicKey: { challenge: rawak(32), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: ub64(o.credId), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
  }
  function barisCapJari() {
    if (!ciriOn('CIRI_CAP_JARI')) return '';
    var on = !!bioUntuk(S.mykad || ls.get(K.MYKAD));
    return '<label class="row" id="rBio"><span class="ic">' + ic('fp') + '</span><span class="tx"><b>Cap jari / Face ID</b><span id="bioTx">' + (on ? 'Hidup pada telefon ini · ganti taip PIN' : 'Log masuk tanpa taip PIN') + '</span></span><span class="sw"><input type="checkbox" id="swBio"' + (on ? ' checked' : '') + '><i></i></span></label>';
  }
  function ikatCapJari() {
    var sw = $('#swBio'); if (!sw) return;
    sw.onchange = function () {
      var hidup = this.checked, el = this;
      el.disabled = true;
      if (!hidup) {
        var o = bioSimpanan(); ls.set(K.BIO, null);
        (o ? api('batalCapJari', o.bioId) : Promise.resolve()).catch(function () {}).then(function () { el.disabled = false; $('#bioTx').textContent = 'Log masuk tanpa taip PIN'; toast('Cap jari / Face ID dimatikan. Gunakan PIN.'); });
        return;
      }
      bioSedia().then(function (ada) {
        if (!ada) throw new Error('Telefon ini tidak menyokong cap jari / Face ID untuk aplikasi web, atau kunci skrin belum ditetapkan.');
        return bioCipta(S.bundle.session.user.name);
      }).then(function (cred) {
        if (!cred) throw new Error('Pendaftaran dibatalkan.');
        var credId = b64u(cred.rawId);
        var label = [S.dev && S.dev.device, S.dev && S.dev.os].filter(Boolean).join(' · ') || 'Telefon';
        return api('daftarCapJari', (S.dev && S.dev.id) || idPeranti(), label).then(function (r) {
          if (!r.ok) throw new Error(r.message);
          ls.set(K.BIO, JSON.stringify({ bioId: r.data.bioId, rahsia: r.data.rahsia, credId: credId, mykad: S.mykad || ls.get(K.MYKAD) }));
          if (!ls.get(K.MYKAD) && S.mykad) { ls.set(K.MYKAD, S.mykad); ls.set(K.NAMA, S.bundle.session.user.name); var si = $('#swIngat'); if (si) si.checked = true; }
          el.disabled = false; $('#bioTx').textContent = 'Hidup pada telefon ini · ganti taip PIN'; vibrate(30);
          toast('Cap jari / Face ID dihidupkan. Kali seterusnya, sentuh ikon cap jari di skrin PIN.');
        });
      }).catch(function (e) {
        el.checked = false; el.disabled = false;
        if (e && e.senyap) return;
        toast(e && e.name === 'NotAllowedError' ? 'Pengesahan dibatalkan atau tamat masa. Cuba lagi.' : (e && e.message) || 'Cap jari / Face ID tidak dapat dihidupkan.');
      });
    };
  }
  /** Skrin PIN: kunci cap jari menggantikan butang "Padam" jika telefon ini didaftarkan. */
  function pasangKunciBio() {
    var o = bioUntuk(S.mykad), kp = $('#kp'); if (!o || !kp) return;
    var x = kp.querySelector('button[data-k="x"]'); if (!x) return;
    x.setAttribute('data-k', 'bio'); x.className = 'bio-k'; x.setAttribute('aria-label', 'Log masuk dengan cap jari / Face ID'); x.innerHTML = ic('fp');
    S.bioAuto = S.bioAuto || false;
    if (!S.bioAuto && !ios()) { S.bioAuto = true; setTimeout(function () { if ($('#kp')) mulaBio(); }, 350); }
  }
  function mulaBio() {
    var o = bioUntuk(S.mykad), kp = $('#kp'), msg = $('#msg'); if (!o || !kp || kp.dataset.busy) return;
    msg.className = 'msg'; msg.textContent = 'Sahkan dengan cap jari / Face ID…';
    bioSahkan(o).then(function (as) {
      if (!as) throw new Error('');
      kp.dataset.busy = '1'; $('#dots').classList.add('busy'); msg.textContent = 'Mengesahkan…';
      return panggil('bio', { bioId: o.bioId, rahsia: o.rahsia, deviceId: (S.dev && S.dev.id) || idPeranti() }).then(function (r) {
        if (r && r.ok && r.token) { ls.set(K.NAMA, r.nama || ''); simpanToken(r.token); msg.textContent = 'Berjaya. Memuatkan…'; return mulaUtama(); }
        if (r && (r.kod === 'BIO_TIADA' || r.kod === 'BIO_MATI')) ls.set(K.BIO, null);
        gagalPin((r && (r.mesej || r.message)) || 'Cap jari / Face ID tidak berjaya. Masukkan PIN.', r && r.kod);
        if (r && (r.kod === 'BIO_TIADA' || r.kod === 'BIO_MATI')) { var b = kp.querySelector('[data-k="bio"]'); if (b) { b.setAttribute('data-k', 'x'); b.className = 'fn'; b.textContent = 'Padam'; } }
      });
    }).catch(function (e) {
      if (!$('#kp')) return;
      delete kp.dataset.busy; $('#dots').classList.remove('busy');
      msg.className = 'msg'; msg.textContent = e && e.message && e.name !== 'NotAllowedError' ? e.message : 'Masukkan PIN, atau sentuh ikon cap jari untuk cuba lagi.';
    });
  }

  /* ======================================================================
     v1.7.3 (pelayan v5.1.3): SUSUNAN NAMA IKUT HIERARKI JAWATAN
     Pelayan menghantar senarai mengikut hierarki (GB → PK → guru khusus → guru A–Z → staf sokongan)
     dan RANK / rk bagi setiap staf. Super Admin mengubah urutan & kata kunci di sini.
     ====================================================================== */
  function bandingRank(a, b, ra, rb, na, nb) { return ((ra || 99999) - (rb || 99999)) || String(na || '').localeCompare(String(nb || '')); }
  function barisSusunan() {
    if (peranan() !== 'SUPER_ADMIN' || !S.set || !('SUSUNAN_JAWATAN' in S.set)) return '';
    return '<div class="sec">Susunan nama</div><div class="rows"><button class="row" id="tSusun"><span class="ic">' + ic('list') + '</span><span class="tx"><b>Susunan jawatan</b><span>' +
      (String(S.set.SUSUNAN_JAWATAN || '').trim() ? 'Diubah suai' : 'Lalai') + ': GB → PK → guru khusus → guru A–Z → staf sokongan</span></span>' + ic('chevR') + '</button></div>';
  }
  function editorSusunan() {
    var data = null;
    var lukis = function (ov) {
      var s = data.susunan;
      $('#sjL', ov).innerHTML = s.map(function (x, i) {
        return '<div class="sjr"><span class="no">' + (i + 1) + '</span><div class="tx"><b>' + esc(x.l) + '</b><span>' + (x.id === 'LAIN' ? 'Jawatan yang tidak sepadan dengan mana-mana kata kunci' : esc(x.k || '—')) + '</span>' +
          (x.bil ? '<em>' + x.bil + ' staf' + (x.contoh && x.contoh.length ? ': ' + esc(x.contoh.map(namaPendek).join(', ')) + (x.bil > x.contoh.length ? '…' : '') : '') + '</em>' : '<em class="kosong">Tiada staf</em>') + '</div>' +
          '<div class="ab"><button class="ib" data-n="' + i + '" data-d="-1" aria-label="Naik"' + (i ? '' : ' disabled') + '>' + ic('up') + '</button><button class="ib" data-n="' + i + '" data-d="1" aria-label="Turun"' + (i < s.length - 1 ? '' : ' disabled') + '>' + ic('down') + '</button>' +
          (x.id === 'LAIN' ? '' : '<button class="ib" data-e="' + i + '" aria-label="Ubah kata kunci">' + ic('edit') + '</button>') + '</div></div>';
      }).join('');
    };
    lembaran('Susunan jawatan', '<p class="fnote" style="margin-top:0">Nama disusun ikut urutan di bawah; dalam setiap jawatan, A–Z (gelaran EN / PN / HJ / DR diabaikan). Jawatan dikenal pasti daripada lajur <b>Jawatan</b> menggunakan kata kunci.</p>' +
      '<div id="sjL"><div class="none">' + ic('loader') + 'Memuatkan…</div></div><div class="msg err" id="sjErr"></div>' +
      '<div class="row2" style="margin-top:12px"><button class="btn ghost" id="sjLalai">Kembali ke lalai</button><button class="btn gold" id="sjSimpan">' + ic('check') + 'Simpan</button></div>', function (ov) {
        api('getSusunanJawatan').then(function (r) { if (!r.ok) { $('#sjErr', ov).textContent = r.message; return; } data = r.data; lukis(ov); });
        $('#sjL', ov).onclick = function (e) {
          var b = e.target.closest('button'); if (!b || !data) return;
          var s = data.susunan;
          if (b.hasAttribute('data-d')) { var i = +b.getAttribute('data-n'), j = i + (+b.getAttribute('data-d')); if (j < 0 || j >= s.length) return; var t = s[i]; s[i] = s[j]; s[j] = t; vibrate(6); lukis(ov); return; }
          if (b.hasAttribute('data-e')) {
            var x = s[+b.getAttribute('data-e')];
            var baru = window.prompt('Kata kunci untuk "' + x.l + '" (pisahkan dengan koma). Padanan tidak sensitif huruf besar/kecil.', x.k || '');
            if (baru !== null) { x.k = baru.trim(); lukis(ov); }
          }
        };
        var hantar = function (nilai, btn) {
          btn.disabled = true;
          api('simpanSusunanJawatan', nilai).then(function (r) {
            btn.disabled = false;
            if (!r.ok) { $('#sjErr', ov).textContent = r.message; return; }
            data = r.data; lukis(ov); S.set.SUSUNAN_JAWATAN = data.lalai ? '' : '1';
            toast(data.lalai ? 'Susunan jawatan kembali ke lalai.' : 'Susunan jawatan disimpan. Senarai disusun semula selepas dimuat semula.');
          }).catch(function (e2) { btn.disabled = false; if (!e2.senyap) $('#sjErr', ov).textContent = e2.message; });
        };
        $('#sjSimpan', ov).onclick = function () { if (data) hantar(data.susunan.map(function (x) { return { id: x.id, l: x.l, k: x.k }; }), this); };
        $('#sjLalai', ov).onclick = function () { hantar('LALAI', this); };
      });
  }

  /* ---------------- Notis privasi lokasi (sekali sahaja) ---------------- */
  function notisPrivasi() {
    var pv = S.bundle && S.bundle.privasi;   // v1.8: notis PDPA rasmi (pelayan v5.2) menggantikan notis lokasi ringkas
    if (pv) { if (pv.perlu) setTimeout(function () { if (!document.getElementById('ov')) notisPdpa(pv, true); }, 700); return; }
    if (ls.get('hadir_privasi_v1')) return;
    setTimeout(function () {
      if (document.getElementById('ov')) return;
      lembaran('Privasi lokasi anda', '<div class="stage"><div class="big">' + ic('shield') + '</div><h4>Lokasi hanya dibaca ketika anda menekan Daftar</h4>' +
        '<p>SKKG eHadir <b>tidak menjejak</b> anda sepanjang hari. Lokasi dibaca sekali semasa daftar masuk, daftar keluar atau keluar sekejap, untuk mengesahkan anda berada di kawasan sekolah. Rekod hanya boleh dilihat oleh pentadbir sekolah.</p>' +
        '<div class="acts"><button class="btn" id="okPrivasi">Saya faham</button></div></div>', function (sh) {
          $('#okPrivasi', sh).onclick = function () { ls.set('hadir_privasi_v1', Date.now()); tutupSemua(); };
        });
    }, 700);
  }

  /* ---------------- Tab KEBERADAAN ---------------- */
  function lukisKeb() {
    var p = parts(kini()), borang = bolehKeb();   // v1.8: v2 — Pentadbir & PT Operasi isi bagi pihak (K3)
    $('#pg').innerHTML = kepala('<h1 class="pg">Keberadaan</h1><div class="pgsub">Maklumkan awal supaya relief dapat disusun</div>', 'slim') +
      '<div class="pg-body">' +
      (ciri('CIRI_KEBERADAAN_GURU') !== 'HIDUP' ? '<div class="trial">' + ic('info') + '<span><b>Mod percubaan.</b> ' + (kebV2() ? 'Guru belum mengisi sendiri. Super Admin, Pentadbir &amp; PT Operasi mendaftar bagi pihak staf (terus direkod).' : 'Borang keberadaan untuk guru masih MATI; hanya Super Admin nampak tab ini dan boleh mendaftar bagi pihak guru.') + '</span></div>' : '') +
      '<div class="card" id="kKeluar"><div class="none">' + ic('loader') + 'Menyemak pergerakan…</div></div>' +
      (borang ? '<button class="btn block gold" id="kBaru">' + ic('brief') + 'Maklumkan keberadaan</button>' : '') +
      (pelulus() ? '<div class="sec sec-row"><span>Untuk kelulusan</span><span class="cnt" id="kCnt"></span></div><div class="rows" id="kLulus"><div class="row"><span class="tx"><span>Memuatkan…</span></span></div></div>' : '') +
      (pelulus() && kebV2() ? panelPentadbir2() : '') +
      (pelulus() && !kebV2() ? '<div class="sec">Senarai keberadaan · 7 hari akan datang</div><div class="rows" id="kSemua"><div class="row"><span class="tx"><span>Memuatkan…</span></span></div></div>' : '') +
      '<div class="sec">Keberadaan saya</div><div class="rows" id="kSaya">' + senaraiSayaHtml() + '</div>' +
      '</div>';
    var kb = $('#kBaru'); if (kb) kb.onclick = function () { borangKeb(); };
    $('#kSaya').onclick = klikSaya;   // v1.9: Tarik balik / Pinda / Batal / Tarik balik permohonan
    var ks = $('#kSeg'); if (ks) ks.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; S.kebSeg = b.getAttribute('data-v'); [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); muatPentadbir2(); };
    var kr = $('#kRekod'); if (kr) kr.onclick = function () { pergi('rekkeb'); };
    muatKeluar(p.ds);
    if (pelulus()) muatSemua(p.ds);
    if (pelulus() && kebV2()) muatPentadbir2();
  }
  function ikonKat(k) { return k === 'CUTI' ? 'cal' : k === 'PERIBADI' ? 'user' : k === 'DALAM' ? 'grid' : 'brief'; }
  function senaraiSayaHtml() {
    if (kebV2()) return senaraiSaya2Html();
    var rows = (S.kebSaya || []).slice().sort(function (a, b) { return String(b.START_DATE).localeCompare(String(a.START_DATE)); }).slice(0, 20);
    if (!S.kebSaya) return '<div class="row"><span class="tx"><span>Memuatkan…</span></span></div>';
    if (!rows.length) return '<div class="empty">' + ic('brief') + '<div>Tiada rekod keberadaan.</div></div>';
    return rows.map(function (r) {
      return '<div class="row kr"><span class="ic">' + ic(ikonKat(r.KATEGORI)) + '</span><span class="tx"><b>' + esc(r.TYPE) + '</b><span>' + esc(julatTarikh(r.START_DATE, r.END_DATE)) + ' · ' + esc(masaKeb(r)) + (r.KATEGORI === 'CUTI' ? '' : ' · ' + esc(r.REASON || '')) +
        (r.KEBENARAN_DARIPADA ? ' · kebenaran ' + esc(r.KEBENARAN_DARIPADA) : '') + (r.DIDAFTAR_OLEH ? ' · didaftar oleh ' + esc(r.DIDAFTAR_OLEH) : '') + '</span></span>' +
        '<span class="kra2">' + pillKeb(r.STATUS) + aksiSaya(r) + '</span>' + notaPinda(r) + '</div>';   // v1.9
    }).join('');
  }
  /* Keluar sekejap (modul Pergerakan sedia ada) */
  function muatKeluar(today) {
    api('getMyMovement', today, today).then(function (r) {
      var el = $('#kKeluar'); if (!el) return;
      var buka = (r.ok ? r.data || [] : []).filter(function (m) { return !m.TIME_IN; })[0];
      if (buka) {
        el.innerHTML = '<div class="outnow"><div class="ic warn">' + ic('keluar') + '</div><div class="tx"><b>Anda di luar sejak ' + esc(hm(buka.TIME_OUT)) + '</b><span>' + esc(buka.PURPOSE) + ' · ' + esc(buka.DESTINATION) + (buka.KEBENARAN_NAMA ? ' · kebenaran ' + esc(namaPendek(buka.KEBENARAN_NAMA)) : '') + '</span></div><button class="btn sm" id="kKembali">Kembali</button></div>';
        $('#kKembali').onclick = function () { kembali(); };
      } else {
        el.innerHTML = '<div class="outnow"><div class="ic">' + ic('keluar') + '</div><div class="tx"><b>Keluar sekejap</b><span>Ke bank, klinik, PPD… masa & lokasi direkod</span></div><button class="btn sm ghost" id="kKeluarBtn">Keluar</button></div>';
        $('#kKeluarBtn').onclick = function () { borangKeluar(); };
      }
    }).catch(function () { var el = $('#kKeluar'); if (el) el.innerHTML = '<div class="none">' + ic('wifiOff') + 'Tidak dapat menyemak pergerakan.</div>'; });
  }
  /** v1.6: Pentadbir (GB / PK) yang boleh memberi kebenaran keluar sekolah (bundle pelayan v5.0). */
  function pentadbirKeb() { return (S.bundle && S.bundle.pentadbir) || []; }
  function borangKeluar() {
    lembaran('Keluar sekejap', '<div class="frm">' +
      '<label class="lb">Tujuan</label><div class="chips" id="fTuj">' + ['Urusan rasmi', 'Urusan peribadi', 'Kecemasan'].map(function (x, i) { return '<button class="cp' + (i === 0 ? ' on' : '') + '" data-v="' + x + '">' + x + '</button>'; }).join('') + '</div>' +
      '<label class="lb" for="fDest">Ke mana</label><input class="inp sm" id="fDest" placeholder="Bank Islam Jitra" maxlength="80">' +
      (kebV2() ? '<label class="lb" for="fJangka">Jangka kembali <small>(pilihan)</small></label><input class="inp sm" type="time" id="fJangka" aria-label="Jangka kembali">' : '') +
      (pentadbirKeb().length ? '<label class="lb">Kebenaran daripada <small>(wajib)</small></label><div class="pkeb" id="fKeb">' + pentadbirKeb().map(function (p) { return '<button class="cp" data-v="' + esc(p.id) + '"><b>' + esc(namaPendek(p.n)) + '</b><small>' + esc(p.j || 'Pentadbir') + '</small></button>'; }).join('') + '</div>' : '') +
      '<div class="msg err" id="fErr"></div><button class="btn block" id="fGo">' + ic('keluar') + 'Rekod keluar sekarang</button></div>', function (sh) {
        $('#fTuj', sh).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); };
        var fk = $('#fKeb', sh); if (fk) fk.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); $('#fErr', sh).textContent = ''; };
        $('#fGo', sh).onclick = function () {
          var tuj = $('#fTuj .on', sh).getAttribute('data-v'), dest = $('#fDest', sh).value.trim(), btn = this;
          if (!dest) { $('#fErr', sh).textContent = 'Nyatakan destinasi.'; return; }
          var kb = $('#fKeb .on', sh), keb = kb ? kb.getAttribute('data-v') : '';
          if ($('#fKeb', sh) && !keb) { $('#fErr', sh).textContent = 'Pilih Pentadbir yang memberi kebenaran keluar.'; return; }
          btn.disabled = true; btn.innerHTML = '<span class="spin sm"></span>Merekod…';
          dapatkanGps().then(function (f) { return f; }, function () { return null; }).then(function (f) {
            return api('recordMovementOut', tuj, dest, 'KELUAR_SEKEJAP', '', f ? { lat: f.lat, lng: f.lng, acc: Math.round(f.acc) } : null, keb, $('#fJangka', sh) ? $('#fJangka', sh).value : '');
          }).then(function (r) {
            if (!r.ok) { btn.disabled = false; btn.textContent = 'Rekod keluar sekarang'; $('#fErr', sh).textContent = r.message; return; }
            tutupSemua(); toast('Keluar direkod ' + hm(r.data && r.data.TIME_OUT) + '. Tekan Kembali bila tiba semula.'); muatKeluar(parts(kini()).ds);
          }).catch(function (e) { if (!e.senyap) { btn.disabled = false; btn.textContent = 'Rekod keluar sekarang'; $('#fErr', sh).textContent = e.message; } });
        };
      });
  }
  function kembali() {
    var b = $('#kKembali'); if (b) { b.disabled = true; b.textContent = '…'; }
    api('recordMovementIn').then(function (r) {
      if (!r.ok) { toast(r.message); if (b) { b.disabled = false; b.textContent = 'Kembali'; } return; }
      vibrate(40); toast('Selamat kembali. Masa kembali ' + hm(r.data && r.data.timeIn) + ' direkod.'); muatKeluar(parts(kini()).ds);
    }).catch(function (e) { if (!e.senyap) toast(e.message); });
  }
  /* Senarai semua (pelulus) */
  function muatSemua(today) {
    if ($('#kSenarai') && !arguments[1]) muatPentadbir2();   // v1.8: panel Hari ini / Esok / Minggu ini
    api('getKeberadaanSemua', today, tarikhTambah(today, 7)).then(function (r) {
      var rows = r.ok ? r.data || [] : [];
      var tunggu = rows.filter(function (x) { return x.STATUS === 'MENUNGGU'; });
      var pinda = rows.filter(function (x) { return x.STATUS === 'DILULUSKAN' && x.PINDA_STATUS === 'MENUNGGU'; });   // v1.9
      S.kebSemua = rows;
      var el = $('#kLulus'), c = $('#kCnt');
      if (c) c.textContent = tunggu.length + pinda.length ? tunggu.length + pinda.length : '';
      if (el) el.innerHTML = tunggu.length + pinda.length ? tunggu.map(function (x) {
        return '<div class="row kr col"><div class="krh"><span class="ic">' + ic(ikonKat(x.KATEGORI)) + '</span><span class="tx"><b>' + esc(x.NAMA) + ' · ' + esc(x.TYPE) + '</b><span>' + esc(julatTarikh(x.START_DATE, x.END_DATE)) + ' · ' + esc(masaKeb(x)) + (x.KATEGORI === 'CUTI' || !x.REASON ? '' : ' · ' + esc(x.REASON)) + '</span></span></div>' +
          '<div class="kra"><button class="btn sm danger" data-id="' + esc(x.REQUEST_ID) + '" data-d="DITOLAK">Tolak</button><button class="btn sm" data-id="' + esc(x.REQUEST_ID) + '" data-d="DILULUSKAN">' + ic('check') + 'Lulus</button></div></div>';
      }).join('') + pinda.map(function (x) {
        var batal = x.PINDA_JENIS === 'BATAL';
        return '<div class="row kr col pindaq"><div class="krh"><span class="ic">' + ic(batal ? 'x' : 'edit') + '</span><span class="tx"><b>' + esc(x.NAMA) + ' · ' + (batal ? 'Mohon batal' : 'Mohon pinda') + '</b>' +
          '<span class="ab"><em>Asal</em>' + esc(x.TYPE) + ' · ' + esc(teksJulat(x)) + '</span>' + (batal ? '<span class="ab bt"><em>Diminta</em>Batalkan rekod ini</span>' : '<span class="ab nw"><em>Diminta</em>' + esc(teksJulat(x.PINDA_MINTA)) + '</span>') +
          (x.PINDA_SEBAB ? '<span class="ab sb"><em>Sebab</em>' + esc(x.PINDA_SEBAB) + '</span>' : '') + '</span></div>' +
          '<div class="kra"><button class="btn sm danger" data-pid="' + esc(x.REQUEST_ID) + '" data-d="DITOLAK">Tolak</button><button class="btn sm" data-pid="' + esc(x.REQUEST_ID) + '" data-d="DILULUSKAN">' + ic('check') + 'Lulus</button></div></div>';
      }).join('') : '<div class="empty">' + ic('check') + '<div>Tiada permohonan menunggu.</div></div>';
      if (el) el.onclick = function (e) { var b = e.target.closest('button[data-id]'); if (b) { putuskan(b.getAttribute('data-id'), b.getAttribute('data-d'), b); return; } b = e.target.closest('button[data-pid]'); if (b) putuskanPinda(b.getAttribute('data-pid'), b.getAttribute('data-d'), b); };
      var sm = $('#kSemua'); if (!sm) return;
      var ok = rows.filter(function (x) { return x.STATUS !== 'DITOLAK'; }).sort(function (a, b) { return String(a.START_DATE).localeCompare(String(b.START_DATE)) || String(a.NAMA).localeCompare(String(b.NAMA)); });
      sm.innerHTML = ok.length ? ok.map(function (x) {
        return '<button class="row kr" data-id="' + esc(x.REQUEST_ID) + '"><span class="ic">' + ic(ikonKat(x.KATEGORI)) + '</span><span class="tx"><b>' + esc(x.NAMA) + '</b><span>' + esc(julatTarikh(x.START_DATE, x.END_DATE)) + ' · ' + esc(x.TYPE) + ' · ' + esc(masaKeb(x)) + '</span></span>' + (x.PINDA_STATUS === 'MENUNGGU' && x.STATUS === 'DILULUSKAN' ? '<span class="pill LEWAT">' + (x.PINDA_JENIS === 'BATAL' ? 'Mohon batal' : 'Mohon pinda') + '</span>' : pillKeb(x.STATUS)) + ic('chevR') + '</button>';
      }).join('') : '<div class="empty">' + ic('cal') + '<div>Tiada keberadaan direkod untuk 7 hari akan datang.</div></div>';
      sm.onclick = function (e) { var b = e.target.closest('[data-id]'); if (b) { S.kebRows = S.kebSemua; butiranKeb2(b.getAttribute('data-id')); } };   // v1.9
    }).catch(function (e) { if (!e.senyap && $('#kLulus')) $('#kLulus').innerHTML = '<div class="empty">' + ic('wifiOff') + '<div>' + esc(e.message) + '</div></div>'; });
  }
  function putuskan(id, keputusan, btn) {
    btn.disabled = true;
    api('decideLeaveRequest', id, keputusan, '').then(function (r) {
      if (!r.ok) { btn.disabled = false; toast(r.message); return; }
      vibrate(20); toast(keputusan === 'DILULUSKAN' ? 'Diluluskan. Guru dimaklumkan.' : 'Ditolak. Guru dimaklumkan.'); muatSemua(parts(kini()).ds); muatKebSaya();
    }).catch(function (e) { btn.disabled = false; if (!e.senyap) toast(e.message); });
  }
  /* Borang keberadaan: v2 (4 kategori) bila CIRI_KEBERADAAN_V2 = HIDUP, jika tidak borang asal */
  function borangKeb() { return kebV2() ? borangKeb2() : borangKebV1(); }
  /* Borang keberadaan */
  function borangKebV1() {   // pelayan ≤ v5.1.3 / CIRI_KEBERADAAN_V2 = MATI
    var p = parts(kini()), sa = pelulus(), kat = 'LUAR';
    var esok = tarikhTambah(p.ds, 1);
    lembaran('Maklumkan keberadaan', '<div class="frm">' +
      (sa ? '<label class="lb">Untuk</label><div class="seg2" id="fUntuk"><button class="on" data-v="SAYA">Saya</button><button data-v="LAIN">Guru lain / berkumpulan</button></div>' +
        '<div id="fStaf" hidden><input class="inp sm" id="fCari" placeholder="Cari nama guru"><div class="pick" id="fPick"><div class="none">' + ic('loader') + 'Memuatkan senarai staf…</div></div><div class="pickn" id="fPickN">0 dipilih</div></div>' : '') +
      '<label class="lb">Kategori</label><div class="seg2" id="fKat"><button class="on" data-v="LUAR">Bertugas di luar</button><button data-v="CUTI">Cuti</button></div>' +
      '<label class="lb">Jenis</label><div class="chips" id="fJenis"></div>' +
      '<label class="lb">Tarikh</label><div class="row2"><input class="inp sm" type="date" id="fMula" value="' + esok + '" min="' + p.ds + '"><input class="inp sm" type="date" id="fTamat" value="' + esok + '" min="' + p.ds + '"></div>' +
      '<label class="lb">Masa <small>(wajib, untuk relief)</small></label><div class="seg2" id="fMasa"><button class="on" data-v="PENUH">Sepanjang hari</button><button data-v="MASA">Ikut masa</button></div>' +
      '<div class="row2" id="fJam" hidden style="margin-top:8px"><input class="inp sm" type="time" id="fJ1" value="08:00"><input class="inp sm" type="time" id="fJ2" value="10:00"></div>' +
      '<div id="fButiranW"><label class="lb" for="fButiran">Butiran</label><input class="inp sm" id="fButiran" maxlength="120" placeholder="Taklimat PBD Tahap 1, PPD Kubang Pasu"></div>' +
      '<div class="msg err" id="fErr"></div><button class="btn block" id="fGo">' + ic('check') + 'Hantar</button>' +
      '<p class="fnote" id="fNote">' + (sa ? 'Didaftar oleh Super Admin / Pentadbir bagi pihak guru: terus diluluskan.' : 'Permohonan akan dihantar kepada Pentadbir untuk kelulusan.') + '</p></div>', function (sh) {
        var pilih = {}, staf = [];
        var lukisJenis = function () { $('#fJenis', sh).innerHTML = senaraiJenis(kat).map(function (x, i) { return '<button class="cp' + (i === 0 ? ' on' : '') + '" data-v="' + esc(x) + '">' + esc(x) + '</button>'; }).join(''); $('#fButiranW', sh).hidden = kat === 'CUTI'; };
        lukisJenis();
        var seg = function (id, fn) { $(id, sh).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); fn(b.getAttribute('data-v')); $('#fErr', sh).textContent = ''; }; };
        seg('#fKat', function (v) { kat = v; lukisJenis(); });
        seg('#fMasa', function (v) { $('#fJam', sh).hidden = v !== 'MASA'; });
        $('#fJenis', sh).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); };
        $('#fMula', sh).onchange = function () { if ($('#fTamat', sh).value < this.value) $('#fTamat', sh).value = this.value; };
        if (sa) {
          var lukisStaf = function () {
            var q = ($('#fCari', sh).value || '').toLowerCase();
            $('#fPick', sh).innerHTML = staf.filter(function (u) { return !q || u.name.toLowerCase().indexOf(q) !== -1; }).map(function (u) {
              return '<label class="pk"><input type="checkbox" value="' + esc(u.userId) + '"' + (pilih[u.userId] ? ' checked' : '') + '><span>' + esc(u.name) + '</span><em>' + esc(labelPeranan(u)) + '</em></label>';
            }).join('') || '<div class="none">Tiada padanan.</div>';
          };
          seg('#fUntuk', function (v) {
            $('#fStaf', sh).hidden = v !== 'LAIN';
            if (v === 'LAIN' && !staf.length) api('listUsers').then(function (r) { staf = (r.ok ? r.data || [] : []).map(function (u) { return { userId: u.userId || u.USER_ID, name: String(u.name || u.NAME || ''), status: u.status || u.STATUS, role: u.role || u.ROLE, position: u.position || u.POSITION || '' }; }).filter(function (u) { return u.status !== 'TIDAK_AKTIF'; }); lukisStaf(); });   // v1.7.3: susunan hierarki dari pelayan
          });
          $('#fCari', sh).oninput = lukisStaf;
          $('#fPick', sh).onchange = function (e) { if (e.target.value) { if (e.target.checked) pilih[e.target.value] = 1; else delete pilih[e.target.value]; } $('#fPickN', sh).textContent = Object.keys(pilih).length + ' dipilih'; };
        }
        $('#fGo', sh).onclick = function () {
          var err = $('#fErr', sh), btn = this;
          var untukLain = sa && $('#fUntuk .on', sh).getAttribute('data-v') === 'LAIN';
          var ids = untukLain ? Object.keys(pilih) : [];
          var jenis = ($('#fJenis .on', sh) || {}).getAttribute ? $('#fJenis .on', sh).getAttribute('data-v') : '';
          var mula = $('#fMula', sh).value, tamat = $('#fTamat', sh).value || mula;
          var ikut = $('#fMasa .on', sh).getAttribute('data-v') === 'MASA', j1 = $('#fJ1', sh).value, j2 = $('#fJ2', sh).value;
          var butiran = kat === 'CUTI' ? 'Cuti' : $('#fButiran', sh).value.trim();
          if (untukLain && !ids.length) { err.textContent = 'Pilih sekurang-kurangnya seorang guru.'; return; }
          if (!jenis) { err.textContent = 'Pilih jenis.'; return; }
          if (!mula || tamat < mula) { err.textContent = 'Tarikh tidak sah.'; return; }
          if (ikut && (!j1 || !j2 || j2 <= j1)) { err.textContent = 'Masa tamat mesti selepas masa mula.'; return; }
          if (kat !== 'CUTI' && !butiran) { err.textContent = 'Nyatakan butiran (tempat / aktiviti).'; return; }
          btn.disabled = true; btn.innerHTML = '<span class="spin sm"></span>Menghantar…';
          api('submitKeberadaan', { kategori: kat, jenis: jenis, mula: mula, tamat: tamat, masaMula: ikut ? j1 : '', masaTamat: ikut ? j2 : '', butiran: butiran, userIds: ids }).then(function (r) {
            if (!r.ok) { btn.disabled = false; btn.innerHTML = ic('check') + 'Hantar'; err.textContent = r.message; return; }
            tutupSemua(); vibrate(30);
            toast(untukLain ? ids.length + ' guru didaftar dan diluluskan.' : (r.data && r.data.status === 'DILULUSKAN' ? 'Keberadaan direkod.' : 'Dihantar untuk kelulusan.'));
            muatKebSaya(); if (pelulus()) muatSemua(parts(kini()).ds);
          }).catch(function (e) { btn.disabled = false; btn.innerHTML = ic('check') + 'Hantar'; if (!e.senyap) err.textContent = e.message; });
        };
      });
  }

  /* ======================================================================
     KEBERADAAN v2 (pelayan v5.2, suis CIRI_KEBERADAAN_V2)
     4 kategori: A Tugas rasmi luar · B Tugas dalam sekolah · C Cuti · D Urusan peribadi.
     Hanya jenis dalam JENIS_PERLU_LULUS perlu kelulusan (GB / semua PK serentak).
     Didaftar bagi pihak (Super Admin, Pentadbir, PT Operasi) = terus direkod.
     ====================================================================== */
  var KAT2 = {
    LUAR: { h: 'A', l: 'Tugas rasmi luar', s: 'Kursus, mesyuarat luar', ic: 'brief', pk: 'SURAT', wa: '' },
    DALAM: { h: 'B', l: 'Tugas dalam sekolah', s: 'Di sekolah, tidak masuk kelas', ic: 'grid', pk: 'ARAHAN', wa: '' },
    CUTI: { h: 'C', l: 'Cuti', s: 'CRK, sakit, bersalin', ic: 'cal', pk: '', wa: 'Cuti' },
    PERIBADI: { h: 'D', l: 'Urusan peribadi', s: 'Doktor, keluarga', ic: 'user', pk: '', wa: 'Urusan peribadi' }
  };
  var URUTAN_KAT2 = ['LUAR', 'DALAM', 'CUTI', 'PERIBADI'];
  var JENIS2_LALAI = {
    LUAR: ['JENIS_TUGAS_LUAR', 'Kursus, Bengkel, Mesyuarat luar, Taklimat, Pertandingan / iring murid, Urusan rasmi'],
    DALAM: ['JENIS_TUGAS_DALAM', 'Urusan pentadbiran, Mesyuarat dalaman, Program sekolah, Pentaksiran'],
    CUTI: ['JENIS_CUTI', 'Cuti Rehat Khas, Cuti Sakit, Cuti Tanpa Rekod, Cuti Bersalin, Cuti lain'],
    PERIBADI: ['JENIS_PERIBADI', 'Temujanji doktor, Urusan peribadi, Urusan keluarga']
  };
  var PERLU_LULUS_LALAI = 'Cuti Rehat Khas, Cuti Tanpa Rekod, Temujanji doktor, Urusan peribadi, Urusan keluarga';
  var PUNCA2 = { SURAT: 'Surat Rasmi', ARAHAN: 'Arahan Pentadbir' };
  function kebV2() { return ciri('CIRI_KEBERADAAN_V2') === 'HIDUP'; }
  function senarai2(s) { return String(s || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
  function jenis2(kat) { var j = JENIS2_LALAI[kat]; var v = senarai2(tetapan(j[0], '')); return v.length && !(kat === 'CUTI' && v.length === 1 && v[0] === 'Cuti') ? v : senarai2(j[1]); }
  function perluLulus2(jenis) { var l = senarai2(S.set && ('JENIS_PERLU_LULUS' in S.set) ? S.set.JENIS_PERLU_LULUS : PERLU_LULUS_LALAI).map(function (x) { return x.toLowerCase(); }); return l.indexOf(String(jenis).toLowerCase()) !== -1; }
  function katRekod(r) { var k = String(r.KATEGORI || '').toUpperCase(); return KAT2[k] ? k : /cuti/i.test(r.TYPE || '') ? 'CUTI' : 'LUAR'; }
  /** Super Admin, Pentadbir & PT Operasi boleh daftar bagi pihak staf lain (terus direkod). */
  function bagiPihak2() { return pelulus() || peranan() === 'ADMIN'; }
  var ST2 = { MENUNGGU: ['Menunggu', 'LEWAT'], DILULUSKAN: ['Lulus', 'HADIR'], DITOLAK: ['Ditolak', 'TIDAK_HADIR'], DIBATALKAN: ['Dibatalkan', 'off'] };
  function pill2(st) { var x = ST2[st] || [st, '']; return '<span class="pill ' + x[1] + '">' + esc(x[0]) + '</span>'; }
  function hariPendek(ds) { var a = ds.split('-'); return HARI[wdOf(ds)].slice(0, 3) + ' ' + (+a[2]) + '/' + (+a[1]); }
  function jam2(r) { return r.MASA_MULA ? hm(r.MASA_MULA) + '–' + (r.MASA_TAMAT ? hm(r.MASA_TAMAT) : '…') : 'Sepanjang hari'; }

  function borangKeb2() {
    var p = parts(kini()), hari = p.ds, esok = tarikhTambah(hari, 1), bp = bagiPihak2();
    var akhir = {}; try { akhir = JSON.parse(ls.get('hadir_keb2_akhir') || '{}') || {}; } catch (e) { akhir = {}; }
    var kat = KAT2[akhir.kat] ? akhir.kat : 'LUAR', tar = 'ESOK', pk = KAT2[kat].pk, pilih = {}, staf = [];
    lembaran('Maklumkan keberadaan', '<div class="frm keb2">' +
      (bp ? '<div class="seg2" id="fUntuk"><button class="on" data-v="SAYA">Saya</button><button data-v="LAIN">Staf lain / berkumpulan</button></div>' +
        '<div id="fStaf" hidden><input class="inp sm" id="fCari" placeholder="Cari nama staf"><div class="pick" id="fPick"><div class="none">' + ic('loader') + 'Memuatkan senarai staf…</div></div><div class="pickn" id="fPickN">0 dipilih</div></div>' : '') +
      '<div class="kat4" id="fKat">' + URUTAN_KAT2.map(function (k) { var x = KAT2[k]; return '<button type="button" class="k ' + k + '" data-v="' + k + '"><i>' + x.h + '</i><b>' + x.l + '</b><small>' + x.s + '</small></button>'; }).join('') + '</div>' +
      '<label class="lb">Jenis</label><div class="chips" id="fJenis"></div>' +
      '<label class="lb">Tarikh</label><div class="chips tar" id="fTar"><button type="button" class="cp" data-v="ESOK">Esok <small>' + esc(hariPendek(esok)) + '</small></button><button type="button" class="cp" data-v="HARI">Hari ini</button><button type="button" class="cp" data-v="PILIH">Pilih tarikh</button></div>' +
      '<div class="row2" id="fTarikh" hidden style="margin-top:8px"><input class="inp sm" type="date" id="fMula" value="' + esok + '" min="' + tarikhTambah(hari, -7) + '" aria-label="Tarikh mula"><input class="inp sm" type="date" id="fTamat" value="' + esok + '" min="' + tarikhTambah(hari, -7) + '" aria-label="Tarikh tamat"></div>' +
      '<label class="lb">Masa</label><div class="seg2" id="fMasa"><button class="on" data-v="PENUH">Sepanjang hari</button><button data-v="MASA">Ikut masa</button></div>' +
      '<div class="row2" id="fJam" hidden style="margin-top:8px"><input class="inp sm" type="time" id="fJ1" value="08:00" aria-label="Masa mula"><input class="inp sm" type="time" id="fJ2" value="10:00" aria-label="Masa tamat"></div>' +
      '<div id="fPkW"><label class="lb">Punca kuasa</label><div class="seg2" id="fPk"><button data-v="SURAT">Surat Rasmi</button><button data-v="ARAHAN">Arahan Pentadbir</button></div></div>' +
      '<label class="lb" for="fCat">Catatan / tempat <small>(pilihan)</small></label><input class="inp sm" id="fCat" maxlength="120" placeholder="PPD Kubang Pasu">' +
      '<div id="fNota"></div><div class="msg err" id="fErr"></div><button class="btn block" id="fGo">' + ic('check') + 'Hantar</button></div>', function (sh) {
        var err = $('#fErr', sh);
        var lain = function () { return bp && $('#fUntuk .on', sh).getAttribute('data-v') === 'LAIN'; };
        var jenisKini = function () { var b = $('#fJenis .on', sh); return b ? b.getAttribute('data-v') : ''; };
        var nota = function () {
          var j = jenisKini(), terus = lain() || !perluLulus2(j);
          $('#fNota', sh).innerHTML = terus
            ? '<div class="nota4 ok">' + ic('check') + '<span>' + (lain() ? 'Didaftar bagi pihak staf: <b>terus direkod</b>.' : '<b>Terus direkod.</b> Tiada kelulusan diperlukan.') + '</span></div>'
            : '<div class="nota4">' + ic('info') + '<span><b>' + esc(j) + '</b> perlu kelulusan. Dihantar kepada Guru Besar &amp; Penolong Kanan; sesiapa boleh meluluskan.</span></div>';
        };
        var lukis = function () {
          [].forEach.call($('#fKat', sh).children, function (x) { x.classList.toggle('on', x.getAttribute('data-v') === kat); });
          var sen = jenis2(kat), dulu = akhir.kat === kat && sen.indexOf(akhir.jenis) !== -1 ? akhir.jenis : sen[0];
          $('#fJenis', sh).innerHTML = sen.map(function (x) { return '<button type="button" class="cp' + (x === dulu ? ' on' : '') + '" data-v="' + esc(x) + '">' + esc(x) + (perluLulus2(x) ? '<i class="ll" title="Perlu kelulusan"></i>' : '') + '</button>'; }).join('');
          if (sen.some(perluLulus2)) $('#fJenis', sh).insertAdjacentHTML('beforeend', '<span class="llk"><i class="ll"></i>perlu kelulusan</span>');
          $('#fPkW', sh).hidden = !KAT2[kat].pk;
          [].forEach.call($('#fPk', sh).children, function (x) { x.classList.toggle('on', x.getAttribute('data-v') === pk); });
          $('#fCat', sh).placeholder = kat === 'DALAM' ? 'Bilik Mesyuarat' : kat === 'PERIBADI' ? 'Klinik Kesihatan Jitra' : kat === 'CUTI' ? 'Catatan (pilihan)' : 'PPD Kubang Pasu';
          nota();
        };
        var lukisTar = function () {
          [].forEach.call($('#fTar', sh).children, function (x) { x.classList.toggle('on', x.getAttribute('data-v') === tar); });
          $('#fTarikh', sh).hidden = tar !== 'PILIH';
        };
        lukis(); lukisTar();
        $('#fKat', sh).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; kat = b.getAttribute('data-v'); pk = KAT2[kat].pk; err.textContent = ''; lukis(); };
        $('#fJenis', sh).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); nota(); };
        $('#fTar', sh).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; tar = b.getAttribute('data-v'); lukisTar(); };
        $('#fMasa', sh).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); $('#fJam', sh).hidden = b.getAttribute('data-v') !== 'MASA'; };
        $('#fPk', sh).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; pk = b.getAttribute('data-v'); lukis(); };
        $('#fMula', sh).onchange = function () { if ($('#fTamat', sh).value < this.value) $('#fTamat', sh).value = this.value; };
        if (bp) {
          var lukisStaf = function () {
            var q = ($('#fCari', sh).value || '').toLowerCase();
            $('#fPick', sh).innerHTML = staf.filter(function (u) { return !q || u.name.toLowerCase().indexOf(q) !== -1; }).map(function (u) {
              return '<label class="pk"><input type="checkbox" value="' + esc(u.userId) + '"' + (pilih[u.userId] ? ' checked' : '') + '><span>' + esc(u.name) + '</span><em>' + esc(labelPeranan(u)) + '</em></label>';
            }).join('') || '<div class="none">Tiada padanan.</div>';
          };
          $('#fUntuk', sh).onclick = function (e) {
            var b = e.target.closest('button'); if (!b) return;
            [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
            $('#fStaf', sh).hidden = b.getAttribute('data-v') !== 'LAIN'; nota();
            if (b.getAttribute('data-v') === 'LAIN' && !staf.length) api('listUsers').then(function (r) { staf = (r.ok ? r.data || [] : []).map(function (u) { return { userId: u.userId || u.USER_ID, name: String(u.name || u.NAME || ''), status: u.status || u.STATUS, role: u.role || u.ROLE, position: u.position || u.POSITION || '' }; }).filter(function (u) { return u.status !== 'TIDAK_AKTIF'; }); lukisStaf(); });
          };
          $('#fCari', sh).oninput = lukisStaf;
          $('#fPick', sh).onchange = function (e) { if (e.target.value) { if (e.target.checked) pilih[e.target.value] = 1; else delete pilih[e.target.value]; } $('#fPickN', sh).textContent = Object.keys(pilih).length + ' dipilih'; };
        }
        $('#fGo', sh).onclick = function () {
          var btn = this, ids = lain() ? Object.keys(pilih) : [], jenis = jenisKini();
          var mula = tar === 'ESOK' ? esok : tar === 'HARI' ? hari : $('#fMula', sh).value;
          var tamat = tar === 'PILIH' ? ($('#fTamat', sh).value || mula) : mula;
          var ikut = $('#fMasa .on', sh).getAttribute('data-v') === 'MASA', j1 = $('#fJ1', sh).value, j2 = $('#fJ2', sh).value;
          if (lain() && !ids.length) { err.textContent = 'Pilih sekurang-kurangnya seorang staf.'; return; }
          if (!jenis) { err.textContent = 'Pilih jenis.'; return; }
          if (!mula || tamat < mula) { err.textContent = 'Tarikh tidak sah.'; return; }
          if (ikut && (!j1 || !j2 || j2 <= j1)) { err.textContent = 'Masa tamat mesti selepas masa mula.'; return; }
          err.textContent = ''; sibuk(btn, true, 'Menghantar…');
          ls.set('hadir_keb2_akhir', JSON.stringify({ kat: kat, jenis: jenis }));
          api('submitKeberadaan', { kategori: kat, jenis: jenis, mula: mula, tamat: tamat, masaMula: ikut ? j1 : '', masaTamat: ikut ? j2 : '', butiran: $('#fCat', sh).value.trim(), puncaKuasa: KAT2[kat].pk ? pk : '', userIds: ids }).then(function (r) {
            sibuk(btn, false);
            if (!r.ok) { err.textContent = r.message; return; }
            tutupSemua(); vibrate(30);
            toast(ids.length ? ids.length + ' staf direkod.' : r.data && r.data.status === 'MENUNGGU' ? 'Menunggu kelulusan Guru Besar.' : 'Direkod.');
            muatKebSaya(); if (pelulus()) { muatSemua(hari); }
          }).catch(function (e) { sibuk(btn, false); if (!e.senyap) err.textContent = e.message; });
        };
      });
  }
  /** Keberadaan saya (v2): akan datang dahulu, butang Batal. */
  function senaraiSaya2Html() {
    if (!S.kebSaya) return '<div class="row"><span class="tx"><span>Memuatkan…</span></span></div>';
    var hari = parts(kini()).ds;
    var rows = S.kebSaya.slice().sort(function (a, b) {
      var aa = (a.END_DATE || a.START_DATE) >= hari, bb = (b.END_DATE || b.START_DATE) >= hari;
      if (aa !== bb) return aa ? -1 : 1;
      return aa ? String(a.START_DATE).localeCompare(String(b.START_DATE)) : String(b.START_DATE).localeCompare(String(a.START_DATE));
    }).slice(0, 25);
    if (!rows.length) return '<div class="empty">' + ic('brief') + '<div>Tiada rekod keberadaan.</div></div>';
    return rows.map(function (r) {
      var k = katRekod(r), dtg = (r.END_DATE || r.START_DATE) >= hari;
      return '<div class="row kr k2' + (dtg ? '' : ' lalu') + '"><span class="kb ' + k + '">' + KAT2[k].h + '</span><span class="tx"><b>' + esc(r.TYPE) + '</b><span>' + esc(julatTarikh(r.START_DATE, r.END_DATE)) + ' · ' + esc(jam2(r)) +
        (r.REASON ? ' · ' + esc(r.REASON) : '') + (r.PUNCA_KUASA ? ' · ' + esc(PUNCA2[r.PUNCA_KUASA] || r.PUNCA_KUASA) : '') + (r.DIDAFTAR_OLEH ? ' · didaftar oleh ' + esc(r.DIDAFTAR_OLEH) : '') + (r.APPROVED_BY && r.STATUS !== 'MENUNGGU' ? ' · ' + esc(r.APPROVED_BY) : '') + '</span></span>' +
        '<span class="kra2">' + pill2(r.STATUS) + aksiSaya(r) + '</span>' + notaPinda(r) + '</div>';   // v1.9: Tarik balik / Pinda / Batal
    }).join('');
  }
  function batalKebTerus(id, selepas, gagal) {
    api('batalKeberadaan', id).then(function (r) {
      if (!r.ok) { toast(r.message); if (gagal) gagal(); return; }
      vibrate(20); toast(r.data && r.data.status === 'DIBATALKAN' ? 'Keberadaan dibatalkan.' : 'Selesai.'); muatKebSaya(); if (selepas) selepas();
    }).catch(function (e) { if (!e.senyap) toast(e.message); if (gagal) gagal(); });
  }
  function batalKeb(id, btn) {
    var asal = btn.getAttribute('data-asal') || 'Batal';
    if (!btn._sah) { btn._sah = 1; btn.textContent = 'Sahkan ' + asal.toLowerCase() + '?'; btn.classList.add('x'); setTimeout(function () { if (btn.isConnected) { btn._sah = 0; btn.textContent = asal; btn.classList.remove('x'); } }, 4000); return; }
    btn.disabled = true; btn.textContent = '…';
    batalKebTerus(id, function () { if (pelulus() && $('#kSenarai')) muatPentadbir2(); if (pelulus()) muatSemua(parts(kini()).ds, 1); }, function () { btn.disabled = false; btn.textContent = asal; });
  }

  /* ---------- Pentadbir: Hari ini / Esok / Minggu ini ---------- */
  function julatPentadbir(seg) { var h = parts(kini()).ds; return seg === 'ESOK' ? [tarikhTambah(h, 1), tarikhTambah(h, 1)] : seg === 'MINGGU' ? [h, tarikhTambah(h, 6)] : [h, h]; }
  function panelPentadbir2() {
    var seg = S.kebSeg || 'HARI';
    return '<div class="sec sec-row"><span>Keberadaan staf</span><button class="link" id="kRekod" type="button">Rekod Keberadaan' + ic('chevR') + '</button></div>' +
      '<div class="seg3" id="kSeg">' + [['HARI', 'Hari ini'], ['ESOK', 'Esok'], ['MINGGU', 'Minggu ini']].map(function (x) { return '<button data-v="' + x[0] + '" class="' + (seg === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="kt5" id="kTiles"></div><div id="kSenarai"><div class="card"><div class="none">' + ic('loader') + 'Memuatkan…</div></div></div>';
  }
  function muatPentadbir2() {
    var seg = S.kebSeg || 'HARI', j = julatPentadbir(seg);
    api('getKeberadaanSemua', j[0], j[1]).then(function (r) {
      if (!$('#kSenarai') || (S.kebSeg || 'HARI') !== seg) return;
      var rows = (r.ok ? r.data || [] : []).filter(function (x) { return x.STATUS !== 'DITOLAK' && x.STATUS !== 'DIBATALKAN'; });
      S.kebRows = rows;
      var kira = {}; URUTAN_KAT2.forEach(function (k) { kira[k] = {}; });
      rows.forEach(function (x) { kira[katRekod(x)][x.USER_ID] = 1; });
      var tunggu = rows.filter(function (x) { return x.STATUS === 'MENUNGGU'; }).length;
      $('#kTiles').innerHTML = URUTAN_KAT2.map(function (k) { return '<button class="kt ' + k + '" data-k="' + k + '"><b>' + Object.keys(kira[k]).length + '</b><span>' + KAT2[k].l + '</span></button>'; }).join('') +
        '<button class="kt Q" data-k="Q"><b>' + tunggu + '</b><span>Menunggu kelulusan</span></button>';
      $('#kTiles').onclick = function (e) { var b = e.target.closest('[data-k]'); if (!b) return; var k = b.getAttribute('data-k'); var el = k === 'Q' ? $('#kLulus') : $('#kg_' + k); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      $('#kSenarai').innerHTML = rows.length ? URUTAN_KAT2.map(function (k) {
        var g = rows.filter(function (x) { return katRekod(x) === k; }).sort(function (a, b) { return bandingRank(a, b, a.RANK, b.RANK, a.NAMA, b.NAMA) || String(a.START_DATE).localeCompare(String(b.START_DATE)); });
        if (!g.length) return '';
        return '<div class="sec kgs" id="kg_' + k + '"><span class="kb ' + k + '">' + KAT2[k].h + '</span>' + KAT2[k].l + ' (' + g.length + ')</div><div class="rows">' + g.map(function (x) {
          return '<button class="row kr k2" data-id="' + esc(x.REQUEST_ID) + '"><span class="tx"><b>' + esc(x.NAMA) + '</b><span>' + esc(x.TYPE) + ' · ' + esc(seg === 'HARI' || seg === 'ESOK' ? jam2(x) : julatTarikh(x.START_DATE, x.END_DATE) + ' · ' + jam2(x)) + '</span></span>' +
            (x.STATUS === 'MENUNGGU' ? pill2('MENUNGGU') : x.SUMBER === 'SEGERA' ? '<span class="pill LEWAT">Keluar segera</span>' : x.baharu ? '<span class="pill BAHARU">BAHARU</span>' : '') + ic('chevR') + '</button>';
        }).join('') + '</div>';
      }).join('') : '<div class="card"><div class="empty">' + ic('check') + '<div>Semua staf di sekolah ' + (seg === 'HARI' ? 'hari ini' : seg === 'ESOK' ? 'esok' : 'minggu ini') + '.</div></div></div>';
      $('#kSenarai').onclick = function (e) { var b = e.target.closest('[data-id]'); if (b) butiranKeb2(b.getAttribute('data-id')); };
    }).catch(function (e) { if (!e.senyap && $('#kSenarai')) $('#kSenarai').innerHTML = '<div class="card"><div class="empty">' + ic('wifiOff') + '<div>' + esc(e.message) + '</div></div></div>'; });
  }
  function butiranKeb2(id) {
    var x = (S.kebRows || []).filter(function (r) { return r.REQUEST_ID === id; })[0]; if (!x) return;
    var k = katRekod(x), dtg = (x.END_DATE || x.START_DATE) >= parts(kini()).ds;
    var baris = function (a, b) { return b ? '<div class="dl"><span>' + a + '</span><b>' + esc(b) + '</b></div>' : ''; };
    lembaran(x.NAMA, '<div class="kd2"><span class="kb ' + k + ' big">' + KAT2[k].h + '</span><div><b>' + esc(x.TYPE) + '</b><small>' + KAT2[k].l + '</small></div>' + pill2(x.STATUS) + '</div>' +
      '<div class="dls">' + baris('Tarikh', julatTarikh(x.START_DATE, x.END_DATE)) + baris('Masa', jam2(x)) + baris('Catatan', x.REASON) + baris('Punca kuasa', PUNCA2[x.PUNCA_KUASA] || '') +
      baris('Kebenaran', x.KEBENARAN_DARIPADA) + baris('Jangka kembali', x.JANGKA_KEMBALI ? hm(x.JANGKA_KEMBALI) : '') + baris('Kembali', x.MASA_KEMBALI ? hm(x.MASA_KEMBALI) : '') +
      baris('Didaftar oleh', x.DIDAFTAR_OLEH) + baris('Keputusan', x.STATUS !== 'MENUNGGU' ? x.APPROVED_BY : '') + baris('Dimaklumkan', x.CREATED_AT ? String(x.CREATED_AT).slice(8, 10) + '/' + String(x.CREATED_AT).slice(5, 7) + ' ' + String(x.CREATED_AT).slice(11, 16) + (x.baharu ? ' (selepas waktu tutup)' : '') : '') + '</div>' +
      notaPinda(x).replace('pnd', 'pnd blk') +
      (x.STATUS === 'MENUNGGU' ? '<div class="row2 e2a"><button class="btn danger" data-d="DITOLAK">' + ic('x') + 'Tolak</button><button class="btn" data-d="DILULUSKAN">' + ic('check') + 'Lulus</button></div>' : '') +
      (x.STATUS === 'DILULUSKAN' && x.PINDA_STATUS === 'MENUNGGU' && x.USER_ID !== saya() ? '<div class="row2 e2p"><button class="btn danger" data-d="DITOLAK">' + ic('x') + 'Tolak ' + (x.PINDA_JENIS === 'BATAL' ? 'pembatalan' : 'pindaan') + '</button><button class="btn" data-d="DILULUSKAN">' + ic('check') + 'Lulus ' + (x.PINDA_JENIS === 'BATAL' ? 'pembatalan' : 'pindaan') + '</button></div>' : '') +
      (bolehPinda(x) && x.PINDA_STATUS !== 'MENUNGGU' && x.USER_ID !== saya() ? '<button class="btn ghost block" id="kdPinda" style="margin-top:10px">' + ic('edit') + 'Pinda tarikh / masa</button>' : '') +
      (dtg && x.STATUS !== 'DIBATALKAN' && !x.MOVEMENT_ID ? '<button class="btn ghost block" id="kdBatal" style="margin-top:10px">Batalkan keberadaan ini</button>' : ''), function (sh) {
        var a = sh.querySelector('.e2a'); if (a) a.onclick = function (e) { var b = e.target.closest('[data-d]'); if (!b) return; tutupSemua(); putuskan(id, b.getAttribute('data-d'), b); };
        var ap = sh.querySelector('.e2p'); if (ap) ap.onclick = function (e) { var b = e.target.closest('[data-d]'); if (!b) return; tutupSemua(); putuskanPinda(id, b.getAttribute('data-d'), b); };
        var pd = $('#kdPinda', sh); if (pd) pd.onclick = function () { tutupSemua(); borangPinda(x, 'PINDA', true); };
        var bt = $('#kdBatal', sh); if (bt) bt.onclick = function () { var self = this; if (!self._sah) { self._sah = 1; self.textContent = 'Klik lagi untuk sahkan'; self.classList.add('danger'); return; } tutupSemua(); batalKebTerus(id, function () { muatPentadbir2(); muatSemua(parts(kini()).ds, 1); }); };
      });
  }

  /* ---------- Rekod Keberadaan (Pentadbir) ---------- */
  function lukisRekKeb() {
    if (!pelulus()) return pergi('keb');
    var kini_ = parts(kini()).ds.slice(0, 7);
    S.rk2 = S.rk2 || { bulan: kini_, staf: '', kat: '' };
    var st = S.rk2, b = st.bulan, label = BULAN[+b.slice(5, 7) - 1] + ' ' + b.slice(0, 4);
    var o = { tajuk: 'Rekod Keberadaan ' + label, api: 'getRekodKeberadaanFail', args: [b, st.staf, st.kat, 'PDF'], emel: 'KEBERADAAN' };
    $('#pg').innerHTML = kepala('<button class="backl" id="rkBack">' + ic('chevL') + 'Keberadaan</button><h1 class="pg">Rekod Keberadaan</h1>' +
      '<div class="mnav"><button id="rkPrev" aria-label="Bulan sebelum">' + ic('chevL') + '</button><b>' + esc(label) + '</b><button id="rkNext" aria-label="Bulan berikut"' + (b >= bulanTambah(kini_, 1) ? ' disabled' : '') + '>' + ic('chevR') + '</button></div>', 'slim') +
      '<div class="pg-body"><div class="card rkf"><select class="inp sm" id="rkStaf" aria-label="Staf"><option value="">Semua staf</option></select>' +
      '<div class="chips" id="rkKat"><button class="cp' + (!st.kat ? ' on' : '') + '" data-v="">Semua</button>' + URUTAN_KAT2.map(function (k) { return '<button class="cp' + (st.kat === k ? ' on' : '') + '" data-v="' + k + '"><span class="kb ' + k + '">' + KAT2[k].h + '</span>' + KAT2[k].l + '</button>'; }).join('') + '</div></div>' +
      '<div id="rkIsi"><div class="card"><div class="none">' + ic('loader') + 'Memuatkan rekod…</div></div></div>' +
      '<div class="sec">Fail</div><div class="card"><div class="fa3"><button class="btn sm ghost" id="rkPdf">' + ic('print') + 'PDF</button><button class="btn sm ghost" id="rkCsv">' + ic('download') + 'CSV</button></div></div></div>';
    $('#rkBack').onclick = function () { pergi('keb'); };
    $('#rkPrev').onclick = function () { st.bulan = bulanTambah(b, -1); lukisRekKeb(); };
    $('#rkNext').onclick = function () { st.bulan = bulanTambah(b, 1); lukisRekKeb(); };
    $('#rkKat').onclick = function (e) { var x = e.target.closest('[data-v]'); if (!x) return; st.kat = x.getAttribute('data-v'); lukisRekKeb(); };
    $('#rkStaf').onchange = function () { st.staf = this.value; lukisRekKeb(); };
    $('#rkPdf').onclick = function () { aksiFail(o); };
    $('#rkCsv').onclick = function () { failMuat({ api: 'getRekodKeberadaanFail', args: [b, st.staf, st.kat, 'CSV'] }, this); };
    api('listUsers').then(function (r) {
      var s = $('#rkStaf'); if (!s || !r.ok) return;
      s.innerHTML = '<option value="">Semua staf</option>' + (r.data || []).filter(function (u) { return (u.status || u.STATUS) !== 'TIDAK_AKTIF'; }).map(function (u) { var id = u.userId || u.USER_ID; return '<option value="' + esc(id) + '"' + (id === st.staf ? ' selected' : '') + '>' + esc(u.name || u.NAME) + '</option>'; }).join('');
    });
    api('getRekodKeberadaan', b, st.staf, st.kat).then(function (r) {
      var el = $('#rkIsi'); if (!el || S.rk2.bulan !== b) return;
      if (!r.ok) { el.innerHTML = '<div class="card"><div class="none">' + ic('alert') + esc(r.message) + '</div></div>'; return; }
      var d = r.data, rows = d.rekod || [];
      el.innerHTML = '<div class="kt5 kecil">' + URUTAN_KAT2.map(function (k) { return '<div class="kt ' + k + '"><b>' + (d.kiraan[k] || 0) + '</b><span>' + KAT2[k].l + '</span></div>'; }).join('') + '<div class="kt Q"><b>' + (d.kiraan.hari || 0) + '</b><span>Hari-staf</span></div></div>' +
        (rows.length ? '<div class="rows">' + rows.map(function (x) {
          var k = katRekod(x);
          return '<div class="row kr k2"><span class="kb ' + k + '">' + KAT2[k].h + '</span><span class="tx"><b>' + esc(x.NAMA) + '</b><span>' + esc(x.TYPE) + ' · ' + esc(julatTarikh(x.START_DATE, x.END_DATE)) + ' · ' + esc(jam2(x)) + (x.REASON ? ' · ' + esc(x.REASON) : '') + '</span></span>' + pill2(x.STATUS) + '</div>';
        }).join('') + '</div>' : '<div class="card"><div class="empty">' + ic('cal') + '<div>Tiada rekod untuk tapisan ini.</div></div></div>');
    }).catch(function (e) { var el = $('#rkIsi'); if (el && !e.senyap) el.innerHTML = '<div class="card"><div class="none">' + ic('wifiOff') + esc(e.message) + '</div></div>'; });
  }

  /* ---------- Relief: senarai ringkas ikut kategori (v2) ---------- */
  function senaraiRelief2(d) {
    var s = d.senarai2; if (!s) return '';
    var dlm = s.filter(function (x) { return !x.luarWaktu; }), luar = s.filter(function (x) { return x.luarWaktu; });
    var baris = function (x) {
      return '<li><span class="tx"><b>' + esc(x.nama) + '</b><span>' + esc(x.jenis) + ' · ' + esc(x.tarikh) + ' · ' + esc(x.jam) + '</span></span>' +
        (x.menunggu ? '<span class="pill LEWAT">Menunggu</span>' : '') + (x.baharu ? '<span class="pill BAHARU">BAHARU</span>' : '') + '</li>';
    };
    var h = '<div class="sec sec-row"><span>Senarai keberadaan (' + dlm.length + ')</span><span class="rlnote">ikut susunan jawatan</span></div>';
    if (!dlm.length) h += '<div class="card"><div class="none">' + ic('check') + 'Tiada guru tiada di kelas dalam waktu persekolahan.</div></div>';
    URUTAN_KAT2.forEach(function (k) {
      var g = dlm.filter(function (x) { return x.kategori === k; }); if (!g.length) return;
      h += '<div class="card rk2"><div class="rk2h"><span class="kb ' + k + '">' + KAT2[k].h + '</span><b>' + KAT2[k].l + '</b><em>' + g.length + '</em></div><ul>' + g.map(baris).join('') + '</ul></div>';
    });
    if (luar.length) h += '<details class="card rk2 luar"><summary>' + ic('clock') + 'Luar waktu persekolahan (' + luar.length + ')</summary><ul>' + luar.map(baris).join('') + '</ul></details>';
    return h;
  }

  /* ======================================================================
     v1.8 (pelayan v5.2): butang muat semula, fail (muat turun / cetak / e-mel),
     laporan bulanan, buku kecemasan, notis privasi PDPA
     ====================================================================== */
  function pelayan52() { return !!(S.bundle && ('pelulusCuti' in S.bundle)); }
  function pelulusCuti() { return (S.bundle && S.bundle.pelulusCuti) || []; }
  function namaPelulus(id) { var p = pelulusCuti().filter(function (x) { return x.id === id; })[0]; return p ? namaPendek(p.n) + (p.j ? ' (' + p.j + ')' : '') : ''; }
  function emelSaya() { var u = S.bundle && S.bundle.session && S.bundle.session.user; return String((u && u.email) || '').trim(); }

  /* ---------- Muat semula (ikon di kepala setiap skrin) ---------- */
  function segarSkrin(b) {
    if (!S.bundle || b.classList.contains('pusing')) return;
    b.classList.add('pusing'); vibrate(10);
    var t = S.tab || 'utama';
    muatSemula(false).then(function (ok) {
      var x = document.querySelector('#pg .hd .rf'); if (x) x.classList.remove('pusing');
      if (!ok) return;
      if (S.tab === t && t !== 'utama') pergi(t);
      var p = parts(kini()); toast('Data dikemas kini ' + p.H + ':' + p.M + '.');
    });
  }

  /* ---------- Fail: muat turun · cetak · e-mel ---------- */
  function b64Blob(d) { var bin = atob(d.b64), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new Blob([u8], { type: d.mime || 'application/pdf' }); }
  function dapatFail(o) {
    if (o._d) return Promise.resolve(o._d);
    return api.apply(null, [o.api].concat(o.args || [])).then(function (r) {
      if (!r.ok) { var e = new Error(r.message || 'Fail tidak dapat dijana.'); e.kod = r.code; throw e; }
      o._d = r.data; return r.data;
    });
  }
  function sibuk(btn, on, teks) {
    if (!btn) return;
    if (on) { btn._h = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin sm"></span>' + (teks || 'Menjana…'); }
    else { btn.disabled = false; if (btn._h) btn.innerHTML = btn._h; }
  }
  function gagalFail(o, e) {
    if (e && e.senyap) return;
    if (e && e.kod === 'TIDAK_DIKENALI' && o.sandaran) { tutupSemua(); o.sandaran(); return; }
    toast((e && e.message) || 'Fail tidak dapat dijana.');
  }
  function failMuat(o, btn) {
    sibuk(btn, true);
    dapatFail(o).then(function (d) {
      sibuk(btn, false);
      var url = URL.createObjectURL(b64Blob(d)), a = document.createElement('a');
      a.href = url; a.download = d.nama; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      if (btn && btn.closest('#ov')) tutupSemua();
      toast('PDF ' + d.nama + ' dimuat turun.');
    }).catch(function (e) { sibuk(btn, false); gagalFail(o, e); });
  }
  function failCetak(o, btn) {
    var w = window.open('', '_blank');
    if (!w) { toast('Benarkan tetingkap timbul untuk mencetak, atau pilih Muat turun.'); return; }
    try { w.document.write('<!doctype html><title>Menyediakan PDF…</title><p style="font:15px system-ui,sans-serif;padding:24px;color:#475569">Menyediakan PDF untuk dicetak…</p>'); } catch (e) { /* abaikan */ }
    sibuk(btn, true);
    dapatFail(o).then(function (d) {
      sibuk(btn, false);
      w.location.href = URL.createObjectURL(b64Blob(d));
      if (btn && btn.closest('#ov')) tutupSemua();
      toast('PDF dibuka di tab baharu. Tekan Cetak / Print di situ.');
    }).catch(function (e) { sibuk(btn, false); try { w.close(); } catch (x) { /* abaikan */ } gagalFail(o, e); });
  }
  function failEmel(o) {
    var saya = emelSaya();
    lembaran('Hantar ke e-mel', '<div class="frm"><p class="fnote" style="margin-top:0">' + esc(o.tajuk) + ' · PDF dilampirkan</p>' +
      (saya ? '<label class="emo"><input type="checkbox" id="eSaya" checked><span><b>E-mel saya</b><small>' + esc(saya) + '</small></span><i></i></label>'
        : '<div class="nota4">' + ic('info') + '<span>Akaun anda tiada e-mel dalam sistem. Masukkan e-mel penerima di bawah.</span></div>') +
      '<label class="lb" for="eLain">E-mel lain <small>(pilihan · maksimum 5 · pisah dengan koma)</small></label>' +
      '<input class="inp sm" id="eLain" type="email" inputmode="email" autocomplete="email" multiple placeholder="nama@moe-dl.edu.my">' +
      '<div class="msg err" id="eErr"></div><button class="btn block" id="eGo">' + ic('mail') + 'Hantar e-mel</button>' +
      '<p class="fnote">Dihantar daripada e-mel sistem SKKG eHadir. Penghantaran direkod dalam log audit.</p></div>', function (sh) {
        $('#eGo', sh).onclick = function () {
          var btn = this, err = $('#eErr', sh), cb = $('#eSaya', sh), dgn = !!(cb && cb.checked);
          var lain = $('#eLain', sh).value.split(/[,;\s]+/).map(function (x) { return x.trim(); }).filter(Boolean);
          var salah = lain.filter(function (x) { return !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(x); })[0];
          if (salah) { err.textContent = 'E-mel tidak sah: ' + salah; return; }
          if (lain.length > 5) { err.textContent = 'Maksimum 5 e-mel lain.'; return; }
          if (!dgn && !lain.length) { err.textContent = saya ? 'Pilih E-mel saya atau masukkan e-mel lain.' : 'Masukkan e-mel penerima.'; return; }
          err.textContent = ''; sibuk(btn, true, 'Menghantar…');
          api('hantarKeEmel', o.emel, o.args || [], lain.join(','), dgn).then(function (r) {
            sibuk(btn, false);
            if (!r.ok) { err.textContent = r.message; return; }
            tutupSemua(); vibrate(20); toast('Dihantar kepada ' + (r.data.kepada || []).join(', ') + '.');
          }).catch(function (e) { sibuk(btn, false); if (!e.senyap) err.textContent = e.message; });
        };
      });
  }
  function barFail(o) {
    return '<div class="fa3">' +
      '<button class="btn sm ghost" data-fa="muat">' + ic('download') + 'Muat turun</button>' +
      '<button class="btn sm ghost" data-fa="cetak">' + ic('print') + 'Cetak</button>' +
      (o.emel && pelayan52() ? '<button class="btn sm ghost" data-fa="emel">' + ic('mail') + 'E-mel</button>' : '') + '</div>';
  }
  function ikatBarFail(el, o) {
    if (!el) return;
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-fa]'); if (!b) return;
      var k = b.getAttribute('data-fa');
      if (k === 'muat') failMuat(o, b); else if (k === 'cetak') failCetak(o, b); else failEmel(o);
    });
  }
  /** Lembaran pilihan fail: PDF peribadi, relief dsb. */
  function aksiFail(o) {
    lembaran(o.tajuk, '<div class="frm"><div class="fa3 besar">' +
      '<button data-fa="muat">' + ic('download') + '<b>Muat turun</b><small>Simpan PDF</small></button>' +
      '<button data-fa="cetak">' + ic('print') + '<b>Cetak</b><small>Buka & cetak</small></button>' +
      (o.emel && pelayan52() ? '<button data-fa="emel">' + ic('mail') + '<b>E-mel</b><small>' + (emelSaya() ? 'Ke e-mel anda / lain' : 'Ke e-mel lain') + '</small></button>' : '') +
      '</div>' + (o.nota ? '<p class="fnote">' + esc(o.nota) + '</p>' : '') + '</div>', function (sh) { ikatBarFail($('.fa3', sh), o); });
  }

  /* ---------- Notis privasi PDPA (pelayan v5.2, CIRI_PDPA = HIDUP) ---------- */
  function teksPrivasiHtml(t) {
    var out = '', dalamUl = false;
    String(t || '').split('\n').forEach(function (l) {
      l = l.trim(); if (!l) return;
      var tebal = function (s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); };
      if (/^- /.test(l)) { if (!dalamUl) { out += '<ul>'; dalamUl = true; } out += '<li>' + tebal(l.slice(2)) + '</li>'; return; }
      if (dalamUl) { out += '</ul>'; dalamUl = false; }
      out += /^## /.test(l) ? '<h4>' + tebal(l.slice(3)) + '</h4>' : '<p>' + tebal(l) + '</p>';
    });
    return out + (dalamUl ? '</ul>' : '');
  }
  function notisPdpa(pv, wajib) {
    lembaran('Notis Privasi Data Peribadi', '<div class="pdpa">' + teksPrivasiHtml(pv.teks) + '<div class="vr">Versi ' + esc(pv.versi) + '</div>' +
      (wajib ? '<div class="msg err" id="pErr"></div><button class="btn block gold" id="pOk">' + ic('check') + 'Saya faham & bersetuju</button>' : '') + '</div>', function (sh) {
        if (wajib) {
          var x = sh.querySelector('[data-tutup]'); if (x) x.remove();
          sh.addEventListener('click', function (e) { if (e.target === sh) e.stopImmediatePropagation(); }, true);
          $('#pOk', sh).onclick = function () {
            var btn = this; sibuk(btn, true, 'Menyimpan…');
            api('akuiNotisPrivasi', pv.versi, (navigator.userAgent || '').slice(0, 120)).then(function (r) {
              sibuk(btn, false);
              if (!r.ok) { $('#pErr', sh).textContent = r.message; return; }
              S.bundle.privasi = { versi: pv.versi, teks: pv.teks, perlu: false };
              ls.set('hadir_privasi_v1', Date.now()); tutupSemua(); toast('Terima kasih. Akuan anda direkod.');
            }).catch(function (e) { sibuk(btn, false); if (!e.senyap) $('#pErr', sh).textContent = e.message; });
          };
        }
      });
  }

  /* ---------- Laporan bulanan (Pentadbir & Super Admin) ---------- */
  function bolehLapBulan() { return pelayan52() && ciri('CIRI_LAPORAN_BULANAN') === 'HIDUP' && boleh('VIEW_ALL_ATTENDANCE') && (peranan() === 'PENTADBIR' || peranan() === 'SUPER_ADMIN'); }
  function bulanTambah(b, n) { var y = +b.slice(0, 4), m = +b.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + ('0' + (m + 1)).slice(-2); }
  function lukisLapBulan() {
    if (!bolehLapBulan()) return pergi('profil');
    var kini_ = parts(kini()).ds.slice(0, 7);
    S.lb = S.lb || { bulan: kini_ };
    var b = S.lb.bulan, label = BULAN[+b.slice(5, 7) - 1] + ' ' + b.slice(0, 4);
    var o = { tajuk: 'Laporan kehadiran ' + label, api: 'getPdfLaporanBulanan', args: [b], emel: 'BULANAN' };
    $('#pg').innerHTML = kepala('<button class="backl" id="lbBack">' + ic('chevL') + 'Profil</button><h1 class="pg">Laporan bulanan</h1>' +
      '<div class="mnav"><button id="lbPrev" aria-label="Bulan sebelum">' + ic('chevL') + '</button><b>' + esc(label) + '</b><button id="lbNext" aria-label="Bulan berikut"' + (b >= kini_ ? ' disabled' : '') + '>' + ic('chevR') + '</button></div>', 'slim') +
      '<div class="pg-body"><div id="lbIsi"><div class="card"><div class="none">' + ic('loader') + 'Menjana laporan…</div></div></div>' +
      '<div class="sec">PDF laporan</div><div class="card">' + barFail(o) + '<p class="fnote" style="margin:10px 2px 0">Format sama seperti e-mel automatik kepada Guru Besar.</p></div></div>';
    $('#lbBack').onclick = function () { pergi('profil'); };
    $('#lbPrev').onclick = function () { S.lb.bulan = bulanTambah(b, -1); lukisLapBulan(); };
    $('#lbNext').onclick = function () { if (b < kini_) { S.lb.bulan = bulanTambah(b, 1); lukisLapBulan(); } };
    ikatBarFail($('#pg .fa3'), o);
    api('getLaporanBulanan', b).then(function (r) {
      var el = $('#lbIsi'); if (!el || S.lb.bulan !== b) return;
      if (!r.ok) { el.innerHTML = '<div class="card"><div class="none">' + ic('alert') + esc(r.message) + '</div></div>'; return; }
      el.innerHTML = htmlLapBulan(r.data);
    }).catch(function (e) { var el = $('#lbIsi'); if (el && !e.senyap) el.innerHTML = '<div class="card"><div class="none">' + ic('wifiOff') + esc(e.message) + '</div></div>'; });
  }
  function htmlLapBulan(d) {
    var j = d.jumlah || {}, l = d.lalu || {};
    var beza = function (a, b2, terbalik) {
      if (b2 == null || a == null) return '';
      var x = Math.round((a - b2) * 10) / 10; if (!x) return '<span class="eq">sama</span>';
      var baik = terbalik ? x < 0 : x > 0;
      return '<span class="' + (baik ? 'up' : 'dn') + '">' + (x > 0 ? '+' : '−') + Math.abs(x) + '</span>';
    };
    var h = '<div class="card lb5"><div class="lbt"><div class="pc"><b>' + j.peratus + '%</b><span>kehadiran</span></div><div class="lbm">' +
      '<div><span>Staf</span><em>' + j.staf + '</em></div><div><span>Hari bekerja</span><em>' + j.hariBekerja + '</em></div>' +
      '<div><span>Lewat</span><em>' + j.lewat + ' ' + beza(j.lewat, l.lewat, true) + '</em></div><div><span>Cuti</span><em>' + j.cuti + '</em></div>' +
      '<div><span>Bertugas luar</span><em>' + j.luar + '</em></div><div><span>Tiada rekod</span><em>' + j.tiada + '</em></div></div></div>' +
      '<div class="vs">Berbanding ' + esc(d.labelLalu) + ': ' + (l.peratus != null ? l.peratus + '% ' + beza(j.peratus, l.peratus) : '—') + '</div></div>';
    if ((d.kumpulan || []).length) h += '<div class="sec">Ikut kumpulan</div><div class="card tbl5"><table><thead><tr><th>Kumpulan</th><th>Staf</th><th>%</th><th>Lewat</th><th>Bulan lalu</th></tr></thead><tbody>' +
      d.kumpulan.map(function (k) { return '<tr><td>' + esc(k.nama) + '</td><td>' + k.staf + '</td><td><b>' + k.peratus + '%</b></td><td>' + k.lewat + '</td><td>' + (k.lalu == null ? '—' : k.lalu + '%') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    if ((d.mingguan || []).length) h += '<div class="sec">Mingguan</div><div class="card tbl5"><table><thead><tr><th>Minggu</th><th>Hari</th><th>%</th><th>Lewat</th><th>Purata masuk</th></tr></thead><tbody>' +
      d.mingguan.map(function (m) { return '<tr><td>' + esc(m.julat) + '</td><td>' + m.hari + '</td><td><b>' + m.peratus + '%</b></td><td>' + m.lewat + '</td><td>' + esc(m.purata) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    if (d.lewat) h += '<div class="sec">Lewat ' + d.ambang + ' kali atau lebih</div>' + (d.lewat.length ? '<div class="card tbl5"><table><thead><tr><th>Nama</th><th>Kali</th><th>Minit</th><th>Bulan lalu</th></tr></thead><tbody>' +
      d.lewat.map(function (x) { return '<tr><td>' + esc(x.nama) + '</td><td><b>' + x.lewat + '</b></td><td>' + x.minit + '</td><td>' + x.lalu + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p class="fnote" style="margin:8px 4px 0">Untuk bimbingan, bukan hukuman.</p>' : '<div class="card"><div class="none">' + ic('check') + 'Tiada staf lewat ' + d.ambang + ' kali atau lebih.</div></div>');
    return h;
  }

  /* ---------- Buku kedatangan kecemasan ---------- */
  function bolehBukuKec() { return pelayan52() && ciri('CIRI_BUKU_KEC') === 'HIDUP' && boleh('RECORD_ON_BEHALF'); }
  function lukisBukuKec() {
    if (!bolehBukuKec()) return pergi('profil');
    var hari = parts(kini()).ds, min = tarikhTambah(hari, -7);
    S.bk = S.bk || { tarikh: hari };
    if (S.bk.tarikh < min || S.bk.tarikh > hari) S.bk.tarikh = hari;
    var o = { tajuk: 'Buku kedatangan kecemasan', api: 'getBukuKecemasanPdf', args: [], emel: 'BUKU_KEC' };
    $('#pg').innerHTML = kepala('<button class="backl" id="bkBack">' + ic('chevL') + 'Profil</button><h1 class="pg">Buku kecemasan</h1><div class="pgsub">Bila SKKG eHadir tidak dapat dicapai</div>', 'slim') +
      '<div class="pg-body"><div class="sec">Buku kedatangan bercetak</div><div class="card"><div class="bkh">' + ic('print') + '<span><b>Borang kosong A4</b><small>Senarai semua staf aktif ikut hierarki jawatan. Cetak dan simpan di pejabat.</small></span></div>' + barFail(o) + '</div>' +
      '<div class="sec">Isi semula selepas sistem pulih</div><div class="card bk4"><div class="hdr"><input class="inp sm" type="date" id="bkT" value="' + S.bk.tarikh + '" min="' + min + '" max="' + hari + '"><button class="btn sm ghost" id="bkSama">' + ic('clock') + 'Masa sama</button></div>' +
      '<div id="bkIsi"><div class="none">' + ic('loader') + 'Memuatkan senarai staf…</div></div>' +
      '<p class="fnote" style="margin:10px 2px 0">Boleh diisi sehingga 7 hari yang lalu. Rekod sedia ada tidak ditimpa. Setiap rekod disimpan dengan sumber <b>BUKU KECEMASAN</b> dan nama pengisi.</p></div>' +
      '<div class="savebar"><span class="msg" id="bkMsg"></span><button class="btn block gold" id="bkSimpan" disabled>' + ic('check') + 'Simpan rekod</button></div></div>';
    $('#bkBack').onclick = function () { pergi('profil'); };
    ikatBarFail($('#pg .fa3'), o);
    $('#bkT').onchange = function () { if (this.value >= min && this.value <= hari) { S.bk.tarikh = this.value; muatBukuIsi(); } else { this.value = S.bk.tarikh; toast('Pilih tarikh dari ' + min.split('-').reverse().join('/') + ' hingga hari ini.'); } };
    $('#bkSama').onclick = function () { masaSamaBuku(); };
    $('#bkSimpan').onclick = function () { simpanBuku(this); };
    $('#bkIsi').addEventListener('input', kiraBuku);
    muatBukuIsi();
  }
  function muatBukuIsi() {
    var t = S.bk.tarikh, el = $('#bkIsi'); if (!el) return;
    el.innerHTML = '<div class="none">' + ic('loader') + 'Memuatkan senarai staf…</div>';
    api('getBukuIsiSemula', t).then(function (r) {
      if (!$('#bkIsi') || S.bk.tarikh !== t) return;
      if (!r.ok) { el.innerHTML = '<div class="none">' + ic('alert') + esc(r.message) + '</div>'; return; }
      var d = r.data;
      el.innerHTML = (d.kerja ? '' : '<div class="nota4">' + ic('info') + '<span>Tarikh ini bukan hari bekerja sekolah. Pastikan tarikh betul sebelum menyimpan.</span></div>') +
        '<table><thead><tr><th>#</th><th>Nama</th><th>Masuk</th><th>Keluar</th></tr></thead><tbody>' + d.staf.map(function (s, i) {
          var ket = s.ada ? '<span class="pill ok">Direkod ' + esc(s.masuk) + (s.keluar ? '–' + esc(s.keluar) : '') + '</span>' : s.keb ? '<span class="pill cu">' + (s.keb === 'LUAR' ? 'LUAR' : 'CUTI') + '</span>' : '';
          return '<tr data-id="' + esc(s.id) + '"' + (s.ada || s.keb ? ' class="kunci"' : '') + '><td>' + (i + 1) + '</td><td class="nm"><b>' + esc(s.n) + '</b><small>' + esc(s.j || '') + '</small></td>' +
            (ket ? '<td colspan="2">' + ket + '</td>' : '<td><input type="time" class="bm" aria-label="Masuk ' + esc(s.n) + '"></td><td><input type="time" class="bk" aria-label="Keluar ' + esc(s.n) + '"></td>') + '</tr>';
        }).join('') + '</tbody></table>';
      kiraBuku();
    }).catch(function (e) { if ($('#bkIsi') && !e.senyap) el.innerHTML = '<div class="none">' + ic('wifiOff') + esc(e.message) + '</div>'; });
  }
  function barisBuku() {
    return [].map.call(document.querySelectorAll('#bkIsi tr[data-id]:not(.kunci)'), function (tr) {
      return { tr: tr, id: tr.getAttribute('data-id'), masuk: tr.querySelector('.bm').value, keluar: tr.querySelector('.bk').value };
    });
  }
  function kiraBuku() {
    var n = barisBuku().filter(function (x) { return x.masuk; }).length, b = $('#bkSimpan'); if (!b) return;
    b.disabled = !n;
    b.innerHTML = ic('check') + (n ? 'Simpan ' + n + ' rekod (' + S.bk.tarikh.slice(8, 10) + '/' + S.bk.tarikh.slice(5, 7) + ')' : 'Simpan rekod');
  }
  function masaSamaBuku() {
    if (!barisBuku().length) { toast('Tiada baris untuk diisi.'); return; }
    lembaran('Masa sama', '<div class="frm"><p class="fnote" style="margin-top:0">Isi masa yang sama untuk semua baris yang <b>masih kosong</b>. Ubah baris yang berbeza selepas itu.</p>' +
      '<div class="row2"><div><label class="lb" for="msM">Masuk</label><input class="inp sm" type="time" id="msM" value="07:20"></div><div><label class="lb" for="msK">Keluar <small>(pilihan)</small></label><input class="inp sm" type="time" id="msK" value="14:40"></div></div>' +
      '<button class="btn block" id="msGo">' + ic('check') + 'Isi baris kosong</button></div>', function (sh) {
        $('#msGo', sh).onclick = function () {
          var m = $('#msM', sh).value, k = $('#msK', sh).value, n = 0;
          barisBuku().forEach(function (x) { if (!x.masuk && m) { x.tr.querySelector('.bm').value = m; n++; } if (!x.keluar && k) x.tr.querySelector('.bk').value = k; });
          tutupSemua(); kiraBuku(); toast(n + ' baris diisi.');
        };
      });
  }
  function simpanBuku(btn) {
    var msg = $('#bkMsg'), senarai = [], salah = '';
    barisBuku().forEach(function (x) {
      if (!x.masuk) { if (x.keluar && !salah) salah = 'Isi masa masuk bagi baris yang ada masa keluar.'; return; }
      if (x.keluar && x.keluar <= x.masuk && !salah) salah = 'Masa keluar mesti selepas masa masuk.';
      senarai.push({ id: x.id, masuk: x.masuk, keluar: x.keluar });
    });
    if (salah) { msg.className = 'msg err'; msg.textContent = salah; return; }
    if (!senarai.length) return;
    msg.className = 'msg'; msg.textContent = ''; sibuk(btn, true, 'Menyimpan…');
    api('simpanBukuKecemasan', S.bk.tarikh, senarai).then(function (r) {
      sibuk(btn, false);
      if (!r.ok) { msg.className = 'msg err'; msg.textContent = r.message; return; }
      vibrate(30);
      toast(r.data.disimpan + ' rekod disimpan' + (r.data.dilangkau.length ? '; ' + r.data.dilangkau.length + ' dilangkau (sudah ada rekod)' : '') + '. Staf dimaklumkan.');
      muatBukuIsi();
    }).catch(function (e) { sibuk(btn, false); if (!e.senyap) { msg.className = 'msg err'; msg.textContent = e.message; } });
  }

  /* ---------- Tetapan: laporan bulanan, PDPA, buku kecemasan ---------- */
  function barisFasa4(swH, segH) {
    if (!S.set || !('CIRI_LAPORAN_BULANAN' in S.set)) return '';
    var lh = tetapan('LB_HARI', 'AKHIR').toUpperCase();
    var opsHari = '<option value="AKHIR"' + (lh === 'AKHIR' ? ' selected' : '') + '>Hari terakhir bulan (laporan bulan semasa)</option>';
    for (var i = 1; i <= 28; i++) opsHari += '<option value="' + i + '"' + (lh === String(i) ? ' selected' : '') + '>' + i + 'hb' + (i < 15 ? ' (laporan bulan lepas)' : ' (laporan bulan semasa)') + '</option>';
    return '<div data-bila="CIRI_LAPORAN_BULANAN=HIDUP"><div class="sec">Laporan bulanan Guru Besar</div><div class="rows f4">' +
      '<div class="row col"><label class="tx" for="t_LB_HARI"><b>Tarikh hantar</b><span>Lalai: hari terakhir setiap bulan</span></label><select class="inp sm" id="t_LB_HARI" data-k="LB_HARI">' + opsHari + '</select></div>' +
      '<div class="row"><span class="ic">' + ic('clock') + '</span><label class="tx" for="t_LB_MASA"><b>Masa hantar</b><span>Lalai 9:00 malam</span></label><input class="inp sm jamw" type="time" id="t_LB_MASA" data-k="LB_MASA" value="' + esc(jamN(tetapan('LB_MASA', '21:00')) || '21:00') + '"></div>' +
      '<div class="row col"><span class="tx"><b>Penerima</b><span>Klik untuk pilih. Tiada pilihan = Guru Besar</span></span><div class="pen" id="lbPen"><span class="off">Memuatkan…</span></div><input type="hidden" class="inp" data-k="LB_PENERIMA" id="t_LB_PENERIMA" value="' + esc(tetapan('LB_PENERIMA', '')) + '"></div>' +
      '<label class="row"><span class="ic">' + ic('user') + '</span><span class="tx"><b>Senarai staf kerap lewat</b><span>Untuk bimbingan, bukan hukuman</span></span>' + swH('LB_LEWAT', 'YA') + '</label>' +
      '<div class="row"><span class="tx"><b>Ambang lewat</b><span>Disenaraikan jika lewat sekurang-kurangnya</span></span><input class="inp sm jamw" type="number" min="1" max="10" id="t_LB_LEWAT_AMBANG" data-k="LB_LEWAT_AMBANG" value="' + esc(tetapan('LB_LEWAT_AMBANG', '3')) + '"></div>' +
      '<label class="row"><span class="ic">' + ic('list') + '</span><span class="tx"><b>Lampiran CSV</b><span>Data setiap staf untuk Excel</span></span>' + swH('LB_CSV', 'TIDAK') + '</label>' +
      '<div class="row col"><span class="tx"><b>Status & ujian</b><span id="lbSt">Memuatkan…</span></span><div class="row2" style="margin-top:8px"><button class="btn sm ghost" id="lbPra" type="button">' + ic('chart') + 'Pratonton</button><button class="btn sm" id="lbUji" type="button">' + ic('mail') + 'Hantar ujian</button></div></div></div></div>' +
      '<div data-bila="CIRI_PDPA=HIDUP"><div class="sec">Simpan data ikut PDPA</div><div class="rows f4">' +
      '<div class="row col"><div class="rhd"><span class="tx"><b>Tempoh simpan rekod</b><span>Rekod lebih lama dipindah ke arkib, bukan dipadam</span></span></div>' + segH('PDPA_TAHUN', [['2', '2 tahun'], ['3', '3 tahun'], ['5', '5 tahun']], '5') + '</div>' +
      '<div class="row"><span class="ic">' + ic('shield') + '</span><span class="tx"><b>Log audit</b><span>7 tahun (tetap, untuk audit)</span></span></div>' +
      '<div class="row col"><span class="tx"><b>Arkib automatik</b><span id="pdSt">Setiap 1hb, 2:00 pagi · memuatkan status…</span></span><div class="row2" style="margin-top:8px"><button class="btn sm ghost" id="pdPra" type="button">' + ic('search') + 'Pratonton arkib</button><button class="btn sm ghost" id="pdArk" type="button">' + ic('download') + 'Arkib sekarang</button></div></div>' +
      '<button class="row" id="pdNotis" type="button"><span class="ic">' + ic('shield') + '</span><span class="tx"><b>Notis privasi</b><span id="pdNSt">Memuatkan…</span></span>' + ic('chevR') + '</button></div></div>' +
      '<div data-bila="CIRI_BUKU_KEC=HIDUP"><div class="note">' + ic('info') + '<span>Buku kecemasan: Pentadbir & Super Admin buka di <b>Profil › Buku kecemasan</b> untuk cetak borang dan isi semula sehingga 7 hari.</span></div></div>';
  }
  function ikatFasa4() {
    if (!$('#lbPen')) return;
    var pilih = String($('#t_LB_PENERIMA').value || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    var tulis = function () { $('#t_LB_PENERIMA').value = pilih.join(','); };
    api('getTetapanLaporanBulanan').then(function (r) {
      if (!$('#lbPen')) return;
      if (!r.ok) { $('#lbPen').innerHTML = '<span class="off">' + esc(r.message) + '</span>'; return; }
      var d = r.data;
      if (!pilih.length) pilih = [];   // kosong = Guru Besar (lalai pelayan)
      $('#lbPen').innerHTML = d.calon.map(function (c) {
        return '<button type="button" data-id="' + esc(c.id) + '" class="' + (pilih.indexOf(c.id) !== -1 ? 'on' : '') + (c.e ? '' : ' tiada') + '">' + esc(namaPendek(c.n)) + '<small>' + esc(c.j || (c.r === 'SUPER_ADMIN' ? 'Super Admin' : 'Pentadbir')) + (c.e ? '' : ' · tiada e-mel') + '</small></button>';
      }).join('') || '<span class="off">Tiada Pentadbir aktif.</span>';
      var st = d.status || {};
      $('#lbSt').textContent = (d.seterusnya ? 'Seterusnya ' + d.seterusnya.split('-').reverse().join('/') + ', ' + d.masa + ' · ' + d.bulanSeterusnya : 'Tiada jadual') +
        (st.masa ? ' · Terakhir ' + String(st.masa).slice(8, 10) + '/' + String(st.masa).slice(5, 7) + ' (' + (st.jenis === 'MANUAL' ? 'manual' : 'automatik') + ', ' + (st.bil || 0) + ' penerima)' : '') +
        ' · Kini: ' + (d.penerima.length ? d.penerima.length + ' penerima' : 'tiada penerima yang ada e-mel');
    }).catch(function () { /* abaikan */ });
    $('#lbPen').onclick = function (e) {
      var b = e.target.closest('button[data-id]'); if (!b) return;
      var id = b.getAttribute('data-id'), i = pilih.indexOf(id);
      if (i === -1) { if (pilih.length >= 10) { toast('Maksimum 10 penerima.'); return; } pilih.push(id); } else pilih.splice(i, 1);
      b.classList.toggle('on', i === -1); tulis();
    };
    $('#lbPra').onclick = function () {
      if (ciri('CIRI_LAPORAN_BULANAN') !== 'HIDUP') { toast('Simpan tetapan dengan suis Laporan bulanan Hidup dahulu.'); return; }
      pergi('lapbulan');
    };
    $('#lbUji').onclick = function () {
      var btn = this; sibuk(btn, true, 'Menghantar…');
      api('hantarLaporanBulananSekarang', parts(kini()).ds.slice(0, 7), true).then(function (r) {
        sibuk(btn, false); toast(r.ok ? 'Ujian ' + r.data.bulan + ' dihantar ke e-mel anda.' : r.message);
      }).catch(function (e) { sibuk(btn, false); if (!e.senyap) toast(e.message); });
    };
    api('getStatusPdpa').then(function (r) {
      if (!r.ok || !$('#pdSt')) return;
      var d = r.data, st = d.status || {};
      S.pdpa = d;
      $('#pdSt').textContent = 'Setiap 1hb, 2:00 pagi · simpan dari ' + d.had.split('-').reverse().join('/') + (st.masa ? ' · Terakhir ' + String(st.masa).slice(8, 10) + '/' + String(st.masa).slice(5, 7) + ': ' + (st.jumlah || 0) + ' rekod' : ' · belum pernah dijalankan');
      $('#pdNSt').textContent = 'Versi ' + d.notis.versi + ' · ' + d.notis.akui + ' / ' + d.notis.jumlah + ' staf telah mengakui' + (d.notis.lalai ? ' · teks lalai' : '');
    }).catch(function () { /* abaikan */ });
    $('#pdPra').onclick = function () {
      var btn = this; sibuk(btn, true, 'Menyemak…');
      api('pratontonArkib').then(function (r) {
        sibuk(btn, false); if (!r.ok) { toast(r.message); return; }
        var d = r.data;
        lembaran('Pratonton arkib', '<div class="frm"><p class="fnote" style="margin-top:0">Rekod lebih lama daripada tempoh simpan akan dipindah ke Sheet arkib di Google Drive akaun projek. Tiada perubahan dibuat semasa pratonton.</p>' +
          '<div class="rows">' + (d.perincian || []).map(function (x) { return '<div class="row"><span class="tx"><b>' + esc(x.sheet) + '</b><span>' + (x.bil ? x.bil + ' rekod sebelum ' + esc(String(x.had).split('-').reverse().join('/')) : 'Tiada rekod lama') + '</span></span></div>'; }).join('') + '</div>' +
          '<p class="fnote"><b>Jumlah: ' + (d.jumlah || 0) + ' rekod.</b></p></div>');
      }).catch(function (e) { sibuk(btn, false); if (!e.senyap) toast(e.message); });
    };
    $('#pdArk').onclick = function () {
      var btn = this;
      if (!btn._sah) { btn._sah = 1; btn.classList.add('danger'); btn.innerHTML = ic('alert') + 'Klik lagi untuk sahkan'; setTimeout(function () { if (btn.isConnected) { btn._sah = 0; btn.classList.remove('danger'); btn.innerHTML = ic('download') + 'Arkib sekarang'; } }, 4000); return; }
      btn._sah = 0; btn.classList.remove('danger'); sibuk(btn, true, 'Mengarkib…');
      api('arkibSekarang').then(function (r) {
        sibuk(btn, false); btn.innerHTML = ic('download') + 'Arkib sekarang';
        toast(r.ok ? (r.data.jumlah || 0) + ' rekod dipindah ke arkib.' : r.message);
      }).catch(function (e) { sibuk(btn, false); if (!e.senyap) toast(e.message); });
    };
    $('#pdNotis').onclick = function () { editorNotisPdpa(); };
  }
  function editorNotisPdpa() {
    var d = S.pdpa;
    if (!d) { toast('Memuatkan status PDPA… cuba sebentar lagi.'); return; }
    lembaran('Notis privasi · Versi ' + d.notis.versi, '<div class="frm">' +
      '<div class="seg2r" id="npT"><button class="on" data-v="L">Pratonton</button><button data-v="S">Sunting</button></div>' +
      '<div id="npL" class="pdpa">' + teksPrivasiHtml(d.notis.teks) + '</div>' +
      '<div id="npS" hidden><textarea class="inp sm ta" id="npTeks" rows="12" maxlength="4000">' + esc(d.notis.teks) + '</textarea>' +
      '<p class="fnote">Baris "## Tajuk" jadi tajuk; baris "- …" jadi senarai; **tebal**. {TAHUN} = tempoh simpan. Simpan menaikkan versi: semua staf perlu mengakui semula.</p>' +
      '<div class="row2"><button class="btn ghost" id="npLalai">Teks lalai</button><button class="btn gold" id="npSimpan">' + ic('check') + 'Simpan</button></div><div class="msg err" id="npErr"></div></div>' +
      (d.notis.belum.length ? '<div class="sec">Belum mengakui (' + d.notis.belum.length + ')</div><div class="belum">' + d.notis.belum.map(function (n) { return '<span>' + esc(n) + '</span>'; }).join('') + '</div>' : '<p class="fnote">Semua staf aktif telah mengakui versi ini.</p>') +
      '</div>', function (sh) {
        $('#npT', sh).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); $('#npL', sh).hidden = b.getAttribute('data-v') !== 'L'; $('#npS', sh).hidden = b.getAttribute('data-v') !== 'S'; };
        var simpan = function (teks, btn) {
          sibuk(btn, true, 'Menyimpan…');
          api('simpanNotisPrivasi', teks).then(function (r) {
            sibuk(btn, false);
            if (!r.ok) { $('#npErr', sh).textContent = r.message; return; }
            S.pdpa = null; tutupSemua(); toast('Notis privasi versi ' + ((r.data.notis || {}).versi || '') + ' disimpan. Staf akan diminta mengakui semula.'); ikatFasa4();
          }).catch(function (e) { sibuk(btn, false); if (!e.senyap) $('#npErr', sh).textContent = e.message; });
        };
        $('#npSimpan', sh).onclick = function () { simpan($('#npTeks', sh).value.trim(), this); };
        $('#npLalai', sh).onclick = function () { simpan('', this); };
      });
  }

  /* ---------------- Mohon pembetulan (D1) ---------------- */
  function butangPembetulan(r) {
    if (!r || !r.ATTENDANCE_ID || !boleh('REQUEST_CORRECTION')) return '';
    var ada = (S.betul || []).filter(function (x) { return x.ATTENDANCE_ID === r.ATTENDANCE_ID; })[0];
    if (ada) return '<div class="fixst">' + ic('refresh') + '<span>Permohonan pembetulan: </span>' + pillKeb(ada.STATUS) + '</div>';
    return '<button class="btn sm ghost fixbtn" id="bBetul">' + ic('refresh') + 'Mohon pembetulan</button>';
  }
  function ikatPembetulan(r) {
    if (S.betul === undefined) { S.betul = null; api('getMyCorrectionRequests').then(function (x) { S.betul = x.ok ? x.data || [] : []; if (S.tab === 'rekod' && S.pilihTarikh) { var b = $('#bBetul'); if (b || $('#det')) { var cal = S.rekod[S.pilihTarikh.slice(0, 7)]; if (cal) pilihHari(S.pilihTarikh, cal); } } }).catch(function () { S.betul = []; }); }
    var b = $('#bBetul'); if (!b) return;
    b.onclick = function () {
      lembaran('Mohon pembetulan', '<div class="frm"><p class="fnote" style="margin-top:0">' + esc(tarikhPanjang(parts(new Date(r.DATE + 'T04:00:00Z')))) + '. Rekod asal kekal sehingga diluluskan oleh Pentadbir.</p>' +
        '<div class="row2"><div><label class="lb" for="cIn">Masa masuk</label><input class="inp sm" type="time" id="cIn" value="' + esc(hm(r.CHECK_IN).replace('--:--', '')) + '"></div><div><label class="lb" for="cOut">Masa keluar</label><input class="inp sm" type="time" id="cOut" value="' + esc(hm(r.CHECK_OUT).replace('--:--', '')) + '"></div></div>' +
        '<label class="lb" for="cSebab">Sebab</label><input class="inp sm" id="cSebab" maxlength="150" placeholder="Terlupa daftar keluar, keluar 14:35">' +
        '<div class="msg err" id="cErr"></div><button class="btn block" id="cGo">Hantar permohonan</button></div>', function (sh) {
          $('#cGo', sh).onclick = function () {
            var ci = $('#cIn', sh).value, co = $('#cOut', sh).value, sb = $('#cSebab', sh).value.trim(), btn = this, mohon = {};
            if (ci && ci !== hm(r.CHECK_IN)) mohon.CHECK_IN = ci + ':00';
            if (co && co !== hm(r.CHECK_OUT)) mohon.CHECK_OUT = co + ':00';
            if (!Object.keys(mohon).length) { $('#cErr', sh).textContent = 'Tukar sekurang-kurangnya satu masa.'; return; }
            if (!sb) { $('#cErr', sh).textContent = 'Nyatakan sebab.'; return; }
            btn.disabled = true; btn.textContent = 'Menghantar…';
            api('submitCorrectionRequest', r.ATTENDANCE_ID, mohon, sb).then(function (x) {
              if (!x.ok) { btn.disabled = false; btn.textContent = 'Hantar permohonan'; $('#cErr', sh).textContent = x.message; return; }
              S.betul = x.data || []; tutupSemua(); toast('Permohonan dihantar kepada Pentadbir.');
              var cal = S.rekod[S.pilihTarikh.slice(0, 7)]; if (cal) pilihHari(S.pilihTarikh, cal);
            }).catch(function (e) { btn.disabled = false; btn.textContent = 'Hantar permohonan'; if (!e.senyap) $('#cErr', sh).textContent = e.message; });
          };
        });
    };
  }

  /* v1.8: senarai jenis keberadaan. v2: 4 kategori + jenis perlu kelulusan; asal: bertugas luar & cuti */
  function barisJenisKeb() {
    var ta = function (k, label, sub, nilai) { return '<div class="row col"><label class="tx" for="t_' + k + '"><b>' + label + '</b><span>' + sub + '</span></label><textarea class="inp sm ta" id="t_' + k + '" data-k="' + k + '">' + esc(nilai) + '</textarea></div>'; };
    if (S.set && ('CIRI_KEBERADAAN_V2' in S.set)) {
      return '<div data-bila="CIRI_KEBERADAAN_V2=HIDUP"><div class="sec">Keberadaan v2 · jenis</div><div class="rows">' +
        URUTAN_KAT2.map(function (k) { return ta(JENIS2_LALAI[k][0], KAT2[k].h + '. ' + KAT2[k].l, 'Pisah dengan koma', jenis2(k).join(', ')); }).join('') +
        ta('JENIS_PERLU_LULUS', 'Jenis yang perlu kelulusan', 'Lain-lain terus direkod. Bagi pihak staf: sentiasa terus direkod', senarai2(tetapan('JENIS_PERLU_LULUS', PERLU_LULUS_LALAI)).join(', ')) +
        '</div></div><div data-bila="CIRI_KEBERADAAN_V2=MATI"><div class="sec">Jenis keberadaan</div><div class="rows">' +
        ta('JENIS_BERTUGAS_LUAR', 'Bertugas di luar', 'Pisah dengan koma', senaraiJenis('LUAR').join(', ')) + '</div></div>';
    }
    return '<div class="sec">Jenis keberadaan</div><div class="rows">' + ta('JENIS_BERTUGAS_LUAR', 'Bertugas di luar', 'Pisah dengan koma', senaraiJenis('LUAR').join(', ')) +
      ta('JENIS_CUTI', 'Cuti', 'Percubaan: "Cuti" sahaja', senaraiJenis('CUTI').join(', ')) + '</div>';
  }
  /* ---------------- Tetapan aplikasi (Super Admin) ---------------- */
  var SUIS = [
    ['CIRI_KEBERADAAN_GURU', 'Borang keberadaan untuk guru', 'Mati: guru tidak isi sendiri; diisi bagi pihak (Super Admin; v2: juga Pentadbir &amp; PT Operasi)', [['MATI', 'Mati'], ['HIDUP', 'Hidup']], 'MATI'],
    ['CIRI_RELIEF', 'Relief & paparan penyelaras', 'Ujian: Super Admin sahaja · Hidup: + Pentadbir', [['MATI', 'Mati'], ['UJIAN', 'Ujian'], ['HIDUP', 'Hidup']], 'UJIAN'],
    ['CIRI_WHATSAPP', 'Butang Kongsi ke WhatsApp', 'Ujian: Super Admin sahaja', [['MATI', 'Mati'], ['UJIAN', 'Ujian'], ['HIDUP', 'Hidup']], 'UJIAN'],
    ['IKAT_PERANTI', 'Ikat peranti', 'Pantau: rekod sahaja, tiada sekatan', [['MATI', 'Mati'], ['PANTAU', 'Pantau'], ['WAJIB', 'Wajib']], 'MATI']
  ];
  var TEKS = [
    ['PWA_UCAPAN_MASUK', 'Ucapan daftar masuk', 'TAHNIAH!'], ['PWA_UCAPAN_KELUAR', 'Ucapan daftar keluar', 'TAHNIAH!'],
    ['PWA_BUTANG_MASUK', 'Butang penutup (masuk)', 'Selamat bertugas'], ['PWA_BUTANG_KELUAR', 'Butang penutup (keluar)', 'Terima kasih'],
    ['PWA_KATA_PPM', 'Kata kunci jawatan PPM (pisah dengan koma)', 'Pembantu Pengurusan Murid, PPM']
  ];
  function lukisTetapan() {
    if (peranan() !== 'SUPER_ADMIN') return pergi('profil');
    var segH = function (k, opts, lalai) { var v = ciri(k, lalai); return '<span class="seg" data-k="' + k + '">' + opts.map(function (o) { return '<button data-v="' + o[0] + '" class="' + (v === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</span>'; };
    var swH = function (k, lalai) { return '<span class="sw"><input type="checkbox" data-k="' + k + '"' + (tetapan(k, lalai) === 'YA' ? ' checked' : '') + '><i></i></span>'; };
    $('#pg').innerHTML = kepala('<button class="backl" id="tBack">' + ic('chevL') + 'Profil</button><h1 class="pg">Tetapan aplikasi</h1><div class="pgsub">Super Admin · berkuat kuasa pada semua telefon selepas dimuat semula</div>', 'slim') +
      '<div class="pg-body">' +
      '<div class="sec">Suis ciri</div><div class="rows">' + SUIS.map(function (x) { return '<div class="row col"><div class="rhd"><span class="tx"><b>' + x[1] + '</b><span>' + x[2] + '</span></span></div>' + segH(x[0], x[3], x[4]) + '</div>'; }).join('') + '</div>' +
      '<div class="sec">Paparan & ucapan</div><div class="rows">' +
      TEKS.map(function (x) { return '<div class="row col"><label class="tx" for="t_' + x[0] + '"><b>' + x[1] + '</b></label><input class="inp sm" id="t_' + x[0] + '" data-k="' + x[0] + '" value="' + esc(tetapan(x[0], x[2])) + '" maxlength="80"></div>'; }).join('') +
      '<div class="row col"><div class="rhd"><span class="tx"><b>Ucapan salam di skrin Utama</b><span>Juga dalam web app</span></span></div>' + segH('PWA_SALAM', [['ARAB', 'Tulisan Arab'], ['RUMI', 'Rumi']], 'ARAB') + '</div>' +
      '<label class="row"><span class="tx"><b>Papar ucapan bila lewat</b><span>Jika Tidak, skrin lewat tanpa ucapan</span></span>' + swH('PWA_UCAPAN_LEWAT', 'TIDAK') + '</label>' +
      '<label class="row"><span class="tx"><b>Papar tarikh Hijrah</b><span>Panel jam, skrin berjaya & kalendar</span></span>' + swH('PWA_HIJRAH', 'YA') + '</label>' +
      '</div><div class="sec">Tarikh Hijrah</div><div class="rows">' + barisHijrah(segH) +
      '</div>' + barisSuisF3(segH) + barisSusunan() + (S.set && ('PWA_PENGUMUMAN_SENARAI' in S.set) ? '<div data-bila="CIRI_PENGUMUMAN=HIDUP">' + barisUmumTetapan() + '</div>' : '<div class="sec">Pengumuman skrin Utama</div><div class="rows"><div class="row col"><textarea class="inp sm ta" id="t_PWA_PENGUMUMAN" data-k="PWA_PENGUMUMAN" maxlength="240" placeholder="Kosongkan untuk sembunyi">' + esc(tetapan('PWA_PENGUMUMAN', '')) + '</textarea></div></div>') +
      barisPentadbir(swH, segH) + barisPdfTetapan() + barisFasa4(swH, segH) +
      barisJenisKeb() +
      barisRelief(swH, segH) +
      '<div id="tSsoW" hidden><div class="sec">Portal SSO</div><div class="rows"><div class="row col hjst"><span class="tx"><b>Salinan tempatan Portal SSO</b><span id="tSsoSt">Menyemak…</span></span>' +
        '<button class="btn sm ghost" id="tSsoBtn">' + ic('refresh') + 'Segerakan sekarang</button></div></div></div>' +
      '<div id="tPeranti"></div>' +
      '<div class="savebar"><span class="msg" id="tMsg"></span><button class="btn block gold" id="tSimpan">' + ic('check') + 'Simpan tetapan</button></div></div>';
    $('#tBack').onclick = function () { pergi('profil'); };
    $('#tSegerak').onclick = function () { segerakHijrahUI(this); };
    if ($('#tLoceng')) $('#tLoceng').onclick = function () { editorLoceng(); };
    if ($('#tNama')) $('#tNama').onclick = function () { editorNama(); };
    if ($('#tEdaran')) $('#tEdaran').onclick = function () { editorEdaran(); };
    $('#pg').onclick = function (e) { var b = e.target.closest('.seg[data-k] button'); if (!b) return; [].forEach.call(b.parentNode.children, function (x) { x.classList.toggle('on', x === b); }); kemasBila(); };
    kemasBila();   // v1.7
    ikatFasa4();   // v1.8
    $('#tSimpan').onclick = function () {
      var map = {}, btn = this, msg = $('#tMsg');
      [].forEach.call(document.querySelectorAll('#pg .seg[data-k]'), function (sg) { var on = sg.querySelector('.on'); if (on) map[sg.getAttribute('data-k')] = on.getAttribute('data-v'); });
      [].forEach.call(document.querySelectorAll('#pg input.inp[data-k], #pg textarea[data-k], #pg select[data-k]'), function (i) { map[i.getAttribute('data-k')] = i.value.trim(); });
      [].forEach.call(document.querySelectorAll('#pg .sw input[data-k]'), function (i) { map[i.getAttribute('data-k')] = i.checked ? 'YA' : 'TIDAK'; });
      Object.keys(map).forEach(function (k) { if (!S.set || !(k in S.set)) delete map[k]; });   // v1.2.3: hanya tetapan yang wujud di pelayan
      // v1.7.1: hantar yang BERUBAH sahaja, supaya nilai lama yang rosak di Sheet tidak menghalang simpanan tetapan lain
      Object.keys(map).forEach(function (k) { var a = String(S.set[k] == null ? '' : S.set[k]).trim(), b = String(map[k]); if (a === b || (jamN(a) && jamN(a) === jamN(b))) delete map[k]; });
      if (!Object.keys(map).length) { msg.className = 'msg'; msg.textContent = 'Tiada perubahan untuk disimpan.'; return; }
      btn.disabled = true; msg.className = 'msg'; msg.textContent = 'Menyimpan…';
      api('updateSettings', map).then(function (r) {
        btn.disabled = false;
        if (!r.ok) { msg.className = 'msg err'; msg.textContent = r.message; return; }
        msg.textContent = '';
        return muatSemula(true).then(function () { binaKerangka(); pergi('tetapan'); toast('Tetapan disimpan. Telefon lain menerima selepas dimuat semula.'); });
      }).catch(function (e) { btn.disabled = false; if (!e.senyap) { msg.className = 'msg err'; msg.textContent = e.message; } });
    };
    if (ciri('IKAT_PERANTI') !== 'MATI') muatPeranti();
    ikatUmumTetapan(); ikatPentadbirTetapan();   // v1.6
    if ($('#tSusun')) $('#tSusun').onclick = function () { editorSusunan(); };   // v1.7.3
    statusSso();   // v1.8.1
  }
  /** v1.8.1: status salinan tempatan Portal SSO (pelayan v5.2, SsoCermin.gs). Pelayan lama: bahagian kekal tersembunyi. */
  function statusSso() {
    var lukis = function (d) {
      if (!$('#tSsoSt')) return;
      $('#tSsoW').hidden = false;
      if (!d.aktif) { $('#tSsoSt').textContent = 'AUTH_DB_ID tiada: Portal SSO tidak digunakan.'; $('#tSsoBtn').hidden = true; return; }
      var t = d.ada ? d.staf + ' staf · disegerak ' + d.masa + (d.ubah ? ' · berubah ' + d.ubah : '') : 'Belum ada salinan.';
      t += ' · automatik setiap 5 minit (6:00 pagi–7:00 malam)' + (d.pencetus ? '' : ' · PENCETUS TIADA');
      $('#tSsoSt').innerHTML = (d.lewat || d.ralat || !d.pencetus ? '<b class="bad">' + esc(d.ralat ? 'Segerak terakhir gagal: ' + d.ralat : (d.ada ? 'Salinan lewat (' + d.umurMinit + ' min).' : '')) + '</b> ' : '') + esc(t) +
        '. Log masuk PWA membaca salinan ini, bukan Sheet Portal SSO.';
    };
    api('getStatusSalinanSSO').then(function (r) { if (r.ok) lukis(r.data); }).catch(function () { /* pelayan lama */ });
    if ($('#tSsoBtn')) $('#tSsoBtn').onclick = function () {
      var btn = this; sibuk(btn, true, 'Menyegerak…');
      api('segerakSalinanSSO').then(function (r) {
        sibuk(btn, false);
        if (!r.ok) { toast(r.message); return; }
        lukis(r.data); toast(r.data.berubah ? 'Salinan Portal SSO dikemas kini.' : 'Salinan Portal SSO sudah terkini.');
      }).catch(function (e) { sibuk(btn, false); if (!e.senyap) toast(e.message); });
    };
  }
  /** Bahagian Tarikh Hijrah dalam Tetapan: sumber JAKIM / kiraan, status segerak, butang segerak. */
  function barisHijrah(segH) {
    var st = {}; try { st = JSON.parse(tetapan('HIJRAH_SEGERAK', '{}')) || {}; } catch (e) { st = {}; }
    var bila = st.masa ? String(st.masa).slice(8, 10) + '/' + String(st.masa).slice(5, 7) + ' ' + String(st.masa).slice(11, 16) : '';
    var jakim = !!hijrahJakim(parts(kini()).ds);
    var status = st.masa
      ? (st.ok ? 'Disegerak ' + esc(bila) + (st.jenis === 'AUTOMATIK' ? ' (automatik)' : ' (manual)') + ' · zon ' + esc(st.zon || '')
               : '<b class="bad">Segerak terakhir gagal (' + esc(bila) + ')</b>: ' + esc(st.mesej || ''))
      : 'Belum pernah disegerak.';
    return '<div class="row col"><div class="rhd"><span class="tx"><b>Sumber</b><span>Takwim rasmi e-Solat, segerak automatik</span></span></div>' +
        segH('HIJRAH_SUMBER', [['JAKIM', 'JAKIM (e-Solat)'], ['KIRAAN', 'Kiraan']], 'JAKIM') + '</div>' +
      '<div class="row col hjst"><span class="tx"><b>Hari ini: ' + esc(hijrah(parts(kini()).ds) || '—') + '</b><span>' + (jakim ? 'Mengikut jadual JAKIM. ' : 'Kiraan Umm al-Qura (jadual JAKIM tiada). ') + status + '</span></span>' +
        '<button class="btn sm ghost" id="tSegerak">' + ic('refresh') + 'Segerak sekarang</button></div>' +
      '<div class="row col"><label class="tx" for="t_HIJRAH_ZON"><b>Zon e-Solat</b><span>KDH01 = Kota Setar, Kubang Pasu, Pokok Sena</span></label><input class="inp sm" id="t_HIJRAH_ZON" data-k="HIJRAH_ZON" value="' + esc(tetapan('HIJRAH_ZON', 'KDH01')) + '" maxlength="5" style="text-transform:uppercase"></div>' +
      '<div class="row"><span class="tx"><b>Laras kiraan</b><span>Bila jadual JAKIM tiada</span></span>' + segH('PWA_HIJRAH_LARAS', [['-1', '−1'], ['0', '0'], ['1', '+1']], '0') + '</div>';
  }
  function segerakHijrahUI(btn) {
    btn.disabled = true; btn.innerHTML = '<span class="spin sm"></span>Menyegerak…';
    api('segerakHijrah').then(function (r) {
      if (!r.ok) { btn.disabled = false; btn.innerHTML = ic('refresh') + 'Segerak sekarang'; toast(r.message); return; }
      return muatSemula(true).then(function () { binaKerangka(); pergi('tetapan'); toast(r.data && r.data.dilangkau ? 'Sudah disegerak sebentar tadi. Hari ini ' + r.data.hariIni + '.' : 'Disegerak dengan JAKIM. Hari ini ' + (r.data && r.data.hariIni) + '.'); });
    }).catch(function (e) { btn.disabled = false; btn.innerHTML = ic('refresh') + 'Segerak sekarang'; if (!e.senyap) toast(e.message); });
  }
  function muatPeranti() {
    var el = $('#tPeranti'); if (!el) return;
    el.innerHTML = '<div class="sec">Peranti (' + (ciri('IKAT_PERANTI') === 'WAJIB' ? 'mod Wajib' : 'mod Pantau') + ')</div><div class="rows"><div class="row"><span class="tx"><span>Memuatkan…</span></span></div></div>';
    api('getLaporanPeranti').then(function (r) {
      if (!r.ok) { el.querySelector('.rows').innerHTML = '<div class="empty">' + esc(r.message) + '</div>'; return; }
      var d = r.data || {}, h = '';
      (d.menunggu || []).forEach(function (x) { h += '<div class="row kr col"><div class="krh"><span class="ic warn">' + ic('phone') + '</span><span class="tx"><b>' + esc(x.nama) + ' · peranti baharu</b><span>' + esc(x.peranti) + ' · ID ' + esc(String(x.deviceId).slice(4, 12).toUpperCase()) + ' · ' + esc(x.masa) + '</span></span></div><div class="kra"><button class="btn sm danger" data-u="' + esc(x.userId) + '" data-dv="' + esc(x.deviceId) + '" data-d="TOLAK">Tolak</button><button class="btn sm" data-u="' + esc(x.userId) + '" data-dv="' + esc(x.deviceId) + '" data-d="LULUS">Lulus</button></div></div>'; });
      (d.kongsi || []).forEach(function (x) { h += '<div class="row kr"><span class="ic warn">' + ic('alert') + '</span><span class="tx"><b>Telefon dikongsi ' + x.nama.length + ' staf</b><span>' + esc(x.peranti) + ' · ' + esc(x.nama.join(', ')) + '</span></span></div>'; });
      (d.banyak || []).forEach(function (x) { h += '<div class="row kr"><span class="ic">' + ic('phone') + '</span><span class="tx"><b>' + esc(x.nama) + ' guna ' + x.bil + ' telefon</b><span>' + esc(x.peranti.join(' · ')) + '</span></span></div>'; });
      el.querySelector('.rows').innerHTML = h || '<div class="empty">' + ic('check') + '<div>Tiada peranti luar biasa.</div></div>';
      el.onclick = function (e) {
        var b = e.target.closest('button[data-u]'); if (!b) return; b.disabled = true;
        api('luluskanPeranti', b.getAttribute('data-u'), b.getAttribute('data-dv'), b.getAttribute('data-d')).then(function (x) { toast(x.ok ? 'Keputusan disimpan.' : x.message); muatPeranti(); });
      };
    }).catch(function () {});
  }

  /* ======================================================================
     v1.3 — RELIEF & WHATSAPP (Fasa 2 · pelayan v4.7 Relief.gs)
     ====================================================================== */
  var HARI_PANJANG = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
  var LOCENG_LALAI = { LALAI: [['W1', '07:40', '08:10'], ['W2', '08:10', '08:40'], ['W3', '08:40', '09:10'], ['W4', '09:10', '09:40'], ['W5', '09:40', '10:10'], ['W6', '10:10', '10:40'], ['W7', '10:40', '11:10'], ['W8', '11:10', '11:40'], ['W9', '11:40', '12:10'], ['W10', '12:10', '12:40'], ['W11', '12:40', '13:10'], ['W12', '13:10', '13:40']] };
  function adaEdaran() { return !!(S.set && Object.prototype.hasOwnProperty.call(S.set, 'RELIEF_SUMBER')); }   // pelayan v4.8
  /** Pelayan v4.7 ke atas (tetapan JADUAL_LOCENG wujud). Sebelum itu tab Relief tidak dipaparkan. */
  function adaRelief() { return !!(S.set && Object.prototype.hasOwnProperty.call(S.set, 'JADUAL_LOCENG')); }
  function bolehRelief() {
    if (!adaRelief()) return false;
    var m = ciri('CIRI_RELIEF', 'UJIAN');
    return m !== 'MATI' && (peranan() === 'SUPER_ADMIN' || (m === 'HIDUP' && peranan() === 'PENTADBIR'));
  }
  function bolehWa() { var m = ciri('CIRI_WHATSAPP', 'UJIAN'); return m === 'HIDUP' || (m === 'UJIAN' && peranan() === 'SUPER_ADMIN'); }
  function masa12(t) { var h = +String(t).slice(0, 2); return (h % 12 || 12) + ':' + String(t).slice(3, 5) + ' ' + (h < 12 ? 'pg' : 'ptg'); }
  function tarikhRelief(ds) { var a = ds.split('-'); return HARI_PANJANG[wdOf(ds)] + ', ' + (+a[2]) + ' ' + BULAN[+a[1] - 1] + ' ' + a[0]; }

  function lukisRelief() {
    var st = S.rel || (S.rel = { pilih: 'ESOK', tarikh: '', tab: 'KEB', ubah: '', lagi: {} });
    st.lagi = st.lagi || {}; st.ubah = '';
    $('#pg').innerHTML = kepala('<h1 class="pg">Relief</h1><div class="pgsub">Keberadaan guru &amp; waktu yang perlu diganti</div>', 'slim') +
      '<div class="pg-body">' +
      (ciri('CIRI_RELIEF', 'UJIAN') !== 'HIDUP' ? '<div class="trial">' + ic('info') + '<span><b>Mod percubaan.</b> Hanya Super Admin nampak tab Relief. Hidupkan di Tetapan aplikasi apabila sedia.</span></div>' : '') +
      '<div class="seg2 rlseg" id="rSeg">' + [['HARI_INI', 'Hari ini'], ['ESOK', 'Esok'], ['PILIH', 'Pilih tarikh']].map(function (x) { return '<button data-v="' + x[0] + '" class="' + (st.pilih === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<input type="date" class="inp sm rldate" id="rTarikh" value="' + esc(st.tarikh || parts(kini()).ds) + '"' + (st.pilih === 'PILIH' ? '' : ' hidden') + '>' +
      '<div id="rIsi"><div class="card"><div class="none">' + ic('loader') + 'Menyusun senarai relief…</div></div></div></div>';
    $('#rSeg').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      st.pilih = b.getAttribute('data-v');
      [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
      $('#rTarikh').hidden = st.pilih !== 'PILIH';
      if (st.pilih === 'PILIH') { st.tarikh = $('#rTarikh').value; }
      muatRelief();
    };
    $('#rTarikh').onchange = function () { st.tarikh = this.value; if (st.tarikh) muatRelief(); };
    muatRelief();
  }
  function argRelief() { var st = S.rel; return st.pilih === 'PILIH' ? (st.tarikh || parts(kini()).ds) : st.pilih; }
  function muatRelief() {
    var el = $('#rIsi'); if (!el) return;
    S.rel.lagi = {}; S.rel.ubah = '';
    el.innerHTML = '<div class="card"><div class="none">' + ic('loader') + 'Menyusun senarai relief…</div></div>';
    api('getRelief', argRelief()).then(function (r) {
      if (!$('#rIsi')) return;
      if (!r.ok) { $('#rIsi').innerHTML = '<div class="card"><div class="empty">' + ic('alert') + '<div>' + esc(r.message) + '</div></div></div>'; return; }
      S.rel.data = r.data; lukisIsiRelief(r.data);
    }).catch(function (e) { if (!e.senyap && $('#rIsi')) $('#rIsi').innerHTML = '<div class="card"><div class="empty">' + ic('wifiOff') + '<div>' + esc(e.message) + '</div></div></div>'; });
  }
  function lukisIsiRelief(d) {
    var rs = d.ringkasan, t = d.tutup, wa = bolehWa();
    var status = !d.hariBekerja ? '<span class="rlst off">' + ic('cal') + 'Bukan hari bekerja</span>'
      : t.lepas ? '<span class="rlst">' + ic('check') + 'Ditutup ' + esc(masa12(t.masa)) + ' ' + esc(HARI_PANJANG[wdOf(t.tarikh)]) + '</span>'
      : '<span class="rlst open">' + ic('clock') + 'Dibuka hingga ' + esc(masa12(t.masa)) + ' ' + esc(HARI_PANJANG[wdOf(t.tarikh)]) + '</span>';
    var sb = d.sumber || {}, SA = peranan() === 'SUPER_ADMIN';
    var sumberH = sb.jenis === 'EDARAN' ? '<span class="rlsrc ok">' + ic('grid') + 'Jadual aSc ' + esc(sb.versi || '') + '</span>'
      : sb.jenis === 'LOCENG' && adaEdaran() ? '<span class="rlsrc warn">' + ic('alert') + 'Jadual loceng</span>' : '';
    var h = '<div class="card rlhead"><div class="rlday"><b>' + esc(tarikhRelief(d.tarikh)) + '</b>' + (d.hijrah ? '<span>' + esc(d.hijrah) + '</span>' : '') + '</div><div class="rlchips">' + status + sumberH + '</div></div>';
    if (SA && sb.jenis === 'LOCENG' && sb.sebab && adaEdaran()) h += '<div class="trial warn">' + ic('alert') + '<span><b>Edaran Jadual tidak bersambung.</b> ' + esc(sb.sebab) + ' Semua waktu dalam julat masa dikira.</span></div>';
    if (SA && sb.tidakPadan && sb.tidakPadan.length) h += '<div class="trial warn">' + ic('user') + '<span><b>Belum dipadankan dengan Edaran:</b> ' + esc(sb.tidakPadan.join(', ')) + '. Semua waktu dalam julat dikira. Padankan di Tetapan aplikasi › Sambungan Edaran Jadual.</span></div>';
    h += '<div class="rltiles"><div class="rlt big"><b>' + rs.jumlah + '</b><span>Guru tiada di kelas</span></div>' +
      '<div class="rlt"><b>' + rs.penuh + '</b><span>Sepanjang hari</span></div><div class="rlt"><b>' + rs.ikutMasa + '</b><span>Ikut masa</span></div>' +
      (sb.jenis === 'EDARAN' ? '<div class="rlt gold"><b>' + (rs.kelas || 0) + '</b><span>Kelas perlu relief</span></div></div>'
        : '<div class="rlt gold"><b>' + rs.puncak.bil + '</b><span>Puncak' + (rs.puncak.waktu ? ' <em>' + esc(rs.puncak.waktu) + '</em>' : '') + '</span></div></div>');
    h += senaraiRelief2(d);   // v1.8: Keberadaan v2
    if (!d.kumpulan.length) {
      h += '<div class="card"><div class="empty">' + ic('check') + '<div><b>Semua guru di sekolah.</b><br>Tiada relief diperlukan untuk tarikh ini.</div></div></div>';
    } else {
      var maks = Math.max.apply(null, d.perlu.concat([1]));
      var rehat = {}; (d.rehat || []).forEach(function (x) { rehat[x.i] = 'R' + x.tahap; });
      h += '<div class="sec sec-row"><span>Peta waktu relief</span>' + (rs.puncak && rs.puncak.bil ? '<em class="rlpk">Puncak ' + esc(rs.puncak.waktu) + '</em>' : '') + '</div>' +
        '<div class="rlleg"><span><i class="L"></i>' + (kebV2() ? 'Tugas (A/B)' : 'Luar') + '</span><span><i class="C"></i>' + (kebV2() ? 'Cuti / peribadi' : 'Cuti') + '</span><span><i class="Q"></i>Menunggu</span>' + (sb.jenis === 'EDARAN' ? '<span><i class="F"></i>Tiada kelas</span>' : '') + '</div>' +
        '<div class="card rlgrid"><div class="rlscroll"><table><thead><tr><th class="nm">Guru</th>' + d.waktu.map(function (w, i) { return '<th' + (rehat[i] ? ' class="rh"' : '') + '><b>' + esc(w.k) + '</b><small>' + (rehat[i] ? 'Rehat<br>T' + rehat[i].slice(1) : esc(w.m)) + '</small></th>'; }).join('') + '</tr></thead><tbody>' +
        d.grid.map(function (r) { return '<tr><td class="nm">' + esc(r.nama) + '</td>' + r.sel.map(function (v) { return '<td><i class="' + (!v ? '' : v.slice(-1) === '-' ? 'F' : v.charAt(0) + (v.length > 1 ? ' Q' : '')) + '"></i></td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody><tfoot><tr><td class="nm">Perlu</td>' + d.perlu.map(function (n) { return '<td><span style="--a:' + (n / maks).toFixed(2) + '" class="' + (n ? 'n' : '') + '">' + n + '</span></td>'; }).join('') + '</tr></tfoot></table></div></div>';
      [[true, 'Sepanjang hari'], [false, 'Ikut masa']].forEach(function (x) {
        var gs = d.kumpulan.filter(function (g) { return g.penuh === x[0]; }); if (!gs.length) return;
        var bil = {}; gs.forEach(function (g) { g.staf.forEach(function (s) { bil[s.userId] = 1; }); });
        h += '<div class="sec">' + x[1] + ' (' + Object.keys(bil).length + ')</div>';
        gs.forEach(function (g) {
          var tajuk = g.kategori === 'CUTI' ? g.jenis : g.jenis + (g.butiran ? ' · ' + g.butiran : '');
          h += '<div class="rlg ' + (g.kategori === 'CUTI' ? 'cuti' : '') + '"><div class="rlgh"><div><b>' + esc(tajuk) + '</b>' +
            '<span>' + ic('clock') + (g.penuh ? 'Sepanjang hari' : esc(g.mula + ' – ' + g.tamat)) + (g.waktu ? ' · <em>' + esc(g.waktu) + '</em>' : '') + '</span></div>' +
            (g.baharu ? '<span class="pill BAHARU">BAHARU</span>' : '') + (g.menunggu ? '<span class="pill LEWAT">Menunggu</span>' : '') + '</div>' +
            '<ol class="rls">' + g.staf.map(function (s) { return '<li><i>' + s.no + '</i><span>' + esc(s.nama) + (s.nama !== s.namaPenuh ? '<small>' + esc(s.namaPenuh) + '</small>' : '') + (s.kelas ? '<small class="kls">' + esc(s.kelas) + '</small>' : s.padan === true ? '<small class="kls nil">Tiada kelas dalam tempoh ini</small>' : '') + '</span>' + (s.status === 'MENUNGGU' ? '<em class="q">menunggu</em>' : '') + (s.baharu ? '<em class="nw">baharu</em>' : '') + '</li>'; }).join('') + '</ol></div>';
        });
      });
    }
    var bolehTetap = adaTetap() && d.sumber && d.sumber.jenis === 'EDARAN';
    if (d.cadangan && d.cadangan.length) {
      var belum = d.cadangan.filter(function (c) { return !c.tugasan && c.calon.length; }).length;
      h += '<div class="sec sec-row"><span>' + (bolehTetap ? 'Tetapkan relief' : 'Cadangan guru relief') + '</span>' +
        (bolehTetap ? '<span class="rlprog"><b>' + (d.tugasan || 0) + '</b>/' + d.cadangan.length + ' ditetapkan</span>' : '<span class="rlnote">Guru kosong &amp; berada di sekolah</span>') + '</div>';
      if (bolehTetap) h += '<div class="rlhint">' + ic('info') + '<span>Klik nama untuk tetapkan. Angka kecil = relief bulan ini. Susunan: paling kurang relief dahulu.</span></div>' +
        (belum ? '<button class="btn gold rlall" id="rSemua">' + ic('check') + 'Tetapkan semua cadangan utama (' + belum + ')</button>' : '');
      h += '<div class="card rlcad" id="rCad">' + d.cadangan.map(function (c, n) {
        var ubah = S.rel.ubah === c.i + '|' + c.kelas, set = !!c.tugasan && !ubah;
        var calonH = c.calon.length ? c.calon.map(function (k, j) {
          var lbl = esc(k.nama) + (k.bulan ? '<small>' + k.bulan + '</small>' : '');
          if (!bolehTetap) return '<span class="' + (j ? '' : 'top') + '">' + esc(k.nama) + '</span>';
          return '<button type="button" class="rcb' + (j ? '' : ' top') + (j > 2 && !S.rel.lagi[n] ? ' hid' : '') + (c.tugasan && c.tugasan.userId === k.userId ? ' on' : '') + (k.praktikum ? ' pr' : '') + '" data-u="' + esc(k.userId) + '" title="Relief hari ini ' + k.hari + ', bulan ini ' + k.bulan + '">' + lbl + '</button>';
        }).join('') + (bolehTetap && c.calon.length > 3 && !S.rel.lagi[n] ? '<button type="button" class="rcb more" data-a="lagi">+' + (c.calon.length - 3) + '</button>' : '') + (ubah ? '<button type="button" class="rcb more" data-a="tutup">Kekal</button>' : '')
          : '<span class="nil">Tiada guru kosong</span>';
        return '<div class="rc' + (set ? ' set' : '') + '" data-n="' + n + '"><div class="rcw"><b>' + esc(c.w) + '</b><small>' + esc(c.m) + '</small></div><div class="rct"><b>' + esc(c.kelas) + ' · ' + esc(c.subjek) + '</b><span>ganti ' + esc(c.guru) + (c.menunggu ? ' · menunggu' : '') + '</span></div>' +
          '<div class="rcc">' + (set ? '<span class="rset">' + ic('check') + esc(c.tugasan.nama) + '</span><button type="button" class="rlk" data-a="tukar">Tukar</button><button type="button" class="rlk x" data-a="batal">Batal</button>' : calonH) + '</div></div>';
      }).join('') + '</div>';
    }
    var tabR = d.mesejRelief && S.rel.tab === 'RELIEF', msg = tabR ? d.mesejRelief : d.mesej;
    h += '<div class="sec sec-row"><span>Mesej WhatsApp</span>' + (wa ? '' : '<span class="rlnote">Butang kongsi: suis WhatsApp</span>') + '</div>' +
      (d.mesejRelief ? '<div class="seg2 rlmt" id="rMt"><button data-v="KEB" class="' + (tabR ? '' : 'on') + '">Keberadaan</button><button data-v="RELIEF" class="' + (tabR ? 'on' : '') + '">Jadual relief (' + d.tugasan + ')</button></div>' : '') +
      '<div class="card rlmsg"><pre id="rMsg">' + esc(msg) + '</pre></div>';
    if (bolehTetap) h += '<button class="row card rlstatb" id="rStat" type="button"><span class="ic">' + ic('chart') + '</span><span class="tx"><b>Statistik relief</b><span>Agihan setiap guru bulan ini</span></span>' + ic('chevR') + '</button><div id="rStatIsi"></div>';
    if (peranan() === 'SUPER_ADMIN' && d.status && d.status.masa) {
      var s = d.status;
      h += '<div class="fnote rlstatus">' + ic('bell') + 'E-mel terakhir: ' + esc(String(s.masa).slice(8, 10) + '/' + String(s.masa).slice(5, 7) + ' ' + String(s.masa).slice(11, 16)) + ' (' + esc({ AUTOMATIK: 'automatik', MANUAL: 'manual', SEGERA: 'kemaskini segera', UJIAN: 'ujian' }[s.jenis] || s.jenis) + ') · senarai ' + esc(String(s.tarikh).slice(8, 10) + '/' + String(s.tarikh).slice(5, 7)) + ', ' + s.jumlah + ' guru</div>';
    }
    h += '<div class="rlbar">' +
      (wa ? '<button class="btn wa" id="rWa">' + ic('wa') + 'Kongsi WhatsApp</button><button class="btn ghost sq" id="rSalin" aria-label="Salin mesej">' + ic('copy') + '</button>' : '') +
      '<button class="btn ghost sq" id="rPdf" aria-label="PDF / cetak">' + ic('print') + '</button>' +
      '<button class="btn ghost sq" id="rEmel" aria-label="E-mel kepada penyelaras">' + ic('mail') + '</button></div>';
    $('#rIsi').innerHTML = h;
    var b;
    var mesejKini = function () { return d.mesejRelief && S.rel.tab === 'RELIEF' ? d.mesejRelief : d.mesej; };
    if ((b = $('#rWa'))) b.onclick = function () { kongsiWa(mesejKini()); };
    if ((b = $('#rMt'))) b.onclick = function (e) {
      var x = e.target.closest('button'); if (!x) return;
      S.rel.tab = x.getAttribute('data-v');
      [].forEach.call(this.children, function (y) { y.classList.toggle('on', y === x); });
      $('#rMsg').textContent = mesejKini();
    };
    if ((b = $('#rCad')) && adaTetap() && d.sumber && d.sumber.jenis === 'EDARAN') b.onclick = function (e) { klikTetap(e, d); };
    if ((b = $('#rSemua'))) b.onclick = function () { tetapSemua(this, d); };
    if ((b = $('#rStat'))) b.onclick = function () { bukaStatistik(); };
    if ((b = $('#rSalin'))) b.onclick = function () { salinTeks(mesejKini()).then(function () { toast('Mesej disalin. Tampal dalam group WhatsApp.'); }, function () { toast('Tidak dapat menyalin. Tekan lama pada mesej untuk salin.'); }); };
    $('#rPdf').onclick = function () { aksiFail({ tajuk: 'Relief ' + d.tarikhPapar, api: 'getReliefPdf', args: [argRelief()], emel: 'RELIEF', sandaran: function () { cetakRelief(d); } }); };   // v1.8
    $('#rEmel').onclick = function () { emelRelief(this); };
  }
  /* ---------------- v1.5: tetapkan relief ---------------- */
  function adaTetap() { return !!(S.set && Object.prototype.hasOwnProperty.call(S.set, 'RELIEF_MAKLUM_GURU')); }   // pelayan v4.9
  function hantarTetap(senarai, d, berjaya) {
    return api('tetapkanRelief', d.tarikh, senarai).then(function (r) {
      if (!r.ok) { toast(r.message); return muatSemulaRelief(); }
      var x = r.data;
      if (x.ralat && x.ralat.length) toast(x.ralat[0] + (x.ralat.length > 1 ? ' (+' + (x.ralat.length - 1) + ' lagi)' : ''));
      else if (berjaya) toast(berjaya(x));
      if (x.ditetapkan || x.dibatal) vibrate(15);
      return muatSemulaRelief();
    }).catch(function (e) { if (!e.senyap) toast(e.message); muatSemulaRelief(); });
  }
  function klikTetap(e, d) {
    var btn = e.target.closest('button'); if (!btn) return;
    var row = btn.closest('.rc'), n = +row.getAttribute('data-n'), c = d.cadangan[n], a = btn.getAttribute('data-a'), u = btn.getAttribute('data-u');
    if (a === 'lagi') { S.rel.lagi[n] = 1; lukisIsiRelief(d); return; }
    if (a === 'tukar') { S.rel.ubah = c.i + '|' + c.kelas; S.rel.lagi[n] = 1; lukisIsiRelief(d); return; }
    if (a === 'tutup') { S.rel.ubah = ''; lukisIsiRelief(d); return; }
    if (a === 'batal') { row.classList.add('busy'); return hantarTetap([{ i: c.i, kelas: c.kelas, guruRelief: '' }], d, function () { return 'Relief ' + c.kelas + ' (' + c.w + ') dibatalkan.'; }); }
    if (!u) return;
    if (c.tugasan && c.tugasan.userId === u) { S.rel.ubah = ''; lukisIsiRelief(d); return; }
    var k = c.calon.filter(function (x) { return x.userId === u; })[0];
    row.classList.add('busy'); S.rel.ubah = '';
    hantarTetap([{ i: c.i, kelas: c.kelas, subjek: c.subjek, guruAsal: c.guruId, guruRelief: u }], d, function () { return k.nama + ' relief ' + c.kelas + ' (' + c.w + ').'; });
  }
  /** Tetapkan semua: padanan maksimum bagi setiap waktu (Kuhn), calon diutamakan ikut susunan keadilan pelayan. */
  function tetapSemua(btn, d) {
    var ikutW = {}, senarai = [];
    d.cadangan.forEach(function (c) { if (!c.tugasan && c.calon.length) (ikutW[c.i] = ikutW[c.i] || []).push(c); });
    Object.keys(ikutW).forEach(function (w) {
      var kls = ikutW[w], milik = {};                                  // userId → indeks kelas
      var cuba = function (n, lawat) {
        for (var j = 0; j < kls[n].calon.length; j++) {
          var u = kls[n].calon[j].userId; if (lawat[u]) continue; lawat[u] = 1;
          if (milik[u] === undefined || cuba(milik[u], lawat)) { milik[u] = n; return true; }
        }
        return false;
      };
      kls.forEach(function (c, n) { cuba(n, {}); });
      Object.keys(milik).forEach(function (u) { var c = kls[milik[u]]; senarai.push({ i: c.i, kelas: c.kelas, subjek: c.subjek, guruAsal: c.guruId, guruRelief: u }); });
    });
    if (!senarai.length) return;
    senarai.sort(function (a, b) { return a.i - b.i || a.kelas.localeCompare(b.kelas); });
    btn.disabled = true; btn.innerHTML = ic('loader') + 'Menetapkan ' + senarai.length + ' relief…';
    hantarTetap(senarai, d, function (x) {
      var baki = d.cadangan.filter(function (c) { return !c.tugasan; }).length - x.ditetapkan;
      return x.ditetapkan + ' relief ditetapkan.' + (baki > 0 ? ' ' + baki + ' kelas tiada guru kosong.' : ' Semak & tukar jika perlu.');
    });
  }
  /** Muat semula tanpa mengosongkan paparan (kekal kedudukan skrol). */
  function muatSemulaRelief() {
    return api('getRelief', argRelief()).then(function (r) {
      if (!$('#rIsi') || !r.ok) return;
      var y = window.scrollY; S.rel.data = r.data; lukisIsiRelief(r.data); window.scrollTo(0, y);
    }).catch(function () { /* senyap */ });
  }
  function bulanLabel(ym) { var a = ym.split('-'); return BULAN[+a[1] - 1] + ' ' + a[0]; }
  function bukaStatistik(ym) {
    var el = $('#rStatIsi'); if (!el) return;
    ym = ym || (S.rel.statBulan || parts(kini()).ds.slice(0, 7)); S.rel.statBulan = ym;
    el.innerHTML = '<div class="card"><div class="none">' + ic('loader') + 'Mengira statistik…</div></div>';
    api('getStatistikRelief', ym + '-01', ym + '-31').then(function (r) {
      if (!$('#rStatIsi')) return;
      if (!r.ok) { el.innerHTML = '<div class="card"><div class="empty">' + ic('alert') + '<div>' + esc(r.message) + '</div></div></div>'; return; }
      var x = r.data, maks = Math.max.apply(null, x.senarai.map(function (g) { return g.bil; }).concat([1]));
      var a = ym.split('-'), sebelum = new Date(Date.UTC(+a[0], +a[1] - 2, 1)).toISOString().slice(0, 7), selepas = new Date(Date.UTC(+a[0], +a[1], 1)).toISOString().slice(0, 7);
      el.innerHTML = '<div class="card rlstat"><div class="rsh"><button type="button" class="rlk" data-m="' + sebelum + '" aria-label="Bulan sebelum">' + ic('chevL') + '</button><b>' + esc(bulanLabel(ym)) + '</b><button type="button" class="rlk" data-m="' + selepas + '" aria-label="Bulan seterusnya">' + ic('chevR') + '</button></div>' +
        '<div class="rstiles"><div><b>' + x.jumlah + '</b><span>Jumlah relief</span></div><div><b>' + x.purata + '</b><span>Purata seorang</span></div><div><b>' + x.senarai.filter(function (g) { return !g.bil; }).length + '</b><span>Belum relief</span></div></div>' +
        (x.jumlah ? '<ol class="rsl">' + x.senarai.map(function (g, j) {
          return '<li><i>' + (j + 1) + '</i><span class="nm">' + esc(g.nama) + '<small>' + (g.minggu ? g.minggu + ' minggu ini · ' : '') + (g.diganti ? 'diganti ' + g.diganti : '') + '</small></span><span class="bar"><em style="width:' + Math.round(g.bil / maks * 100) + '%"></em></span><b>' + g.bil + '</b></li>';
        }).join('') + '</ol>' : '<div class="none">Tiada relief ditetapkan pada bulan ini.</div>') + '</div>';
      el.querySelector('.rsh').onclick = function (e) { var b = e.target.closest('button'); if (b) bukaStatistik(b.getAttribute('data-m')); };
    }).catch(function (e) { if (!e.senyap && $('#rStatIsi')) el.innerHTML = '<div class="card"><div class="empty">' + ic('wifiOff') + '<div>' + esc(e.message) + '</div></div></div>'; });
  }
  /* Kad "Relief anda" di skrin Utama (guru) */
  function muatReliefSaya() {
    if (tetapan('RELIEF_MAKLUM_GURU', 'TIDAK') !== 'YA') { S.reliefSaya = []; return; }
    api('getReliefSaya').then(function (r) {
      if (!r.ok) return;
      var lama = JSON.stringify(S.reliefSaya || []); S.reliefSaya = r.data || [];
      if (lama !== JSON.stringify(S.reliefSaya) && S.tab === 'utama' && $('#pg') && S.bundle) lukisUtama();
    }).catch(function () { /* senyap */ });
  }
  function kadReliefSaya() {
    var L = S.reliefSaya || []; if (!L.length) return '';
    var ikut = {}; L.forEach(function (x) { (ikut[x.tarikh] = ikut[x.tarikh] || []).push(x); });
    return '<div class="rlme"><div class="ic">' + ic('swap') + '</div><div class="bd">' + Object.keys(ikut).sort().map(function (t) {
      var x0 = ikut[t][0];
      return '<small>RELIEF ANDA · ' + (x0.hariIni ? 'HARI INI' : esc(HARI_PANJANG[wdOf(t)].toUpperCase())) + ' ' + (+t.slice(8, 10)) + '/' + (+t.slice(5, 7)) + '</small><ul>' +
        ikut[t].map(function (x) { return '<li><b>' + esc(x.waktu) + '</b><span>' + (x.m ? esc(masa12(x.m).replace(/ (pg|ptg)$/, '') + '–' + masa12(x.t)) + ' · ' : '') + esc(x.kelas + (x.subjek ? ' ' + x.subjek : '')) + (x.ganti ? '<em>ganti ' + esc(x.ganti) + '</em>' : '') + '</span></li>'; }).join('') + '</ul>';
    }).join('') + '</div></div>';
  }
  function kongsiWa(teks) {
    var url = 'https://wa.me/?text=' + encodeURIComponent(teks);
    var w = window.open(url, '_blank');            // tanpa 'noopener': window.open akan pulang null
    if (w) { try { w.opener = null; } catch (e) { /* abaikan */ } } else location.href = url;
  }
  function salinTeks(t) {
    var cuba = function () {
      return new Promise(function (ok, gagal) {
        var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
        var jadi = false; try { jadi = document.execCommand('copy'); } catch (e) { jadi = false; }
        ta.remove(); jadi ? ok() : gagal();
      });
    };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(cuba);
    return cuba();
  }
  function pdfRelief(btn, d) {
    btn.disabled = true;
    api('getReliefPdf', argRelief()).then(function (r) {
      btn.disabled = false;
      if (!r.ok) { if (r.code === 'TIDAK_DIKENALI') return cetakRelief(d); toast(r.message); return; }
      var bin = atob(r.data.b64), u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' }));
      var a = document.createElement('a'); a.href = url; a.download = r.data.nama; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      toast('PDF ' + r.data.nama + ' dimuat turun.');
    }).catch(function (e) { btn.disabled = false; if (!e.senyap) toast(e.message); });
  }
  /** Sandaran tanpa pelayan (mod demo): halaman cetak, pilih "Save as PDF". */
  function cetakRelief(d) {
    var w = window.open('', '_blank'); if (!w) { toast('Benarkan tetingkap timbul untuk mencetak.'); return; }
    var sel = function (v) { return '<td style="background:' + (!v ? '#fff' : v.charAt(0) === 'C' ? (v.length > 1 ? '#F9D6D3' : '#E5484D') : (v.length > 1 ? '#F3E3B0' : '#C9A227')) + '"></td>'; };
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Keberadaan Guru ' + esc(d.tarikhPapar) + '</title><style>body{font-family:Arial,sans-serif;color:#14213D;margin:24px}h1{font-size:20px;margin:0}table{border-collapse:collapse;font-size:11px;margin-top:8px}td,th{border:1px solid #D8DEE9;padding:3px 6px}td:not(:first-child){width:28px}.g{border:1px solid #D8DEE9;border-radius:6px;padding:8px 10px;margin:6px 0}small{color:#5B6B84}</style></head><body>' +
      '<small>SK KUBANG GAJAH · SKKG eHADIR</small><h1>Keberadaan Guru &amp; Relief</h1><div>' + esc(d.hari + ', ' + d.tarikhPapar) + (d.hijrah ? ' · ' + esc(d.hijrah) : '') + '</div>' +
      '<p><b>' + d.ringkasan.jumlah + '</b> guru tiada di kelas · ' + d.ringkasan.penuh + ' sepanjang hari · ' + d.ringkasan.ikutMasa + ' ikut masa · puncak ' + d.ringkasan.puncak.bil + (d.ringkasan.puncak.waktu ? ' (' + esc(d.ringkasan.puncak.waktu) + ')' : '') + '</p>' +
      (d.grid.length ? '<table><tr><th>Guru</th>' + d.waktu.map(function (x) { return '<th>' + esc(x.k) + '</th>'; }).join('') + '</tr>' + d.grid.map(function (r) { return '<tr><td>' + esc(r.nama) + '</td>' + r.sel.map(sel).join('') + '</tr>'; }).join('') + '<tr><th>Perlu relief</th>' + d.perlu.map(function (n) { return '<th>' + n + '</th>'; }).join('') + '</tr></table>' : '') +
      d.kumpulan.map(function (g) { return '<div class="g"><b>' + esc(g.kategori === 'CUTI' ? g.jenis : g.jenis + (g.butiran ? ' · ' + g.butiran : '')) + '</b><br><small>' + (g.penuh ? 'Sepanjang hari' : esc(g.mula + ' – ' + g.tamat)) + ' · ' + esc(g.waktu) + '</small><br>' + g.staf.map(function (s) { return s.no + '. ' + esc(s.namaPenuh); }).join('<br>') + '</div>'; }).join('') +
      '<script>setTimeout(function(){print()},300)<\/script></body></html>');
    w.document.close();
  }
  function emelRelief(btn) {
    btn.disabled = true;
    api('emelReliefSekarang', argRelief()).then(function (r) {
      btn.disabled = false;
      toast(r.ok ? 'E-mel senarai ' + r.data.tarikh.slice(8, 10) + '/' + r.data.tarikh.slice(5, 7) + ' dihantar kepada ' + r.data.kepada.join(', ') + '.' : r.message);
      if (r.ok) muatRelief();
    }).catch(function (e) { btn.disabled = false; if (!e.senyap) toast(e.message); });
  }

  /* ---------------- Tetapan: Relief & WhatsApp ---------------- */
  function barisRelief(swH, segH) {
    if (!adaRelief()) return '';
    var j = jadualSemasa(), aj = function (rows) { return rows.filter(function (b) { return /^[A-Z]{0,3}\d{1,2}$/i.test(b[0]); }); };
    var ringkas = aj(j.LALAI).length + ' waktu · ' + j.LALAI[0][1] + '–' + j.LALAI[j.LALAI.length - 1][2] +
      (Object.keys(j).filter(function (k) { return k !== 'LALAI'; }).length ? ' · jadual khas: ' + KOD_H.filter(function (k) { return j[k]; }).map(function (k) { return HARI_P[KOD_H.indexOf(k)]; }).join(', ') : '');
    var st = {}; try { st = JSON.parse(tetapan('RELIEF_STATUS', '{}')) || {}; } catch (e) { st = {}; }
    return '<div class="sec">Relief &amp; WhatsApp</div><div class="rows">' +
      '<div class="row"><label class="tx" for="t_RELIEF_TUTUP"><b>Waktu tutup senarai esok</b><span>Selepas ini ditanda BAHARU</span></label>' + inpJam('t_RELIEF_TUTUP', 'RELIEF_TUTUP', tetapan('RELIEF_TUTUP', '14:00')) + '</div>' +
      '<label class="row"><span class="tx"><b>E-mel senarai esok setiap petang</b><span>Hari bekerja sahaja, dengan PDF</span></span>' + swH('RELIEF_AUTO', 'YA') + '</label>' +
      '<div class="row"><label class="tx" for="t_RELIEF_JANA"><b>Masa e-mel automatik</b><span>Sama atau selepas waktu tutup</span></label>' + inpJam('t_RELIEF_JANA', 'RELIEF_JANA', tetapan('RELIEF_JANA', '14:30')) + '</div>' +
      '<div class="row col"><label class="tx" for="t_RELIEF_EMEL"><b>E-mel penyelaras relief</b><span>Maksimum 5, pisah dengan koma</span></label><input class="inp sm" id="t_RELIEF_EMEL" data-k="RELIEF_EMEL" inputmode="email" autocomplete="off" placeholder="nama@moe-dl.edu.my" value="' + esc(tetapan('RELIEF_EMEL', '')) + '"></div>' +
      '<label class="row"><span class="tx"><b>Maklum segera MC / kecemasan</b><span>Hari ini, atau esok selepas waktu tutup</span></span>' + swH('RELIEF_MAKLUM_SEGERA', 'YA') + '</label>' +
      '<div class="row col"><div class="rhd"><span class="tx"><b>Nama dalam mesej WhatsApp</b><span>Ringkas: nama panggilan (boleh diubah)</span></span></div>' + segH('RELIEF_NAMA', [['RINGKAS', 'Ringkas'], ['PENUH', 'Penuh']], 'RINGKAS') + '</div>' +
      (adaEdaran() ? '<div class="row col"><div class="rhd"><span class="tx"><b>Sumber waktu mengajar</b><span>Edaran: jadual aSc sebenar setiap guru</span></span></div>' + segH('RELIEF_SUMBER', [['EDARAN', 'Edaran Jadual'], ['LOCENG', 'Jadual loceng']], 'EDARAN') + '</div>' +
        '<label class="row"><span class="tx"><b>Cadangan guru relief</b><span>Guru kosong &amp; berada di sekolah</span></span>' + swH('RELIEF_CADANGAN', 'YA') + '</label>' +
        (adaTetap() ? '<label class="row"><span class="tx"><b>Maklum guru relief</b><span>Notifikasi &amp; kad di skrin Utama guru</span></span>' + swH('RELIEF_MAKLUM_GURU', 'TIDAK') + '</label>' : '') +
        '<label class="row"><span class="tx"><b>Kelas dalam mesej WhatsApp</b><span>Cth: Fuad (W4 TASMIK 3D)</span></span>' + swH('RELIEF_WA_KELAS', 'TIDAK') + '</label>' +
        '<div class="row"><label class="tx" for="t_REHAT_TAHAP"><b>Waktu rehat Tahap 1, Tahap 2</b><span>Penanda peta waktu</span></label><input class="inp sm tm" id="t_REHAT_TAHAP" data-k="REHAT_TAHAP" maxlength="12" value="' + esc(tetapan('REHAT_TAHAP', 'W5,W6')) + '"></div>' +
        '<button class="row" id="tEdaran" type="button"><span class="ic">' + ic('grid') + '</span><span class="tx"><b>Sambungan Edaran Jadual</b><span>Status, segerak &amp; padanan guru</span></span>' + ic('chevR') + '</button>' : '') +
      '<button class="row" id="tLoceng" type="button"><span class="ic">' + ic('bell') + '</span><span class="tx"><b>Jadual loceng</b><span>' + esc(ringkas) + '</span></span>' + ic('chevR') + '</button>' +
      '<button class="row" id="tNama" type="button"><span class="ic">' + ic('user') + '</span><span class="tx"><b>Nama ringkas guru</b><span>Nama dalam mesej WhatsApp</span></span>' + ic('chevR') + '</button>' +
      (st.masa ? '<div class="row"><span class="tx"><b>E-mel terakhir</b><span>' + esc(String(st.masa).replace('T', ' ').slice(0, 16)) + ' · ' + esc(String(st.jenis || '').toLowerCase()) + ' · ' + st.jumlah + ' guru</span></span></div>' : '') +
      '</div>';
  }
  var KOD_H = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  /** Input masa 24 jam (JJ:MM) — seragam di semua telefon (input type=time memaparkan AM/PM ikut peranti). */
  function inpJam(id, k, v) { return '<input class="inp sm tm jm" id="' + id + '" data-k="' + k + '" inputmode="numeric" maxlength="5" placeholder="14:00" value="' + esc(v) + '">'; }
  function formatJam(el) {
    var d = el.value.replace(/\D/g, '').slice(0, 4);
    el.value = d.length > 2 ? d.slice(0, 2) + ':' + d.slice(2) : d;
  }
  document.addEventListener('input', function (e) { if (e.target && e.target.classList && e.target.classList.contains('jm')) formatJam(e.target); }, true);
  function jadualSemasa() {
    try { var j = JSON.parse(tetapan('JADUAL_LOCENG', '')); if (j && Array.isArray(j.LALAI) && j.LALAI.length) return j; } catch (e) { /* lalai */ }
    return JSON.parse(JSON.stringify(LOCENG_LALAI));
  }
  function rlMinit(t) { var a = String(t).split(':'); return (+a[0]) * 60 + (+a[1] || 0); }
  function rlJam(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }
  /** Editor jadual loceng: Lalai + jadual khas setiap hari bekerja. */
  function editorLoceng() {
    var J = jadualSemasa(), tab = 'LALAI';
    var hari = String(tetapan('WORKING_DAYS', 'MON,TUE,WED,THU,FRI')).split(',').map(function (x) { return x.trim(); }).filter(function (x) { return KOD_H.indexOf(x) !== -1; });
    lembaran('Jadual loceng', '<div class="frm lc">' +
      '<div class="seg2 lctab" id="lcTab"><button data-v="LALAI" class="on">Lalai</button>' + hari.map(function (k) { return '<button data-v="' + k + '">' + HARI_P[KOD_H.indexOf(k)] + '</button>'; }).join('') + '</div>' +
      '<div id="lcBadan"></div><div class="msg err" id="lcErr"></div>' +
      '<p class="fnote">Waktu berlabel nombor (W1, W2 …) dikira untuk relief. REHAT, PERHIMPUNAN dan SOLAT tidak dikira.</p>' +
      '<button class="btn block gold" id="lcSimpan">' + ic('check') + 'Simpan jadual loceng</button></div>', function (sh) {
        function baris() {
          var b = $('#lcBadan', sh), khas = tab !== 'LALAI';
          var rows = J[tab];
          var h = khas ? '<label class="row lcsw"><span class="tx"><b>Jadual khas ' + esc(HARI_PANJANG[KOD_H.indexOf(tab)]) + '</b><span>' + (rows ? 'Berbeza daripada Lalai' : 'Mengikut jadual Lalai') + '</span></span><span class="sw"><input type="checkbox" id="lcKhas"' + (rows ? ' checked' : '') + '><i></i></span></label>' : '';
          if (rows) {
            h += '<div class="lcrows"><div class="lchd"><span>Waktu</span><span>Mula</span><span>Tamat</span><span></span></div>' + rows.map(function (r, i) {
              return '<div class="lcr" data-i="' + i + '"><input class="inp sm" data-f="0" value="' + esc(r[0]) + '" maxlength="12"><input class="inp sm jm" data-f="1" inputmode="numeric" maxlength="5" placeholder="07:30" value="' + esc(r[1]) + '"><input class="inp sm jm" data-f="2" inputmode="numeric" maxlength="5" placeholder="08:00" value="' + esc(r[2]) + '"><button type="button" class="lcx" data-x="' + i + '" aria-label="Buang">' + ic('x') + '</button></div>';
            }).join('') + '</div><button type="button" class="btn sm ghost lcadd" id="lcAdd">+ Tambah waktu</button>';
          }
          b.innerHTML = h;
          var k = $('#lcKhas', sh);
          if (k) k.onchange = function () { if (this.checked) J[tab] = JSON.parse(JSON.stringify(J.LALAI)); else delete J[tab]; baris(); };
          var ad = $('#lcAdd', sh);
          if (ad) ad.onclick = function () {
            var r = J[tab], akhir = r.length ? r[r.length - 1][2] : '07:30';
            var n = r.filter(function (x) { return /^W\d+$/.test(x[0]); }).length + 1;
            r.push(['W' + n, akhir, rlJam(Math.min(rlMinit(akhir) + 30, 23 * 60 + 59))]); baris();
          };
          b.oninput = function (e) { var i = e.target.closest('.lcr'); if (!i || !J[tab]) return; J[tab][+i.getAttribute('data-i')][+e.target.getAttribute('data-f')] = e.target.getAttribute('data-f') === '0' ? e.target.value.toUpperCase() : e.target.value; };
          b.onclick = function (e) { var x = e.target.closest('[data-x]'); if (!x) return; J[tab].splice(+x.getAttribute('data-x'), 1); baris(); };
        }
        $('#lcTab', sh).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; tab = b.getAttribute('data-v'); [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); baris(); };
        baris();
        $('#lcSimpan', sh).onclick = function () {
          var btn = this, err = $('#lcErr', sh); err.textContent = '';
          btn.disabled = true; btn.innerHTML = '<span class="spin sm"></span>Menyimpan…';
          api('updateSettings', { JADUAL_LOCENG: JSON.stringify(J) }).then(function (r) {
            btn.disabled = false; btn.innerHTML = ic('check') + 'Simpan jadual loceng';
            if (!r.ok) { err.textContent = r.message; return; }
            tutupSemua();
            return muatSemula(true).then(function () { binaKerangka(); pergi('tetapan'); toast('Jadual loceng disimpan.'); });
          }).catch(function (e) { btn.disabled = false; btn.innerHTML = ic('check') + 'Simpan jadual loceng'; if (!e.senyap) err.textContent = e.message; });
        };
      });
  }
  /** v1.4: status sambungan Edaran Jadual, segerak & padanan guru Kehadiran ↔ Edaran. */
  function editorEdaran() {
    lembaran('Sambungan Edaran Jadual', '<div class="frm"><div id="edSt" class="edst"><span class="spin sm"></span>Menyemak sambungan…</div>' +
      '<button class="btn block ghost" id="edSeg" type="button">' + ic('refresh') + 'Segerak jadual sekarang</button>' +
      '<div class="sec" style="margin-top:14px">Padanan guru</div><p class="fnote" style="margin-top:0">Padanan automatik ikut nama. Pilih sendiri jika salah, atau "Tiada dalam jadual".</p>' +
      '<input class="inp sm" id="edCari" placeholder="Cari nama…"><div class="pick nmlist" id="edList"><div class="pk"><span>Memuatkan…</span></div></div><div class="msg err" id="edErr"></div>' +
      '<button class="btn block gold" id="edSimpan" disabled>' + ic('check') + 'Simpan padanan</button></div>', function (sh) {
        function status(r) {
          var st = r && r.ok ? r.data : null, el = $('#edSt', sh);
          if (!st) { el.innerHTML = ic('alert') + esc(r && r.message || 'Tidak dapat menyemak.'); el.className = 'edst bad'; return; }
          el.className = 'edst ' + (st.ok ? 'ok' : 'bad');
          el.innerHTML = st.ok ? ic('check') + '<span><b>Bersambung: ' + esc(st.versi || '') + '</b> · ' + st.bilGuru + ' guru · ' + st.padan + ' guru Kehadiran dipadankan' + (st.tidakPadan.length ? '<br><small>Belum: ' + esc(st.tidakPadan.join(', ')) + '</small>' : '') + '</span>'
            : ic('alert') + '<span><b>Tidak bersambung.</b> ' + esc(st.sebab) + '</span>';
        }
        function senarai() {
          api('getPadananJadual').then(function (r) {
            if (!r.ok) { $('#edList', sh).innerHTML = '<div class="pk"><span>' + esc(r.message) + '</span></div>'; return; }
            var pil = '<option value="">Automatik</option><option value="-">Tiada dalam jadual</option>' + r.data.edaran.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.nama) + '</option>'; }).join('');
            var namaE = {}; r.data.edaran.forEach(function (g) { namaE[g.id] = g.nama; });
            $('#edList', sh).innerHTML = r.data.guru.map(function (g) {
              return '<div class="pk nm ed" data-q="' + esc(g.nama.toLowerCase()) + '"><span>' + esc(g.nama) + '<small class="' + (g.guruId ? '' : 'bad') + '">' + (g.guruId ? '→ ' + esc(namaE[g.guruId] || g.guruId) : 'Belum dipadankan') + (g.ubah ? ' (manual)' : '') + '</small></span>' +
                '<select class="inp sm" data-u="' + esc(g.userId) + '">' + pil + '</select></div>';
            }).join('');
            r.data.guru.forEach(function (g) { var sel = sh.querySelector('select[data-u="' + g.userId + '"]'); if (sel) sel.value = g.ubah || ''; });
            $('#edSimpan', sh).disabled = false;
          }).catch(function (e) { if (!e.senyap) $('#edList', sh).innerHTML = '<div class="pk"><span>' + esc(e.message) + '</span></div>'; });
        }
        api('getStatusEdaran').then(function (r) { status(r); if (r.ok && r.data.ok) senarai(); else $('#edList', sh).innerHTML = '<div class="pk"><span>Sambungkan Edaran Jadual dahulu.</span></div>'; }).catch(function (e) { if (!e.senyap) status({ ok: false, message: e.message }); });
        $('#edSeg', sh).onclick = function () {
          var b = this; b.disabled = true; b.innerHTML = '<span class="spin sm"></span>Menyegerak…';
          api('segerakJadualEdaran').then(function (r) { b.disabled = false; b.innerHTML = ic('refresh') + 'Segerak jadual sekarang'; status(r); if (r.ok && r.data.ok) { senarai(); toast('Jadual Edaran disegerak.'); } })
            .catch(function (e) { b.disabled = false; b.innerHTML = ic('refresh') + 'Segerak jadual sekarang'; if (!e.senyap) status({ ok: false, message: e.message }); });
        };
        $('#edCari', sh).oninput = function () { var q = this.value.trim().toLowerCase(); [].forEach.call(sh.querySelectorAll('.pk.ed'), function (p) { p.hidden = q && p.getAttribute('data-q').indexOf(q) === -1; }); };
        $('#edSimpan', sh).onclick = function () {
          var map = {}, b = this; [].forEach.call(sh.querySelectorAll('select[data-u]'), function (x) { if (x.value) map[x.getAttribute('data-u')] = x.value; });
          b.disabled = true;
          api('simpanPadananJadual', map).then(function (r) { b.disabled = false; if (!r.ok) { $('#edErr', sh).textContent = r.message; return; } toast(r.data.bil + ' padanan manual disimpan.'); senarai(); })
            .catch(function (e) { b.disabled = false; if (!e.senyap) $('#edErr', sh).textContent = e.message; });
        };
      });
  }
  /** Editor nama ringkas guru untuk mesej WhatsApp. */
  function editorNama() {
    lembaran('Nama ringkas guru', '<div class="frm"><p class="fnote" style="margin-top:0">Kosongkan untuk guna nama automatik (kelabu). Nama ini hanya dipapar dalam senarai relief &amp; mesej WhatsApp.</p><input class="inp sm" id="nmCari" placeholder="Cari nama…"><div class="pick nmlist" id="nmList"><div class="pk"><span>Memuatkan…</span></div></div><div class="msg err" id="nmErr"></div><button class="btn block gold" id="nmSimpan" disabled>' + ic('check') + 'Simpan nama ringkas</button></div>', function (sh) {
      api('getNamaRingkas').then(function (r) {
        if (!r.ok) { $('#nmList', sh).innerHTML = '<div class="pk"><span>' + esc(r.message) + '</span></div>'; return; }
        $('#nmList', sh).innerHTML = (r.data || []).map(function (x) {
          return '<div class="pk nm" data-q="' + esc(x.nama.toLowerCase()) + '"><span>' + esc(x.nama) + '<small>' + esc(x.jawatan) + '</small></span><input class="inp sm" data-u="' + esc(x.userId) + '" placeholder="' + esc(x.auto) + '" value="' + esc(x.ringkas) + '" maxlength="30"></div>';
        }).join('') || '<div class="pk"><span>Tiada guru.</span></div>';
        $('#nmSimpan', sh).disabled = false;
      }).catch(function (e) { if (!e.senyap) $('#nmList', sh).innerHTML = '<div class="pk"><span>' + esc(e.message) + '</span></div>'; });
      $('#nmCari', sh).oninput = function () { var q = this.value.trim().toLowerCase(); [].forEach.call(sh.querySelectorAll('.pk.nm'), function (p) { p.hidden = q && p.getAttribute('data-q').indexOf(q) === -1; }); };
      $('#nmSimpan', sh).onclick = function () {
        var map = {}, btn = this; [].forEach.call(sh.querySelectorAll('input[data-u]'), function (i) { if (i.value.trim()) map[i.getAttribute('data-u')] = i.value.trim(); });
        btn.disabled = true;
        api('simpanNamaRingkas', map).then(function (r) {
          btn.disabled = false;
          if (!r.ok) { $('#nmErr', sh).textContent = r.message; return; }
          tutupSemua(); toast(r.data.bil + ' nama ringkas disimpan.');
        }).catch(function (e) { btn.disabled = false; if (!e.senyap) $('#nmErr', sh).textContent = e.message; });
      };
    });
  }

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
    return '<div class="install" id="install"><img src="icons/icon-192.png" alt=""><div><b>Pasang SKKG eHadir</b><span>Buka terus dari skrin utama telefon</span></div><button class="btn gold" id="instBtn">Pasang</button><button class="x" id="instX" aria-label="Tutup">' + ic('x') + '</button></div>';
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
        '<p>1. Buka halaman ini dalam <b>Safari</b>.<br>2. Klik butang <b>Share</b> (petak dengan anak panah ke atas).<br>3. Pilih <b>Add to Home Screen</b>, kemudian <b>Add</b>.</p>' +
        '<div class="acts"><button class="btn" data-tutup>Faham</button></div></div>');
    }
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); S.installEvt = e;
    if (S.tab === 'utama' && $('#pg') && !$('#install') && S.bundle) lukisUtama();
  });
  window.addEventListener('appinstalled', function () { S.installEvt = null; var i = $('#install'); if (i) i.remove(); toast('SKKG eHadir telah dipasang pada skrin utama.'); });

  function daftarSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:' || Q.get('nosw') === '1') return;
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      var tawar = function (w) { toast('Versi baharu SKKG eHadir tersedia.', 'Muat semula', function () { w.postMessage('SKIP_WAITING'); }); };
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
    if (document.hidden) { hentiGps(); flushTangguh(); return; }   // v1.6: keputusan tertangguh dihantar
    if (!S.token) return;
    var a = Number(ls.get(K.AKTIF) || 0);
    if (Date.now() - a > REHAT_MS) { kunci('Sesi dikunci kerana tidak digunakan. Masukkan PIN untuk teruskan.'); return; }
    if (S.tab === 'utama' && S.bundle) { muatSemula(true); if (keadaan() !== 'SELESAI') mulaGps(); }
  });
  window.addEventListener('pagehide', function () { flushTangguh(); });
  ['touchstart', 'keydown', 'click'].forEach(function (ev) {
    var last = 0;
    document.addEventListener(ev, function () { if (S.token && Date.now() - last > 30000) { last = Date.now(); tandaAktif(); } }, { passive: true });
  });

  /* ======================================================================
     MULA
     ====================================================================== */
  function mula() {
    terapTema();
    if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', terapTema); } catch (e) { /* pelayar lama */ } }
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
