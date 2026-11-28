/**
 * demo.js — Pelayan PURA-PURA untuk mod demo (?demo=1, API_URL kosong, atau fail dibuka terus).
 * Bentuk jawapan sama seperti Pwa.gs → apiInfoPintu / apiLogMasuk / api().
 * Tiada data dihantar ke mana-mana. PIN contoh: 123456.
 * v1.2: peranan demo boleh ditukar (Guru / Pentadbir / Super Admin), tetapan Super Admin,
 *       keberadaan, keluar sekejap, pembetulan, laporan peranti.
 */
(function () {
  'use strict';
  var TZ = 'Asia/Kuala_Lumpur';
  function parts(d) {
    var o = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    return o;
  }
  function today() { var p = parts(new Date()); return p.year + '-' + p.month + '-' + p.day; }
  function tambah(ds, n) { var a = ds.split('-'); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2] + n)).toISOString().slice(0, 10); }
  function nowT() { var p = parts(new Date()); return p.hour + ':' + p.minute + ':' + p.second; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function min(t) { var a = String(t).split(':'); return (+a[0]) * 60 + (+a[1]); }
  function id() { return 'd' + Math.random().toString(36).slice(2, 10); }

  var SEKOLAH = { lat: 5.9581, lng: 100.4389, r: 150 }; // koordinat contoh sahaja
  var PPM = /[?&]ppm=1/.test(location.search);
  var PERANAN = (location.search.match(/[?&]peranan=([A-Z_]+)/) || [])[1] || (PPM ? 'GURU' : 'SUPER_ADMIN');
  var STAF = [
    ['u01', 'Nur Aisyah binti Abdullah', 'Guru Akademik Biasa'], ['u02', 'Hasmawati binti Hashim', 'Guru Akademik Biasa'], ['u03', 'Suriani binti Ahmad', 'Guru Akademik Biasa'],
    ['u04', 'Fadzlinda binti Fauzi', 'Guru Akademik Biasa'], ['u05', 'Shiqin binti Salleh', 'Guru Akademik Biasa'], ['u06', 'Muhammad Syauqi bin Zainal', 'Guru Akademik Biasa'],
    ['u07', 'Ahmad Safwan bin Saad', 'Guru Akademik Biasa'], ['u08', 'Nuraini binti Omar', 'Guru Akademik Biasa'], ['u09', 'Isliani binti Ismail', 'Guru Akademik Biasa'],
    ['u10', 'Mohd Hafiz bin Rahman', 'Guru Akademik Biasa'], ['u11', 'Mohd Yusree bin Yusof', 'Guru Akademik Biasa'], ['u12', 'Ahmad Fuad bin Hamid', 'Guru Akademik Biasa'],
    ['u13', 'Siti Hajar binti Ismail', 'Pembantu Pengurusan Murid'], ['u14', 'Rohani binti Mat', 'Penolong Kanan Pentadbiran']
  ].map(function (x) { return { userId: x[0], name: x[1], position: x[2], role: x[0] === 'u14' ? 'PENTADBIR' : 'GURU', status: 'AKTIF' }; });
  function aku() {
    var u = PPM ? STAF[12] : STAF[0];
    return { userId: u.userId, name: u.name, email: '', role: PERANAN, position: PERANAN === 'SUPER_ADMIN' ? 'Penyelaras Jadual & Relief' : u.position, mykad: PPM ? '880512-02-****' : '900101-03-****' };
  }
  var JADUAL = PPM ? { start: '07:00', end: '15:00', shiftName: 'Waktu PPM' } : { start: '07:30', end: '14:30', shiftName: 'Waktu Biasa' };

  var SET = {
    GPS_LAT: String(SEKOLAH.lat), GPS_LNG: String(SEKOLAH.lng), GPS_RADIUS_M: String(SEKOLAH.r), SCHOOL_NAME: 'SEKOLAH KEBANGSAAN KUBANG GAJAH',
    PWA_PENGUMUMAN: 'Majlis persaraan & makan malam: semua guru hadir 8.00 malam di Dewan.',
    CIRI_KEBERADAAN_GURU: 'MATI', CIRI_RELIEF: 'UJIAN', CIRI_WHATSAPP: 'UJIAN', IKAT_PERANTI: 'MATI',
    // tarikh Hijrah: jadual contoh ikut bentuk JAKIM (1 Jamadilakhir 1448 = 11 Nov 2026, disahkan e-Solat)
    PWA_SALAM: 'ARAB', HIJRAH_SUMBER: 'JAKIM', HIJRAH_ZON: 'KDH01',
    HIJRAH_JADUAL: JSON.stringify({ sumber: 'JAKIM', zon: 'KDH01', dari: '2026-10-24', hingga: '2027-04-25', mula: [['2026-10-12', '1448-05'], ['2026-11-11', '1448-06'], ['2026-12-10', '1448-07'], ['2027-01-09', '1448-08'], ['2027-02-07', '1448-09'], ['2027-03-09', '1448-10'], ['2027-04-07', '1448-11']] }),
    HIJRAH_SEGERAK: JSON.stringify({ ok: true, jenis: 'AUTOMATIK', masa: '2026-11-28T03:00:12', zon: 'KDH01', hariIni: '18 Jamadilakhir 1448H', bulan: 7 })
  };
  var hariIni = null, sejarah = null, gerak = [], betul = [], perantiLulus = false;
  var T = today();
  var KEB = [
    { REQUEST_ID: 'k1', USER_ID: 'u07', KATEGORI: 'LUAR', TYPE: 'Persiapan program', START_DATE: tambah(T, 1), END_DATE: tambah(T, 1), MASA_MULA: '', MASA_TAMAT: '', REASON: 'Persiapan majlis persaraan & makan malam', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: 'Super Admin' },
    { REQUEST_ID: 'k2', USER_ID: 'u08', KATEGORI: 'LUAR', TYPE: 'Persiapan program', START_DATE: tambah(T, 1), END_DATE: tambah(T, 1), MASA_MULA: '', MASA_TAMAT: '', REASON: 'Persiapan majlis persaraan & makan malam', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: 'Super Admin' },
    { REQUEST_ID: 'k3', USER_ID: 'u12', KATEGORI: 'LUAR', TYPE: 'Urusan rasmi', START_DATE: tambah(T, 1), END_DATE: tambah(T, 1), MASA_MULA: '08:00', MASA_TAMAT: '10:00', REASON: 'SMKA Arau', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: '' },
    { REQUEST_ID: 'k4', USER_ID: 'u06', KATEGORI: 'LUAR', TYPE: 'Urusan rasmi', START_DATE: tambah(T, 1), END_DATE: tambah(T, 1), MASA_MULA: '10:00', MASA_TAMAT: '12:00', REASON: 'SAIM', STATUS: 'MENUNGGU', DIDAFTAR_OLEH: '' },
    { REQUEST_ID: 'k5', USER_ID: 'u11', KATEGORI: 'LUAR', TYPE: 'Mesyuarat luar', START_DATE: tambah(T, 2), END_DATE: tambah(T, 2), MASA_MULA: '', MASA_TAMAT: '', REASON: 'Mesyuarat PT MSSPs', STATUS: 'MENUNGGU', DIDAFTAR_OLEH: '' },
    { REQUEST_ID: 'k6', USER_ID: 'u03', KATEGORI: 'CUTI', TYPE: 'Cuti', START_DATE: tambah(T, 1), END_DATE: tambah(T, 2), MASA_MULA: '', MASA_TAMAT: '', REASON: 'Cuti', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: '' },
    { REQUEST_ID: 'k7', USER_ID: 'u01', KATEGORI: 'LUAR', TYPE: 'Kursus', START_DATE: tambah(T, 3), END_DATE: tambah(T, 3), MASA_MULA: '', MASA_TAMAT: '', REASON: 'Taklimat PBD Tahap 1, PPD Kubang Pasu', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: '' },
    { REQUEST_ID: 'k8', USER_ID: 'u01', KATEGORI: 'LUAR', TYPE: 'Urusan rasmi', START_DATE: T, END_DATE: T, MASA_MULA: '08:00', MASA_TAMAT: '09:30', REASON: 'Hantar dokumen PPD Kubang Pasu', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: '' }
  ];
  function nama(uid) { var u = STAF.filter(function (x) { return x.userId === uid; })[0]; return u ? u.name : uid; }

  function jana() {
    if (sejarah) return sejarah;
    sejarah = [];
    var d = new Date(); d.setDate(d.getDate() - 1);
    for (var i = 0; i < 70; i++, d.setDate(d.getDate() - 1)) {
      var w = d.getDay(); if (w === 5 || w === 6) continue;
      var p = parts(d), ds = p.year + '-' + p.month + '-' + p.day;
      var r = (i * 37) % 11, lewat = r === 3 || r === 8;
      var cin = lewat ? '07:' + pad(36 + (i % 14)) + ':' + pad((i * 7) % 60) : '07:' + pad(5 + (i * 3) % 24) + ':' + pad((i * 13) % 60);
      var cout = r === 9 ? '' : '14:' + pad(30 + (i * 5) % 25) + ':' + pad((i * 11) % 60);
      if (r === 6) { sejarah.push({ ATTENDANCE_ID: 'h' + i, DATE: ds, CHECK_IN: '', CHECK_OUT: '', STATUS: 'CUTI', LATE_MINUTES: 0, REMARKS: 'Cuti' }); continue; }
      sejarah.push({ ATTENDANCE_ID: 'h' + i, DATE: ds, USER_ID: 'u01', CHECK_IN: cin, CHECK_OUT: cout, STATUS: lewat ? 'LEWAT' : 'HADIR', LATE_MINUTES: lewat ? Math.max(1, min(cin) - 7 * 60 - 30) : 0, SOURCE: 'WEB' });
    }
    return sejarah;
  }
  function bundle() {
    var S = []; Object.keys(SET).forEach(function (k) { S.push({ settingName: k, value: SET[k] }); });
    return {
      session: { authenticated: true, user: aku(), permissions: ['CHECK_IN', 'CHECK_OUT', 'VIEW_OWN_ATTENDANCE', 'REQUEST_CORRECTION', 'RECORD_MOVEMENT'], terus: true, hub: 'https://example.com/portal-sso', schoolName: 'SEKOLAH KEBANGSAAN KUBANG GAJAH', logo: '' },
      settings: S, myAttendanceToday: hariIni,
      mySchedule: { working: true, start: JADUAL.start, end: JADUAL.end, grace: 5, shiftName: JADUAL.shiftName, duty: '', holiday: '' },
      serverNow: today() + 'T' + nowT(), selfieMode: 'TIDAK',
      kaedahDaftar: /[?&]qr=1/.test(location.search) ? 'QR_GPS' : 'GPS',
      gpsKetepatanMaks: 100, gpsJejari: SEKOLAH.r, unreadNotifications: 0
    };
  }
  var GAGAL = function (m, c) { return { ok: false, message: m, code: c || 'RALAT' }; };
  var fns = {
    getDashboardBundle: function () { return { ok: true, data: bundle() }; },
    logout: function () { return { ok: true, data: { done: true } }; },
    checkIn: function () {
      if (SET.IKAT_PERANTI === 'WAJIB' && !perantiLulus) return GAGAL('Telefon ini belum diluluskan untuk daftar kehadiran. Permohonan telah dihantar kepada Super Admin.', 'PERANTI_BELUM_DILULUS');
      if (hariIni) return GAGAL('Anda sudah menandakan kehadiran masuk hari ini.', 'DUPLICATE_CHECK_IN');
      var t = nowT(), mula = min(JADUAL.start), late = Math.max(0, min(t) - (mula + 5));
      hariIni = { ATTENDANCE_ID: 'demo-' + Date.now(), DATE: today(), USER_ID: 'u01', CHECK_IN: t, CHECK_OUT: '', STATUS: late > 0 ? 'LEWAT' : 'HADIR', LATE_MINUTES: late > 0 ? min(t) - mula : 0, SOURCE: 'WEB', DISTANCE_M: 18 };
      return { ok: true, data: Object.assign({}, hariIni, { schedStart: JADUAL.start, schedEnd: JADUAL.end, shiftName: JADUAL.shiftName, duty: '', deviceSummary: 'Telefon ini (mod demo)', deviceFlags: [] }) };
    },
    checkOut: function () {
      if (!hariIni) return GAGAL('Sila tandakan masuk dahulu sebelum menandakan keluar.', 'NO_CHECK_IN');
      if (hariIni.CHECK_OUT) return GAGAL('Anda sudah menandakan kehadiran keluar hari ini.', 'DUPLICATE_CHECK_OUT');
      var t = nowT(); hariIni.CHECK_OUT = t; hariIni.EARLY_OUT_MINUTES = Math.max(0, min(JADUAL.end) - min(t));
      return { ok: true, data: Object.assign({}, hariIni, { schedStart: JADUAL.start, schedEnd: JADUAL.end, deviceSummary: 'Telefon ini (mod demo)', deviceFlags: [] }) };
    },
    getMyAttendance: function (from, to) { var all = jana().slice(); if (hariIni) all.unshift(hariIni); return { ok: true, data: all.filter(function (r) { return r.DATE >= from && r.DATE <= to; }) }; },
    /* v1.2 */
    segerakHijrah: function () {
      if (PERANAN !== 'SUPER_ADMIN') return GAGAL('Anda tidak mempunyai kebenaran untuk tindakan ini.');
      var st = JSON.parse(SET.HIJRAH_SEGERAK); st.jenis = 'MANUAL'; st.masa = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 19); SET.HIJRAH_SEGERAK = JSON.stringify(st);
      return { ok: true, data: st };
    },
    updateSettings: function (map) { if (PERANAN !== 'SUPER_ADMIN') return GAGAL('Hanya Super Admin boleh mengubah tetapan ini.'); Object.keys(map).forEach(function (k) { SET[k] = String(map[k]); }); return { ok: true, data: { updated: Object.keys(map).length } }; },
    listUsers: function () { return { ok: true, data: STAF }; },
    getKeberadaanSaya: function () { var me = aku().userId; return { ok: true, data: KEB.filter(function (k) { return k.USER_ID === me; }) }; },
    getKeberadaanSemua: function (from, to) {
      if (PERANAN === 'GURU') return GAGAL('Anda tidak mempunyai kebenaran.');
      return { ok: true, data: KEB.filter(function (k) { return k.END_DATE >= from && k.START_DATE <= to; }).map(function (k) { return Object.assign({ NAMA: nama(k.USER_ID) }, k); }) };
    },
    submitKeberadaan: function (p) {
      var bagiPihak = p.userIds && p.userIds.length, lulus = bagiPihak && PERANAN !== 'GURU';
      var sasaran = bagiPihak ? p.userIds : [aku().userId], g = id();
      sasaran.forEach(function (uid) { KEB.push({ REQUEST_ID: id(), USER_ID: uid, KATEGORI: p.kategori, TYPE: p.jenis, START_DATE: p.mula, END_DATE: p.tamat, MASA_MULA: p.masaMula, MASA_TAMAT: p.masaTamat, REASON: p.butiran, STATUS: lulus ? 'DILULUSKAN' : 'MENUNGGU', DIDAFTAR_OLEH: bagiPihak ? (PERANAN === 'SUPER_ADMIN' ? 'Super Admin' : 'Pentadbir') : '', KUMPULAN_ID: bagiPihak ? g : '' }); });
      return { ok: true, data: { bil: sasaran.length, status: lulus ? 'DILULUSKAN' : 'MENUNGGU' } };
    },
    decideLeaveRequest: function (rid, keputusan) { var k = KEB.filter(function (x) { return x.REQUEST_ID === rid; })[0]; if (!k) return GAGAL('Permohonan tidak ditemui.'); k.STATUS = keputusan; return { ok: true, data: [] }; },
    getMyMovement: function (from, to) { return { ok: true, data: gerak.filter(function (m) { return m.DATE >= from && m.DATE <= to; }) }; },
    recordMovementOut: function (tujuan, dest) { if (gerak.some(function (m) { return !m.TIME_IN; })) return GAGAL('Anda masih di luar. Tekan Kembali dahulu.', 'ALREADY_OUT'); var m = { MOVEMENT_ID: id(), DATE: today(), TIME_OUT: nowT(), PURPOSE: tujuan, DESTINATION: dest, TIME_IN: '' }; gerak.push(m); return { ok: true, data: m }; },
    recordMovementIn: function () { var m = gerak.filter(function (x) { return !x.TIME_IN; })[0]; if (!m) return GAGAL('Tiada rekod keluar yang terbuka.'); m.TIME_IN = nowT(); return { ok: true, data: { timeIn: m.TIME_IN } }; },
    getMyCorrectionRequests: function () { return { ok: true, data: betul }; },
    submitCorrectionRequest: function (aid, val, sebab) { betul.unshift({ REQUEST_ID: id(), ATTENDANCE_ID: aid, REQUESTED_VALUE: JSON.stringify(val), REASON: sebab, STATUS: 'MENUNGGU' }); return { ok: true, data: betul }; },
    getLaporanPeranti: function () {
      return { ok: true, data: {
        menunggu: SET.IKAT_PERANTI === 'WAJIB' ? [{ userId: 'u06', nama: 'Muhammad Syauqi', peranti: 'Samsung SM-A546E · Android 14', deviceId: 'pwa-7f3a91c2d4e5', masa: 'Hari ini 07:21' }] : [],
        kongsi: [{ peranti: 'Oppo CPH2387 · Android 13', nama: ['Nuraini', 'Isliani'] }],
        banyak: [{ nama: 'Mohd Hafiz', bil: 2, peranti: ['iPhone · iOS 17', 'Vivo V2207 · Android 13'] }]
      } };
    },
    luluskanPeranti: function () { perantiLulus = true; return { ok: true, data: {} }; }
  };

  window.HADIR_DEMO = {
    sekolah: SEKOLAH,
    tukarPeranan: function (r) { PERANAN = r; },
    handle: function (op, d) {
      return new Promise(function (res) {
        setTimeout(function () {
          if (op === 'info') return res({ ok: true, sekolah: 'SEKOLAH KEBANGSAAN KUBANG GAJAH', terus: true, suis: true, kecemasan: false, hub: 'https://example.com/portal-sso' });
          if (op === 'masuk') {
            if (String(d.pin) !== '123456') return res({ ok: false, mesej: 'No. MyKad atau PIN tidak sah. Baki cubaan: 4. (Demo: PIN 123456)' });
            return res({ ok: true, token: 'demo-token', nama: aku().name });
          }
          if (op === 'api') { var f = fns[d.fn]; return res(f ? f.apply(null, d.args || []) : GAGAL('Tindakan tidak disokong dalam mod demo.', 'TIDAK_DIKENALI')); }
          res({ ok: false, mesej: 'Permintaan tidak sah.' });
        }, op === 'api' && /check/.test(d.fn) ? 900 : 350);
      });
    }
  };
})();
