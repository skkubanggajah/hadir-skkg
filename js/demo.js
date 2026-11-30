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
  var PERANAN = (location.search.match(/[?&]peranan=([A-Z_]+)/) || [])[1] || (PPM ? 'PPM' : 'SUPER_ADMIN');
  var STAF = [
    ['u01', 'Nur Aisyah binti Abdullah', 'Guru Akademik Biasa'], ['u02', 'Hasmawati binti Hashim', 'Guru Akademik Biasa'], ['u03', 'Suriani binti Ahmad', 'Guru Akademik Biasa'],
    ['u04', 'Fadzlinda binti Fauzi', 'Guru Akademik Biasa'], ['u05', 'Shiqin binti Salleh', 'Guru Akademik Biasa'], ['u06', 'Muhammad Syauqi bin Zainal', 'Guru Akademik Biasa'],
    ['u07', 'Ahmad Safwan bin Saad', 'Guru Akademik Biasa'], ['u08', 'Nuraini binti Omar', 'Guru Akademik Biasa'], ['u09', 'Isliani binti Ismail', 'Guru Akademik Biasa'],
    ['u10', 'Mohd Hafiz bin Rahman', 'Guru Akademik Biasa'], ['u11', 'Mohd Yusree bin Yusof', 'Guru Akademik Biasa'], ['u12', 'Ahmad Fuad bin Hamid', 'Guru Akademik Biasa'],
    ['u13', 'Siti Hajar binti Ismail', 'Pembantu Pengurusan Murid'], ['u14', 'Rohani binti Mat', 'Penolong Kanan Pentadbiran'],
    ['u15', 'Zarul Hakim bin Zakaria', 'Guru Akademik Biasa'], ['u16', 'Mahfuzah binti Mansor', 'Guru Akademik Biasa'], ['u17', 'Nazri bin Mohd Noor', 'Guru Akademik Biasa'],
    ['u18', 'Lotfi bin Latif', 'Guru Akademik Biasa'], ['u19', 'Azizah binti Aziz', 'Guru Akademik Biasa'], ['u20', 'Zulkifli bin Jamal', 'Guru Akademik Biasa']
  ].map(function (x) { return { userId: x[0], name: x[1], position: x[2], role: x[0] === 'u14' ? 'PENTADBIR' : (/Pembantu Pengurusan Murid/.test(x[2]) ? 'PPM' : 'GURU'), status: 'AKTIF' }; });
  /* v1.7.3: susunan hierarki jawatan (tiruan Susunan.gs) */
  var SUSUN_D = [['GB','Guru Besar','guru besar'],['PKP','Penolong Kanan Pentadbiran','penolong kanan pentadbiran, pk pentadbiran'],['PKHEM','Penolong Kanan HEM','penolong kanan hem, penolong kanan hal ehwal murid, pk hem'],
    ['PKKO','Penolong Kanan Kokurikulum','penolong kanan kokurikulum, pk koku'],['PKLAIN','Penolong Kanan lain (Petang / Pend. Khas)','penolong kanan'],['GBK','Guru Bimbingan & Kaunseling','bimbingan, kaunseling, gbk'],
    ['PKHAS','Guru Pendidikan Khas','pendidikan khas'],['PEMULIHAN','Guru Pemulihan','pemulihan'],['PRA','Guru Prasekolah','prasekolah'],['KHUSUS','Guru jawatan khusus lain','guru data, guru media'],
    ['GURU','Guru','guru'],['LAIN','Jawatan lain (tidak dikenali)',''],['PT','Pembantu Tadbir','pembantu tadbir'],['PPM','Pembantu Pengurusan Murid','pembantu pengurusan murid, ppm'],['PO','Pembantu Operasi','pembantu operasi']]
    .map(function (x) { return { id: x[0], l: x[1], k: x[2] }; });
  function kumpD(u) { var pos = ' ' + String(u.position || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ', best = -1, len = 0;
    SUSUN_D.forEach(function (x, i) { String(x.k).split(',').forEach(function (k) { k = ' ' + k.trim().toLowerCase() + ' '; if (k.length > 2 && pos.indexOf(k) !== -1 && k.length > len) { len = k.length; best = i; } }); });
    if (best !== -1) return best; for (var i = 0; i < SUSUN_D.length; i++) if (SUSUN_D[i].id === (u.role === 'PPM' ? 'PPM' : 'LAIN')) return i; return 99; }
  function susunD() { STAF.sort(function (a, b) { return (kumpD(a) - kumpD(b)) || a.name.localeCompare(b.name); }); STAF.forEach(function (u, i) { u.RANK = i + 1; }); }
  susunD();
  function aku() {
    var u = STAF.filter(function (x) { return x.userId === (PPM ? 'u13' : 'u01'); })[0];   // v1.7.3: STAF disusun ikut hierarki
    return { userId: u.userId, name: u.name, email: '', role: PERANAN, position: PERANAN === 'SUPER_ADMIN' ? 'Penyelaras Jadual & Relief' : u.position, mykad: PPM ? '880512-02-****' : '900101-03-****' };
  }
  var JADUAL = PPM ? { start: '07:00', end: '15:00', shiftName: 'Waktu PPM' } : { start: '07:30', end: '14:30', shiftName: 'Waktu Biasa' };

  var F3 = /[?&]f3=0/.test(location.search) ? 'MATI' : 'HIDUP';
  var SET = {
    GPS_LAT: String(SEKOLAH.lat), GPS_LNG: String(SEKOLAH.lng), GPS_RADIUS_M: String(SEKOLAH.r), SCHOOL_NAME: 'SEKOLAH KEBANGSAAN KUBANG GAJAH',
    PWA_PENGUMUMAN: 'Majlis persaraan & makan malam: semua guru hadir 8.00 malam di Dewan.',
    CIRI_KEBERADAAN_GURU: 'MATI', CIRI_RELIEF: 'UJIAN', CIRI_WHATSAPP: 'UJIAN', IKAT_PERANTI: 'MATI',
    // tarikh Hijrah: jadual contoh ikut bentuk JAKIM (1 Jamadilakhir 1448 = 11 Nov 2026, disahkan e-Solat)
    PWA_SALAM: 'ARAB', HIJRAH_SUMBER: 'JAKIM', HIJRAH_ZON: 'KDH01',
    HIJRAH_JADUAL: JSON.stringify({ sumber: 'JAKIM', zon: 'KDH01', dari: '2026-10-24', hingga: '2027-04-25', mula: [['2026-10-12', '1448-05'], ['2026-11-11', '1448-06'], ['2026-12-10', '1448-07'], ['2027-01-09', '1448-08'], ['2027-02-07', '1448-09'], ['2027-03-09', '1448-10'], ['2027-04-07', '1448-11']] }),
    HIJRAH_SEGERAK: JSON.stringify({ ok: true, jenis: 'AUTOMATIK', masa: '2026-11-28T03:00:12', zon: 'KDH01', hariIni: '18 Jamadilakhir 1448H', bulan: 7 }),
    // v1.3 (pelayan v4.7): relief & WhatsApp
    WORKING_DAYS: 'MON,TUE,WED,THU,FRI',
    JADUAL_LOCENG: JSON.stringify({ LALAI: [['W1', '07:40', '08:10'], ['W2', '08:10', '08:40'], ['W3', '08:40', '09:10'], ['W4', '09:10', '09:40'], ['W5', '09:40', '10:10'], ['W6', '10:10', '10:40'], ['W7', '10:40', '11:10'], ['W8', '11:10', '11:40'], ['W9', '11:40', '12:10'], ['W10', '12:10', '12:40'], ['W11', '12:40', '13:10'], ['W12', '13:10', '13:40']] }),
    RELIEF_SUMBER: 'EDARAN', RELIEF_CADANGAN: 'YA', RELIEF_WA_KELAS: 'TIDAK', REHAT_TAHAP: 'W5,W6',
    RELIEF_TUTUP: '14:00', RELIEF_AUTO: 'YA', RELIEF_JANA: '14:30', RELIEF_EMEL: 'penyelaras.relief@moe-dl.edu.my', RELIEF_MAKLUM_SEGERA: 'YA', RELIEF_NAMA: 'RINGKAS',
    RELIEF_STATUS: '', RELIEF_MAKLUM_GURU: /[?&]maklum=1/.test(location.search) ? 'YA' : 'TIDAK',
    // v1.6 (pelayan v5.0): Fasa 3 pentadbir
    CIRI_KECEMASAN: 'HIDUP', CIRI_LULUS_UTAMA: 'HIDUP', RINGKASAN_AKTIF: 'YA', RINGKASAN_SALURAN: 'KEDUA', RINGKASAN_MASA: '08:15', RINGKASAN_PENERIMA: '',
    RINGKASAN_STATUS: '', PWA_PENGUMUMAN_SENARAI: '',
    // v1.7 (pelayan v5.1): suis ciri baharu (demo: semua Hidup; &f3=0 = semua Mati)
    CIRI_PENGUMUMAN: 'HIDUP', CIRI_SIAPA: /[?&]siapa=0/.test(location.search) ? 'MATI' : 'HIDUP', CIRI_KEBENARAN_KELUAR: 'HIDUP',
    SUSUNAN_JAWATAN: '', CIRI_STATISTIK: F3, CIRI_KALENDAR: F3, CIRI_PDF_BULANAN: F3, CIRI_CAP_JARI: F3, PDF_TTD_1: 'Tandatangan pegawai', PDF_TTD_2: 'Disahkan oleh Guru Besar'
  };
  var hariIni = null, sejarah = null, gerak = [], betul = [], perantiLulus = false;
  var T = today();
  function kerja(ds) { var a = ds.split('-'), w = new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])).getUTCDay(); return w >= 1 && w <= 5; }
  function esokKerja(ds) { var d = ds; for (var i = 0; i < 10; i++) { d = tambah(d, 1); if (kerja(d)) return d; } return tambah(ds, 1); }
  function semalamKerja(ds) { var d = ds; for (var i = 0; i < 10; i++) { d = tambah(d, -1); if (kerja(d)) return d; } return tambah(ds, -1); }
  var E = esokKerja(T), AWAL = semalamKerja(E) + 'T09:12:00', LEPAS = semalamKerja(E) + 'T15:40:00';
  var KEB = [
    { REQUEST_ID: 'k1', USER_ID: 'u07', KATEGORI: 'LUAR', TYPE: 'Persiapan program', START_DATE: E, END_DATE: E, MASA_MULA: '', MASA_TAMAT: '', REASON: 'Persiapan majlis persaraan & makan malam', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: 'Super Admin', CREATED_AT: AWAL },
    { REQUEST_ID: 'k2', USER_ID: 'u08', KATEGORI: 'LUAR', TYPE: 'Persiapan program', START_DATE: E, END_DATE: E, MASA_MULA: '', MASA_TAMAT: '', REASON: 'Persiapan majlis persaraan & makan malam', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: 'Super Admin', CREATED_AT: AWAL },
    { REQUEST_ID: 'k2b', USER_ID: 'u09', KATEGORI: 'LUAR', TYPE: 'Persiapan program', START_DATE: E, END_DATE: E, MASA_MULA: '', MASA_TAMAT: '', REASON: 'Persiapan majlis persaraan & makan malam', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: 'Super Admin', CREATED_AT: AWAL },
    { REQUEST_ID: 'k2c', USER_ID: 'u10', KATEGORI: 'LUAR', TYPE: 'Persiapan program', START_DATE: E, END_DATE: E, MASA_MULA: '', MASA_TAMAT: '', REASON: 'Persiapan majlis persaraan & makan malam', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: 'Super Admin', CREATED_AT: AWAL },
    { REQUEST_ID: 'k5', USER_ID: 'u11', KATEGORI: 'LUAR', TYPE: 'Mesyuarat luar', START_DATE: E, END_DATE: E, MASA_MULA: '', MASA_TAMAT: '', REASON: 'Mesyuarat PT MSSPs', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: 'Super Admin', CREATED_AT: AWAL },
    { REQUEST_ID: 'k3', USER_ID: 'u12', KATEGORI: 'LUAR', TYPE: 'Urusan rasmi', START_DATE: E, END_DATE: E, MASA_MULA: '08:00', MASA_TAMAT: '10:00', REASON: 'SMKA Arau', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: '', CREATED_AT: AWAL },
    { REQUEST_ID: 'k4', USER_ID: 'u06', KATEGORI: 'LUAR', TYPE: 'Urusan rasmi', START_DATE: E, END_DATE: E, MASA_MULA: '10:00', MASA_TAMAT: '12:00', REASON: 'SAIM', STATUS: 'MENUNGGU', DIDAFTAR_OLEH: '', CREATED_AT: AWAL },
    { REQUEST_ID: 'k4a', USER_ID: 'u02', KATEGORI: 'LUAR', TYPE: 'Persiapan program', START_DATE: E, END_DATE: E, MASA_MULA: '10:30', MASA_TAMAT: '12:50', REASON: 'Persiapan di PR (selepas taklimat)', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: 'Super Admin', CREATED_AT: LEPAS },
    { REQUEST_ID: 'k4b', USER_ID: 'u03', KATEGORI: 'LUAR', TYPE: 'Persiapan program', START_DATE: E, END_DATE: E, MASA_MULA: '10:30', MASA_TAMAT: '12:50', REASON: 'Persiapan di PR (selepas taklimat)', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: 'Super Admin', CREATED_AT: LEPAS },
    { REQUEST_ID: 'k4c', USER_ID: 'u04', KATEGORI: 'LUAR', TYPE: 'Persiapan program', START_DATE: E, END_DATE: E, MASA_MULA: '10:30', MASA_TAMAT: '12:50', REASON: 'Persiapan di PR (selepas taklimat)', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: 'Super Admin', CREATED_AT: LEPAS },
    { REQUEST_ID: 'k4d', USER_ID: 'u05', KATEGORI: 'LUAR', TYPE: 'Persiapan program', START_DATE: E, END_DATE: E, MASA_MULA: '10:30', MASA_TAMAT: '12:50', REASON: 'Persiapan di PR (selepas taklimat)', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: 'Super Admin', CREATED_AT: LEPAS },
    { REQUEST_ID: 'k6', USER_ID: 'u14', KATEGORI: 'CUTI', TYPE: 'Cuti', START_DATE: tambah(E, 1), END_DATE: tambah(E, 2), MASA_MULA: '', MASA_TAMAT: '', REASON: 'Cuti', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: '', CREATED_AT: AWAL },
    { REQUEST_ID: 'k7', USER_ID: 'u01', KATEGORI: 'LUAR', TYPE: 'Kursus', START_DATE: tambah(E, 3), END_DATE: tambah(E, 3), MASA_MULA: '', MASA_TAMAT: '', REASON: 'Taklimat PBD Tahap 1, PPD Kubang Pasu', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: '' },
    { REQUEST_ID: 'k8', USER_ID: 'u01', KATEGORI: 'LUAR', TYPE: 'Urusan rasmi', START_DATE: T, END_DATE: T, MASA_MULA: '08:00', MASA_TAMAT: '09:30', REASON: 'Hantar dokumen PPD Kubang Pasu', STATUS: 'DILULUSKAN', DIDAFTAR_OLEH: '' }
  ];
  /* ---------------- v1.6 (pelayan v5.0): Fasa 3 pentadbir (pratonton; logik sebenar di Pentadbir.gs) ---------------- */
  var PENTADBIR_D = [{ id: 'u90', n: 'Kamarudin bin Ismail', j: 'Guru Besar' }, { id: 'u14', n: 'Rohani binti Mat', j: 'Penolong Kanan Pentadbiran' }, { id: 'u91', n: 'Zainab binti Osman', j: 'Penolong Kanan HEM' }];
  var UMUM = [
    { id: 'p1', teks: 'Taklimat kokurikulum 2.30 petang ini di Bilik Mesyuarat. Semua guru penasihat kelab diminta hadir.', tamat: T, oleh: 'Super Admin', masa: T + 'T07:05:00', v: T + 'T07:05:00' },
    { id: 'p2', teks: 'Majlis persaraan & makan malam: semua guru hadir 8.00 malam di Dewan.', tamat: tambah(T, 5), oleh: 'Super Admin', masa: tambah(T, -3) + 'T10:12:00', v: tambah(T, -3) + 'T10:12:00' }
  ];
  if (/[?&]umum=0/.test(location.search)) delete SET.PWA_PENGUMUMAN_SENARAI;   // tiru pelayan ≤ v4.9 (pengumuman tunggal)
  else SET.PWA_PENGUMUMAN_SENARAI = JSON.stringify(/[?&]umum=1/.test(location.search) ? UMUM.slice(1) : UMUM);
  var MASUK_D = { u02: '07:08', u03: '07:11', u04: '07:15', u05: '07:17', u06: '07:19', u08: '07:22', u09: '07:24', u10: '07:26', u12: '07:28', u13: '07:02', u14: '07:41', u15: '07:36', u16: '07:12', u17: '07:20', u18: '07:43', u20: '07:31' };
  var KEC = null, TANDA = {};
  function siapaD() {
    var staf = STAF.map(function (u) {
      var k = MASUK_D[u.userId] ? 'SEKOLAH' : u.userId === 'u07' ? 'KELUAR' : (u.userId === 'u01' || u.userId === 'u11') ? 'TIADA' : 'BELUM';
      var m = k === 'SEKOLAH' ? MASUK_D[u.userId] : u.userId === 'u07' ? '07:14' : '';
      return { id: u.userId, n: u.name, j: u.position, r: u.role, k: k, rk: u.RANK, m: m, o: '', l: m > JADUAL.start ? 1 : 0,
        d: k === 'KELUAR' ? 'Bank Islam Jitra · Urusan peribadi (keluar 10:05) · kebenaran Rohani binti Mat (Penolong Kanan Pentadbiran)' : k === 'TIADA' ? (u.userId === 'u01' ? 'Urusan rasmi' : 'Mesyuarat luar') : '' };
    });
    var c = { sekolah: 0, keluar: 0, tiada: 0, belum: 0, balik: 0 }; staf.forEach(function (x) { c[{ SEKOLAH: 'sekolah', KELUAR: 'keluar', TIADA: 'tiada', BELUM: 'belum' }[x.k]]++; });
    c.jumlah = staf.length;
    var p = parts(new Date());
    return { tarikh: T, masa: p.hour + ':' + p.minute, kiraan: c, staf: staf, kecemasan: KEC ? { aktif: true, id: KEC.id, mula: KEC.mula } : { aktif: false } };
  }
  function kecD() {
    if (!KEC) return { aktif: false };
    var s = siapaD(), dalam = [], luar = [], tiada = 0, sel = 0;
    s.staf.forEach(function (x) {
      var t = TANDA[x.id];
      if (x.k === 'SEKOLAH' || (t && t.s)) { if (t && t.s) sel++; dalam.push({ id: x.id, n: x.n, j: x.j, s: !!(t && t.s), t: t && t.s ? t.t : '' }); }
      else if (x.k === 'KELUAR' || x.k === 'BELUM') luar.push({ id: x.id, n: x.n, k: x.k, d: x.k === 'KELUAR' ? 'Bank Islam Jitra (keluar 10:05)' : 'Belum daftar masuk hari ini' });
      else tiada++;
    });
    dalam.sort(function (a, b) { return (a.s === b.s ? 0 : a.s ? 1 : -1) || a.n.localeCompare(b.n); });
    return { aktif: true, id: KEC.id, mula: KEC.mula, oleh: KEC.oleh, catatan: KEC.catatan, masa: s.masa, tarikh: T, dalam: dalam, luar: luar, tiada: tiada, selamat: sel, jumlah: dalam.length };
  }
  var MENUNGGU_D = [
    { jenis: 'CUTI', id: 'm1', uid: 'u02', nama: 'Hasmawati binti Hashim', label: 'CUTI', ringkas: 'Cuti Rehat Khas · ' + tambah(T, 2).slice(8, 10) + '/' + tambah(T, 2).slice(5, 7) + '–' + tambah(T, 3).slice(8, 10) + '/' + tambah(T, 3).slice(5, 7), sebab: 'Urusan keluarga di Johor', dicipta: tambah(T, -1) + 'T16:20:00' },
    { jenis: 'CUTI', id: 'k4', uid: 'u06', nama: 'Muhammad Syauqi bin Zainal', label: 'LUAR', ringkas: 'Urusan rasmi · ' + E.slice(8, 10) + '/' + E.slice(5, 7) + ' · 10:00–12:00', sebab: 'SAIM', dicipta: AWAL },
    { jenis: 'PEMBETULAN', id: 'm3', uid: 'u10', nama: 'Mohd Hafiz bin Rahman', label: 'PEMBETULAN', ringkas: 'Rekod ' + semalamKerja(T).slice(8, 10) + '/' + semalamKerja(T).slice(5, 7) + ' · keluar 14:35', sebab: 'Terlupa daftar keluar; bertugas sehingga 14:35', dicipta: T + 'T07:40:00' }
  ];
  function adminD() { return PERANAN === 'SUPER_ADMIN' || PERANAN === 'PENTADBIR'; }
  function menungguD() { return { jumlah: MENUNGGU_D.length, senarai: MENUNGGU_D.slice(0, 20), gb: { n: PENTADBIR_D[0].n, j: 'Guru Besar' }, sayaGb: false }; }
  function ringkasanD() {
    var s = siapaD(), lw = s.staf.filter(function (x) { return x.l; }).map(function (x) { return { n: x.n, m: x.m }; });
    var BLN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'], tp = T.split('-');
    return { tarikh: T, hari: HARI_BM[new Date(T + 'T12:00:00Z').getUTCDay()], tarikhPanjang: (+tp[2]) + ' ' + BLN[+tp[1] - 1] + ' ' + tp[0], hijrah: '', masa: s.masa, mulaSekolah: JADUAL.start, jumlah: s.kiraan.jumlah,
      hadir: s.kiraan.sekolah + s.kiraan.keluar, lewat: lw, cuti: [], luar: s.staf.filter(function (x) { return x.k === 'TIADA'; }).map(function (x) { return { n: x.n, d: x.d }; }),
      belum: s.staf.filter(function (x) { return x.k === 'BELUM'; }).map(function (x) { return { n: x.n }; }), relief: 6, menunggu: MENUNGGU_D.length };
  }
  /* ---------------- v1.7: statistik, kalendar sekolah, cap jari ---------------- */
  var PDF_DEMO = 'JVBERi0xLjQKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZy9QYWdlcyAyIDAgUj4+ZW5kb2JqCjIgMCBvYmo8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PmVuZG9iagozIDAgb2JqPDwvVHlwZS9QYWdlL1BhcmVudCAyIDAgUi9NZWRpYUJveFswIDAgNTk1IDg0Ml0vQ29udGVudHMgNCAwIFIvUmVzb3VyY2VzPDwvRm9udDw8L0YxIDUgMCBSPj4+Pj4+ZW5kb2JqCjQgMCBvYmo8PC9MZW5ndGggMTI3Pj5zdHJlYW0KQlQgL0YxIDE4IFRmIDYwIDc4MCBUZCAoU0tLRyBlSGFkaXIgLSBQREYgYnVsYW5hbiBcKGRlbW9cKSkgVGogMCAtMjggVGQgL0YxIDExIFRmIChQREYgc2ViZW5hciBkaWphbmEgb2xlaCBwZWxheWFuIHY1LjEuKSBUaiBFVAplbmRzdHJlYW0gZW5kb2JqCjUgMCBvYmo8PC9UeXBlL0ZvbnQvU3VidHlwZS9UeXBlMS9CYXNlRm9udC9IZWx2ZXRpY2E+PmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1MiAwMDAwMCBuIAowMDAwMDAwMTAxIDAwMDAwIG4gCjAwMDAwMDAyMTEgMDAwMDAgbiAKMDAwMDAwMDM4NSAwMDAwMCBuIAp0cmFpbGVyPDwvU2l6ZSA2L1Jvb3QgMSAwIFI+PgpzdGFydHhyZWYKNDQ2CiUlRU9G';
  var BIO_D = null;
  try { BIO_D = JSON.parse(localStorage.getItem('hadir_demo_bio') || 'null'); } catch (e) { BIO_D = null; }
  var BLN_D = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
  function lblB(b) { return BLN_D[+b.slice(5, 7) - 1] + ' ' + b.slice(0, 4); }
  function bSebelum(b) { var y = +b.slice(0, 4), m = +b.slice(5, 7) - 1; if (!m) { m = 12; y--; } return y + '-' + pad(m); }
  function ringkasD(b) {
    var r = jana().filter(function (x) { return x.DATE.slice(0, 7) === b; }), h = r.filter(function (x) { return x.CHECK_IN; }), lw = h.filter(function (x) { return x.STATUS === 'LEWAT'; });
    var pm = h.length ? Math.round(h.reduce(function (a, x) { return a + min(x.CHECK_IN); }, 0) / h.length) : 0;
    return { hadir: h.length, lewat: lw.length, ketepatan: h.length ? Math.round(100 * (h.length - lw.length) / h.length) : 0, purataMasuk: h.length ? pad(Math.floor(pm / 60)) + ':' + pad(pm % 60) : '', cuti: r.filter(function (x) { return x.STATUS === 'CUTI'; }).length };
  }
  function statD(b) {
    var h = jana().filter(function (x) { return x.DATE.slice(0, 7) === b && x.CHECK_IN; }).sort(function (a, z) { return a.DATE.localeCompare(z.DATE); });
    return { bulan: b, label: lblB(b), labelLalu: lblB(bSebelum(b)), ini: ringkasD(b), lalu: ringkasD(bSebelum(b)),
      harian: h.map(function (x) { return { t: x.DATE, m: min(x.CHECK_IN), mula: JADUAL.start, l: x.STATUS === 'LEWAT' ? 1 : 0 }; }),
      relief: 3, keluar: gerak.length + 2, mulaSekolah: JADUAL.start, pdf: SET.CIRI_PDF_BULANAN === 'HIDUP' };
  }
  var ACARA_D = (function () {
    var b = today().slice(0, 7), n = tambah(b + '-01', 40).slice(0, 7);
    return [{ id: 'ac1', mula: b + '-12', tamat: b + '-12', tajuk: 'Mesyuarat Guru Bil. 4', jenis: 'Mesyuarat', oleh: 'Super Admin' },
      { id: 'ac2', mula: b + '-18', tamat: b + '-19', tajuk: 'Hari Sukan Sekolah', jenis: 'Program sekolah', oleh: 'Super Admin' },
      { id: 'ac3', mula: n + '-05', tamat: n + '-07', tajuk: 'Peperiksaan Akhir Tahun', jenis: 'Peperiksaan', oleh: 'Super Admin' }];
  })();
  var CUTI_D = (function () { var b = today().slice(0, 7), o = {}; o[b + '-25'] = { n: 'Cuti Umum (contoh)', j: 'Cuti umum' }; return o; })();
  function kalD(b) {
    var y = +b.slice(0, 4), m = +b.slice(5, 7), n = new Date(Date.UTC(y, m, 0)).getUTCDate(), hari = [];
    var ac = ACARA_D.filter(function (a) { return a.mula.slice(0, 7) <= b && a.tamat.slice(0, 7) >= b; }).sort(function (a, z) { return a.mula.localeCompare(z.mula); });
    for (var d = 1; d <= n; d++) { var ds = b + '-' + pad(d), cu = CUTI_D[ds] || null;
      ac.forEach(function (a) { if (/^Cuti/.test(a.jenis) && a.mula <= ds && a.tamat >= ds) cu = { n: a.tajuk, j: a.jenis }; });
      hari.push({ t: ds, kerja: kerja(ds) && !cu, cuti: cu, acara: ac.filter(function (a) { return !/^Cuti/.test(a.jenis) && a.mula <= ds && a.tamat >= ds; }).map(function (a) { return a.id; }) }); }
    return { bulan: b, label: lblB(b), hari: hari, acara: ac.filter(function (a) { return !/^Cuti/.test(a.jenis); }), jenis: ['Program sekolah', 'Mesyuarat', 'Peperiksaan', 'Cuti sekolah', 'Cuti umum'], boleh: adminD() };
  }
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
      gpsKetepatanMaks: 100, gpsJejari: SEKOLAH.r, unreadNotifications: 0,
      versiPelayan: '2026-11-v5.1', pentadbir: SET.CIRI_KEBENARAN_KELUAR === 'MATI' ? [] : PENTADBIR_D,
      kecemasan: adminD() && SET.CIRI_SIAPA === 'MATI' && SET.CIRI_KECEMASAN !== 'MATI' ? { aktif: !!KEC, id: KEC && KEC.id, mula: KEC && KEC.mula } : undefined,
      siapa: adminD() && SET.CIRI_SIAPA !== 'MATI' ? siapaD() : undefined, menunggu: adminD() && SET.CIRI_LULUS_UTAMA !== 'MATI' ? menungguD() : undefined
    };
  }
  /* ---------------- v1.3: relief (pratonton; logik sebenar di Relief.gs) ---------------- */
  var NAMA_UBAH = '{}', PADAN_UBAH = '{}';
  var HARI_BM = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'], KOD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  var SALAM_AR = 'اَلسَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللهِ وَبَرَكَاتُهُ';
  function stafGuru() { return STAF.filter(function (u) { return u.role !== 'PPM' && !/pembantu pengurusan murid|\bppm\b/i.test(u.position); }); }
  function namaAuto(staf) {
    var G = ['EN', 'ENCIK', 'PN', 'PUAN', 'CIK', 'CIKGU', 'CG', 'HJ', 'HAJAH', 'DR', 'USTAZ', 'USTAZAH'], A = ['MOHD', 'MOHAMAD', 'MOHAMMAD', 'MUHAMMAD', 'MUHAMAD', 'MD', 'SITI', 'NUR', 'NOR', 'NURUL', 'AHMAD', 'WAN', 'NIK', 'CHE'], P = ['BIN', 'BINTI', 'BT', 'A/L', 'A/P'];
    var o = {};
    staf.forEach(function (u) {
      var w = u.name.toUpperCase().split(/\s+/); while (w.length > 1 && G.indexOf(w[0]) !== -1) w.shift();
      var p = w.findIndex(function (x, i) { return i > 0 && P.indexOf(x) !== -1; }); var t = p > 0 ? w.slice(0, p) : w.slice(0, 2);
      while (t.length > 1 && A.indexOf(t[0]) !== -1) t.shift();
      o[u.userId] = t[0].charAt(0) + t[0].slice(1).toLowerCase();
    });
    return o;
  }
  var KELAS_D = ['1D', '1Z', '2D', '2Z', '3D', '3Z', '4D', '4Z', '5D', '5Z', '6B', '6D', '6Z'], SUBJ_D = ['BM', 'BI', 'M3', 'SN', 'PI', 'SEJ', 'PJ', 'PSV', 'MZ', 'RBT'];
  /** Jadual guru rekaan (pratonton sahaja; pelayan sebenar membaca tab JW_SlotGuru Edaran Jadual). */
  function slotDemo(uid, hari) {
    var n = +uid.slice(1), out = [];
    if (uid === 'u13' || hari < 0 || hari > 4) return out;
    for (var w = 1; w <= 12; w++) {
      var rehat = (n % 2 ? 5 : 6);
      if (w !== rehat && (n * 7 + hari * 5 + w * 3) % 10 < 6) out.push({ w: w, kelas: KELAS_D[(n + w + hari) % 13], subjek: SUBJ_D[(n * 3 + w) % 10] });
    }
    return out;
  }
  function ringkasKelasD(sl) {
    var o = [];
    sl.forEach(function (x) { var a = o[o.length - 1]; if (a && a.kelas === x.kelas && a.subjek === x.subjek && a.i2 === x.i - 1) { a.i2 = x.i; a.w2 = x.w; } else o.push({ i2: x.i, w: x.w, w2: x.w, kelas: x.kelas, subjek: x.subjek }); });
    return o.map(function (x) { return (x.w === x.w2 ? x.w : x.w + '–' + x.w2) + ' ' + x.subjek + ' ' + x.kelas; }).join(', ');
  }
  function binaRelief(ds) {
    var J = JSON.parse(SET.JADUAL_LOCENG), a = ds.split('-'), wd = new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])).getUTCDay();
    var ajar = (J[KOD[wd]] || J.LALAI).filter(function (b) { return /^[A-Z]{0,3}\d{1,2}$/.test(b[0]); }).map(function (b) { return { k: b[0], m: b[1], t: b[2] }; });
    var staf = stafGuru(), nama = namaAuto(staf), ubah = JSON.parse(NAMA_UBAH); Object.keys(ubah).forEach(function (k) { nama[k] = ubah[k]; });
    var penuhN = {}; staf.forEach(function (u) { penuhN[u.userId] = u.name; });
    var tutupHari = semalamKerja(ds), tutupIso = tutupHari + 'T' + SET.RELIEF_TUTUP + ':00', kiniIso = today() + 'T' + nowT();
    var lab = function (idx) { if (!idx.length) return ''; var out = [], s = idx[0], e = idx[0]; for (var i = 1; i <= idx.length; i++) { if (i < idx.length && idx[i] === e + 1) { e = idx[i]; continue; } out.push(s === e ? ajar[s].k : ajar[s].k + '–' + ajar[e].k); if (i < idx.length) s = e = idx[i]; } return out.join(', '); };
    var rek = KEB.filter(function (k) { return k.STATUS !== 'DITOLAK' && penuhN[k.USER_ID] && k.START_DATE <= ds && k.END_DATE >= ds; });
    var peta = {}, kum = [];
    rek.forEach(function (k) {
      var idx = []; ajar.forEach(function (w, i) { if (!k.MASA_MULA || (w.m < k.MASA_TAMAT && k.MASA_MULA < w.t)) idx.push(i); });
      var but = k.KATEGORI === 'CUTI' ? '' : k.REASON, key = [k.MASA_MULA || 'P', k.MASA_TAMAT, k.KATEGORI, k.TYPE, but].join('|');
      if (!peta[key]) { peta[key] = { penuh: !k.MASA_MULA, kategori: k.KATEGORI, jenis: k.TYPE, butiran: but, mula: k.MASA_MULA, tamat: k.MASA_TAMAT, idx: idx, waktu: k.MASA_MULA ? lab(idx) : ajar[0].k + '–' + ajar[ajar.length - 1].k, staf: [] }; kum.push(peta[key]); }
      peta[key].staf.push({ userId: k.USER_ID, nama: nama[k.USER_ID], namaPenuh: penuhN[k.USER_ID], status: k.STATUS, baharu: String(k.CREATED_AT || '') > tutupIso, id: k.REQUEST_ID });
    });
    kum.sort(function (x, y) { return x.penuh !== y.penuh ? (x.penuh ? -1 : 1) : (x.mula || '').localeCompare(y.mula || '') || (x.tamat || '').localeCompare(y.tamat || '') || (x.jenis + x.butiran).localeCompare(y.jenis + y.butiran); });
    var no = 0, grid = [], dg = {}, cad = [], edr = SET.RELIEF_SUMBER === 'EDARAN';
    kum.forEach(function (g) {
      g.staf.sort(function (p, q) { return p.nama.localeCompare(q.nama); }); g.staf.forEach(function (s) { s.no = ++no; });
      g.menunggu = g.staf.some(function (s) { return s.status === 'MENUNGGU'; }); g.baharu = g.staf.some(function (s) { return s.baharu; });
      g.staf.forEach(function (s) {
        var r = dg[s.userId]; if (!r) { r = dg[s.userId] = { userId: s.userId, nama: s.nama, sel: ajar.map(function () { return ''; }) }; grid.push(r); }
        var kod = (g.kategori === 'CUTI' ? 'C' : 'L') + (s.status === 'MENUNGGU' ? '?' : '');
        if (!edr) { g.idx.forEach(function (i) { r.sel[i] = kod; }); return; }
        s.padan = true;
        var kena = slotDemo(s.userId, wd - 1).map(function (x) { return { i: x.w - 1, w: 'W' + x.w, kelas: x.kelas, subjek: x.subjek }; }).filter(function (x) { return g.idx.indexOf(x.i) !== -1; });
        var ada = {}; kena.forEach(function (x) { ada[x.i] = 1; cad.push({ i: x.i, w: x.w, kelas: x.kelas, subjek: x.subjek, userId: s.userId, guru: s.nama, menunggu: s.status === 'MENUNGGU' }); });
        g.idx.forEach(function (i) { r.sel[i] = ada[i] ? kod : (r.sel[i] || kod + '-'); });
        s.kelas = ringkasKelasD(kena);
      });
    });
    var perlu = ajar.map(function (w, i) { return grid.filter(function (r) { return r.sel[i] && r.sel[i].slice(-1) !== '-'; }).length; }), maks = Math.max.apply(null, perlu.concat([0])), im = [];
    var cadangan = [];
    if (edr && SET.RELIEF_CADANGAN === 'YA') {
      var tiada = {}; rek.forEach(function (k) { var t = tiada[k.USER_ID] = tiada[k.USER_ID] || {}; ajar.forEach(function (w, i) { if (!k.MASA_MULA || (w.m < k.MASA_TAMAT && k.MASA_MULA < w.t)) t[i] = 1; }); });
      var calon = staf.map(function (u) { var sl = slotDemo(u.userId, wd - 1), sb = {}; sl.forEach(function (x) { sb[x.w - 1] = 1; }); return { userId: u.userId, nama: nama[u.userId], sibuk: sb, beban: sl.length }; });
      var tug = {}, pada = {}, hariN = {}, bulanN = {};
      RL.forEach(function (r) {
        if (r.status !== 'DITETAPKAN') return;
        if (r.tarikh.slice(0, 7) === ds.slice(0, 7)) bulanN[r.guru] = (bulanN[r.guru] || 0) + 1;
        if (r.tarikh !== ds) return;
        tug[r.i + '|' + r.kelas] = r; pada[r.guru + '|' + r.i] = r.kelas; hariN[r.guru] = (hariN[r.guru] || 0) + 1;
      });
      calon.forEach(function (k) { k.hari = hariN[k.userId] || 0; k.bulan = bulanN[k.userId] || 0; });
      var diberi = {};
      cadangan = cad.sort(function (x, y) { return x.i - y.i || x.kelas.localeCompare(y.kelas); }).map(function (x) {
        var t = tug[x.i + '|' + x.kelas] || null;
        var c = calon.filter(function (k) { var l = pada[k.userId + '|' + x.i]; return k.userId !== x.userId && !k.sibuk[x.i] && !(tiada[k.userId] || {})[x.i] && (!l || l === x.kelas); })
          .sort(function (p, q) { return ((p.hari + (diberi[p.userId] || 0)) - (q.hari + (diberi[q.userId] || 0))) || (p.bulan - q.bulan) || (p.beban - q.beban) || p.nama.localeCompare(q.nama); }).slice(0, 5);
        if (!t && c[0]) diberi[c[0].userId] = (diberi[c[0].userId] || 0) + 1;
        return { i: x.i, w: x.w, m: ajar[x.i].m, t: ajar[x.i].t, kelas: x.kelas, subjek: x.subjek, namaSubjek: x.subjek, guru: x.guru, guruId: x.userId, menunggu: x.menunggu,
          calon: c.map(function (k) { return { userId: k.userId, nama: k.nama, beban: k.beban, hari: k.hari, bulan: k.bulan, praktikum: false }; }),
          tugasan: t ? { id: t.id, userId: t.guru, nama: nama[t.guru] } : null };
      });
    }
    perlu.forEach(function (n, i) { if (maks && n === maks) im.push(i); });
    var penuh = grid.filter(function (r) { return kum.some(function (g) { return g.penuh && g.staf.some(function (s) { return s.userId === r.userId; }); }); }).length;
    var d = { tarikh: ds, hari: HARI_BM[wd], tarikhPapar: a[2] + '/' + a[1] + '/' + a[0], hijrah: hijrahDemo(ds), hariBekerja: kerja(ds),
      tutup: { masa: SET.RELIEF_TUTUP, tarikh: tutupHari, iso: tutupIso, lepas: kiniIso >= tutupIso }, waktu: ajar, kumpulan: kum, grid: grid, perlu: perlu, cadangan: cadangan,
      sumber: edr ? { jenis: 'EDARAN', versi: '2026 V22 (contoh)', tidakPadan: [] } : { jenis: 'LOCENG', sebab: '' },
      rehat: SET.REHAT_TAHAP.split(',').map(function (w, n) { return { tahap: n + 1, w: w, i: +w.replace(/\D/g, '') - 1 }; }),
      ringkasan: { jumlah: grid.length, penuh: penuh, ikutMasa: grid.length - penuh, menunggu: rek.filter(function (k) { return k.STATUS === 'MENUNGGU'; }).length, baharu: kum.reduce(function (n, g) { return n + g.staf.filter(function (s) { return s.baharu; }).length; }, 0), puncak: { bil: maks, waktu: lab(im) }, kelas: perlu.reduce(function (a, n) { return a + n; }, 0) },
      dijana: kiniIso, whatsapp: SET.CIRI_WHATSAPP, status: SET.RELIEF_STATUS ? JSON.parse(SET.RELIEF_STATUS) : {} };
    d.mesej = mesejDemo(d);
    d.tugasan = cadangan.filter(function (c) { return c.tugasan; }).length;
    d.mesejRelief = mesejReliefDemo(d);
    d.maklumGuru = SET.RELIEF_MAKLUM_GURU === 'YA';
    return d;
  }
  /* v1.5 — rekod tugasan relief (salinan ringkas sheet RELIEF) */
  var RL = [];
  function mesejReliefDemo(d) {
    var tg = d.cadangan.filter(function (c) { return c.tugasan; }); if (!tg.length) return '';
    var L = [SET.PWA_SALAM === 'RUMI' ? 'Assalamualaikum warahmatullahi wabarakatuh' : SALAM_AR, '', '*JADUAL RELIEF*', 'Hari : *' + d.hari + '*', 'Tarikh : *' + d.tarikhPapar + '*'];
    if (d.hijrah) L.push('_' + d.hijrah + '_');
    var w = '';
    tg.forEach(function (c) {
      if (c.w !== w) { w = c.w; L.push(''); L.push('*' + c.w + ' · ' + m12(c.m).replace(/ (pg|ptg)$/, '') + '–' + m12(c.t) + '*'); }
      L.push('▫️ ' + c.kelas + (c.subjek ? ' ' + c.subjek : '') + ' : *' + c.tugasan.nama + '* _(ganti ' + c.guru + ')_');
    });
    L.push(''); L.push('Jumlah relief : *' + tg.length + '*');
    var k = d.dijana, wd = new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10))).getUTCDay();
    L.push(''); L.push('_Dijana oleh SKKG eHadir · ' + m12(k.slice(11, 16)) + ', ' + HARI_BM[wd] + ' ' + k.slice(8, 10) + '/' + k.slice(5, 7) + '/' + k.slice(0, 4) + '_');
    return L.join('\n');
  }
  function hijrahDemo(ds) {
    var j = JSON.parse(SET.HIJRAH_JADUAL), p = null, B = ['Muharam', 'Safar', 'Rabiulawal', 'Rabiulakhir', 'Jamadilawal', 'Jamadilakhir', 'Rejab', 'Syaaban', 'Ramadan', 'Syawal', 'Zulkaedah', 'Zulhijah'];
    j.mula.forEach(function (m) { if (m[0] <= ds) p = m; }); if (!p) return '';
    var h = Math.round((Date.parse(ds) - Date.parse(p[0])) / 864e5) + 1; return h >= 1 && h <= 30 ? h + ' ' + B[+p[1].slice(5) - 1] + ' ' + p[1].slice(0, 4) + 'H' : '';
  }
  function m12(t) { var h = +t.slice(0, 2); return (h % 12 || 12) + ':' + t.slice(3, 5) + ' ' + (h < 12 ? 'pg' : 'ptg'); }
  function mesejDemo(d) {
    var L = [SET.PWA_SALAM === 'RUMI' ? 'Assalamualaikum warahmatullahi wabarakatuh' : SALAM_AR, '', '*KEBERADAAN GURU*', 'Hari : *' + d.hari + '*', 'Tarikh : *' + d.tarikhPapar + '*'];
    if (d.hijrah) L.push('_' + d.hijrah + '_');
    L.push('Jumlah tiada di kelas : *' + d.ringkasan.jumlah + ' orang*');
    if (!d.kumpulan.length) { L.push(''); L.push('Semua guru berada di sekolah. Tiada relief diperlukan.'); }
    var huruf = 'A';
    [[true, 'SEPANJANG HARI'], [false, 'IKUT MASA']].forEach(function (x) {
      var gs = d.kumpulan.filter(function (g) { return g.penuh === x[0]; }); if (!gs.length) return;
      var u = {}; gs.forEach(function (g) { g.staf.forEach(function (s) { u[s.userId] = 1; }); });
      L.push(''); L.push('*' + huruf + '. ' + x[1] + ' (' + Object.keys(u).length + ')*'); huruf = 'B';
      gs.forEach(function (g) {
        var akt = g.kategori === 'CUTI' ? g.jenis : g.jenis + (g.butiran ? ' · ' + g.butiran : '');
        L.push('▫️ _' + (g.penuh ? akt : g.mula + '–' + g.tamat + ' (' + g.waktu + ') · ' + akt) + '_' + (g.menunggu ? ' ⏳' : '') + (g.baharu ? ' 🆕' : ''));
        g.staf.forEach(function (s) { L.push(s.no + '. ' + s.nama + (SET.RELIEF_WA_KELAS === 'YA' && s.kelas ? ' (' + s.kelas + ')' : '')); });
      });
    });
    var n = []; if (d.ringkasan.menunggu) n.push('⏳ menunggu kelulusan'); if (d.ringkasan.baharu) n.push('🆕 dimaklumkan selepas ' + m12(d.tutup.masa));
    if (n.length) { L.push(''); L.push(n.join(' · ')); }
    var k = d.dijana, w = new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10))).getUTCDay();
    L.push(''); L.push('_Dijana oleh SKKG eHadir · ' + m12(k.slice(11, 16)) + ', ' + HARI_BM[w] + ' ' + k.slice(8, 10) + '/' + k.slice(5, 7) + '/' + k.slice(0, 4) + '_');
    return L.join('\n');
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
    getSusunanJawatan: function () { if (PERANAN !== 'SUPER_ADMIN') return GAGAL('Anda tidak mempunyai kebenaran untuk tindakan ini.', 'FORBIDDEN');
      var kira = SUSUN_D.map(function () { return []; }); STAF.forEach(function (u) { var g = kumpD(u); if (kira[g]) kira[g].push(u.name); });
      return { ok: true, data: { lalai: !SET.SUSUNAN_JAWATAN, susunan: SUSUN_D.map(function (x, i) { return { id: x.id, l: x.l, k: x.k, bil: kira[i].length, contoh: kira[i].slice(0, 3) }; }) } }; },
    simpanSusunanJawatan: function (v) { if (PERANAN !== 'SUPER_ADMIN') return GAGAL('Anda tidak mempunyai kebenaran untuk tindakan ini.', 'FORBIDDEN');
      if (v !== 'LALAI') { SUSUN_D = v.map(function (x) { return { id: x.id, l: x.l, k: x.k }; }); SET.SUSUNAN_JAWATAN = JSON.stringify(SUSUN_D); } else { SET.SUSUNAN_JAWATAN = ''; }
      susunD(); return fns.getSusunanJawatan(); },
    getKeberadaanSaya: function () { var me = aku().userId; return { ok: true, data: KEB.filter(function (k) { return k.USER_ID === me; }) }; },
    getKeberadaanSemua: function (from, to) {
      if (PERANAN === 'GURU' || PERANAN === 'PPM') return GAGAL('Anda tidak mempunyai kebenaran.');
      return { ok: true, data: KEB.filter(function (k) { return k.END_DATE >= from && k.START_DATE <= to; }).map(function (k) { return Object.assign({ NAMA: nama(k.USER_ID) }, k); }) };
    },
    submitKeberadaan: function (p) {
      var bagiPihak = p.userIds && p.userIds.length, lulus = bagiPihak && PERANAN !== 'GURU' && PERANAN !== 'PPM';
      var sasaran = bagiPihak ? p.userIds : [aku().userId], g = id();
      sasaran.forEach(function (uid) { KEB.push({ REQUEST_ID: id(), USER_ID: uid, KATEGORI: p.kategori, TYPE: p.jenis, START_DATE: p.mula, END_DATE: p.tamat, MASA_MULA: p.masaMula, MASA_TAMAT: p.masaTamat, CREATED_AT: today() + 'T' + nowT(), REASON: p.butiran, STATUS: lulus ? 'DILULUSKAN' : 'MENUNGGU', DIDAFTAR_OLEH: bagiPihak ? (PERANAN === 'SUPER_ADMIN' ? 'Super Admin' : 'Pentadbir') : '', KUMPULAN_ID: bagiPihak ? g : '' }); });
      return { ok: true, data: { bil: sasaran.length, status: lulus ? 'DILULUSKAN' : 'MENUNGGU' } };
    },
    decideLeaveRequest: function (rid, keputusan) { var k = KEB.filter(function (x) { return x.REQUEST_ID === rid; })[0]; if (!k) return GAGAL('Permohonan tidak ditemui.'); k.STATUS = keputusan; return { ok: true, data: [] }; },
    getMyMovement: function (from, to) { return { ok: true, data: gerak.filter(function (m) { return m.DATE >= from && m.DATE <= to; }) }; },
    recordMovementOut: function (tujuan, dest, jenis, cat, lok, keb) { if (gerak.some(function (m) { return !m.TIME_IN; })) return GAGAL('Anda masih di luar. Tekan Kembali dahulu.', 'ALREADY_OUT'); var pb = PENTADBIR_D.filter(function (x) { return x.id === keb; })[0]; if (!pb && SET.CIRI_KEBENARAN_KELUAR !== 'MATI') return GAGAL('Pilih Pentadbir yang memberi kebenaran keluar.'); pb = pb || { id: '', n: '', j: '' }; var m = { MOVEMENT_ID: id(), DATE: today(), TIME_OUT: nowT(), PURPOSE: tujuan, DESTINATION: dest, TIME_IN: '', KEBENARAN_ID: pb.id, KEBENARAN_NAMA: pb.id ? pb.n + ' (' + pb.j + ')' : '' }; gerak.push(m); return { ok: true, data: m }; },
    recordMovementIn: function () { var m = gerak.filter(function (x) { return !x.TIME_IN; })[0]; if (!m) return GAGAL('Tiada rekod keluar yang terbuka.'); m.TIME_IN = nowT(); return { ok: true, data: { timeIn: m.TIME_IN } }; },
    /* v1.6 (pelayan v5.0) */
    getSiapaDiSekolah: function () { return adminD() ? { ok: true, data: siapaD() } : GAGAL('Anda tidak mempunyai kebenaran untuk tindakan ini.', 'FORBIDDEN'); },
    getKecemasan: function () { return { ok: true, data: kecD() }; },
    mulaKecemasan: function (cat) { if (!adminD()) return GAGAL('Anda tidak mempunyai kebenaran untuk tindakan ini.', 'FORBIDDEN'); if (!KEC) { var p = parts(new Date()); KEC = { id: id(), mula: p.hour + ':' + p.minute, oleh: aku().name, catatan: cat || '' }; TANDA = {}; } return { ok: true, data: kecD() }; },
    tandaSelamat: function (kid, ids, sel) { if (!KEC || KEC.id !== kid) return GAGAL('Mod kecemasan ini telah tamat. Muat semula skrin.'); var p = parts(new Date()); (ids || []).forEach(function (u) { TANDA[u] = { s: sel !== false, t: p.hour + ':' + p.minute }; }); return { ok: true, data: kecD() }; },
    tamatKecemasan: function (kid) { var d = kecD(); if (!KEC || KEC.id !== kid) return GAGAL('Mod kecemasan ini telah tamat.'); KEC = null; return { ok: true, data: { aktif: false, ringkasan: d.selamat + '/' + d.jumlah + ' selamat; ' + d.luar.length + ' di luar kawasan; ' + d.tiada + ' cuti/tiada' } }; },
    /* v1.7 (pelayan v5.1) */
    getStatistikSaya: function (b) { if (SET.CIRI_STATISTIK !== 'HIDUP') return GAGAL('Ciri ini dimatikan oleh Super Admin.'); b = /^\d{4}-\d{2}$/.test(b || '') ? b : today().slice(0, 7); return { ok: true, data: statD(b) }; },
    getKalendarSekolah: function (b) { if (SET.CIRI_KALENDAR !== 'HIDUP') return GAGAL('Ciri ini dimatikan oleh Super Admin.'); b = /^\d{4}-\d{2}$/.test(b || '') ? b : today().slice(0, 7); return { ok: true, data: kalD(b) }; },
    simpanAcara: function (a) { if (!adminD()) return GAGAL('Anda tidak mempunyai kebenaran untuk tindakan ini.', 'FORBIDDEN'); a = a || {}; if (!String(a.tajuk || '').trim()) return GAGAL('Sila isi nama acara.'); if (!a.mula) return GAGAL('Pilih tarikh mula.'); if (a.tamat && a.tamat < a.mula) return GAGAL('Tarikh tamat mesti selepas tarikh mula.');
      ACARA_D.push({ id: id(), mula: a.mula, tamat: a.tamat || a.mula, tajuk: String(a.tajuk).trim().slice(0, 80), jenis: a.jenis || 'Program sekolah', oleh: aku().name }); return { ok: true, data: { ok: true } }; },
    padamAcara: function (aid) { if (!adminD()) return GAGAL('Anda tidak mempunyai kebenaran untuk tindakan ini.', 'FORBIDDEN'); var i = ACARA_D.findIndex(function (x) { return x.id === aid; }); if (i === -1) return GAGAL('Acara tidak ditemui.'); ACARA_D.splice(i, 1); return { ok: true, data: true }; },
    getPdfBulananSaya: function (b) { if (SET.CIRI_PDF_BULANAN !== 'HIDUP') return GAGAL('Ciri ini dimatikan oleh Super Admin.'); return { ok: true, data: { nama: 'Kehadiran_' + aku().name.split(' ')[0] + '_' + (b || today().slice(0, 7)) + '.pdf', mime: 'application/pdf', b64: PDF_DEMO } }; },
    daftarCapJari: function (dev, label) { if (SET.CIRI_CAP_JARI !== 'HIDUP') return GAGAL('Ciri ini dimatikan oleh Super Admin.'); if (!/^pwa-[A-Za-z0-9_-]{6,64}$/.test(dev || '')) return GAGAL('Peranti tidak sah.'); BIO_D = { bioId: id(), rahsia: 'demo' + id() + id(), dev: dev, label: label }; try { localStorage.setItem('hadir_demo_bio', JSON.stringify(BIO_D)); } catch (e) {} return { ok: true, data: { bioId: BIO_D.bioId, rahsia: BIO_D.rahsia } }; },
    senaraiCapJari: function () { return { ok: true, data: BIO_D ? [{ bioId: BIO_D.bioId, label: BIO_D.label, dicipta: today() }] : [] }; },
    batalCapJari: function (bid) { if (BIO_D && BIO_D.bioId === bid) { BIO_D = null; try { localStorage.removeItem('hadir_demo_bio'); } catch (e) {} } return { ok: true, data: true }; },
    getMenungguKelulusan: function () { return adminD() ? { ok: true, data: menungguD() } : GAGAL('Anda tidak mempunyai kebenaran untuk tindakan ini.', 'FORBIDDEN'); },
    putuskanPermohonan: function (jenis, rid, kep) { var i = MENUNGGU_D.findIndex(function (x) { return x.id === rid; }); if (i === -1) return GAGAL('Permohonan ini telah diputuskan.'); MENUNGGU_D.splice(i, 1); var k = KEB.filter(function (x) { return x.REQUEST_ID === rid; })[0]; if (k) k.STATUS = kep; return { ok: true, data: menungguD() }; },
    getRingkasanHarian: function () {
      if (!adminD()) return GAGAL('Anda tidak mempunyai kebenaran untuk tindakan ini.', 'FORBIDDEN');
      var d = ringkasanD();
      return { ok: true, data: { data: d, baris: 'Hadir ' + d.hadir + '/' + d.jumlah + ' · Lewat ' + d.lewat.length + ' · Cuti 0 · Luar ' + d.luar.length + ' · Belum daftar ' + d.belum.length + ' · Relief 6',
        calon: PENTADBIR_D.map(function (p) { return { id: p.id, n: p.n, j: p.j, r: 'PENTADBIR', e: true }; }).concat([{ id: 'u01', n: aku().name, j: 'Penyelaras Jadual & Relief', r: 'SUPER_ADMIN', e: true }]),
        penerima: SET.RINGKASAN_PENERIMA ? SET.RINGKASAN_PENERIMA.split(',') : PENTADBIR_D.map(function (p) { return p.id; }),
        status: { tarikh: T, masa: T + 'T08:15:04', jenis: 'AUTOMATIK', saluran: 'KEDUA', app: 3, emel: 3 } } };
    },
    hantarRingkasanSekarang: function (uji) { if (PERANAN !== 'SUPER_ADMIN') return GAGAL('Anda tidak mempunyai kebenaran untuk tindakan ini.', 'FORBIDDEN'); var s = SET.RINGKASAN_SALURAN; return { ok: true, data: { app: s === 'EMEL' ? 0 : 1, emel: s === 'APP' ? 0 : 1, saluran: s, ujian: !!uji } }; },
    simpanPengumuman: function (p) {
      if (PERANAN !== 'SUPER_ADMIN') return GAGAL('Anda tidak mempunyai kebenaran untuk tindakan ini.', 'FORBIDDEN');
      var sen = JSON.parse(SET.PWA_PENGUMUMAN_SENARAI || '[]'), teks = String(p.teks || '').trim(), v = T + 'T' + nowT();
      if (!teks) return GAGAL('Tulis teks pengumuman.'); if (teks.length > 240) return GAGAL('Pengumuman maksimum 240 aksara.');
      var ada = sen.filter(function (x) { return x.id === p.id; })[0];
      if (!ada && sen.length >= 5) return GAGAL('Maksimum 5 pengumuman aktif. Padam satu dahulu.');
      if (ada) { ada.teks = teks; ada.tamat = p.tamat || ''; ada.v = v; } else sen.unshift({ id: id(), teks: teks, tamat: p.tamat || '', oleh: 'Super Admin', masa: v, v: v });
      sen.sort(function (a, b) { return String(b.v).localeCompare(String(a.v)); }); SET.PWA_PENGUMUMAN_SENARAI = JSON.stringify(sen); return { ok: true, data: sen };
    },
    padamPengumuman: function (pid) { var sen = JSON.parse(SET.PWA_PENGUMUMAN_SENARAI || '[]').filter(function (x) { return x.id !== pid; }); SET.PWA_PENGUMUMAN_SENARAI = JSON.stringify(sen); return { ok: true, data: sen }; },
    getMyCorrectionRequests: function () { return { ok: true, data: betul }; },
    submitCorrectionRequest: function (aid, val, sebab) { betul.unshift({ REQUEST_ID: id(), ATTENDANCE_ID: aid, REQUESTED_VALUE: JSON.stringify(val), REASON: sebab, STATUS: 'MENUNGGU' }); return { ok: true, data: betul }; },
    getLaporanPeranti: function () {
      return { ok: true, data: {
        menunggu: SET.IKAT_PERANTI === 'WAJIB' ? [{ userId: 'u06', nama: 'Muhammad Syauqi', peranti: 'Samsung SM-A546E · Android 14', deviceId: 'pwa-7f3a91c2d4e5', masa: 'Hari ini 07:21' }] : [],
        kongsi: [{ peranti: 'Oppo CPH2387 · Android 13', nama: ['Nuraini', 'Isliani'] }],
        banyak: [{ nama: 'Mohd Hafiz', bil: 2, peranti: ['iPhone · iOS 17', 'Vivo V2207 · Android 13'] }]
      } };
    },
    luluskanPeranti: function () { perantiLulus = true; return { ok: true, data: {} }; },
    /* v1.3 — relief (salinan ringkas logik Relief.gs untuk pratonton) */
    getRelief: function (t) {
      if (PERANAN !== 'SUPER_ADMIN' && !(SET.CIRI_RELIEF === 'HIDUP' && PERANAN === 'PENTADBIR')) return GAGAL(PERANAN === 'GURU' || PERANAN === 'PPM' ? 'Anda tidak mempunyai kebenaran untuk tindakan ini.' : 'Paparan relief dalam mod percubaan (Super Admin sahaja).', PERANAN === 'GURU' || PERANAN === 'PPM' ? 'FORBIDDEN' : 'RALAT');
      if (SET.CIRI_RELIEF === 'MATI') return GAGAL('Ciri relief belum dihidupkan. Hidupkan di Tetapan aplikasi › Suis ciri.');
      var ds = /^\d{4}-\d{2}-\d{2}$/.test(t || '') ? t : t === 'HARI_INI' ? today() : esokKerja(today());
      return { ok: true, data: binaRelief(ds) };
    },
    getStatusEdaran: function () { return { ok: true, data: { ok: true, versi: '2026 V22 (contoh)', bilGuru: stafGuru().length, bilSlot: 600, padan: stafGuru().length, tidakPadan: [], dibaca: today() + 'T' + nowT() } }; },
    segerakJadualEdaran: function () { return fns.getStatusEdaran(); },
    getPadananJadual: function () {
      return { ok: true, data: { versi: '2026 V22 (contoh)', guru: stafGuru().map(function (u) { var ub = (JSON.parse(PADAN_UBAH))[u.userId] || ''; return { userId: u.userId, nama: u.name, auto: 'G-' + u.userId, ubah: ub, guruId: ub === '-' ? '' : (ub || 'G-' + u.userId) }; }),
        edaran: stafGuru().map(function (u) { return { id: 'G-' + u.userId, nama: u.name.toUpperCase(), jenis: 'TETAP' }; }) } };
    },
    simpanPadananJadual: function (m) { PADAN_UBAH = JSON.stringify(m || {}); return { ok: true, data: { bil: Object.keys(m || {}).length } }; },
    getReliefPdf: function () { return GAGAL('PDF dijana oleh pelayan. Mod demo: guna halaman cetak.', 'TIDAK_DIKENALI'); },
    emelReliefSekarang: function (t) {
      if (!SET.RELIEF_EMEL) return GAGAL('E-mel penyelaras belum diisi. Isi di Tetapan aplikasi › Relief & WhatsApp.');
      var d = binaRelief(/^\d{4}-/.test(t || '') ? t : t === 'HARI_INI' ? today() : esokKerja(today()));
      SET.RELIEF_STATUS = JSON.stringify({ masa: today() + 'T' + nowT(), jenis: 'MANUAL', tarikh: d.tarikh, jumlah: d.ringkasan.jumlah, kepada: 1 });
      return { ok: true, data: { kepada: SET.RELIEF_EMEL.split(/[,\s]+/).filter(String), tarikh: d.tarikh, jumlah: d.ringkasan.jumlah } };
    },
    getNamaRingkas: function () {
      var auto = namaAuto(stafGuru()), ubah = JSON.parse(NAMA_UBAH);
      return { ok: true, data: stafGuru().map(function (u) { return { userId: u.userId, nama: u.name, jawatan: u.position, auto: auto[u.userId], ringkas: ubah[u.userId] || '' }; }) };
    },
    simpanNamaRingkas: function (m) { NAMA_UBAH = JSON.stringify(m || {}); return { ok: true, data: { bil: Object.keys(m || {}).length } }; },
    /* v1.5 — tetapkan relief */
    tetapkanRelief: function (ds, senarai) {
      if (PERANAN !== 'SUPER_ADMIN' && !(SET.CIRI_RELIEF === 'HIDUP' && PERANAN === 'PENTADBIR')) return GAGAL('Paparan relief dalam mod percubaan (Super Admin sahaja).');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ds || '')) return GAGAL('Tarikh tidak sah.');
      if (!senarai || !senarai.length) return GAGAL('Tiada relief untuk ditetapkan.');
      var nama = namaAuto(stafGuru()), out = { ditetapkan: 0, dibatal: 0, ralat: [] };
      senarai.forEach(function (x) {
        var aktif = RL.filter(function (r) { return r.status === 'DITETAPKAN' && r.tarikh === ds; });
        var ada = aktif.filter(function (r) { return r.i === x.i && r.kelas === x.kelas; })[0];
        if (!x.guruRelief) { if (ada) { ada.status = 'BATAL'; out.dibatal++; } return; }
        if (x.guruRelief === x.guruAsal) { out.ralat.push('Guru relief sama dengan guru yang diganti.'); return; }
        var lain = aktif.filter(function (r) { return r.guru === x.guruRelief && r.i === x.i && r.kelas !== x.kelas; })[0];
        if (lain) { out.ralat.push('W' + (x.i + 1) + ': ' + nama[x.guruRelief] + ' sudah relief di ' + lain.kelas + '.'); return; }
        if (ada && ada.guru === x.guruRelief) return;
        if (ada) ada.guru = x.guruRelief; else RL.push({ id: id(), tarikh: ds, i: x.i, kelas: x.kelas, subjek: x.subjek, asal: x.guruAsal, guru: x.guruRelief, status: 'DITETAPKAN' });
        out.ditetapkan++;
      });
      return { ok: true, data: out };
    },
    getStatistikRelief: function (dari, hingga) {
      var t = today(); dari = dari || t.slice(0, 8) + '01'; hingga = hingga || t.slice(0, 8) + '31';
      var staf = stafGuru(), nama = namaAuto(staf), bil = {}, dg = {};
      RL.forEach(function (r) { if (r.status === 'DITETAPKAN' && r.tarikh >= dari && r.tarikh <= hingga) { bil[r.guru] = (bil[r.guru] || 0) + 1; dg[r.asal] = (dg[r.asal] || 0) + 1; } });
      var sen = staf.map(function (u) { return { userId: u.userId, nama: nama[u.userId], namaPenuh: u.name, bil: bil[u.userId] || 0, minggu: bil[u.userId] || 0, diganti: dg[u.userId] || 0 }; })
        .sort(function (a, b) { return b.bil - a.bil || a.nama.localeCompare(b.nama); });
      var jum = sen.reduce(function (a, x) { return a + x.bil; }, 0);
      return { ok: true, data: { dari: dari, hingga: hingga, jumlah: jum, purata: Math.round(jum / sen.length * 10) / 10, senarai: sen } };
    },
    getReliefSaya: function () {
      if (SET.RELIEF_MAKLUM_GURU !== 'YA') return { ok: true, data: [] };
      var e = esokKerja(today());
      return { ok: true, data: [
        { tarikh: e, hariIni: false, waktu: 'W3', m: '08:40', t: '09:10', kelas: '4D', subjek: 'BM', ganti: 'Hafiz' },
        { tarikh: e, hariIni: false, waktu: 'W9', m: '11:40', t: '12:10', kelas: '2A', subjek: 'MT', ganti: 'Nuraini' }] };
    }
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
          if (op === 'bio') { if (!BIO_D || BIO_D.bioId !== d.bioId || BIO_D.rahsia !== d.rahsia) return res({ ok: false, kod: 'BIO_TIADA', mesej: 'Cap jari / Face ID untuk telefon ini tidak lagi berdaftar. Masukkan PIN.' }); if (SET.CIRI_CAP_JARI !== 'HIDUP') return res({ ok: false, kod: 'BIO_MATI', mesej: 'Log masuk cap jari dimatikan oleh Super Admin. Masukkan PIN.' }); return res({ ok: true, token: 'demo-token', nama: aku().name, bio: true }); }
          if (op === 'api') { var f = fns[d.fn]; return res(f ? f.apply(null, d.args || []) : GAGAL('Tindakan tidak disokong dalam mod demo.', 'TIDAK_DIKENALI')); }
          res({ ok: false, mesej: 'Permintaan tidak sah.' });
        }, op === 'api' && /check/.test(d.fn) ? 900 : 350);
      });
    }
  };
})();
