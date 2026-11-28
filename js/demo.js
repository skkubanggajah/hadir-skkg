/**
 * demo.js — Pelayan PURA-PURA untuk mod demo (?demo=1 atau API_URL kosong).
 * Bentuk jawapan sama seperti Pwa.gs → apiInfoPintu / apiLogMasuk / api().
 * Tiada data dihantar ke mana-mana. PIN contoh: 123456.
 */
(function () {
  'use strict';
  var TZ = 'Asia/Kuala_Lumpur';
  function parts(d) {
    var o = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short' })
      .formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    return o;
  }
  function today() { var p = parts(new Date()); return p.year + '-' + p.month + '-' + p.day; }
  function nowT() { var p = parts(new Date()); return p.hour + ':' + p.minute + ':' + p.second; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function min(t) { var a = String(t).split(':'); return (+a[0]) * 60 + (+a[1]); }

  var SEKOLAH = { lat: 5.9581, lng: 100.4389, r: 150 }; // koordinat contoh sahaja
  var PPM = /[?&]ppm=1/.test(location.search);   // ?ppm=1 : contoh Pembantu Pengurusan Murid
  var USER = PPM ? { userId: 'demo02', name: 'Siti Hajar binti Ismail', email: '', role: 'GURU', position: 'Pembantu Pengurusan Murid', mykad: '880512-02-****' }
    : { userId: 'demo01', name: 'Nur Aisyah binti Abdullah', email: '', role: 'GURU', position: 'Guru Akademik Biasa', mykad: '900101-03-****' };
  var JADUAL = PPM ? { start: '07:00', end: '15:00', shiftName: 'Waktu PPM' } : { start: '07:30', end: '14:30', shiftName: 'Waktu Biasa' };
  var hariIni = null;   // rekod hari ini
  var sejarah = null;

  function jana() {
    if (sejarah) return sejarah;
    sejarah = [];
    var d = new Date(); d.setDate(d.getDate() - 1);
    for (var i = 0; i < 70; i++, d.setDate(d.getDate() - 1)) {
      var w = d.getDay(); if (w === 5 || w === 6) continue; // Jumaat & Sabtu cuti (Kedah)
      var p = parts(d), ds = p.year + '-' + p.month + '-' + p.day;
      var r = (i * 37) % 11, lewat = r === 3 || r === 8;
      var cin = lewat ? '07:' + pad(36 + (i % 14)) + ':' + pad((i * 7) % 60) : '07:' + pad(5 + (i * 3) % 24) + ':' + pad((i * 13) % 60);
      var cout = '14:' + pad(30 + (i * 5) % 25) + ':' + pad((i * 11) % 60);
      if (r === 6) { sejarah.push({ ATTENDANCE_ID: 'h' + i, DATE: ds, CHECK_IN: '', CHECK_OUT: '', STATUS: 'CUTI', LATE_MINUTES: 0, REMARKS: 'Cuti rehat' }); continue; }
      sejarah.push({ ATTENDANCE_ID: 'h' + i, DATE: ds, USER_ID: 'demo01', CHECK_IN: cin, CHECK_OUT: cout, STATUS: lewat ? 'LEWAT' : 'HADIR',
        LATE_MINUTES: lewat ? Math.max(1, min(cin) - 7 * 60 - 30) : 0, SOURCE: 'WEB' });
    }
    return sejarah;
  }

  function bundle() {
    return {
      session: { authenticated: true, user: USER, permissions: ['CHECK_IN', 'CHECK_OUT', 'VIEW_OWN_ATTENDANCE'], terus: true, hub: 'https://example.com/portal-sso', schoolName: 'SEKOLAH KEBANGSAAN KUBANG GAJAH', logo: '' },
      settings: [
        { settingName: 'GPS_LAT', value: String(SEKOLAH.lat) }, { settingName: 'GPS_LNG', value: String(SEKOLAH.lng) },
        { settingName: 'GPS_RADIUS_M', value: String(SEKOLAH.r) }, { settingName: 'SCHOOL_NAME', value: 'SEKOLAH KEBANGSAAN KUBANG GAJAH' }
      ],
      myAttendanceToday: hariIni,
      mySchedule: { working: true, start: JADUAL.start, end: JADUAL.end, grace: 5, shiftName: JADUAL.shiftName, duty: '', holiday: '' },
      serverNow: today() + 'T' + nowT(),
      selfieMode: 'TIDAK',
      kaedahDaftar: /[?&]qr=1/.test(location.search) ? 'QR_GPS' : 'GPS',
      gpsKetepatanMaks: 100,
      gpsJejari: SEKOLAH.r,
      unreadNotifications: 0
    };
  }

  var fns = {
    getDashboardBundle: function () { return { ok: true, data: bundle() }; },
    logout: function () { return { ok: true, data: { done: true } }; },
    checkIn: function () {
      if (hariIni) return { ok: false, code: 'DUPLICATE_CHECK_IN', message: 'Anda sudah menandakan kehadiran masuk hari ini.' };
      var t = nowT(), mula = min(JADUAL.start), late = Math.max(0, min(t) - (mula + 5));
      hariIni = { ATTENDANCE_ID: 'demo-' + Date.now(), DATE: today(), USER_ID: 'demo01', CHECK_IN: t, CHECK_OUT: '', STATUS: late > 0 ? 'LEWAT' : 'HADIR',
        LATE_MINUTES: late > 0 ? min(t) - mula : 0, SOURCE: 'WEB', DISTANCE_M: 18 };
      return { ok: true, data: Object.assign({}, hariIni, { schedStart: JADUAL.start, schedEnd: JADUAL.end, shiftName: JADUAL.shiftName, duty: '', deviceSummary: 'Telefon ini (mod demo)', deviceFlags: [] }) };
    },
    checkOut: function () {
      if (!hariIni) return { ok: false, code: 'NO_CHECK_IN', message: 'Sila tandakan masuk dahulu sebelum menandakan keluar.' };
      if (hariIni.CHECK_OUT) return { ok: false, code: 'DUPLICATE_CHECK_OUT', message: 'Anda sudah menandakan kehadiran keluar hari ini.' };
      var t = nowT();
      hariIni.CHECK_OUT = t; hariIni.EARLY_OUT_MINUTES = Math.max(0, min(JADUAL.end) - min(t));
      return { ok: true, data: Object.assign({}, hariIni, { schedStart: JADUAL.start, schedEnd: JADUAL.end, deviceSummary: 'Telefon ini (mod demo)', deviceFlags: [] }) };
    },
    getMyAttendance: function (from, to) {
      var all = jana().slice(); if (hariIni) all.unshift(hariIni);
      return { ok: true, data: all.filter(function (r) { return r.DATE >= from && r.DATE <= to; }) };
    }
  };

  window.HADIR_DEMO = {
    sekolah: SEKOLAH,
    handle: function (op, d) {
      return new Promise(function (res) {
        setTimeout(function () {
          if (op === 'info') return res({ ok: true, sekolah: 'SEKOLAH KEBANGSAAN KUBANG GAJAH', terus: true, suis: true, kecemasan: false, hub: 'https://example.com/portal-sso' });
          if (op === 'masuk') {
            if (String(d.pin) !== '123456') return res({ ok: false, mesej: 'No. MyKad atau PIN tidak sah. Baki cubaan: 4. (Demo: PIN 123456)' });
            return res({ ok: true, token: 'demo-token', nama: USER.name });
          }
          if (op === 'api') {
            var f = fns[d.fn];
            return res(f ? f.apply(null, d.args || []) : { ok: false, code: 'TIDAK_DIKENALI', message: 'Tindakan tidak disokong dalam mod demo.' });
          }
          res({ ok: false, mesej: 'Permintaan tidak sah.' });
        }, op === 'api' && /check/.test(d.fn) ? 900 : 450);
      });
    }
  };
})();
