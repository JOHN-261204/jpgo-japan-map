// JPGO v39 Feature Module: #1 IG Story Battle Report Poster + Pure-JS QR Code Encoder + #9 Conquest PNG Card
(() => {
  "use strict";

  function getApp() {
    return window.JPGO_APP || {};
  }

  // ============================================================
  // 🔳 Pure-JS QR Code Generator (Byte mode, EC Level L, Versions 1..10)
  // Zero external libraries, 100% offline-capable & scannable.
  // ============================================================
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeEc(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  // [totalDataCodewords, ecPerBlock, g1Blocks, g1DataLen, g2Blocks, g2DataLen] for EC Level L
  const QR_VER_L = [
    null,
    [19, 7, 1, 19, 0, 0],
    [34, 10, 1, 34, 0, 0],
    [55, 15, 1, 55, 0, 0],
    [80, 20, 1, 80, 0, 0],
    [108, 26, 1, 108, 0, 0],
    [136, 18, 2, 68, 0, 0],
    [156, 20, 2, 78, 0, 0],
    [194, 24, 2, 97, 0, 0],
    [232, 30, 2, 116, 0, 0],
    [274, 18, 2, 68, 2, 69],
  ];

  const ALIGN_POS = [
    null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
  ];

  // Precomputed 15-bit format strings for EC Level L (01) + masks 0..7, BCH + XOR 0x5412
  const FORMAT_BITS_L = [
    0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
  ];

  // 18-bit version info for versions 7..10
  const VERSION_BITS = {
    7: 0x07c94, 8: 0x085bc, 9: 0x09a99, 10: 0x0a4d3,
  };

  function utf8Bytes(str) {
    if (typeof TextEncoder === "function") return Array.from(new TextEncoder().encode(str));
    const s = unescape(encodeURIComponent(str));
    return Array.from(s, ch => ch.charCodeAt(0));
  }

  function encodeQrCodewords(bytes, version) {
    const spec = QR_VER_L[version];
    const totalData = spec[0];
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, version >= 10 ? 16 : 8);
    bytes.forEach(b => pushBits(b, 8));
    const maxBits = totalData * 8;
    const term = Math.min(4, maxBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      data.push(byte);
    }
    const pads = [0xec, 0x11];
    let pIdx = 0;
    while (data.length < totalData) data.push(pads[pIdx++ & 1]);

    // Split into RS blocks & interleave
    const [, ecLen, g1B, g1Len, g2B, g2Len] = spec;
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < g1B; i++) {
      const blk = Uint8Array.from(data.slice(offset, offset + g1Len));
      offset += g1Len;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeEc(blk, ecLen));
    }
    for (let i = 0; i < g2B; i++) {
      const blk = Uint8Array.from(data.slice(offset, offset + g2Len));
      offset += g2Len;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeEc(blk, ecLen));
    }
    const finalBytes = [];
    const maxDataLen = Math.max(g1Len, g2Len);
    for (let i = 0; i < maxDataLen; i++) {
      dataBlocks.forEach(blk => { if (i < blk.length) finalBytes.push(blk[i]); });
    }
    for (let i = 0; i < ecLen; i++) {
      ecBlocks.forEach(blk => finalBytes.push(blk[i]));
    }
    return finalBytes;
  }

  function generateQrMatrix(text) {
    let bytes = utf8Bytes(String(text || ""));
    let version = 1;
    while (version <= 10) {
      const cap = QR_VER_L[version][0] - (version >= 10 ? 3 : 2);
      if (bytes.length <= cap) break;
      version++;
    }
    if (version > 10) {
      version = 10;
      bytes = bytes.slice(0, QR_VER_L[10][0] - 3);
    }

    const size = version * 4 + 17;
    const grid = Array.from({ length: size }, () => new Array(size).fill(null));
    const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));

    const setMod = (r, c, val, fn = true) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        grid[r][c] = Boolean(val);
        if (fn) isFunc[r][c] = true;
      }
    };

    const drawFinder = (sr, sc) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setMod(sr + r, sc + c, inOuter && (border || center), true);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setMod(6, i, i % 2 === 0, true);
      setMod(i, 6, i % 2 === 0, true);
    }

    // Alignment patterns
    const aligns = ALIGN_POS[version];
    for (const ar of aligns) {
      for (const ac of aligns) {
        if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            const on = Math.max(Math.abs(r), Math.abs(c)) !== 1;
            setMod(ar + r, ac + c, on, true);
          }
        }
      }
    }

    // Reserve format info + dark module
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) setMod(8, i, false, true);
      if (!isFunc[i][8]) setMod(i, 8, false, true);
    }
    for (let i = 0; i < 8; i++) {
      setMod(8, size - 1 - i, false, true);
      if (i < 7) setMod(size - 1 - i, 8, false, true);
    }
    setMod(4 * version + 9, 8, true, true);

    // Reserve & place version info for V7+
    if (version >= 7) {
      const vb = VERSION_BITS[version];
      for (let i = 0; i < 18; i++) {
        const bit = Boolean((vb >>> i) & 1);
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        setMod(r, c, bit, true);
        setMod(c, r, bit, true);
      }
    }

    // Data placement zig-zag
    const codewords = encodeQrCodewords(bytes, version);
    const bitStream = [];
    codewords.forEach(cw => {
      for (let i = 7; i >= 0; i--) bitStream.push(Boolean((cw >>> i) & 1));
    });

    let bitIdx = 0;
    let up = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let i = 0; i < size; i++) {
        const r = up ? size - 1 - i : i;
        for (let lr = 0; lr < 2; lr++) {
          const c = right - lr;
          if (!isFunc[r][c]) {
            grid[r][c] = bitIdx < bitStream.length ? bitStream[bitIdx++] : false;
          }
        }
      }
      up = !up;
    }

    // Apply mask 0 (simple, reliable & fast; test standard 4 masks for clean balance)
    const maskFns = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (_, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
    ];
    let bestGrid = null;
    let bestScore = Infinity;

    for (let m = 0; m < maskFns.length; m++) {
      const cand = grid.map(row => row.slice());
      const fn = maskFns[m];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && fn(r, c)) cand[r][c] = !cand[r][c];
        }
      }
      // Write format info for EC L + mask m
      const fb = FORMAT_BITS_L[m];
      for (let i = 0; i <= 5; i++) cand[8][i] = Boolean((fb >>> (14 - i)) & 1);
      cand[8][7] = Boolean((fb >>> 8) & 1);
      cand[8][8] = Boolean((fb >>> 7) & 1);
      cand[7][8] = Boolean((fb >>> 6) & 1);
      for (let i = 0; i <= 5; i++) cand[5 - i][8] = Boolean((fb >>> (5 - i)) & 1);
      for (let i = 0; i <= 7; i++) cand[8][size - 1 - i] = Boolean((fb >>> i) & 1);
      for (let i = 0; i <= 6; i++) cand[size - 1 - i][8] = Boolean((fb >>> (14 - i)) & 1);

      // Quick penalty score (run lengths)
      let pen = 0;
      for (let r = 0; r < size; r++) {
        let run = 1;
        for (let c = 1; c < size; c++) {
          if (cand[r][c] === cand[r][c - 1]) { run++; if (run === 5) pen += 3; else if (run > 5) pen++; }
          else run = 1;
        }
      }
      for (let c = 0; c < size; c++) {
        let run = 1;
        for (let r = 1; r < size; r++) {
          if (cand[r][c] === cand[r - 1][c]) { run++; if (run === 5) pen += 3; else if (run > 5) pen++; }
          else run = 1;
        }
      }
      if (pen < bestScore) { bestScore = pen; bestGrid = cand; }
    }
    return bestGrid;
  }

  function drawQrOnCanvas(ctx, text, x, y, sizePx) {
    const mat = generateQrMatrix(text);
    const n = mat.length;
    const quiet = 4;
    const mod = sizePx / (n + quiet * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, sizePx, sizePx);
    ctx.fillStyle = "#0f172a";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c]) {
          ctx.fillRect(
            Math.floor(x + (c + quiet) * mod),
            Math.floor(y + (r + quiet) * mod),
            Math.ceil(mod),
            Math.ceil(mod)
          );
        }
      }
    }
  }

  // ============================================================
  // 🎨 Themes & Copy Helpers
  // ============================================================
  function getThemePalette(pace) {
    const p = Number(pace || 10);
    if (p >= 30) {
      return { bg1: "#4c0519", bg2: "#990018", bg3: "#ff1e42", card: "rgba(255,255,255,0.12)", accent: "#fecdd3", text: "#ffffff", badgeBg: "#ff002b", label: "影分身・瞬移模式" };
    }
    if (p >= 20) {
      return { bg1: "#7c2d12", bg2: "#c2410c", bg3: "#f59e0b", card: "rgba(255,255,255,0.13)", accent: "#fde68a", text: "#ffffff", badgeBg: "#ea580c", label: "GIGACHAD 甲亢模式" };
    }
    if (p === 10 || p === 15) {
      return { bg1: "#1c2511", bg2: "#36441d", bg3: "#4b5320", card: "rgba(247,250,232,0.11)", accent: "#bef264", text: "#f7fae8", badgeBg: "#4d7c0f", label: p === 15 ? "調查兵團 M-65" : "特種兵行軍 M-65" };
    }
    if (p <= 2) {
      return { bg1: "#1e3a5f", bg2: "#334e73", bg3: "#0284c7", card: "rgba(255,255,255,0.13)", accent: "#bae6fd", text: "#ffffff", badgeBg: "#0284c7", label: "廢人／無障礙慢活" };
    }
    return { bg1: "#0f172a", bg2: "#312e81", bg3: "#0284c7", card: "rgba(255,255,255,0.11)", accent: "#38bdf8", text: "#ffffff", badgeBg: "#4f46e5", label: "JPGO 黃金平衡版" };
  }

  function getRoastLine(avgStops, totalKm, kneeScore) {
    if (avgStops >= 24) return "「這不是旅遊，是忍術分身壓力測試。」";
    if (avgStops >= 18) return "「甲亢哥本人看到這份課表都要喝水。」";
    if (avgStops >= 13) return "「心臟獻出來！連巨人追都追不上你們。」";
    if (avgStops >= 9) return "「膝蓋已遞交離職信，請自備撒隆巴斯。」";
    if (avgStops <= 2) return "「真正的旅遊哲學：飯店床鋪才是主線任務。」";
    if (kneeScore >= 75) return `「全趟狂飆 ${totalKm.toFixed(0)} km，友誼存活率請自行投保。」`;
    return "「節奏剛好，不負此行，吃飽睡好拍滿！」";
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function downloadDataUrl(dataUrl, fileName) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = fileName;
    a.click();
  }

  async function shareCanvasOrDownload(canvas, fileName, titleText) {
    try {
      if (typeof canvas.toBlob === "function" && navigator.canShare) {
        const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
        if (blob && typeof File === "function") {
          const file = new File([blob], fileName, { type: "image/png" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ title: titleText, files: [file] });
            return;
          }
        }
      }
    } catch {}
    downloadDataUrl(canvas.toDataURL("image/png"), fileName);
  }

  function buildPosterCanvas(plan) {
    const app = getApp();
    const W = 1080;
    const H = 1920;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const days = plan.days || [];
    const nDays = days.length;
    const allStops = days.flat().map(id => app.placeById?.get(id)).filter(Boolean);
    const totalStops = allStops.length;
    let totalKm = 0;
    days.forEach((_, idx) => {
      const m = app.planDayMetrics?.get(idx);
      if (m && Number.isFinite(m.totalKm)) totalKm += m.totalKm;
      else {
        const ds = days[idx].map(id => app.placeById?.get(id)).filter(Boolean);
        for (let i = 0; i < ds.length - 1; i++) totalKm += (app.haversineKm?.(ds[i].lat, ds[i].lng, ds[i + 1].lat, ds[i + 1].lng) || 0) * 1.25;
      }
    });
    const avgStops = nDays ? totalStops / nDays : 0;
    const estDailySteps = Math.round(Math.min(48000, Math.max(2800, avgStops * 2600 + (totalKm / Math.max(1, nDays)) * 180)));
    const kneeScore = Math.max(5, Math.min(100, Math.round(estDailySteps / 340)));
    const pal = getThemePalette(app.state?.planPace || Math.round(avgStops));

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, pal.bg1);
    bg.addColorStop(0.55, pal.bg2);
    bg.addColorStop(1, pal.bg3);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle diagonal tactical grid
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 2;
    for (let x = -H; x < W + H; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H * 0.45, H);
      ctx.stroke();
    }

    // Header badge
    ctx.fillStyle = pal.badgeBg;
    roundRect(ctx, 64, 68, 430, 56, 28);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 26px 'Segoe UI','Microsoft JhengHei','PingFang TC',sans-serif";
    ctx.fillText(`🇯🇵 JPGO · ${pal.label}`, 92, 105);

    // Trip Title
    const tripTitle = (document.getElementById("tripTitleInput")?.value || "").trim() || plan.title || "日本玩爆行程戰報";
    ctx.fillStyle = pal.text;
    ctx.font = "900 62px 'Segoe UI','Microsoft JhengHei','PingFang TC',sans-serif";
    ctx.fillText(tripTitle.slice(0, 16), 64, 212);

    const startDate = app.state?.planStartDate || "";
    ctx.fillStyle = pal.accent;
    ctx.font = "700 30px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText(`${startDate ? `出發日 ${startDate} · ` : ""}${nDays} 天 ${totalStops} 站`, 64, 266);

    // Mini route silhouette map card
    const mapX = 64, mapY = 304, mapW = W - 128, mapH = 490;
    ctx.fillStyle = pal.card;
    roundRect(ctx, mapX, mapY, mapW, mapH, 32);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();

    if (allStops.length > 0) {
      let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
      allStops.forEach(p => {
        if (p.lat < minLat) minLat = p.lat;
        if (p.lat > maxLat) maxLat = p.lat;
        if (p.lng < minLng) minLng = p.lng;
        if (p.lng > maxLng) maxLng = p.lng;
      });
      const pad = 64;
      const latSpan = Math.max(0.02, maxLat - minLat);
      const lngSpan = Math.max(0.02, maxLng - minLng);
      const scale = Math.min((mapW - pad * 2) / lngSpan, (mapH - pad * 2) / latSpan);
      const ox = mapX + (mapW - lngSpan * scale) / 2;
      const oy = mapY + (mapH - latSpan * scale) / 2;
      const ptXY = p => [ox + (p.lng - minLng) * scale, oy + (maxLat - p.lat) * scale];

      const dayColors = app.PLAN_DAY_COLORS || ["#38bdf8", "#fb923c", "#4ade80", "#c084fc", "#fb7185", "#2dd4bf"];
      days.forEach((dIds, idx) => {
        const ds = dIds.map(id => app.placeById?.get(id)).filter(Boolean);
        if (ds.length === 0) return;
        const c = dayColors[idx % dayColors.length];
        ctx.strokeStyle = c;
        ctx.lineWidth = 8;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();
        ds.forEach((p, i) => {
          const [px, py] = ptXY(p);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();

        ds.forEach((p, i) => {
          const [px, py] = ptXY(p);
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(px, py, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(px, py, 8, 0, Math.PI * 2);
          ctx.fill();
          if (i === 0 && ds.length > 0) {
            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 20px 'Segoe UI',sans-serif";
            ctx.fillText(`D${idx + 1}`, px + 14, py + 7);
          }
        });
      });
    }

    // 4 KPI Cards
    const kpis = [
      { lbl: "總行程天數", val: `${nDays} 天` },
      { lbl: "總距離估算", val: `${totalKm.toFixed(1)} km` },
      { lbl: "預估日均步數", val: `${estDailySteps.toLocaleString()}` },
      { lbl: "膝蓋報廢指數", val: `${kneeScore}%` },
    ];
    const kw = (W - 128 - 28) / 2;
    const kh = 148;
    kpis.forEach((k, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const kx = 64 + col * (kw + 28);
      const ky = 830 + row * (kh + 24);
      ctx.fillStyle = pal.card;
      roundRect(ctx, kx, ky, kw, kh, 26);
      ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.font = "700 26px 'Segoe UI','Microsoft JhengHei',sans-serif";
      ctx.fillText(k.lbl, kx + 30, ky + 52);
      ctx.fillStyle = pal.text;
      ctx.font = "900 54px 'Segoe UI','Microsoft JhengHei',sans-serif";
      ctx.fillText(k.val, kx + 30, ky + 116);
    });

    // Roast Quote Banner
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    roundRect(ctx, 64, 1170, W - 128, 92, 22);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 32px 'Segoe UI','Microsoft JhengHei','PingFang TC',sans-serif";
    ctx.fillText(getRoastLine(avgStops, totalKm, kneeScore), 94, 1228);

    // Day Highlights (up to 6 days)
    const hlY = 1296;
    ctx.fillStyle = pal.card;
    roundRect(ctx, 64, hlY, W - 128, 290, 26);
    ctx.fill();
    const showDays = Math.min(6, nDays);
    ctx.font = "700 25px 'Segoe UI','Microsoft JhengHei','PingFang TC',sans-serif";
    for (let i = 0; i < showDays; i++) {
      const names = days[i].slice(0, 3).map(id => {
        const p = app.placeById?.get(id);
        return p ? (app.displayPlaceTitle?.(p) || p.title).slice(0, 10) : "";
      }).filter(Boolean).join(" → ");
      ctx.fillStyle = pal.accent;
      ctx.fillText(`Day ${i + 1}`, 96, hlY + 48 + i * 41);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(`${names}${days[i].length > 3 ? ` (+${days[i].length - 3})` : ""}`, 196, hlY + 48 + i * 41);
    }
    if (nDays > 6) {
      ctx.fillStyle = pal.accent;
      ctx.font = "700 22px 'Segoe UI','Microsoft JhengHei',sans-serif";
      ctx.fillText(`…還有 ${nDays - 6} 天精彩行程，掃下方 QR 解鎖完整路線`, 96, hlY + 276);
    }

    // Bottom QR Code Card
    const shareUrl = buildSafeShareUrl(plan);
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, 64, 1620, W - 128, 236, 28);
    ctx.fill();
    drawQrOnCanvas(ctx, shareUrl, 86, 1640, 196);
    ctx.fillStyle = "#0f172a";
    ctx.font = "900 36px 'Segoe UI','Microsoft JhengHei','PingFang TC',sans-serif";
    ctx.fillText("掃碼開啟同款路線", 316, 1702);
    ctx.fillStyle = "#475569";
    ctx.font = "600 24px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText("免登入・免下載 App・直接匯入日曆", 316, 1750);
    ctx.fillStyle = "#0284c7";
    ctx.font = "700 22px 'Segoe UI',sans-serif";
    ctx.fillText("jpgo-japan-map.jl-dev3702.workers.dev", 316, 1806);

    return canvas;
  }

  function buildSafeShareUrl(plan) {
    const app = getApp();
    try {
      const origin = typeof location !== "undefined" ? `${location.origin}${location.pathname}` : "https://jpgo-japan-map.jl-dev3702.workers.dev/";
      if (plan?.days?.length && typeof app.encodePlanDays === "function") {
        // Keep only non-custom/numeric IDs short enough for scannable V10 QR
        const encoded = app.encodePlanDays(plan.days);
        const full = `${origin}?plan=${encodeURIComponent(encoded)}`;
        if (full.length <= 240) return full;
        const firstDay = app.encodePlanDays([plan.days[0].slice(0, 12)]);
        const trimmed = `${origin}?plan=${encodeURIComponent(firstDay)}`;
        if (trimmed.length <= 240) return trimmed;
      }
      return origin;
    } catch {
      return "https://jpgo-japan-map.jl-dev3702.workers.dev/";
    }
  }

  function openPlanPosterModal() {
    const app = getApp();
    if (!app.state?.plan?.days?.length) {
      app.showToast?.(app.t?.("planNeedPlanErr") || "請先生成行程再產生海報！");
      return;
    }
    const canvas = buildPosterCanvas(app.state.plan);
    const dataUrl = canvas.toDataURL("image/png");
    const modal = app.openFeatureModal?.("poster");
    if (!modal) return;
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🃏 ${app.escapeHtml?.(app.t?.("posterModalTitle") || "IG 限動戰報海報（9:16）")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="align-items:center;gap:10px;">
        <img src="${dataUrl}" alt="JPGO Poster" style="max-width:100%;max-height:60vh;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,0.28);" />
        <div style="display:flex;gap:8px;width:100%;justify-content:center;flex-wrap:wrap;">
          <button class="btn btn-primary" id="btnDownloadPosterPng" type="button">📥 ${app.escapeHtml?.(app.t?.("posterDownloadBtn") || "下載 IG 限動海報 (.png)")}</button>
          <button class="btn" id="btnSharePosterPng" type="button">📤 ${app.escapeHtml?.(app.t?.("posterShareBtn") || "分享圖片")}</button>
        </div>
      </div>
    `;
    const dl = document.getElementById("btnDownloadPosterPng");
    if (dl) dl.onclick = () => downloadDataUrl(dataUrl, "JPGO_旅遊戰報海報.png");
    const sh = document.getElementById("btnSharePosterPng");
    if (sh) sh.onclick = () => shareCanvasOrDownload(canvas, "JPGO_旅遊戰報海報.png", "JPGO 日本旅遊戰報");
  }

  function openConquestPosterModal() {
    const app = getApp();
    const svgData = window.JP_PREF_SVG;
    if (!svgData || !svgData.prefs) return;
    const W = 1080, H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const visitedByPref = window.JpgoConquestMap?.getVisitedByPref?.() || {};
    const conquered = Object.values(visitedByPref).filter(n => n > 0).length;
    const totalVisited = app.userState?.visited?.size || 0;

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0f172a");
    bg.addColorStop(1, "#1e3a5f");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "800 28px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText("🇯🇵 JPGO｜日本 47 都道府縣制霸圖鑑", 64, 82);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 68px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText(`${conquered} / 47 縣制霸`, 64, 162);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "700 28px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText(`累計踩點 ${totalVisited.toLocaleString()} 處`, 64, 212);

    // Draw SVG paths with Path2D scaled neatly
    if (typeof Path2D === "function") {
      ctx.save();
      const s = 1.42;
      ctx.translate((W - 600 * s) / 2, 232);
      ctx.scale(s, s);
      const ib = svgData.insetBox;
      ctx.strokeStyle = "rgba(148,163,184,0.45)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ib.x, ib.y, ib.w, ib.h);
      svgData.prefs.forEach(p => {
        const cnt = visitedByPref[p.pref] || 0;
        const fill = cnt >= 15 ? "#a855f7" : (cnt >= 6 ? "#f59e0b" : (cnt >= 3 ? "#0ea5e9" : (cnt >= 1 ? "#22c55e" : "#334155")));
        const path = new Path2D(p.d);
        ctx.fillStyle = fill;
        ctx.fill(path);
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 0.8;
        ctx.stroke(path);
      });
      ctx.restore();
    }

    // Bottom QR strip
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, 64, 1148, W - 128, 152, 24);
    ctx.fill();
    drawQrOnCanvas(ctx, "https://jpgo-japan-map.jl-dev3702.workers.dev/", 82, 1162, 124);
    ctx.fillStyle = "#0f172a";
    ctx.font = "900 32px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText("一起把日本 47 縣塗滿！", 232, 1218);
    ctx.fillStyle = "#64748b";
    ctx.font = "600 22px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText("jpgo-japan-map.jl-dev3702.workers.dev", 232, 1262);

    const dataUrl = canvas.toDataURL("image/png");
    const modal = app.openFeatureModal?.("conquest-poster");
    if (!modal) return;
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🗾 ${app.escapeHtml?.(app.t?.("conquestPosterTitle") || "我的日本制霸圖鑑卡")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="align-items:center;gap:10px;">
        <img src="${dataUrl}" alt="JPGO Conquest Map" style="max-width:100%;max-height:60vh;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,0.28);" />
        <div style="display:flex;gap:8px;width:100%;justify-content:center;flex-wrap:wrap;">
          <button class="btn btn-primary" id="btnDownloadConquestPng" type="button">📥 ${app.escapeHtml?.(app.t?.("posterDownloadBtn") || "下載圖鑑卡 (.png)")}</button>
          <button class="btn" id="btnShareConquestPng" type="button">📤 ${app.escapeHtml?.(app.t?.("posterShareBtn") || "分享圖片")}</button>
        </div>
      </div>
    `;
    const dl = document.getElementById("btnDownloadConquestPng");
    if (dl) dl.onclick = () => downloadDataUrl(dataUrl, "JPGO_日本47縣制霸圖鑑.png");
    const sh = document.getElementById("btnShareConquestPng");
    if (sh) sh.onclick = () => shareCanvasOrDownload(canvas, "JPGO_日本47縣制霸圖鑑.png", "JPGO 日本 47 縣制霸圖鑑");
  }

  window.JpgoPoster = {
    generateQrMatrix,
    drawQrOnCanvas,
    buildPosterCanvas,
    openPlanPosterModal,
    openConquestPosterModal,
  };
})();
