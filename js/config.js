/**
 * config.js — TETAPAN APLIKASI SKKG HADIR (PWA)
 * Ubah HANYA nilai API_URL jika URL web app Sistem Kehadiran berubah.
 * Kosongkan API_URL ('') atau buka dengan ?demo=1 untuk mod demo (data contoh, PIN 123456).
 */
window.HADIR_CONFIG = {
  // URL web app Sistem Kehadiran SKKG (Deploy › Manage deployments › Web app URL, berakhir /exec)
  API_URL: 'https://script.google.com/macros/s/AKfycbyCdRcjZEZ-Pl7_zlOpIW0PjMbhpe-M0oQw0v3XT_l-dqMEuv-wyY7hu3IspXhkE7MCmg/exec',

  // Minta PIN semula selepas aplikasi tidak digunakan sekian minit (sama seperti web app)
  REHAT_MINIT: 15,

  // Tarikh Hijrah: laras ±1 hari jika takwim JAKIM berbeza daripada kiraan Umm al-Qura (biasanya 0)
  HIJRAH_LARAS: 0,

  // Zon waktu sekolah (jam paparan disegerakkan dengan masa pelayan)
  ZON_WAKTU: 'Asia/Kuala_Lumpur',

  VERSI: '1.2.1'
};
