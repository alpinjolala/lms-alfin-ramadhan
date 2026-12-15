// Generator QR Code standar ISO/IEC 18004 (Byte mode, ECC Level M, Versi 1-10)
// dan Barcode Code128-B murni tanpa CDN eksternal.
// Menghasilkan matriks QR valid yang dapat langsung dipindai kamera ponsel.

window.LMS_QR = (function () {
  // Tabel GF(256) dengan polinomial primitif 0x11D untuk Reed-Solomon QR Code.
  var EXP = new Array(512);
  var LOG = new Array(256);
  (function initGF() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11D;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(deg) {
    var poly = [1];
    for (var i = 0; i < deg; i++) {
      var next = new Array(poly.length + 1).fill(0);
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsCompute(data, ecLen) {
    var gen = rsGenerator(ecLen);
    var res = new Array(ecLen).fill(0);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ res[0];
      res.shift();
      res.push(0);
      if (factor !== 0) {
        for (var j = 0; j < ecLen; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  // Spesifikasi ECC Level M untuk Versi 1..10: [totalDataCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignmentCenters]
  var VER_M = {
    1:  [16,  10, 1, 16, 0, 0, []],
    2:  [28,  16, 1, 28, 0, 0, [6, 18]],
    3:  [44,  26, 1, 44, 0, 0, [6, 22]],
    4:  [64,  18, 2, 32, 0, 0, [6, 26]],
    5:  [86,  24, 2, 43, 0, 0, [6, 30]],
    6:  [108, 16, 4, 27, 0, 0, [6, 34]],
    7:  [124, 18, 4, 31, 0, 0, [6, 22, 38]],
    8:  [154, 22, 2, 38, 2, 39, [6, 24, 42]],
    9:  [182, 22, 3, 36, 2, 37, [6, 26, 46]],
    10: [216, 26, 4, 43, 1, 44, [6, 28, 50]]
  };

  // Informasi versi 18-bit BCH untuk versi 7..10.
  var VER_BITS = { 7: 0x07C94, 8: 0x085BC, 9: 0x09A99, 10: 0x0A4D3 };

  // Format bits (ECC Level M = 00) untuk mask 0..7 sesudah XOR 0x5412.
  var FMT_M = [0x5412, 0x5125, 0x5E7C, 0x5B4B, 0x45F9, 0x40CE, 0x4F97, 0x4AA0];

  function utf8Bytes(str) {
    var out = [];
    var s = String(str || '');
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) { out.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F)); }
      else { out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F)); }
    }
    return out;
  }

  function pilihVersi(byteLen) {
    for (var v = 1; v <= 10; v++) {
      var hdrBits = 4 + (v <= 9 ? 8 : 16);
      var capBytes = VER_M[v][0];
      if (Math.ceil((hdrBits + byteLen * 8) / 8) <= capBytes) return v;
    }
    return 10;
  }

  function buatCodewords(bytes, ver) {
    var spec = VER_M[ver];
    var totalData = spec[0];
    var ecLen = spec[1];
    var g1Count = spec[2], g1Len = spec[3], g2Count = spec[4], g2Len = spec[5];
    var bits = [];

    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    }

    // Mode Byte (0100) + panjang byte
    var maxBytes = totalData - (ver <= 9 ? 2 : 3);
    var clipped = bytes.slice(0, Math.max(1, maxBytes));
    pushBits(0x4, 4);
    pushBits(clipped.length, ver <= 9 ? 8 : 16);
    for (var i = 0; i < clipped.length; i++) pushBits(clipped[i], 8);

    // Terminator maksimal 4 bit nol lalu pad ke batas byte
    var term = Math.min(4, totalData * 8 - bits.length);
    for (var t = 0; t < term; t++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    var dataCW = [];
    for (var b = 0; b < bits.length; b += 8) {
      var val = 0;
      for (var k = 0; k < 8; k++) val = (val << 1) | bits[b + k];
      dataCW.push(val);
    }
    var padToggle = 0;
    while (dataCW.length < totalData) {
      dataCW.push(padToggle % 2 === 0 ? 0xEC : 0x11);
      padToggle++;
    }

    // Pisahkan blok dan hitung Reed-Solomon per blok, lalu interleave.
    var blocks = [];
    var ecs = [];
    var offset = 0;
    for (var b1 = 0; b1 < g1Count; b1++) {
      var blk = dataCW.slice(offset, offset + g1Len);
      offset += g1Len;
      blocks.push(blk);
      ecs.push(rsCompute(blk, ecLen));
    }
    for (var b2 = 0; b2 < g2Count; b2++) {
      var blk2 = dataCW.slice(offset, offset + g2Len);
      offset += g2Len;
      blocks.push(blk2);
      ecs.push(rsCompute(blk2, ecLen));
    }

    var finalCW = [];
    var maxData = Math.max(g1Len, g2Len);
    for (var di = 0; di < maxData; di++) {
      for (var bi = 0; bi < blocks.length; bi++) {
        if (di < blocks[bi].length) finalCW.push(blocks[bi][di]);
      }
    }
    for (var ei = 0; ei < ecLen; ei++) {
      for (var ebi = 0; ebi < ecs.length; ebi++) finalCW.push(ecs[ebi][ei]);
    }
    return finalCW;
  }

  function buatMatriks(teks) {
    var bytes = utf8Bytes(teks || 'LMS-ALFIN');
    var ver = pilihVersi(bytes.length);
    var size = ver * 4 + 17;
    var cw = buatCodewords(bytes, ver);

    var mod = [];
    var isFunc = [];
    for (var r = 0; r < size; r++) {
      mod.push(new Array(size).fill(0));
      isFunc.push(new Array(size).fill(false));
    }

    function setFunc(r, c, val) {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mod[r][c] = val ? 1 : 0;
      isFunc[r][c] = true;
    }

    function drawFinder(r0, c0) {
      for (var dr = -1; dr <= 7; dr++) {
        for (var dc = -1; dc <= 7; dc++) {
          var r = r0 + dr, c = c0 + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          var inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          var dark = inOuter && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFunc(r, c, dark);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (var i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Alignment patterns
    var centers = VER_M[ver][6];
    for (var a = 0; a < centers.length; a++) {
      for (var b = 0; b < centers.length; b++) {
        var cr = centers[a], cc = centers[b];
        if ((cr === 6 && cc === 6) || (cr === 6 && cc === size - 7) || (cr === size - 7 && cc === 6)) continue;
        for (var dr = -2; dr <= 2; dr++) {
          for (var dc = -2; dc <= 2; dc++) {
            var d = Math.max(Math.abs(dr), Math.abs(dc));
            setFunc(cr + dr, cc + dc, d !== 1);
          }
        }
      }
    }

    // Reserve format info + dark module
    for (var f = 0; f <= 8; f++) {
      if (f !== 6) { setFunc(8, f, false); setFunc(f, 8, false); }
    }
    for (var f2 = size - 8; f2 < size; f2++) {
      setFunc(8, f2, false);
      setFunc(f2, 8, false);
    }
    setFunc(size - 8, 8, true);

    // Version info bits untuk versi >= 7
    if (ver >= 7 && VER_BITS[ver]) {
      var vb = VER_BITS[ver];
      for (var vi = 0; vi < 18; vi++) {
        var bit = ((vb >> vi) & 1) === 1;
        var vr = Math.floor(vi / 3);
        var vc = size - 11 + (vi % 3);
        setFunc(vr, vc, bit);
        setFunc(vc, vr, bit);
      }
    }

    // Letakkan bit data secara zig-zag dari kanan bawah
    var bitIdx = 0;
    var totalBits = cw.length * 8;
    for (var col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      var upward = ((size - 1 - col) >> 1) % 2 === 0;
      for (var step = 0; step < size; step++) {
        var row = upward ? (size - 1 - step) : step;
        for (var dx = 0; dx < 2; dx++) {
          var cc2 = col - dx;
          if (!isFunc[row][cc2]) {
            var bitVal = 0;
            if (bitIdx < totalBits) {
              bitVal = (cw[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            mod[row][cc2] = bitVal;
          }
        }
      }
    }

    function applyMask(m) {
      var g = mod.map(function (row) { return row.slice(); });
      for (var r = 0; r < size; r++) {
        for (var c = 0; c < size; c++) {
          if (isFunc[r][c]) continue;
          var flip = false;
          if (m === 0) flip = (r + c) % 2 === 0;
          else if (m === 1) flip = r % 2 === 0;
          else if (m === 2) flip = c % 3 === 0;
          else if (m === 3) flip = (r + c) % 3 === 0;
          else if (m === 4) flip = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
          else if (m === 5) flip = ((r * c) % 2 + (r * c) % 3) === 0;
          else if (m === 6) flip = (((r * c) % 2 + (r * c) % 3) % 2) === 0;
          else flip = (((r + c) % 2 + (r * c) % 3) % 2) === 0;
          if (flip) g[r][c] ^= 1;
        }
      }
      // Tulis format bits untuk mask terpilih
      var fmt = FMT_M[m];
      for (var fi = 0; fi < 15; fi++) {
        var fb = (fmt >> fi) & 1;
        // Sisi kiri atas
        if (fi < 6) g[fi][8] = fb;
        else if (fi < 8) g[fi + 1][8] = fb;
        else g[size - 15 + fi][8] = fb;
        // Sisi horizontal
        if (fi < 8) g[8][size - 1 - fi] = fb;
        else if (fi < 9) g[8][15 - fi] = fb;
        else g[8][14 - fi] = fb;
      }
      g[size - 8][8] = 1;
      return g;
    }

    function penalty(g) {
      var score = 0;
      for (var r = 0; r < size; r++) {
        var runR = 1, runC = 1;
        for (var c = 1; c < size; c++) {
          if (g[r][c] === g[r][c - 1]) { runR++; if (runR === 5) score += 3; else if (runR > 5) score++; }
          else runR = 1;
          if (g[c][r] === g[c - 1][r]) { runC++; if (runC === 5) score += 3; else if (runC > 5) score++; }
          else runC = 1;
        }
      }
      var dark = 0;
      for (var y = 0; y < size; y++) {
        for (var x = 0; x < size; x++) {
          if (g[y][x]) dark++;
          if (y < size - 1 && x < size - 1) {
            var v = g[y][x];
            if (v === g[y][x + 1] && v === g[y + 1][x] && v === g[y + 1][x + 1]) score += 3;
          }
        }
      }
      var ratio = Math.abs((dark * 100) / (size * size) - 50);
      score += Math.floor(ratio / 5) * 10;
      return score;
    }

    var bestGrid = null;
    var bestScore = Infinity;
    for (var m = 0; m < 8; m++) {
      var cand = applyMask(m);
      var sc = penalty(cand);
      if (sc < bestScore) { bestScore = sc; bestGrid = cand; }
    }
    return bestGrid;
  }

  function svg(teks, ukuranPx) {
    var sz = ukuranPx || 128;
    var grid = buatMatriks(teks);
    var n = grid.length;
    var quiet = 4;
    var total = n + quiet * 2;
    var rects = [];
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        if (grid[y][x]) {
          rects.push('<rect x="' + (x + quiet) + '" y="' + (y + quiet) + '" width="1" height="1" fill="#0F172A"/>');
        }
      }
    }
    var safeAlt = String(teks || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + sz + '" height="' + sz + '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges" role="img" aria-label="QR Code ' + safeAlt + '">' +
      '<rect width="' + total + '" height="' + total + '" fill="#FFFFFF"/>' +
      rects.join('') + '</svg>';
  }

  function drawToCanvas(ctx, teks, x, y, sizePx) {
    var grid = buatMatriks(teks);
    var n = grid.length;
    var quiet = 4;
    var total = n + quiet * 2;
    var cell = sizePx / total;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, sizePx, sizePx);
    ctx.fillStyle = '#0F172A';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (grid[r][c]) {
          ctx.fillRect(x + (c + quiet) * cell, y + (r + quiet) * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
  }

  // Generator Barcode Code128-B murni (ASCII 32..126) untuk label cetak NIM, berkas & tiket.
  var C128_PAT = [
    '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
    '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
    '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
    '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
    '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
    '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
    '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
    '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
    '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
    '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
    '114131','311141','411131','211412','211214','211232','2331112'
  ];

  function code128Svg(teks, tinggiPx) {
    var clean = String(teks || 'LMS-ALFIN').replace(/[^\x20-\x7E]/g, '').slice(0, 40) || 'LMS';
    var codes = [104]; // Start Code B
    var sum = 104;
    for (var i = 0; i < clean.length; i++) {
      var v = clean.charCodeAt(i) - 32;
      codes.push(v);
      sum += v * (i + 1);
    }
    codes.push(sum % 103);
    codes.push(106); // Stop

    var h = tinggiPx || 54;
    var x = 10;
    var bars = [];
    for (var c = 0; c < codes.length; c++) {
      var pat = C128_PAT[codes[c]];
      for (var p = 0; p < pat.length; p++) {
        var w = Number(pat.charAt(p)) * 2;
        if (p % 2 === 0) bars.push('<rect x="' + x + '" y="4" width="' + w + '" height="' + h + '" fill="#0F172A"/>');
        x += w;
      }
    }
    var totalW = x + 10;
    var safeText = clean.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="' + (h + 24) + '" viewBox="0 0 ' + totalW + ' ' + (h + 24) + '" role="img" aria-label="Barcode Code128 ' + safeText + '">' +
      '<rect width="' + totalW + '" height="' + (h + 24) + '" fill="#FFFFFF"/>' +
      bars.join('') +
      '<text x="' + (totalW / 2) + '" y="' + (h + 19) + '" text-anchor="middle" fill="#0F172A" font-family="monospace" font-size="12" font-weight="700">' + safeText + '</text>' +
      '</svg>';
  }

  return {
    buatMatriks: buatMatriks,
    svg: svg,
    drawToCanvas: drawToCanvas,
    code128Svg: code128Svg
  };
})();
