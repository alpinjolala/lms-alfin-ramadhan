// Ikon SVG inline ringan tanpa ketergantungan CDN pihak ketiga.
// Seluruh ikon diberi aria-hidden="true" agar pembaca layar hanya membaca label tombol.

window.LMS_IKON = (function () {
  var PATHS = {
    home: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-6h5v6"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z"/><path d="M8 7h8"/><path d="M8 11h6"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1.5 1.5"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 1 0 5.66 5.66l1.5-1.5"/>',
    wrench: '<path d="M14.7 6.3a4.5 4.5 0 0 0-6.2 6.2L3 18l3 3 5.5-5.5a4.5 4.5 0 0 0 6.2-6.2l-2.3 2.3-2.5-2.5 1.8-2.8Z"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>',
    checkSquare: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 2.8 2.8L16.5 9"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 11h6"/><path d="M9 15h4"/>',
    cap: '<path d="m2 9 10-5 10 5-10 5-10-5Z"/><path d="M6 11v5.5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V11"/><path d="M22 9v6"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8"/><path d="M12 8v12"/><path d="M12 8H8.5a2 2 0 1 1 0-4C11 4 12 8 12 8Z"/><path d="M12 8h3.5a2 2 0 1 0 0-4C13 4 12 8 12 8Z"/>',
    chart: '<path d="M4 20h16"/><rect x="6" y="11" width="3" height="6" rx="1"/><rect x="11" y="7" width="3" height="10" rx="1"/><rect x="16" y="4" width="3" height="13" rx="1"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M3 19.5c0-3 2.7-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.5c2.2.3 4 1.8 4.5 4.5"/>',
    bell: '<path d="M6 10a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6Z"/><path d="M9.5 19a2.5 2.5 0 0 0 5 0"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><circle cx="8" cy="11.5" r="2"/><path d="M13 10h5"/><path d="M13 14h4"/>',
    printer: '<path d="M6 9V4h12v5"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v6H7z"/>',
    qr: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><path d="M15 15h2v2h-2zM19 15h2v2h-2zM15 19h2v2h-2zM19 19h2v2h-2zM11 7h2M11 11h2M11 15h2"/>',
    shield: '<path d="M12 3 4.5 6v6c0 4.5 3.1 7.8 7.5 9 4.4-1.2 7.5-4.5 7.5-9V6L12 3Z"/><path d="m9 12 2 2 4-4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
    menu: '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>',
    close: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    download: '<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M4 19h16"/>',
    upload: '<path d="M12 16V5"/><path d="m7.5 9.5 4.5-4.5 4.5 4.5"/><path d="M4 19h16"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 1 1 8 0v3"/>',
    ticket: '<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7Z"/><path d="M10 7v10"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c0-3.5 3.4-6 7.5-6s7.5 2.5 7.5 6"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2 5.3"/><path d="M20 4v7h-7"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
    database: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
    arrowUp: '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    barcode: '<path d="M3 5v14M6 5v14M10 5v14M13 5v14M17 5v14M20 5v14"/>',
    activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 12h5v3h-5a1.5 1.5 0 0 1 0-3Z"/><path d="M6 6V4h11"/>',
    megaphone: '<path d="m3 11 14-5v12L3 13v-2Z"/><path d="M17 9a3 3 0 0 1 0 6"/><path d="M7 14v5"/>',
    paperclip: '<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 1 1-2.8-2.8l8.5-8.5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/>',
    panelLeft: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>'
  };

  function svg(nama, cls) {
    var d = PATHS[nama] || PATHS.file;
    var c = cls ? ' class="' + cls + '"' : '';
    return '<svg' + c + ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  }

  // Emblem monogram geometris bersih sesuai arah merek (Biru + Biru Muda + Kuning + Hijau).
  function emblemAkademik(ukuran) {
    var sz = ukuran || 40;
    return '<svg class="brand-emblem" width="' + sz + '" height="' + sz + '" viewBox="0 0 44 44" fill="none" aria-hidden="true">' +
      '<rect width="44" height="44" rx="11" fill="#1E40AF"/>' +
      '<rect x="4" y="34" width="22" height="4" rx="2" fill="#38BDF8"/>' +
      '<rect x="28" y="34" width="12" height="4" rx="2" fill="#FACC15"/>' +
      '<path d="M10 28V14l6 8 6-8v14" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M26 28l4.5-14L35 28M27.6 23.5h5.8" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';
  }

  // Avatar inisial lokal (R-23) untuk mahasiswa/dosen/orang tua yang belum mengunggah foto asli.
  function avatarInisial(nama, peran) {
    var kata = String(nama || 'U').trim().split(/\s+/).filter(Boolean);
    var inisial = (kata[0] ? kata[0].charAt(0) : 'U') + (kata[1] ? kata[1].charAt(0) : '');
    inisial = inisial.toUpperCase();
    var bg = peran === 'Admin' ? '#1E40AF' : (peran === 'OrangTua' ? '#166534' : '#0369A1');
    var accent = peran === 'Admin' ? '#FACC15' : '#38BDF8';
    var markup = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">' +
      '<rect width="96" height="96" rx="24" fill="' + bg + '"/>' +
      '<rect x="0" y="84" width="96" height="12" fill="' + accent + '"/>' +
      '<text x="48" y="54" text-anchor="middle" dominant-baseline="central" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="34" font-weight="700">' + inisial + '</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(markup);
  }

  return { svg: svg, emblemAkademik: emblemAkademik, avatarInisial: avatarInisial };
})();
