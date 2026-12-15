// Lapisan komunikasi dan cache SWR pola Turbo2 (gas-scale-turbo2 + gas-pro-api + gas-spa-iframe).
// Mendukung 3 mode otomatis: google.script.run (iframe Google Sites/GAS), fetch REST text/plain,
// dan Mode Pratinjau Lokal (saat GAS_API_URL belum diisi).

window.LMS_API = (function () {
  var CFG = window.LMS_CONFIG || {};
  var SEGAR_MS = CFG.SEGAR_MS || 30000;
  var TOKEN_KEY = 'lms_alfin_token_v2';
  var UID_KEY = 'lms_alfin_uid_v2';
  var DEMO_DB_KEY = 'lms_alfin_demo_db_v2';

  var _token = '';
  var _uid = '';
  var _cacheMem = {};
  var _inFlight = {};
  var _batchQueue = [];
  var _batchTimer = null;
  var _seq = 0;
  var _pollTimer = null;
  var _lastActivity = Date.now();
  var _activeReqs = 0;
  var _progTimer = null;

  function progressMulai() {
    _activeReqs++;
    var bar = typeof document !== 'undefined' && document.getElementById('top-progress-bar');
    if (!bar) return;
    bar.classList.add('active');
    bar.style.width = '28%';
    bar.setAttribute('aria-valuenow', '28');
    if (_progTimer) clearTimeout(_progTimer);
    _progTimer = setTimeout(function () {
      if (_activeReqs > 0) { bar.style.width = '78%'; bar.setAttribute('aria-valuenow', '78'); }
    }, 240);
  }

  function progressSelesai() {
    _activeReqs = Math.max(0, _activeReqs - 1);
    if (_activeReqs > 0) return;
    var bar = typeof document !== 'undefined' && document.getElementById('top-progress-bar');
    if (!bar) return;
    bar.style.width = '100%';
    bar.setAttribute('aria-valuenow', '100');
    setTimeout(function () {
      if (_activeReqs === 0) {
        bar.classList.remove('active');
        bar.style.width = '0%';
        bar.setAttribute('aria-valuenow', '0');
      }
    }, 260);
  }

  try {
    _token = sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
    _uid = sessionStorage.getItem(UID_KEY) || localStorage.getItem(UID_KEY) || '';
  } catch (e) {}

  function isGasIframe() {
    return typeof window.google !== 'undefined' &&
      window.google && window.google.script && window.google.script.run;
  }

  function apiUrl() {
    var c = window.LMS_CONFIG || {};
    return String(c.GAS_API_URL || c.GAS_URL || '').trim();
  }

  function isPaksaDemo() {
    try {
      if (window.location && window.location.search && window.location.search.indexOf('mode=demo') > -1) return true;
      if (window.location && window.location.protocol === 'file:') return true;
    } catch (e) {}
    return false;
  }

  function modeAktif() {
    if (isGasIframe()) return 'GAS_IFRAME';
    if (!isPaksaDemo() && apiUrl()) return 'REST_API';
    return 'LOKAL_PRATINJAU';
  }

  function simpanSesi(token, uid) {
    _token = token || '';
    _uid = uid || '';
    try {
      if (_token) {
        sessionStorage.setItem(TOKEN_KEY, _token);
        localStorage.setItem(TOKEN_KEY, _token);
      } else {
        sessionStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(TOKEN_KEY);
      }
      if (_uid) {
        sessionStorage.setItem(UID_KEY, _uid);
        localStorage.setItem(UID_KEY, _uid);
      } else {
        sessionStorage.removeItem(UID_KEY);
        localStorage.removeItem(UID_KEY);
      }
    } catch (e) {}
  }

  function keluarSesi() {
    hapusCachePengguna();
    simpanSesi('', '');
  }

  function getUid() { return _uid; }
  function getToken() { return _token; }

  function kunciCache(action, payload) {
    return 'c2_' + (_uid || 'anon') + '_' + action + '_' + JSON.stringify(payload || {});
  }

  function bacaCache(action, payload) {
    var k = kunciCache(action, payload);
    if (_cacheMem[k]) return _cacheMem[k];
    try {
      var raw = sessionStorage.getItem(k);
      if (raw) {
        var parsed = JSON.parse(raw);
        _cacheMem[k] = parsed;
        return parsed;
      }
    } catch (e) {}
    return null;
  }

  function tulisCache(action, payload, data) {
    var k = kunciCache(action, payload);
    var entry = { t: Date.now(), data: data };
    _cacheMem[k] = entry;
    try {
      sessionStorage.setItem(k, JSON.stringify(entry));
      if (action === 'bootstrap' && _uid) {
        sessionStorage.setItem('boot_' + _uid, JSON.stringify(entry));
      }
    } catch (e) {}
  }

  function bacaBootInstan() {
    if (!_uid) return null;
    try {
      var raw = sessionStorage.getItem('boot_' + _uid);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && parsed.data ? parsed.data : null;
    } catch (e) {
      return null;
    }
  }

  function hapusCachePengguna() {
    _cacheMem = {};
    try {
      var hapus = [];
      for (var i = 0; i < sessionStorage.length; i++) {
        var k = sessionStorage.key(i);
        if (k && (k.indexOf('c2_') === 0 || k.indexOf('boot_') === 0)) hapus.push(k);
      }
      for (var j = 0; j < hapus.length; j++) sessionStorage.removeItem(hapus[j]);
    } catch (e) {}
  }

  // Kirim 1 paket permintaan ke transport aktif sambil menggerakkan bar proses loading.
  function kirimMentah(bodyObj) {
    progressMulai();
    var mode = modeAktif();
    var janji;
    if (mode === 'LOKAL_PRATINJAU') {
      janji = Promise.resolve(prosesLokalPratinjau(bodyObj));
    } else if (mode === 'GAS_IFRAME') {
      janji = new Promise(function (resolve, reject) {
        window.google.script.run
          .withSuccessHandler(function (res) { resolve(res); })
          .withFailureHandler(function (err) { reject(new Error(err && err.message ? err.message : 'Gagal menghubungi server Apps Script.')); })
          .apiCall(JSON.stringify(bodyObj));
      });
    } else {
      // Wajib text/plain;charset=utf-8 agar bebas preflight CORS pada Google Apps Script.
      janji = fetch(apiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(bodyObj),
        redirect: 'follow'
      }).then(function (r) {
        if (!r.ok) throw new Error('Server mengembalikan status HTTP ' + r.status);
        return r.json();
      });
    }
    return janji.finally(progressSelesai);
  }

  function prosesRespons(res) {
    if (res && res.tokenBaru) {
      simpanSesi(res.tokenBaru, _uid);
    }
    if (!res || !res.ok) {
      var errObj = (res && res.error) || { code: 'ERR', message: 'Permintaan gagal diproses.' };
      if (errObj.code === 'SESI_HABIS') keluarSesi();
      var err = new Error(errObj.message || 'Permintaan gagal diproses.');
      err.code = errObj.code;
      err.fields = errObj.fields;
      throw err;
    }
    return res;
  }

  // Kumpulkan permintaan baca dalam 1 tick event-loop menjadi 1 panggilan batch (maks 10).
  function jalankanBatchTick() {
    _batchTimer = null;
    var antrean = _batchQueue.splice(0, 10);
    if (antrean.length === 0) return;

    if (antrean.length === 1) {
      var satu = antrean[0];
      kirimMentah({ action: satu.action, payload: satu.payload, token: _token })
        .then(prosesRespons)
        .then(function (res) {
          tulisCache(satu.action, satu.payload, res.data);
          satu.resolve(res.data);
        })
        .catch(satu.reject);
      return;
    }

    var reqs = antrean.map(function (it) { return { action: it.action, payload: it.payload }; });
    kirimMentah({ action: 'batch', payload: { reqs: reqs }, token: _token })
      .then(prosesRespons)
      .then(function (res) {
        var hasil = Array.isArray(res.data) ? res.data : [];
        for (var i = 0; i < antrean.length; i++) {
          var item = antrean[i];
          var r = hasil[i];
          if (r && r.ok) {
            tulisCache(item.action, item.payload, r.data);
            item.resolve(r.data);
          } else {
            item.reject(new Error((r && r.error && r.error.message) || 'Gagal memuat ' + item.action));
          }
        }
      })
      .catch(function (err) {
        for (var i = 0; i < antrean.length; i++) antrean[i].reject(err);
      });
  }

  // Q: aksi baca dengan cache SWR 30 detik, dedup in-flight, dan coalescing batch.
  function Q(action, payload, opsi) {
    var opt = opsi || {};
    var p = payload || {};
    var cached = bacaCache(action, p);
    var usia = cached ? (Date.now() - cached.t) : Infinity;

    if (!opt.paksa && cached && usia < SEGAR_MS) {
      return Promise.resolve(cached.data);
    }

    var fk = kunciCache(action, p);
    if (_inFlight[fk]) return _inFlight[fk];

    var janji = new Promise(function (resolve, reject) {
      _batchQueue.push({ action: action, payload: p, resolve: resolve, reject: reject });
      if (!_batchTimer) {
        _batchTimer = setTimeout(jalankanBatchTick, 0);
      }
    }).finally(function () {
      delete _inFlight[fk];
    });

    _inFlight[fk] = janji;

    // Jika ada data cache basi dan tidak dipaksa tunggu, kembalikan cepat sambil menyegarkan diam-diam.
    if (!opt.paksa && cached && opt.onSegar) {
      janji.then(function (dataBaru) { opt.onSegar(dataBaru); }).catch(function () {});
      return Promise.resolve(cached.data);
    }
    return janji;
  }

  // T: aksi tulis + opsional _sesudah (tulis & baca segar dalam 1 eksekusi GAS).
  function T(action, payload, sesudah) {
    var body = { action: action, payload: payload || {}, token: _token };
    if (sesudah) body._sesudah = sesudah;
    return kirimMentah(body).then(prosesRespons).then(function (res) {
      hapusCachePengguna();
      if (sesudah && sesudah.action && res.sesudah !== undefined) {
        tulisCache(sesudah.action, sesudah.payload || {}, res.sesudah);
      }
      return res;
    });
  }

  function login(pengenal, sandi) {
    return kirimMentah({
      action: 'login',
      payload: { pengenal: pengenal, sandi: sandi },
      _sesudah: { action: 'bootstrap', payload: {} }
    }).then(prosesRespons).then(function (res) {
      simpanSesi(res.data.token, res.data.user.id_user);
      if (res.sesudah) tulisCache('bootstrap', {}, res.sesudah);
      return res;
    });
  }

  function loginGoogle(idToken) {
    return kirimMentah({
      action: 'loginGoogle',
      payload: { id_token: idToken },
      _sesudah: { action: 'bootstrap', payload: {} }
    }).then(prosesRespons).then(function (res) {
      simpanSesi(res.data.token, res.data.user.id_user);
      if (res.sesudah) tulisCache('bootstrap', {}, res.sesudah);
      return res;
    });
  }

  function publikConfig() {
    return kirimMentah({ action: 'publikConfig', payload: {} }).then(prosesRespons).then(function (r) { return r.data; });
  }

  function verifikasiPublik(kode) {
    return kirimMentah({ action: 'verifikasiPublik', payload: { kode: kode } }).then(prosesRespons).then(function (r) { return r.data; });
  }

  function warmup() {
    if (modeAktif() !== 'REST_API') return;
    var url = apiUrl();
    if (!url) return;
    var sep = url.indexOf('?') > -1 ? '&' : '?';
    fetch(url + sep + 'w=' + encodeURIComponent(_uid || ''), { method: 'GET' }).catch(function () {});
  }

  function prefetch(action, payload) {
    if (!_token && modeAktif() !== 'LOKAL_PRATINJAU') return;
    Q(action, payload || {}).catch(function () {});
  }

  function mulaiPollingAdaptif(cbSegar) {
    hentiPolling();
    var sentuh = function () { _lastActivity = Date.now(); };
    window.addEventListener('pointerdown', sentuh, { passive: true });
    window.addEventListener('keydown', sentuh, { passive: true });

    function jadwalkan() {
      var diam = (Date.now() - _lastActivity) > 120000;
      var jeda = diam ? (CFG.POLL_DIAM_MS || 180000) : (CFG.POLL_AKTIF_MS || 60000);
      _pollTimer = setTimeout(function () {
        if (!document.hidden && _token && modeAktif() !== 'LOKAL_PRATINJAU') {
          Q('bootstrap', {}, { paksa: true }).then(function (d) {
            if (cbSegar) cbSegar(d);
          }).catch(function () {});
        }
        jadwalkan();
      }, jeda);
    }
    jadwalkan();
  }

  function hentiPolling() {
    if (_pollTimer) {
      clearTimeout(_pollTimer);
      _pollTimer = null;
    }
  }

  function seqBerikut() {
    _seq++;
    return _seq;
  }

  function seqSekarang() {
    return _seq;
  }

  // Mesin Pratinjau Lokal lengkap agar aplikasi dapat diuji interaktif penuh sebelum URL GAS diisi.
  function buatSeedPratinjau() {
    var today = new Date();
    var iso = function (offsetHari) {
      var d = new Date(today.getTime() + offsetHari * 86400000);
      return d.toISOString().slice(0, 10);
    };
    return {
      pengaturan: {
        id_setting: 'SET-01',
        nama_lms: 'LMS Alfin',
        judul_lengkap: 'LMS Muhammad Alfin Ramadhan, S.IP., M.A.',
        semester_aktif: 'Semester Ganjil',
        tahun_akademik: '2026/2027',
        nama_dosen: 'Muhammad Alfin Ramadhan, S.IP., M.A.',
        nip: '199801082025051002',
        email_dosen: 'alfin.ramadhan@kampus.ac.id',
        wa_dosen: '081234567890',
        institusi: 'Program Studi Ilmu Perpustakaan dan Informasi Islam',
        notif_email_aktif: true,
        notif_wa_aktif: false,
        fonnte_siap: false,
        jam_reminder: '07:00',
        google_client_id: '',
        site_url: 'https://alpinjolala.github.io/dev-lms-alfin-ramadhan/',
        logo_url: '',
        favicon_url: '',
        tema_primer: '#1A64EB',
        tema_aksen: '#6D28D9',
        banner_depan_url: '',
        login_bg_url: '',
        kartu_bg_url: '',
        kartu_logo_url: '',
        kop_institusi: 'UNIVERSITAS ISLAM NEGERI ANTASARI BANJARMASIN',
        kop_fakultas: 'FAKULTAS TARBIYAH DAN KEGURUAN',
        kop_prodi: 'PROGRAM STUDI ILMU PERPUSTAKAAN DAN INFORMASI ISLAM',
        kop_alamat: 'Jl. A. Yani Km. 4,5 Banjarmasin | Email: alfin.ramadhan@kampus.ac.id',
        kop_logo_url: '',
        format_nomor_bimbingan: 'BMB/IPII/{ROM}/{YYYY}/{SEQ}',
        kurs_rupiah_per_poin: 100,
        min_deposit_rupiah: 1000000,
        popup_front: { aktif: false, mode: 'gambar_teks', judul: 'Selamat Datang di Semester Ganjil 2026/2027', isi: 'Pastikan email aktif Anda terdaftar untuk menerima notifikasi bimbingan dan pengingat tugas H-1.', gambar_url: '', cta_label: '', cta_url: '', sekali: true },
        popup_back: { aktif: false, mode: 'gambar_teks', judul: 'Pengumuman Perkuliahan', isi: 'Jadwal bimbingan skripsi minggu ini dibuka lewat menu Bimbingan & Antrean.', gambar_url: '', cta_label: 'Buka Antrean', cta_url: '#/bimbingan', sekali: true },
        notif_matriks: {
          bimbingan_acc: { email: true, wa: true },
          tugas_dinilai: { email: true, wa: false },
          presensi_alpha: { email: true, wa: true },
          reminder_h1: { email: true, wa: true },
          antrean_dipanggil: { email: true, wa: true },
          klaim_hadiah: { email: true, wa: false },
          orangtua_ringkasan: { email: true, wa: true }
        }
      },
      pengguna: [
        { id_user: 'USR-ADM-01', username: 'alfin.admin', nim_nidn: '199801082025051002', nama_lengkap: 'Muhammad Alfin Ramadhan, S.IP., M.A.', peran: 'Admin', email: 'alfin.ramadhan@kampus.ac.id', no_hp: '081234567890', foto_url: '', id_mahasiswa_terkait: '', judul_skripsi: '', total_poin: 0, status_aktif: 'Aktif', kode_qr_kartu: '' },
        { id_user: 'USR-MHS-01', username: 'nadia.mhs', nim_nidn: '230101040012', nama_lengkap: 'Nadia Putri Rahmawati', peran: 'Mahasiswa', email: 'nadia.putri@mahasiswa.ac.id', no_hp: '085211223344', foto_url: '', id_mahasiswa_terkait: '', judul_skripsi: 'Strategi Literasi Informasi Digital di Perpustakaan Perguruan Tinggi', total_poin: 420, status_aktif: 'Aktif', kode_qr_kartu: 'KDM-230101040012-DEMO1122AA' },
        { id_user: 'USR-MHS-02', username: 'farhan.mhs', nim_nidn: '230101040028', nama_lengkap: 'Farhan Hidayatullah', peran: 'Mahasiswa', email: 'farhan.hidayat@mahasiswa.ac.id', no_hp: '085299887766', foto_url: '', id_mahasiswa_terkait: '', judul_skripsi: 'Preservasi Naskah Lokal Berbasis Repositori Terbuka', total_poin: 310, status_aktif: 'Aktif', kode_qr_kartu: 'KDM-230101040028-DEMO2233BB' },
        { id_user: 'USR-MHS-03', username: 'siti.mhs', nim_nidn: '230101040045', nama_lengkap: 'Siti Aisyah', peran: 'Mahasiswa', email: 'siti.aisyah@mahasiswa.ac.id', no_hp: '085344556677', foto_url: '', id_mahasiswa_terkait: '', judul_skripsi: 'Perilaku Pencarian Informasi Mahasiswa Tingkat Akhir', total_poin: 540, status_aktif: 'Aktif', kode_qr_kartu: 'KDM-230101040045-DEMO3344CC' },
        { id_user: 'USR-ORT-01', username: 'budi.ortu', nim_nidn: 'WALI-0012', nama_lengkap: 'Bapak Budi Santoso', peran: 'OrangTua', email: 'budi.santoso@email.id', no_hp: '081344556677', foto_url: '', id_mahasiswa_terkait: 'USR-MHS-01', judul_skripsi: '', total_poin: 0, status_aktif: 'Aktif', kode_qr_kartu: '' }
      ],
      mataKuliah: [
        { id_mk: 'MK-01', kode_mk: 'MPI-301', nama_mk: 'Metodologi Penelitian Kualitatif', semester: 'Ganjil 2026/2027', sks: 3, hari_jam: 'Senin, 08:00 - 10:30 WITA', ruang: 'Ruang 302', deskripsi: 'Desain riset lapangan, wawancara mendalam, observasi partisipatif, dan koding tematik.' },
        { id_mk: 'MK-02', kode_mk: 'FIL-204', nama_mk: 'Filsafat Ilmu & Epistemologi', semester: 'Ganjil 2026/2027', sks: 2, hari_jam: 'Rabu, 10:30 - 12:10 WITA', ruang: 'Ruang 205', deskripsi: 'Ontologi, epistemologi, aksiologi, dan tradisi keilmuan dalam riset sosial humaniora.' },
        { id_mk: 'MK-03', kode_mk: 'KTI-402', nama_mk: 'Penulisan Karya Tulis Ilmiah', semester: 'Ganjil 2026/2027', sks: 3, hari_jam: 'Jumat, 13:30 - 16:00 WITA', ruang: 'Lab Literasi', deskripsi: 'Tata tulis artikel jurnal terakreditasi SINTA, manajemen sitasi Zotero, dan etika publikasi.' }
      ],
      pesertaKuliah: [
        { id_relasi: 'REL-1', id_mk: 'MK-01', id_mahasiswa: 'USR-MHS-01', semester: 'Ganjil 2026/2027' },
        { id_relasi: 'REL-2', id_mk: 'MK-02', id_mahasiswa: 'USR-MHS-01', semester: 'Ganjil 2026/2027' },
        { id_relasi: 'REL-3', id_mk: 'MK-03', id_mahasiswa: 'USR-MHS-01', semester: 'Ganjil 2026/2027' },
        { id_relasi: 'REL-4', id_mk: 'MK-01', id_mahasiswa: 'USR-MHS-02', semester: 'Ganjil 2026/2027' },
        { id_relasi: 'REL-5', id_mk: 'MK-03', id_mahasiswa: 'USR-MHS-02', semester: 'Ganjil 2026/2027' },
        { id_relasi: 'REL-6', id_mk: 'MK-01', id_mahasiswa: 'USR-MHS-03', semester: 'Ganjil 2026/2027' },
        { id_relasi: 'REL-7', id_mk: 'MK-02', id_mahasiswa: 'USR-MHS-03', semester: 'Ganjil 2026/2027' }
      ],
      sumberBelajar: [
        { id_item: 'SB-01', id_mk: 'MK-01', kategori: 'Modul Ajar', judul: 'Modul 1: Paradigma Riset Kualitatif & Fenomenologi', deskripsi: 'Bahan bacaan lengkap pertemuan 1 sampai 3 beserta contoh matriks desain riset.', url_atau_file_id: 'https://drive.google.com', tanggal_upload: iso(-14) },
        { id_item: 'SB-02', id_mk: 'MK-02', kategori: 'Link Materi', judul: 'Video Kuliah: Pengantar Epistemologi & Logika Ilmiah', deskripsi: 'Rekaman penjelasan klasifikasi sumber pengetahuan dan penalaran ilmiah.', url_atau_file_id: 'https://youtube.com', tanggal_upload: iso(-10) },
        { id_item: 'SB-03', id_mk: 'MK-03', kategori: 'Tools', judul: 'Zotero + CSL APA Edisi ke-7', deskripsi: 'Perangkat manajemen sitasi wajib untuk tugas makalah, artikel jurnal, dan skripsi.', url_atau_file_id: 'https://www.zotero.org', tanggal_upload: iso(-8) },
        { id_item: 'SB-04', id_mk: 'MK-03', kategori: 'Template', judul: 'Pedoman & Template Penulisan Skripsi & KTI 2026', deskripsi: 'Format baku margin, daftar pustaka, dan lembar persetujuan pembimbing.', url_atau_file_id: 'https://docs.google.com', tanggal_upload: iso(-5) }
      ],
      presensi: [
        { id_presensi: 'PR-1', id_mk: 'MK-01', pertemuan_ke: 1, tanggal: iso(-21), id_mahasiswa: 'USR-MHS-01', status: 'Hadir', catatan: '' },
        { id_presensi: 'PR-2', id_mk: 'MK-01', pertemuan_ke: 2, tanggal: iso(-14), id_mahasiswa: 'USR-MHS-01', status: 'Hadir', catatan: 'Aktif berdiskusi' },
        { id_presensi: 'PR-3', id_mk: 'MK-01', pertemuan_ke: 3, tanggal: iso(-7), id_mahasiswa: 'USR-MHS-01', status: 'Hadir', catatan: '' },
        { id_presensi: 'PR-4', id_mk: 'MK-02', pertemuan_ke: 1, tanggal: iso(-19), id_mahasiswa: 'USR-MHS-01', status: 'Hadir', catatan: '' },
        { id_presensi: 'PR-5', id_mk: 'MK-02', pertemuan_ke: 2, tanggal: iso(-12), id_mahasiswa: 'USR-MHS-01', status: 'Izin', catatan: 'Surat kegiatan HIMA' },
        { id_presensi: 'PR-6', id_mk: 'MK-01', pertemuan_ke: 1, tanggal: iso(-21), id_mahasiswa: 'USR-MHS-02', status: 'Hadir', catatan: '' },
        { id_presensi: 'PR-7', id_mk: 'MK-01', pertemuan_ke: 2, tanggal: iso(-14), id_mahasiswa: 'USR-MHS-02', status: 'Alpha', catatan: '' },
        { id_presensi: 'PR-8', id_mk: 'MK-01', pertemuan_ke: 1, tanggal: iso(-21), id_mahasiswa: 'USR-MHS-03', status: 'Hadir', catatan: '' },
        { id_presensi: 'PR-9', id_mk: 'MK-01', pertemuan_ke: 2, tanggal: iso(-14), id_mahasiswa: 'USR-MHS-03', status: 'Hadir', catatan: '' }
      ],
      tugas: [
        { id_tugas: 'TGS-01', id_mk: 'MK-01', judul_tugas: 'Tugas 1: Penyusunan Pedoman Wawancara Mendalam', deskripsi: 'Susun 10 pertanyaan terbuka berdasarkan fokus penelitian kualitatif Anda dalam format PDF.', kategori_nilai: 'Tugas', bobot_persen: 20, batas_waktu: iso(1), status_aktif: 'Aktif', rubrik: [{ kriteria: 'Kesesuaian Fokus & Konstruk', bobot: 50 }, { kriteria: 'Kedalaman Pertanyaan Terbuka', bobot: 30 }, { kriteria: 'Kerapian Tata Tulis', bobot: 20 }] },
        { id_tugas: 'TGS-02', id_mk: 'MK-03', judul_tugas: 'Kuis 1: Analisis Sitasi Zotero & Etika Publikasi', deskripsi: 'Unggah ringkasan 5 artikel jurnal terakreditasi SINTA lengkap dengan bibliografi APA 7.', kategori_nilai: 'Kuis', bobot_persen: 15, batas_waktu: iso(-2), status_aktif: 'Aktif', rubrik: [{ kriteria: 'Validitas Sumber Jurnal', bobot: 60 }, { kriteria: 'Ketepatan Format APA 7', bobot: 40 }] },
        { id_tugas: 'TGS-03', id_mk: 'MK-02', judul_tugas: 'UTS: Esai Reflektif Epistemologi Ilmu Informasi', deskripsi: 'Esai akademik 1.500 kata membahas posisi epistemologi dalam ilmu perpustakaan modern.', kategori_nilai: 'UTS', bobot_persen: 30, batas_waktu: iso(6), status_aktif: 'Aktif', rubrik: [{ kriteria: 'Kekuatan Argumen Filosofis', bobot: 50 }, { kriteria: 'Referensi Primer', bobot: 30 }, { kriteria: 'Koherensi Paragraf', bobot: 20 }] }
      ],
      pengumpulan: [
        { id_submit: 'SUB-01', id_tugas: 'TGS-02', id_mahasiswa: 'USR-MHS-01', file_jawaban_url: 'https://drive.google.com', nama_file: 'Nadia_Sitasi_APA7.pdf', waktu_kumpul: iso(-3) + ' 14:20', nilai_angka: 92, detail_rubrik: [94, 89], feedback_privat: 'Pemilihan jurnal SINTA 2 sudah sangat kuat. Perhatikan penulisan DOI pada referensi ke-4 agar seragam dengan pedoman APA 7.', status_penilaian: 'Dinilai', tanggal_dinilai: iso(-2), no_tanda_terima: 'TT-2026-000001', kode_qr: 'TT-TT-2026-000001-DEMO9A1B2C' },
        { id_submit: 'SUB-02', id_tugas: 'TGS-02', id_mahasiswa: 'USR-MHS-02', file_jawaban_url: 'https://drive.google.com', nama_file: 'Farhan_Ringkasan_SINTA.pdf', waktu_kumpul: iso(-2) + ' 18:40', nilai_angka: null, detail_rubrik: [], feedback_privat: '', status_penilaian: 'Menunggu Penilaian', tanggal_dinilai: '', no_tanda_terima: 'TT-2026-000002', kode_qr: 'TT-TT-2026-000002-DEMO4C5D6E' }
      ],
      dispensasi: [],
      bimbingan: [
        { id_bimbingan: 'BIM-01', no_bukti_bimbingan: 'BMB/IPII/XII/2026/0001', token_verifikasi: 'TBIM-BIM-01-DEMO1001AA', id_mahasiswa: 'USR-MHS-01', tanggal_bimbingan: iso(-10), topik_bab: 'Bab I: Latar Belakang & Rumusan Masalah', catatan_mahasiswa: 'Sudah mempertajam kesenjangan riset berdasarkan 8 jurnal 5 tahun terakhir.', arahan_dosen: 'Rumusan masalah sudah tajam dan terukur. ACC lanjut ke penyusunan Bab II Tinjauan Pustaka.', status_acc: 'ACC', file_draft_url: 'https://docs.google.com', metode: 'Offline', foto_bimbingan_url: '', lampiran_dosen_url: '', lampiran_dosen_nama: '' },
        { id_bimbingan: 'BIM-02', no_bukti_bimbingan: 'BMB/IPII/XII/2026/0002', token_verifikasi: 'TBIM-BIM-02-DEMO1002BB', id_mahasiswa: 'USR-MHS-01', tanggal_bimbingan: iso(-2), topik_bab: 'Bab II: Kerangka Teori Literasi Digital', catatan_mahasiswa: 'Menambahkan sintesis model ACRL dan perbandingan riset terdahulu.', arahan_dosen: 'Tambahkan tabel pemetaan penelitian terdahulu sebelum masuk ke kerangka pikir.', status_acc: 'Revisi', file_draft_url: 'https://docs.google.com', metode: 'Online', foto_bimbingan_url: '', lampiran_dosen_url: '', lampiran_dosen_nama: '' }
      ],
      katalogHadiah: [
        { id_hadiah: 'HD-01', nama_hadiah: 'Voucher Belanja Indomaret Rp25.000', jenis: 'Voucher', nominal_poin_dibutuhkan: 250, nilai_rupiah: 25000, stok: 15, status_aktif: 'Aktif', keterangan: 'Kode e-voucher dikirim ke email atau WhatsApp mahasiswa.', gambar_url: '' },
        { id_hadiah: 'HD-02', nama_hadiah: 'Voucher Belanja Alfamart Rp25.000', jenis: 'Voucher', nominal_poin_dibutuhkan: 250, nilai_rupiah: 25000, stok: 15, status_aktif: 'Aktif', keterangan: 'Berlaku di seluruh gerai Alfamart.', gambar_url: '' },
        { id_hadiah: 'HD-03', nama_hadiah: 'Apresiasi Tunai / Transfer Rp50.000', jenis: 'Rupiah', nominal_poin_dibutuhkan: 500, nilai_rupiah: 50000, stok: 10, status_aktif: 'Aktif', keterangan: 'Transfer rekening bank atau dompet digital.', gambar_url: '' },
        { id_hadiah: 'HD-04', nama_hadiah: 'Paket Kuota Belajar 15 GB', jenis: 'Voucher', nominal_poin_dibutuhkan: 300, nilai_rupiah: 30000, stok: 12, status_aktif: 'Aktif', keterangan: 'Diisi langsung ke nomor HP yang tercantum di profil.', gambar_url: '' }
      ],
      transaksiGift: [
        { id_transaksi: 'TRX-01', id_mahasiswa: 'USR-MHS-01', jenis_transaksi: 'Gift_Dosen', jumlah_poin: 420, nilai_rupiah: 42000, id_hadiah: '', keterangan: 'Presentasi studi kasus riset kualitatif terbaik dan keaktifan diskusi kelas', status_klaim: 'Selesai', tanggal: iso(-9), kode_qr: 'GFT-TRX-01-DEMO1122AA', valid_integritas: true, catatan_audit: 'Diterbitkan langsung oleh Muhammad Alfin Ramadhan, S.IP., M.A.' },
        { id_transaksi: 'TRX-02', id_mahasiswa: 'USR-MHS-03', jenis_transaksi: 'Gift_Dosen', jumlah_poin: 790, nilai_rupiah: 79000, id_hadiah: '', keterangan: 'Capaian nilai tertinggi Kuis Sitasi & kontribusi aktif kelas', status_klaim: 'Selesai', tanggal: iso(-6), kode_qr: 'GFT-TRX-02-DEMO2233BB', valid_integritas: true, catatan_audit: 'Diterbitkan langsung oleh Muhammad Alfin Ramadhan, S.IP., M.A.' },
        { id_transaksi: 'KLM-01', id_mahasiswa: 'USR-MHS-03', jenis_transaksi: 'Tukar_Hadiah', jumlah_poin: 250, nilai_rupiah: 25000, id_hadiah: 'HD-01', keterangan: 'Penukaran Voucher Belanja Indomaret Rp25.000', status_klaim: 'Menunggu_ACC', tanggal: iso(-1), kode_qr: 'KLM-KLM-01-DEMO3344BB', valid_integritas: true, catatan_audit: 'Menunggu peninjauan asal-usul poin' }
      ],
      kasDeposit: [
        { id_deposit: 'DEP-AWAL-01', tanggal: iso(-20), jenis: 'DEPOSIT', nominal_rupiah: 1500000, kurs_per_poin: 100, setara_poin: 15000, keterangan: 'Deposit kas awal apresiasi mahasiswa Semester Ganjil 2026/2027', dibuat_oleh: 'Muhammad Alfin Ramadhan, S.IP., M.A.', bukti_url: '' }
      ],
      activityLog: [
        { id_log: 'ACT-01', waktu: iso(-1) + ' 08:30', id_user: 'USR-ADM-01', nama_user: 'Muhammad Alfin Ramadhan, S.IP., M.A.', peran: 'Admin', aksi: 'DEPOSIT_KAS_POIN', modul: 'Gift & Kas Poin', target_id: 'DEP-AWAL-01', ringkasan: 'Menyetor deposit kas Rp1.500.000 (setara 15.000 poin)', detail_perubahan: '' },
        { id_log: 'ACT-02', waktu: iso(-1) + ' 09:15', id_user: 'USR-ADM-01', nama_user: 'Muhammad Alfin Ramadhan, S.IP., M.A.', peran: 'Admin', aksi: 'ARAHAN_BIMBINGAN', modul: 'Bimbingan Skripsi', target_id: 'BIM-01', ringkasan: 'Status ACC untuk BMB/IPII/XII/2026/0001', detail_perubahan: '' }
      ],
      antreanBimbingan: [
        { id_antrean: 'ANT-' + iso(0).replace(/-/g, '') + '-001', no_antrean: 'B-001', tanggal: iso(0), sesi_jam: '10:00 - 10:30 WITA', mode: 'Offline', lokasi_atau_tautan: 'Ruang Dosen Prodi Lt. 2', id_mahasiswa: 'USR-MHS-01', topik: 'Revisi Tabel Penelitian Terdahulu Bab II', status: 'Menunggu', kode_qr: 'ANT-ANT001-DEMO7788CC', dibuat_pada: iso(0) + ' 08:15' }
      ],
      strukTemplate: [
        { id_template: 'ST-ANTREAN', kode_template: 'TIKET_ANTREAN_BIMBINGAN', nama_template: 'Tiket Antrean Bimbingan Skripsi (Offline / Online)', lebar_mm: 58, isi_template: '[C][B]{{NAMA_LMS}}\n[C]{{DOSEN_NAMA}}\n[===]\n[C]TIKET ANTREAN BIMBINGAN\n[C][BIG]{{NO_ANTREAN}}\n[---]\n[LR]Tanggal|{{TANGGAL}}\n[LR]Sesi|{{SESI_JAM}}\n[LR]Mode|{{MODE}}\n[LR]Lokasi|{{LOKASI}}\n[---]\n[L][B]Mahasiswa:\n[L]{{NAMA_MAHASISWA}} ({{NIM}})\n[L]Topik: {{TOPIK}}\n[---]\n[C]Pindai QR untuk verifikasi:\n[QR]{{KODE_QR}}\n[C]{{KODE_QR}}\n[===]\n[C]Harap hadir 10 menit sebelum sesi.' },
        { id_template: 'ST-RESI-TUGAS', kode_template: 'RESI_TUGAS', nama_template: 'Tanda Terima Pengumpulan Tugas', lebar_mm: 58, isi_template: '[C][B]{{NAMA_LMS}}\n[C]{{DOSEN_NAMA}}\n[===]\n[C][B]TANDA TERIMA TUGAS\n[LR]Nomor|{{NO_TANDA_TERIMA}}\n[LR]Waktu|{{WAKTU_KUMPUL}}\n[---]\n[L]Nama: {{NAMA_MAHASISWA}}\n[L]NIM: {{NIM}}\n[L]Tugas: {{JUDUL_TUGAS}}\n[L]Berkas: {{NAMA_FILE}}\n[---]\n[C]Verifikasi Keaslian:\n[QR]{{KODE_QR}}\n[C]{{KODE_QR}}\n[===]\n[C]Simpan sebagai bukti pengumpulan sah.' },
        { id_template: 'ST-KLAIM-GIFT', kode_template: 'BUKTI_KLAIM_GIFT', nama_template: 'Bukti Penukaran Poin & Voucher Hadiah', lebar_mm: 80, isi_template: '[C][B]{{NAMA_LMS}}\n[C]APRESIASI POIN PERKULIAHAN\n[===]\n[C][B]BUKTI PENUKARAN HADIAH\n[LR]ID Transaksi|{{ID_TRANSAKSI}}\n[LR]Tanggal|{{TANGGAL}}\n[LR]Status|{{STATUS_KLAIM}}\n[---]\n[L]Mahasiswa: {{NAMA_MAHASISWA}} ({{NIM}})\n[L]Hadiah: {{KETERANGAN}}\n[LR]Poin Ditukar|{{JUMLAH_POIN}} Poin\n[---]\n[C]Kode Verifikasi HMAC:\n[QR]{{KODE_QR}}\n[C]{{KODE_QR}}\n[===]\n[C]Tunjukkan bukti ini saat serah terima hadiah.' }
      ],
      dokumenTemplate: [
        { id_template: 'TPL-BIMBINGAN', nama_template: 'Kartu Kendali Bimbingan Skripsi Resmi', jenis_sumber: 'Bawaan_HTML', file_id_template: '', kode_surat: 'KKB', aktif: 'Aktif', skema_field: [{ key: 'NAMA_MAHASISWA', label: 'Nama Mahasiswa', tipe: 'text' }, { key: 'NIM', label: 'NIM', tipe: 'text' }, { key: 'JUDUL_SKRIPSI', label: 'Judul Skripsi', tipe: 'textarea' }, { key: 'TANGGAL_TERBIT', label: 'Tanggal Terbit', tipe: 'date', modifier: 'tanggal_panjang' }] },
        { id_template: 'TPL-SURAT-AKTIF', nama_template: 'Surat Keterangan Peserta Perkuliahan', jenis_sumber: 'Bawaan_HTML', file_id_template: '', kode_surat: 'SKP', aktif: 'Aktif', skema_field: [{ key: 'NAMA_MAHASISWA', label: 'Nama Mahasiswa', tipe: 'text' }, { key: 'NIM', label: 'NIM', tipe: 'text' }, { key: 'MATA_KULIAH', label: 'Daftar Mata Kuliah', tipe: 'text' }, { key: 'KEPERLUAN', label: 'Keperluan Surat', tipe: 'text' }, { key: 'TANGGAL_TERBIT', label: 'Tanggal Surat', tipe: 'date', modifier: 'tanggal_panjang' }] }
      ],
      dokumenResmi: [
        { id_dokumen: 'DOC-01', no_dokumen: 'KKB-2026-000001', id_template: 'TPL-BIMBINGAN', nama_dokumen: 'Kartu Kendali Bimbingan Skripsi - Nadia Putri Rahmawati', id_pemohon: 'USR-MHS-01', payload_json: JSON.stringify({ NAMA_MAHASISWA: 'Nadia Putri Rahmawati', NIM: '230101040012', JUDUL_SKRIPSI: 'Strategi Literasi Informasi Digital di Perpustakaan Perguruan Tinggi', TANGGAL_TERBIT: iso(-1) }), status: 'TERBIT', file_pdf_url: '', sha256_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', kode_qr: 'DOC-KKB-2026-000001-DEMO5566DD', dibuat_pada: iso(-2) + ' 10:00', disetujui_pada: iso(-1) + ' 09:30', catatan: 'Disahkan untuk pengajuan seminar proposal' }
      ],
      crmKontak: [
        { id_kontak: 'CRM-USR-MHS-01', id_user: 'USR-MHS-01', nama: 'Nadia Putri Rahmawati', peran: 'Mahasiswa', email: 'nadia.putri@mahasiswa.ac.id', hp_08: '085211223344', hp_62: '6285211223344', opt_out_wa: 'TIDAK', opt_out_email: 'TIDAK', diubah_pada: iso(-1) + ' 08:00' },
        { id_kontak: 'CRM-USR-ORT-01', id_user: 'USR-ORT-01', nama: 'Bapak Budi Santoso', peran: 'OrangTua', email: 'budi.santoso@email.id', hp_08: '081344556677', hp_62: '6281344556677', opt_out_wa: 'TIDAK', opt_out_email: 'TIDAK', diubah_pada: iso(-1) + ' 08:00' }
      ],
      antrianNotif: [
        { id_notif: 'NTF-01', saluran: 'EMAIL', tujuan: 'nadia.putri@mahasiswa.ac.id', subjek: 'Bukti Bimbingan Skripsi (ACC): Bab I', pesan: 'Arahan pembimbing telah tercatat.', event_key: 'bimbingan_acc', ref_id: 'BIM-01', status: 'TERKIRIM', percobaan: 1, galat_terakhir: '', dibuat_pada: iso(-10) + ' 11:00', dikirim_pada: iso(-10) + ' 11:01' }
      ],
      crmInteraksi: [],
      reminderLog: [
        { id_log: 'RL-01', tanggal: iso(-1), tipe: 'MAHASISWA_H1', id_penerima: 'USR-MHS-01', id_ref: '1 tugas', saluran: 'Email', status: 'Terkirim', waktu_kirim: iso(-1) + ' 07:00' }
      ]
    };
  }

  function loadDemoDb() {
    try {
      var raw = localStorage.getItem(DEMO_DB_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    var seed = buatSeedPratinjau();
    saveDemoDb(seed);
    return seed;
  }

  function saveDemoDb(db) {
    try { localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db)); } catch (e) {}
  }

  function resetDemoDb() {
    var seed = buatSeedPratinjau();
    saveDemoDb(seed);
    return seed;
  }

  function hitungKasLokal(db) {
    var kurs = Number((db.pengaturan && db.pengaturan.kurs_rupiah_per_poin) || 100);
    var dep = 0, cair = 0;
    (db.kasDeposit || []).forEach(function (k) {
      if (k.jenis === 'DEPOSIT') dep += Number(k.nominal_rupiah || 0);
      else if (k.jenis === 'PENCAIRAN_HADIAH') cair += Number(k.nominal_rupiah || 0);
    });
    var poinBeredar = (db.pengguna || []).filter(function (u) { return u.peran === 'Mahasiswa'; }).reduce(function (a, u) { return a + Number(u.total_poin || 0); }, 0);
    var nilaiBeredar = poinBeredar * kurs;
    return {
      total_deposit_rp: dep, total_pencairan_rp: cair, total_poin_beredar: poinBeredar,
      nilai_poin_beredar_rp: nilaiBeredar, sisa_kas_rp: Math.max(0, dep - cair - nilaiBeredar),
      kurs_per_poin: kurs, min_deposit_rp: Number((db.pengaturan && db.pengaturan.min_deposit_rupiah) || 1000000)
    };
  }

  function buatBootstrapLokal(db, user) {
    var isAdmin = user.peran === 'Admin';
    var isOrtu = user.peran === 'OrangTua';
    var targetId = isOrtu ? user.id_mahasiswa_terkait : user.id_user;

    var papanPeringkat = db.pengguna
      .filter(function (u) { return u.peran === 'Mahasiswa'; })
      .map(function (u) { return { id_user: u.id_user, nama_lengkap: u.nama_lengkap, nim_nidn: u.nim_nidn, foto_url: u.foto_url, total_poin: Number(u.total_poin || 0) }; })
      .sort(function (a, b) { return b.total_poin - a.total_poin; });

    var pengguna = isAdmin ? db.pengguna : db.pengguna.filter(function (u) {
      return u.id_user === user.id_user || u.id_user === targetId || u.peran === 'Admin';
    });

    var pengumpulan = isAdmin ? db.pengumpulan : db.pengumpulan.filter(function (k) {
      return k.id_mahasiswa === targetId;
    }).map(function (k) {
      if (!isOrtu) return k;
      var s = Object.assign({}, k);
      s.feedback_privat = '';
      return s;
    });

    return {
      user: Object.assign({}, user),
      pengaturan: Object.assign({}, db.pengaturan),
      pengguna: pengguna,
      papanPeringkat: papanPeringkat,
      mataKuliah: db.mataKuliah,
      pesertaKuliah: isAdmin ? db.pesertaKuliah : db.pesertaKuliah.filter(function (p) { return p.id_mahasiswa === targetId; }),
      sumberBelajar: db.sumberBelajar,
      presensi: isAdmin ? db.presensi : db.presensi.filter(function (p) { return p.id_mahasiswa === targetId; }),
      tugas: db.tugas,
      pengumpulan: pengumpulan,
      dispensasi: isAdmin ? db.dispensasi : db.dispensasi.filter(function (d) { return d.id_mahasiswa === targetId; }),
      bimbingan: isAdmin ? db.bimbingan : db.bimbingan.filter(function (b) { return b.id_mahasiswa === targetId; }),
      katalogHadiah: db.katalogHadiah,
      transaksiGift: isAdmin ? db.transaksiGift : db.transaksiGift.filter(function (t) { return t.id_mahasiswa === targetId; }),
      kasDeposit: isAdmin ? (db.kasDeposit || []) : [],
      ringkasanKas: hitungKasLokal(db),
      antreanBimbingan: isAdmin ? db.antreanBimbingan : db.antreanBimbingan.filter(function (a) { return a.id_mahasiswa === targetId; }),
      strukTemplate: db.strukTemplate,
      dokumenTemplate: isAdmin ? db.dokumenTemplate : [],
      dokumenResmi: isAdmin ? db.dokumenResmi : db.dokumenResmi.filter(function (d) { return d.id_pemohon === targetId && d.status === 'TERBIT'; }),
      activityLog: isAdmin ? (db.activityLog || []) : []
    };
  }

  function prosesLokalPratinjau(req) {
    var db = loadDemoDb();
    var action = req.action;
    var p = req.payload || {};
    var nowIso = new Date().toISOString().slice(0, 10);
    var nowFull = new Date().toISOString().slice(0, 16).replace('T', ' ');

    if (action === 'publikConfig') {
      var s = db.pengaturan;
      return { ok: true, data: { nama_lms: s.nama_lms, judul_lengkap: s.judul_lengkap, semester_aktif: s.semester_aktif, tahun_akademik: s.tahun_akademik, nama_dosen: s.nama_dosen, nip: s.nip, institusi: s.institusi, google_client_id: s.google_client_id, site_url: s.site_url, logo_url: s.logo_url, favicon_url: s.favicon_url, tema_primer: s.tema_primer, tema_aksen: s.tema_aksen, banner_depan_url: s.banner_depan_url, login_bg_url: s.login_bg_url, popup_front: s.popup_front } };
    }

    if (action === 'verifikasiPublik') {
      var kode = String(p.kode || '').trim().toUpperCase();
      var mhsK = db.pengguna.find(function (u) { return String(u.kode_qr_kartu || '').toUpperCase() === kode || kode.indexOf('KDM-' + String(u.nim_nidn).toUpperCase()) === 0; });
      if (mhsK && mhsK.peran === 'Mahasiswa') {
        var relMk = db.pesertaKuliah.filter(function (r) { return r.id_mahasiswa === mhsK.id_user; }).map(function (r) {
          var m = db.mataKuliah.find(function (x) { return x.id_mk === r.id_mk; });
          return m ? (m.kode_mk + ' - ' + m.nama_mk) : r.id_mk;
        });
        return { ok: true, data: { valid: true, jenis: 'Kartu Digital Mahasiswa Resmi', nomor: mhsK.nim_nidn, pemilik: mhsK.nama_lengkap + ' (' + mhsK.nim_nidn + ')', email: mhsK.email, foto_url: mhsK.foto_url, semester: db.pengaturan.semester_aktif + ' ' + db.pengaturan.tahun_akademik, mata_kuliah: relMk, dosen: db.pengaturan.nama_dosen + ' (NIP. ' + db.pengaturan.nip + ')', status: mhsK.status_aktif } };
      }
      var bimT = db.bimbingan.find(function (b) { return String(b.token_verifikasi || '').toUpperCase() === kode || String(b.no_bukti_bimbingan || '').toUpperCase() === kode; });
      if (bimT) {
        var uBim = db.pengguna.find(function (u) { return u.id_user === bimT.id_mahasiswa; });
        return { ok: true, data: { valid: true, jenis: 'Kartu Bukti Bimbingan Skripsi Resmi', nomor: bimT.no_bukti_bimbingan || bimT.id_bimbingan, token: bimT.token_verifikasi, pemilik: uBim ? (uBim.nama_lengkap + ' (' + uBim.nim_nidn + ')') : '-', judul: bimT.topik_bab, keterangan: bimT.arahan_dosen, waktu: bimT.tanggal_bimbingan + ' (' + (bimT.metode || 'Offline') + ')', dosen: db.pengaturan.nama_dosen + ' (NIP. ' + db.pengaturan.nip + ')', status: bimT.status_acc } };
      }
      var sub = db.pengumpulan.find(function (s) { return s.kode_qr === kode; });
      if (sub) {
        var uSub = db.pengguna.find(function (u) { return u.id_user === sub.id_mahasiswa; });
        return { ok: true, data: { valid: true, jenis: 'Tanda Terima Pengumpulan Tugas', nomor: sub.no_tanda_terima, pemilik: uSub ? (uSub.nama_lengkap + ' (' + uSub.nim_nidn + ')') : '-', waktu: sub.waktu_kumpul, status: sub.status_penilaian } };
      }
      var doc = db.dokumenResmi.find(function (d) { return d.kode_qr === kode; });
      if (doc) {
        return { ok: true, data: { valid: doc.status === 'TERBIT', jenis: 'Dokumen Akademik Resmi', nomor: doc.no_dokumen, judul: doc.nama_dokumen, status: doc.status, sha256: doc.sha256_hash, waktu: doc.disetujui_pada || doc.dibuat_pada } };
      }
      var ant = db.antreanBimbingan.find(function (a) { return a.kode_qr === kode; });
      if (ant) {
        var uAnt = db.pengguna.find(function (u) { return u.id_user === ant.id_mahasiswa; });
        return { ok: true, data: { valid: true, jenis: 'Tiket Antrean Bimbingan Skripsi', nomor: ant.no_antrean, pemilik: uAnt ? (uAnt.nama_lengkap + ' (' + uAnt.nim_nidn + ')') : '-', waktu: ant.tanggal + ' ' + ant.sesi_jam + ' (' + ant.mode + ')', status: ant.status } };
      }
      var trx = db.transaksiGift.find(function (t) { return t.kode_qr === kode; });
      if (trx) {
        var uTrx = db.pengguna.find(function (u) { return u.id_user === trx.id_mahasiswa; });
        return { ok: true, data: { valid: true, jenis: 'Bukti Transaksi Gift / Hadiah', nomor: trx.id_transaksi, pemilik: uTrx ? (uTrx.nama_lengkap + ' (' + uTrx.nim_nidn + ')') : '-', keterangan: trx.keterangan, waktu: trx.tanggal, status: trx.status_klaim } };
      }
      return { ok: true, data: { valid: false, pesan: 'Kode verifikasi tidak ditemukan pada Mode Pratinjau Lokal.' } };
    }

    if (action === 'login' || action === 'loginGoogle') {
      var pengenal = String(p.pengenal || p.email || 'nadia.mhs').trim().toLowerCase();
      var user = db.pengguna.find(function (u) {
        return u.username.toLowerCase() === pengenal || String(u.nim_nidn).toLowerCase() === pengenal || u.email.toLowerCase() === pengenal;
      });
      if (!user) return { ok: false, error: { code: 'LOGIN_GAGAL', message: 'Akun tidak ditemukan di Mode Pratinjau Lokal.' } };
      db.activityLog = db.activityLog || [];
      db.activityLog.unshift({ id_log: 'ACT-' + Date.now().toString().slice(-4), waktu: nowFull, id_user: user.id_user, nama_user: user.nama_lengkap, peran: user.peran, aksi: action === 'loginGoogle' ? 'LOGIN_GOOGLE' : 'LOGIN', modul: 'Otentikasi', target_id: user.id_user, ringkasan: 'Masuk ke LMS (' + user.peran + ')', detail_perubahan: '' });
      saveDemoDb(db);
      var tok = 'DEMO.' + user.id_user;
      var boot = buatBootstrapLokal(db, user);
      return { ok: true, data: { token: tok, user: user }, sesudah: boot };
    }

    var uid = String(req.token || '').replace(/^DEMO\./, '') || _uid;
    var aktif = db.pengguna.find(function (u) { return u.id_user === uid; });
    if (!aktif) return { ok: false, error: { code: 'SESI_HABIS', message: 'Silakan masuk kembali.' } };

    if (action === 'batch') {
      var resBatch = (p.reqs || []).map(function (subReq) {
        return prosesLokalPratinjau({ action: subReq.action, payload: subReq.payload, token: req.token });
      });
      return { ok: true, data: resBatch };
    }

    var data = null;
    if (action === 'bootstrap') {
      data = buatBootstrapLokal(db, aktif);
    } else if (action === 'simpanPengaturan' || action === 'simpanPopup') {
      db.pengaturan = Object.assign(db.pengaturan, p);
      db.activityLog = db.activityLog || [];
      db.activityLog.unshift({ id_log: 'ACT-' + Date.now().toString().slice(-4), waktu: nowFull, id_user: aktif.id_user, nama_user: aktif.nama_lengkap, peran: aktif.peran, aksi: action === 'simpanPopup' ? 'UBAH_POPUP' : 'UBAH_PENGATURAN', modul: 'Pengaturan Situs', target_id: 'SET-01', ringkasan: 'Memperbarui konfigurasi situs / pop-up', detail_perubahan: '' });
      data = db.pengaturan;
    } else if (action === 'daftarActivityLog') {
      data = db.activityLog || [];
    } else if (action === 'imporPenggunaMassal') {
      var masuk = 0, upd = 0;
      (p.rows || []).forEach(function (r) {
        if (!r.nama_lengkap || !r.email) return;
        var uname = String(r.username || r.nim_nidn || '').trim().toLowerCase();
        var ex = db.pengguna.find(function (u) { return u.username.toLowerCase() === uname; });
        if (ex) { Object.assign(ex, r); upd++; }
        else {
          var idNew = 'USR-' + Math.random().toString(36).slice(2, 6).toUpperCase();
          db.pengguna.push({ id_user: idNew, username: uname, nim_nidn: r.nim_nidn || uname, nama_lengkap: r.nama_lengkap, peran: r.peran || 'Mahasiswa', email: r.email, no_hp: r.no_hp || '', foto_url: '', id_mahasiswa_terkait: '', judul_skripsi: r.judul_skripsi || '', total_poin: 0, status_aktif: 'Aktif', kode_qr_kartu: 'KDM-' + (r.nim_nidn || uname) + '-DEMO' });
          masuk++;
        }
      });
      db.activityLog = db.activityLog || [];
      db.activityLog.unshift({ id_log: 'ACT-' + Date.now().toString().slice(-4), waktu: nowFull, id_user: aktif.id_user, nama_user: aktif.nama_lengkap, peran: aktif.peran, aksi: 'IMPOR_PENGGUNA', modul: 'Pengguna', target_id: 'CSV', ringkasan: 'Impor CSV: ' + masuk + ' baru, ' + upd + ' diperbarui', detail_perubahan: '' });
      data = { baru: masuk, diperbarui: upd, dilewati: 0 };
    } else if (action === 'simpanDepositPoin') {
      var nom = Number(p.nominal_rupiah || 0);
      var minD = Number(db.pengaturan.min_deposit_rupiah || 1000000);
      if (nom < minD) return { ok: false, error: { code: 'DEPOSIT_KURANG', message: 'Nominal deposit minimal Rp1.000.000.' } };
      var kurs = Number(db.pengaturan.kurs_rupiah_per_poin || 100);
      db.kasDeposit = db.kasDeposit || [];
      var depRec = { id_deposit: 'DEP-' + Date.now().toString().slice(-4), tanggal: nowIso, jenis: 'DEPOSIT', nominal_rupiah: nom, kurs_per_poin: kurs, setara_poin: Math.floor(nom / kurs), keterangan: p.keterangan || 'Deposit kas apresiasi', dibuat_oleh: aktif.nama_lengkap, bukti_url: p.bukti_url || '' };
      db.kasDeposit.unshift(depRec);
      db.activityLog = db.activityLog || [];
      db.activityLog.unshift({ id_log: 'ACT-' + Date.now().toString().slice(-4), waktu: nowFull, id_user: aktif.id_user, nama_user: aktif.nama_lengkap, peran: aktif.peran, aksi: 'DEPOSIT_KAS_POIN', modul: 'Gift & Kas Poin', target_id: depRec.id_deposit, ringkasan: 'Deposit kas Rp' + nom, detail_perubahan: '' });
      data = { deposit: depRec, ringkasanKas: hitungKasLokal(db) };
    } else if (action === 'auditPoinMahasiswa') {
      var mAu = db.pengguna.find(function (u) { return u.id_user === p.id_mahasiswa; }) || aktif;
      var trAu = db.transaksiGift.filter(function (t) { return t.id_mahasiswa === mAu.id_user; });
      var tIn = trAu.filter(function (t) { return t.jenis_transaksi === 'Gift_Dosen'; }).reduce(function (a, t) { return a + Number(t.jumlah_poin || 0); }, 0);
      var tOut = trAu.filter(function (t) { return t.jenis_transaksi !== 'Gift_Dosen' && t.status_klaim !== 'Ditolak'; }).reduce(function (a, t) { return a + Number(t.jumlah_poin || 0); }, 0);
      data = { mahasiswa: mAu, total_poin_masuk: tIn, total_poin_keluar: tOut, saldo_tercatat: Number(mAu.total_poin || 0), saldo_kalkulasi: tIn - tOut, saldo_cocok: Number(mAu.total_poin || 0) === (tIn - tOut), jumlah_anomali_hmac: 0, status_keamanan: Number(mAu.total_poin || 0) === (tIn - tOut) ? 'VALID' : 'PERLU_PERIKSA', riwayat_asal_usul: trAu, ringkasanKas: hitungKasLokal(db) };
    } else if (action === 'simpanPengguna') {
      var idU = p.id_user || ('USR-' + Date.now().toString().slice(-4));
      var idxU = db.pengguna.findIndex(function (x) { return x.id_user === idU; });
      var recU = Object.assign({ id_user: idU, total_poin: 0, status_aktif: 'Aktif', foto_url: '', judul_skripsi: '' }, idxU > -1 ? db.pengguna[idxU] : {}, p);
      if (idxU > -1) db.pengguna[idxU] = recU; else db.pengguna.push(recU);
      if (Array.isArray(p.id_mk_list)) {
        db.pesertaKuliah = db.pesertaKuliah.filter(function (r) { return r.id_mahasiswa !== idU; });
        p.id_mk_list.forEach(function (mkId) {
          db.pesertaKuliah.push({ id_relasi: 'REL-' + idU + '-' + mkId, id_mk: mkId, id_mahasiswa: idU, semester: db.pengaturan.semester_aktif + ' ' + db.pengaturan.tahun_akademik });
        });
      }
      data = recU;
    } else if (action === 'hapusPengguna') {
      db.pengguna = db.pengguna.filter(function (u) { return u.id_user !== p.id_user; });
      data = { deleted: p.id_user };
    } else if (action === 'perbaruiProfil') {
      Object.assign(aktif, { nama_lengkap: p.nama_lengkap || aktif.nama_lengkap, email: p.email || aktif.email, no_hp: p.no_hp || aktif.no_hp, judul_skripsi: p.judul_skripsi !== undefined ? p.judul_skripsi : aktif.judul_skripsi, foto_url: p.foto_url !== undefined ? p.foto_url : aktif.foto_url });
      data = aktif;
    } else if (action === 'simpanMataKuliah') {
      var idM = p.id_mk || ('MK-' + Date.now().toString().slice(-4));
      var idxM = db.mataKuliah.findIndex(function (x) { return x.id_mk === idM; });
      var recM = Object.assign({ id_mk: idM, sks: 2, ruang: '-', deskripsi: '' }, p);
      if (idxM > -1) db.mataKuliah[idxM] = recM; else db.mataKuliah.push(recM);
      data = recM;
    } else if (action === 'hapusMataKuliah') {
      db.mataKuliah = db.mataKuliah.filter(function (x) { return x.id_mk !== p.id_mk; });
      data = { deleted: p.id_mk };
    } else if (action === 'simpanSumberBelajar') {
      var idS = p.id_item || ('SB-' + Date.now().toString().slice(-4));
      var recS = Object.assign({ id_item: idS, tanggal_upload: nowIso }, p);
      var idxS = db.sumberBelajar.findIndex(function (x) { return x.id_item === idS; });
      if (idxS > -1) db.sumberBelajar[idxS] = recS; else db.sumberBelajar.unshift(recS);
      data = recS;
    } else if (action === 'hapusSumberBelajar') {
      db.sumberBelajar = db.sumberBelajar.filter(function (x) { return x.id_item !== p.id_item; });
      data = { deleted: p.id_item };
    } else if (action === 'simpanPresensiMassal') {
      db.presensi = db.presensi.filter(function (x) { return !(x.id_mk === p.id_mk && Number(x.pertemuan_ke) === Number(p.pertemuan_ke)); });
      (p.records || []).forEach(function (r) {
        db.presensi.push({ id_presensi: 'PR-' + Date.now().toString().slice(-4) + '-' + r.id_mahasiswa, id_mk: p.id_mk, pertemuan_ke: Number(p.pertemuan_ke), tanggal: p.tanggal || nowIso, id_mahasiswa: r.id_mahasiswa, status: r.status, catatan: r.catatan || '' });
      });
      data = { jumlah: (p.records || []).length };
    } else if (action === 'simpanTugas') {
      var idT = p.id_tugas || ('TGS-' + Date.now().toString().slice(-4));
      var recT = Object.assign({ id_tugas: idT, status_aktif: 'Aktif' }, p);
      var idxT = db.tugas.findIndex(function (x) { return x.id_tugas === idT; });
      if (idxT > -1) db.tugas[idxT] = recT; else db.tugas.unshift(recT);
      data = recT;
    } else if (action === 'hapusTugas') {
      db.tugas = db.tugas.filter(function (x) { return x.id_tugas !== p.id_tugas; });
      data = { deleted: p.id_tugas };
    } else if (action === 'kumpulTugas') {
      var noR = 'TT-' + nowIso.slice(0, 4) + '-' + String(db.pengumpulan.length + 1).padStart(6, '0');
      var recK = { id_submit: 'SUB-' + Date.now().toString().slice(-4), id_tugas: p.id_tugas, id_mahasiswa: aktif.id_user, file_jawaban_url: p.file_jawaban_url, nama_file: p.nama_file || 'Lampiran.pdf', waktu_kumpul: nowFull, nilai_angka: null, detail_rubrik: [], feedback_privat: '', status_penilaian: 'Menunggu Penilaian', tanggal_dinilai: '', no_tanda_terima: noR, kode_qr: 'TT-' + noR + '-DEMO' + Date.now().toString(16).slice(-4).toUpperCase() };
      db.pengumpulan = db.pengumpulan.filter(function (k) { return !(k.id_tugas === p.id_tugas && k.id_mahasiswa === aktif.id_user); });
      db.pengumpulan.push(recK);
      data = recK;
    } else if (action === 'kumpulTugasBundel') {
      var noB = 'TT-' + nowIso.slice(0, 4) + '-' + String(db.pengumpulan.length + 1).padStart(6, '0');
      var qrB = 'TT-' + noB + '-DEMO' + Date.now().toString(16).slice(-4).toUpperCase();
      (p.items || []).forEach(function (it) {
        db.pengumpulan = db.pengumpulan.filter(function (k) { return !(k.id_tugas === it.id_tugas && k.id_mahasiswa === aktif.id_user); });
        db.pengumpulan.push({ id_submit: 'SUB-' + Math.random().toString(36).slice(2, 6).toUpperCase(), id_tugas: it.id_tugas, id_mahasiswa: aktif.id_user, file_jawaban_url: it.file_jawaban_url, nama_file: it.nama_file || 'Bundel.pdf', waktu_kumpul: nowFull, nilai_angka: null, detail_rubrik: [], feedback_privat: '', status_penilaian: 'Menunggu Penilaian', tanggal_dinilai: '', no_tanda_terima: noB, kode_qr: qrB });
      });
      data = { no_tanda_terima: noB, kode_qr: qrB, jumlah: (p.items || []).length };
    } else if (action === 'nilaiTugas') {
      var targetSub = db.pengumpulan.find(function (s) { return s.id_submit === p.id_submit; });
      if (targetSub) {
        targetSub.nilai_angka = Math.round(Number(p.nilai_angka || 0));
        targetSub.detail_rubrik = p.detail_rubrik || [];
        targetSub.feedback_privat = p.feedback_privat || '';
        targetSub.status_penilaian = 'Dinilai';
        targetSub.tanggal_dinilai = nowIso;
      }
      data = targetSub;
    } else if (action === 'buatDispensasiTugas') {
      var recD = { id_dispensasi: 'DSP-' + Date.now().toString().slice(-4), id_tugas: p.id_tugas, id_mahasiswa: p.id_mahasiswa, batas_baru: p.batas_baru, alasan: p.alasan || 'Dispensasi dosen', dibuat_oleh: aktif.nama_lengkap, tanggal_buat: nowIso };
      db.dispensasi.push(recD);
      data = recD;
    } else if (action === 'hapusDispensasiTugas') {
      db.dispensasi = db.dispensasi.filter(function (d) { return d.id_dispensasi !== p.id_dispensasi; });
      data = { deleted: p.id_dispensasi };
    } else if (action === 'simpanBimbingan') {
      var idBNew = 'BIM-' + Date.now().toString().slice(-4);
      var seqB = String(db.bimbingan.length + 1).padStart(4, '0');
      var noBuktiL = String(db.pengaturan.format_nomor_bimbingan || 'BMB/IPII/{ROM}/{YYYY}/{SEQ}').replace('{ROM}', 'XII').replace('{YYYY}', nowIso.slice(0, 4)).replace('{SEQ}', seqB);
      var recB = { id_bimbingan: idBNew, no_bukti_bimbingan: noBuktiL, token_verifikasi: 'TBIM-' + idBNew + '-DEMO', id_mahasiswa: aktif.peran === 'Admin' ? p.id_mahasiswa : aktif.id_user, tanggal_bimbingan: nowIso, topik_bab: p.topik_bab, catatan_mahasiswa: p.catatan_mahasiswa, arahan_dosen: '', status_acc: 'Menunggu', file_draft_url: p.file_draft_url || '', metode: p.metode || 'Offline', foto_bimbingan_url: p.foto_bimbingan_url || '', lampiran_dosen_url: '', lampiran_dosen_nama: '' };
      db.bimbingan.unshift(recB);
      data = recB;
    } else if (action === 'arahanBimbingan') {
      var b = db.bimbingan.find(function (x) { return x.id_bimbingan === p.id_bimbingan; });
      if (b) {
        b.status_acc = p.status_acc;
        b.arahan_dosen = p.arahan_dosen;
        if (p.foto_bimbingan_url !== undefined) b.foto_bimbingan_url = p.foto_bimbingan_url;
        if (p.lampiran_dosen_url !== undefined) b.lampiran_dosen_url = p.lampiran_dosen_url;
        if (p.lampiran_dosen_nama !== undefined) b.lampiran_dosen_nama = p.lampiran_dosen_nama;
        db.antrianNotif.unshift({ id_notif: 'NTF-' + Date.now().toString().slice(-4), saluran: 'EMAIL', tujuan: 'Mahasiswa & Orang Tua', subjek: 'Bukti Bimbingan [' + (b.no_bukti_bimbingan || b.id_bimbingan) + '] (' + p.status_acc + ')', pesan: p.arahan_dosen, event_key: 'bimbingan_acc', ref_id: b.id_bimbingan, status: 'PENDING', percobaan: 0, galat_terakhir: '', dibuat_pada: nowFull, dikirim_pada: '' });
      }
      data = b;
    } else if (action === 'beriGiftPoin') {
      var mhsG = db.pengguna.find(function (u) { return u.id_user === p.id_mahasiswa; });
      var jml = Number(p.jumlah_poin || 0);
      var kasNow = hitungKasLokal(db);
      var nilaiRp = jml * kasNow.kurs_per_poin;
      if (kasNow.sisa_kas_rp < nilaiRp) return { ok: false, error: { code: 'SALDO_KAS_KURANG', message: 'Sisa kas deposit tidak mencukupi. Setor deposit minimal Rp1.000.000 dulu.' } };
      if (mhsG) mhsG.total_poin = Number(mhsG.total_poin || 0) + jml;
      var idTrx = 'TRX-' + Date.now().toString().slice(-4);
      var trxG = { id_transaksi: idTrx, id_mahasiswa: p.id_mahasiswa, jenis_transaksi: 'Gift_Dosen', jumlah_poin: jml, nilai_rupiah: nilaiRp, id_hadiah: '', keterangan: p.keterangan || 'Apresiasi', status_klaim: 'Selesai', tanggal: nowIso, kode_qr: 'GFT-' + idTrx + '-DEMO', valid_integritas: true, catatan_audit: 'Diterbitkan langsung oleh ' + aktif.nama_lengkap };
      db.transaksiGift.unshift(trxG);
      data = { transaksi: trxG, saldo_baru: mhsG ? mhsG.total_poin : 0, ringkasanKas: hitungKasLokal(db) };
    } else if (action === 'simpanHadiah') {
      var idH = p.id_hadiah || ('HD-' + Date.now().toString().slice(-4));
      var recH = Object.assign({ id_hadiah: idH, status_aktif: 'Aktif' }, p);
      var idxH = db.katalogHadiah.findIndex(function (x) { return x.id_hadiah === idH; });
      if (idxH > -1) db.katalogHadiah[idxH] = recH; else db.katalogHadiah.push(recH);
      data = recH;
    } else if (action === 'tukarHadiah') {
      var hd = db.katalogHadiah.find(function (h) { return h.id_hadiah === p.id_hadiah; });
      if (!hd || aktif.total_poin < hd.nominal_poin_dibutuhkan || hd.stok <= 0) {
        return { ok: false, error: { code: 'POIN_KURANG', message: 'Poin tidak mencukupi atau stok hadiah habis.' } };
      }
      aktif.total_poin -= hd.nominal_poin_dibutuhkan;
      hd.stok -= 1;
      var idK = 'KLM-' + Date.now().toString().slice(-4);
      var trxK = { id_transaksi: idK, id_mahasiswa: aktif.id_user, jenis_transaksi: 'Tukar_Hadiah', jumlah_poin: hd.nominal_poin_dibutuhkan, id_hadiah: hd.id_hadiah, keterangan: 'Penukaran ' + hd.nama_hadiah + (p.catatan_penyaluran ? (' (' + p.catatan_penyaluran + ')') : ''), status_klaim: 'Menunggu_ACC', tanggal: nowIso, kode_qr: 'KLM-' + idK + '-DEMO' };
      db.transaksiGift.unshift(trxK);
      data = { transaksi: trxK, saldo_baru: aktif.total_poin };
    } else if (action === 'prosesKlaimHadiah') {
      var kl = db.transaksiGift.find(function (t) { return t.id_transaksi === p.id_transaksi; });
      if (kl) {
        kl.status_klaim = p.status;
        if (p.status === 'Ditolak') {
          var m = db.pengguna.find(function (u) { return u.id_user === kl.id_mahasiswa; });
          if (m) m.total_poin += Number(kl.jumlah_poin || 0);
        }
      }
      data = kl;
    } else if (action === 'stAmbilAntrean') {
      var urut = String(db.antreanBimbingan.length + 1).padStart(3, '0');
      var idA = 'ANT-' + (p.tanggal || nowIso).replace(/-/g, '') + '-' + urut;
      var recA = { id_antrean: idA, no_antrean: 'B-' + urut, tanggal: p.tanggal || nowIso, sesi_jam: p.sesi_jam || '09:00 - 09:30 WITA', mode: p.mode || 'Offline', lokasi_atau_tautan: p.lokasi_atau_tautan || (p.mode === 'Online' ? 'Google Meet (menunggu tautan)' : 'Ruang Dosen Prodi'), id_mahasiswa: aktif.peran === 'Admin' ? p.id_mahasiswa : aktif.id_user, topik: p.topik, status: 'Menunggu', kode_qr: 'ANT-' + idA + '-DEMO', dibuat_pada: nowFull };
      db.antreanBimbingan.unshift(recA);
      data = recA;
    } else if (action === 'stUpdateAntrean') {
      var a = db.antreanBimbingan.find(function (x) { return x.id_antrean === p.id_antrean; });
      if (a) {
        if (p.status) a.status = p.status;
        if (p.lokasi_atau_tautan !== undefined) a.lokasi_atau_tautan = p.lokasi_atau_tautan;
        if (p.lampiran_dosen_url !== undefined) a.lampiran_dosen_url = p.lampiran_dosen_url;
        if (p.lampiran_dosen_nama !== undefined) a.lampiran_dosen_nama = p.lampiran_dosen_nama;
      }
      data = a;
    } else if (action === 'stSimpanTemplate') {
      var idxST = db.strukTemplate.findIndex(function (x) { return x.kode_template === p.kode_template; });
      var recST = Object.assign({ id_template: 'ST-' + Date.now().toString().slice(-4), lebar_mm: 58 }, p);
      if (idxST > -1) db.strukTemplate[idxST] = recST; else db.strukTemplate.push(recST);
      data = recST;
    } else if (action === 'deTerbitkanDokumen') {
      var tpl = db.dokumenTemplate.find(function (x) { return x.id_template === p.id_template; }) || { kode_surat: 'DOC', nama_template: 'Dokumen Resmi' };
      var noDoc = tpl.kode_surat + '-' + nowIso.slice(0, 4) + '-' + String(db.dokumenResmi.length + 1).padStart(6, '0');
      var recDoc = { id_dokumen: 'DOC-' + Date.now().toString().slice(-4), no_dokumen: noDoc, id_template: p.id_template, nama_dokumen: p.nama_dokumen || tpl.nama_template, id_pemohon: p.id_pemohon || aktif.id_user, payload_json: JSON.stringify(p.fields || {}), status: 'DRAF', file_pdf_url: '', sha256_hash: 'pratinjau_' + Date.now().toString(16), kode_qr: 'DOC-' + noDoc + '-DEMO', dibuat_pada: nowFull, disetujui_pada: '', catatan: p.catatan || '' };
      db.dokumenResmi.unshift(recDoc);
      data = recDoc;
    } else if (action === 'deSetujuiDokumen') {
      var dc = db.dokumenResmi.find(function (x) { return x.id_dokumen === p.id_dokumen; });
      if (dc) { dc.status = 'TERBIT'; dc.disetujui_pada = nowFull; }
      data = dc;
    } else if (action === 'deBatalDokumen') {
      var dcb = db.dokumenResmi.find(function (x) { return x.id_dokumen === p.id_dokumen; });
      if (dcb) dcb.status = 'BATAL';
      data = dcb;
    } else if (action === 'deSimpanTemplate') {
      var idDT = p.id_template || ('TPL-' + Date.now().toString().slice(-4));
      var recDT = Object.assign({ id_template: idDT, aktif: 'Aktif' }, p);
      db.dokumenTemplate.push(recDT);
      data = recDT;
    } else if (action === 'crmRingkasan') {
      data = { pengaturan_notif: db.pengaturan, kontak: db.crmKontak, antrean: db.antrianNotif, interaksi: db.crmInteraksi, reminder_log: db.reminderLog };
    } else if (action === 'crmSinkronKontak') {
      db.crmKontak = db.pengguna.map(function (u) { return { id_kontak: 'CRM-' + u.id_user, id_user: u.id_user, nama: u.nama_lengkap, peran: u.peran, email: u.email, hp_08: u.no_hp || '', hp_62: u.no_hp ? ('62' + u.no_hp.replace(/^0/, '')) : '', opt_out_wa: 'TIDAK', opt_out_email: 'TIDAK', diubah_pada: nowFull }; });
      data = { total_kontak: db.crmKontak.length };
    } else if (action === 'crmSetOptOut') {
      var c = db.crmKontak.find(function (x) { return x.id_kontak === p.id_kontak; });
      if (c) { c.opt_out_wa = p.opt_out_wa ? 'YA' : 'TIDAK'; c.opt_out_email = p.opt_out_email ? 'YA' : 'TIDAK'; }
      data = c;
    } else if (action === 'crmSimpanMatriks') {
      db.pengaturan.notif_email_aktif = Boolean(p.notif_email_aktif);
      db.pengaturan.notif_wa_aktif = Boolean(p.notif_wa_aktif);
      db.pengaturan.notif_matriks = p.notif_matriks || db.pengaturan.notif_matriks;
      data = db.pengaturan;
    } else if (action === 'crmKirimPesanManual') {
      (p.id_user_list || []).forEach(function (uidT) {
        var uT = db.pengguna.find(function (x) { return x.id_user === uidT; });
        if (uT) db.antrianNotif.unshift({ id_notif: 'NTF-' + Math.random().toString(36).slice(2, 6).toUpperCase(), saluran: p.saluran || 'EMAIL', tujuan: uT.email, subjek: p.subjek, pesan: p.pesan, event_key: 'manual', ref_id: uidT, status: p.kirim_langsung ? 'TERKIRIM' : 'PENDING', percobaan: 1, galat_terakhir: '', dibuat_pada: nowFull, dikirim_pada: p.kirim_langsung ? nowFull : '' });
      });
      data = { diantrekan: (p.id_user_list || []).length };
    } else if (action === 'crmProsesAntrianSekarang') {
      var n = 0;
      db.antrianNotif.forEach(function (it) { if (it.status === 'PENDING') { it.status = 'TERKIRIM'; it.dikirim_pada = nowFull; n++; } });
      data = { terkirim: n, gagal: 0, sisa_pending: 0 };
    } else if (action === 'ujiReminderManual') {
      db.reminderLog.unshift({ id_log: 'RL-' + Date.now().toString().slice(-4), tanggal: nowIso, tipe: 'UJI_MANUAL', id_penerima: aktif.id_user, id_ref: 'Simulasi pratinjau lokal', saluran: 'Email', status: 'Terkirim (Lokal)', waktu_kirim: nowFull });
      data = { tanggal: nowIso, pengingat_mahasiswa: 2, pengingat_dosen: 1 };
    } else if (action === 'laporanKustom') {
      var dari = p.dari || '2000-01-01';
      var sampai = p.sampai || '2099-12-31';
      var idMk = p.id_mk || 'Semua';
      var baris = db.pengguna.filter(function (u) { return u.peran === 'Mahasiswa'; }).map(function (st) {
        var pr = db.presensi.filter(function (x) { return x.id_mahasiswa === st.id_user && x.tanggal >= dari && x.tanggal <= sampai && (idMk === 'Semua' || x.id_mk === idMk); });
        var hdr = pr.filter(function (x) { return x.status === 'Hadir'; }).length;
        var subs = db.pengumpulan.filter(function (k) { return k.id_mahasiswa === st.id_user && k.nilai_angka !== null; });
        var avg = subs.length ? Math.round(subs.reduce(function (a, b) { return a + Number(b.nilai_angka); }, 0) / subs.length) : 0;
        var bims = db.bimbingan.filter(function (b) { return b.id_mahasiswa === st.id_user && b.tanggal_bimbingan >= dari && b.tanggal_bimbingan <= sampai; });
        return { id_user: st.id_user, nim: st.nim_nidn, nama: st.nama_lengkap, email: st.email, hadir: hdr, izin_sakit: pr.filter(function (x) { return x.status === 'Izin' || x.status === 'Sakit'; }).length, alpha: pr.filter(function (x) { return x.status === 'Alpha'; }).length, total_sesi: pr.length, pct_hadir: pr.length ? Math.round((hdr / pr.length) * 100) : 0, tugas_kumpul: subs.length, rata_nilai: avg, total_bimbingan: bims.length, bimbingan_acc: bims.filter(function (b) { return b.status_acc === 'ACC'; }).length, poin_gift: Number(st.total_poin || 0) };
      });
      data = { periode: { dari: dari, sampai: sampai, id_mk: idMk }, baris: baris };
    } else if (action === 'migrasiPindai') {
      data = { mode: 'DRY_RUN', nama_spreadsheet_lama: 'Simulasi Mode Pratinjau (hubungkan GAS untuk memindai Spreadsheet asli)', id_spreadsheet_lama: p.id_spreadsheet_lama || '-', ringkasan: [{ sheet: 'Pengguna', ditemukan: true, baris_sumber: db.pengguna.length, baris_baru: 0, baris_update: db.pengguna.length, kolom_sumber: 13 }] };
    } else if (action === 'migrasiJalankan') {
      data = { mode: 'DELTA_SYNC', nama_spreadsheet_lama: 'Simulasi Mode Pratinjau', waktu: nowFull, laporan: [{ sheet: 'Pengguna', disisip: 0, diperbarui: db.pengguna.length, dilewati: 0 }] };
    } else {
      data = { ok: true };
    }

    saveDemoDb(db);
    var resp = { ok: true, success: true, data: data };
    if (req._sesudah && req._sesudah.action === 'bootstrap') {
      resp.sesudah = buatBootstrapLokal(db, aktif);
    }
    return resp;
  }

  return {
    modeAktif: modeAktif,
    getUid: getUid,
    getToken: getToken,
    simpanSesi: simpanSesi,
    keluarSesi: keluarSesi,
    bacaBootInstan: bacaBootInstan,
    Q: Q,
    T: T,
    login: login,
    loginGoogle: loginGoogle,
    publikConfig: publikConfig,
    verifikasiPublik: verifikasiPublik,
    warmup: warmup,
    prefetch: prefetch,
    mulaiPollingAdaptif: mulaiPollingAdaptif,
    hentiPolling: hentiPolling,
    seqBerikut: seqBerikut,
    seqSekarang: seqSekarang,
    resetDemoDb: resetDemoDb
  };
})();
