// JPGO v43 Feature Module: #32 Client-side JPEG EXIF Photo Matcher, #33 Relive-Style Canvas Route Replay Video, #35 Achievement Badges & Titles
(() => {
  "use strict";

  function getApp() {
    return window.JPGO_APP || {};
  }

  function sc(s) {
    return getApp().getCurrentLang?.() === "zh-CN"
      ? (window.JPGO_I18N_EXTRA?.toZhCn?.(s) || s)
      : s;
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

  function drawQr(ctx, text, x, y, sizePx) {
    if (typeof window.JpgoPoster?.drawQrOnCanvas === "function") {
      window.JpgoPoster.drawQrOnCanvas(ctx, text, x, y, sizePx);
      return;
    }
    const mat = window.JpgoPoster?.generateQrMatrix?.(text);
    if (!mat) return;
    const n = mat.length;
    const quiet = 4;
    const mod = sizePx / (n + quiet * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, sizePx, sizePx);
    ctx.fillStyle = "#0f172a";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c]) {
          ctx.fillRect(Math.floor(x + (c + quiet) * mod), Math.floor(y + (r + quiet) * mod), Math.ceil(mod), Math.ceil(mod));
        }
      }
    }
  }

  function downloadBlobOrUrl(href, fileName, revoke = false) {
    const a = document.createElement("a");
    a.href = href;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (revoke) setTimeout(() => { try { URL.revokeObjectURL(href); } catch {} }, 15000);
  }

  // ============================================================
  // 📷 #32 Pure-JS Client-Side JPEG EXIF GPS/Time Photo Matcher
  // ============================================================
  const exifState = { records: [], matches: [], objectUrls: [], busy: false };

  function clearExifUrls() {
    exifState.objectUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch {} });
    exifState.objectUrls = [];
  }

  function readAscii(view, offset, len) {
    let s = "";
    const end = Math.min(view.byteLength, offset + len);
    for (let i = offset; i < end; i++) {
      const ch = view.getUint8(i);
      if (ch === 0) break;
      s += String.fromCharCode(ch);
    }
    return s.trim();
  }

  function readExifString(view, tiffStart, entryOffset, count, little) {
    if (count <= 0) return "";
    if (count <= 4) return readAscii(view, entryOffset + 8, count);
    const valOff = tiffStart + view.getUint32(entryOffset + 8, little);
    if (valOff < tiffStart || valOff >= view.byteLength) return "";
    return readAscii(view, valOff, count);
  }

  function readRationals3(view, tiffStart, entryOffset, count, little) {
    if (count < 3) return null;
    const valOff = tiffStart + view.getUint32(entryOffset + 8, little);
    if (valOff < tiffStart || valOff + 24 > view.byteLength) return null;
    const vals = [];
    for (let i = 0; i < 3; i++) {
      const num = view.getUint32(valOff + i * 8, little);
      const den = view.getUint32(valOff + i * 8 + 4, little);
      if (!den) return null;
      vals.push(num / den);
    }
    return vals;
  }

  function dmsToDecimal(dms, ref) {
    if (!dms || dms.length < 3) return null;
    let dec = dms[0] + dms[1] / 60 + dms[2] / 3600;
    if (ref === "S" || ref === "W") dec = -dec;
    return Number.isFinite(dec) ? Math.round(dec * 1000000) / 1000000 : null;
  }

  function parseExifDateStr(raw) {
    const m = /^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(raw || "").trim());
    if (!m) return { takenAt: "", isoDate: "" };
    const isoDate = `${m[1]}-${m[2]}-${m[3]}`;
    const sec = m[6] || "00";
    return { takenAt: `${isoDate} ${m[4]}:${m[5]}:${sec}`, isoDate };
  }

  function parseIfdEntries(view, tiffStart, ifdOffset, little, cb) {
    if (!ifdOffset || tiffStart + ifdOffset + 2 > view.byteLength) return;
    const abs = tiffStart + ifdOffset;
    const count = view.getUint16(abs, little);
    if (count > 256) return;
    for (let i = 0; i < count; i++) {
      const entry = abs + 2 + i * 12;
      if (entry + 12 > view.byteLength) break;
      const tag = view.getUint16(entry, little);
      const type = view.getUint16(entry + 2, little);
      const numValues = view.getUint32(entry + 4, little);
      cb(tag, type, numValues, entry);
    }
  }

  function parseJpegExif(arrayBuffer) {
    const empty = reason => ({ hasExif: false, lat: null, lng: null, takenAt: "", isoDate: "", reason });
    try {
      if (!arrayBuffer || arrayBuffer.byteLength < 12) return empty("too_small");
      const view = new DataView(arrayBuffer);
      if (view.getUint16(0, false) !== 0xFFD8) return empty("not_jpeg");

      let offset = 2;
      let tiffStart = -1;
      while (offset + 4 <= view.byteLength) {
        const marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xFFDA || marker === 0xFFD9) break;
        if ((marker & 0xFF00) !== 0xFF00) break;
        const segLen = view.getUint16(offset, false);
        if (segLen < 2 || offset + segLen > view.byteLength) break;
        if (marker === 0xFFE1 && segLen >= 8) {
          const hdr = readAscii(view, offset + 2, 6);
          if (hdr === "Exif") {
            tiffStart = offset + 8;
            break;
          }
        }
        offset += segLen;
      }
      if (tiffStart < 0 || tiffStart + 8 > view.byteLength) return empty("no_app1_exif");

      const byteOrder = view.getUint16(tiffStart, false);
      if (byteOrder !== 0x4949 && byteOrder !== 0x4D4D) return empty("bad_tiff_order");
      const little = byteOrder === 0x4949;
      if (view.getUint16(tiffStart + 2, little) !== 0x002A) return empty("bad_tiff_magic");

      const ifd0Off = view.getUint32(tiffStart + 4, little);
      let exifIfdOff = 0;
      let gpsIfdOff = 0;
      let rawDate = "";

      parseIfdEntries(view, tiffStart, ifd0Off, little, (tag, _type, count, entry) => {
        if (tag === 0x0132 && !rawDate) rawDate = readExifString(view, tiffStart, entry, count, little);
        else if (tag === 0x8769) exifIfdOff = view.getUint32(entry + 8, little);
        else if (tag === 0x8825) gpsIfdOff = view.getUint32(entry + 8, little);
      });

      if (exifIfdOff) {
        let orig = "";
        let digi = "";
        parseIfdEntries(view, tiffStart, exifIfdOff, little, (tag, _type, count, entry) => {
          if (tag === 0x9003) orig = readExifString(view, tiffStart, entry, count, little);
          else if (tag === 0x9004) digi = readExifString(view, tiffStart, entry, count, little);
        });
        if (orig) rawDate = orig;
        else if (digi) rawDate = digi;
      }

      let lat = null;
      let lng = null;
      if (gpsIfdOff) {
        let latRef = "N";
        let lngRef = "E";
        let latDms = null;
        let lngDms = null;
        parseIfdEntries(view, tiffStart, gpsIfdOff, little, (tag, _type, count, entry) => {
          if (tag === 0x0001) latRef = readExifString(view, tiffStart, entry, count, little).toUpperCase() || "N";
          else if (tag === 0x0002) latDms = readRationals3(view, tiffStart, entry, count, little);
          else if (tag === 0x0003) lngRef = readExifString(view, tiffStart, entry, count, little).toUpperCase() || "E";
          else if (tag === 0x0004) lngDms = readRationals3(view, tiffStart, entry, count, little);
        });
        lat = dmsToDecimal(latDms, latRef);
        lng = dmsToDecimal(lngDms, lngRef);
      }

      const { takenAt, isoDate } = parseExifDateStr(rawDate);
      const hasAny = (lat != null && lng != null) || Boolean(takenAt);
      return {
        hasExif: hasAny,
        lat,
        lng,
        takenAt,
        isoDate,
        reason: hasAny ? "ok" : "no_gps_or_time",
      };
    } catch {
      return empty("parse_error");
    }
  }

  function isValidJapanCoord(lat, lng) {
    return Number.isFinite(lat) && Number.isFinite(lng) && lat >= 20 && lat <= 47 && lng >= 122 && lng <= 155;
  }

  function distKm(lat1, lng1, lat2, lng2) {
    const app = getApp();
    if (app.haversineKm) return app.haversineKm(lat1, lng1, lat2, lng2);
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  function matchPhotosToTrip(photoRecords, plan, places) {
    const app = getApp();
    const pool = Array.isArray(places) ? places : (app.PLACES || []);
    const pMap = app.placeById || new Map(pool.map(p => [p.id, p]));
    const planStops = [];
    if (plan && Array.isArray(plan.days)) {
      plan.days.forEach((dayIds, dayIdx) => {
        (dayIds || []).forEach((id, stopIdx) => {
          const p = pMap.get(id);
          if (p) planStops.push({ place: p, dayIdx, stopIdx });
        });
      });
    }

    const sorted = (photoRecords || []).slice().sort((a, b) => {
      const ta = String(a.takenAt || "");
      const tb = String(b.takenAt || "");
      if (ta && tb) return ta.localeCompare(tb);
      if (ta) return -1;
      if (tb) return 1;
      return String(a.fileName || "").localeCompare(String(b.fileName || ""));
    });

    return sorted.map(rec => {
      if (!isValidJapanCoord(rec.lat, rec.lng)) {
        return {
          ...rec,
          status: rec.hasExif ? "no_japan_gps" : "no_exif",
          matchedPlace: null,
          matchedDayIdx: null,
          matchSource: "",
          matchDistKm: null,
        };
      }

      let bestPlan = null;
      for (const ps of planStops) {
        const d = distKm(rec.lat, rec.lng, ps.place.lat, ps.place.lng);
        if (d <= 0.8 && (!bestPlan || d < bestPlan.d)) bestPlan = { ...ps, d };
      }
      if (bestPlan) {
        return {
          ...rec,
          status: "matched_plan",
          matchedPlace: bestPlan.place,
          matchedDayIdx: bestPlan.dayIdx,
          matchSource: "plan",
          matchDistKm: Math.round(bestPlan.d * 100) / 100,
        };
      }

      let bestDb = null;
      for (const p of pool) {
        const d = distKm(rec.lat, rec.lng, p.lat, p.lng);
        if (d <= 1.2 && (!bestDb || d < bestDb.d)) bestDb = { place: p, d };
      }
      if (bestDb) {
        return {
          ...rec,
          status: "matched_db",
          matchedPlace: bestDb.place,
          matchedDayIdx: null,
          matchSource: "db",
          matchDistKm: Math.round(bestDb.d * 100) / 100,
        };
      }

      return {
        ...rec,
        status: "unmatched_gps",
        matchedPlace: null,
        matchedDayIdx: null,
        matchSource: "gps_only",
        matchDistKm: null,
      };
    });
  }

  async function handleFiles(fileList) {
    const app = getApp();
    const files = Array.from(fileList || []).slice(0, 60);
    if (!files.length) return;
    clearExifUrls();
    exifState.busy = true;
    renderExifModal();

    const parsed = [];
    for (const file of files) {
      let ab = null;
      try {
        ab = await file.arrayBuffer();
      } catch {
        ab = null;
      }
      const exif = parseJpegExif(ab);
      let thumbUrl = "";
      try {
        if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
          thumbUrl = URL.createObjectURL(file);
          exifState.objectUrls.push(thumbUrl);
        }
      } catch {}
      parsed.push({
        fileName: file.name || "photo.jpg",
        thumbUrl,
        ...exif,
      });
    }

    exifState.records = parsed;
    exifState.matches = matchPhotosToTrip(parsed, app.state?.plan, app.PLACES);
    exifState.busy = false;
    renderExifModal();
  }

  function markMatchedVisited() {
    const app = getApp();
    const ids = new Set();
    exifState.matches.forEach(m => {
      if (m.matchedPlace && Number.isFinite(Number(m.matchedPlace.id))) ids.add(Number(m.matchedPlace.id));
    });
    if (!ids.size) {
      app.showToast?.("尚無可標記的配對景點！");
      return 0;
    }
    let added = 0;
    ids.forEach(id => {
      if (!app.userState?.visited?.has(id)) {
        app.userState?.visited?.add(id);
        added++;
      }
    });
    app.saveUserState?.();
    app.renderStatsPane?.();
    window.JpgoBadges?.checkNewUnlocksAndToast?.();
    app.showToast?.(`✅ 已將 ${ids.size} 個照片配對景點標記為去過（新增 ${added} 處）`);
    return ids.size;
  }

  function buildMemoryPlanFromPhotos() {
    const app = getApp();
    const valid = exifState.matches.filter(m => m.matchedPlace || isValidJapanCoord(m.lat, m.lng));
    if (!valid.length) {
      app.showToast?.("需要至少 1 張含日本 GPS 的照片！");
      return false;
    }

    const byDate = new Map();
    valid.forEach((m, idx) => {
      const key = m.isoDate || "未標記日期";
      if (!byDate.has(key)) byDate.set(key, []);
      let spotId = m.matchedPlace?.id || null;
      if (!spotId && window.JpgoCustomStops?.registerCustomPlace) {
        const custom = window.JpgoCustomStops.registerCustomPlace({
          title: `📷 ${m.fileName.replace(/\.[^.]+$/, "").slice(0, 20) || `回憶點 ${idx + 1}`}`,
          cat: "自然風景・公園・展望",
          lat: m.lat,
          lng: m.lng,
          pref: "自訂",
          region: "自訂",
          note: m.takenAt ? `拍攝時間：${m.takenAt}` : "",
        });
        spotId = custom.id;
      }
      if (spotId != null) {
        const arr = byDate.get(key);
        if (!arr.includes(spotId)) arr.push(spotId);
      }
    });

    const sortedDates = Array.from(byDate.keys()).sort();
    const days = sortedDates.slice(0, 15).map(k => byDate.get(k)).filter(d => d.length > 0);
    if (!days.length) return false;

    app.state.plan = {
      title: `📷 日本照片回憶路線 (${days.length}天)`,
      days,
      travelMode: app.state.planTravelMode || "pass",
      passIds: [],
      resolvedPassIds: [],
      drivePreset: "",
    };
    if (/^\d{4}-\d{2}-\d{2}$/.test(sortedDates[0])) app.state.planStartDate = sortedDates[0];
    app.state.planActiveDay = -1;
    app.state.planCustomTimes = {};
    app.state.tripSubTab = "planner";
    app.recomputePlanContinuity?.(app.state.plan);
    app.savePlanDraft?.();
    app.closeFeatureModal?.();
    app.switchTab?.("trip");
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(true);
    app.showToast?.(`🗺️ 已從 ${valid.length} 張照片還原 ${days.length} 天足跡路線！`);
    return true;
  }

  function renderExifModal() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;
    const matchedCnt = exifState.matches.filter(m => m.matchedPlace).length;
    const gpsOnlyCnt = exifState.matches.filter(m => m.status === "unmatched_gps").length;
    const noExifCnt = exifState.matches.filter(m => !m.hasExif || m.status === "no_japan_gps").length;

    const listHtml = exifState.matches.length > 0
      ? `<div class="exif-thumb-grid">${exifState.matches.slice(0, 40).map(m => {
          const badge = m.status === "matched_plan"
            ? `<span class="jpgo-badge-pill ok">Day ${(m.matchedDayIdx || 0) + 1} · ${esc(m.matchDistKm)}km</span>`
            : (m.status === "matched_db"
              ? `<span class="jpgo-badge-pill info">庫內 · ${esc(m.matchDistKm)}km</span>`
              : (m.status === "unmatched_gps"
                ? `<span class="jpgo-badge-pill warn">GPS 座標</span>`
                : `<span class="jpgo-badge-pill muted">無日本 GPS</span>`));
          const name = m.matchedPlace
            ? (app.displayPlaceTitle?.(m.matchedPlace) || m.matchedPlace.title)
            : (isValidJapanCoord(m.lat, m.lng) ? `${m.lat.toFixed(4)}, ${m.lng.toFixed(4)}` : m.fileName);
          return `
            <div class="exif-row">
              ${m.thumbUrl ? `<img class="exif-thumb" src="${esc(m.thumbUrl)}" alt="${esc(m.fileName)}" />` : `<div class="exif-thumb exif-thumb-empty">📷</div>`}
              <div style="min-width:0;flex:1;">
                <div style="font-size:12px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(name)}</div>
                <div style="font-size:10.5px;color:var(--muted);">${esc(m.takenAt || m.fileName)}</div>
                <div style="margin-top:2px;">${badge}</div>
              </div>
            </div>`;
        }).join("")}</div>`
      : `<div style="font-size:12px;color:var(--muted);text-align:center;padding:8px 0;">選擇 JPG/JPEG 原圖（LINE/IG 壓縮圖通常已移除 EXIF 位置資訊）。</div>`;

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>📷 ${esc(app.t?.("photoExifModalTitle") || "本機照片 EXIF 對回行程")}</span>
        <button class="mini-btn" type="button" onclick="window.JpgoPhotoExif.close()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div class="hud-gps-pill" style="font-size:11.5px;">🔒 100% 瀏覽器本機讀取 JPEG EXIF（GPS／拍攝時間），照片絕不上傳伺服器！</div>
        <label class="exif-drop-zone" id="jpgoExifDropZone">
          <input type="file" id="jpgoExifFileInp" accept="image/jpeg,image/*" multiple style="display:none;" />
          <div style="font-size:20px;">📸</div>
          <div style="font-size:13px;font-weight:800;">點擊或拖曳旅遊原圖到此處（最多 60 張）</div>
          <div style="font-size:11px;color:var(--muted);">自動比對目前行程與全日本 ${(app?.PLACES?.length || 3836).toLocaleString()} 個收錄景點</div>
        </label>
        ${exifState.busy ? `<div style="font-size:12px;text-align:center;">⏳ 正在本機解析 EXIF 資訊...</div>` : ""}
        ${exifState.matches.length ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:11.5px;font-weight:700;">
            <span class="jpgo-badge-pill ok">🎯 配對成功 ${matchedCnt}</span>
            <span class="jpgo-badge-pill warn">📍 純 GPS ${gpsOnlyCnt}</span>
            <span class="jpgo-badge-pill muted">⏭️ 無日本 GPS ${noExifCnt}</span>
          </div>
          ${listHtml}
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-primary" type="button" style="flex:1;min-height:40px;font-weight:800;" onclick="window.JpgoPhotoExif.markMatchedVisited()">✅ 一鍵標記已去過</button>
            <button class="btn" type="button" style="flex:1;min-height:40px;font-weight:800;" onclick="window.JpgoPhotoExif.buildMemoryPlanFromPhotos()">🗺️ 排成回憶行程</button>
          </div>
        ` : listHtml}
      </div>
    `;

    const inp = document.getElementById("jpgoExifFileInp");
    if (inp) inp.onchange = e => handleFiles(e.target.files);
    const dz = document.getElementById("jpgoExifDropZone");
    if (dz) {
      dz.ondragover = e => { e.preventDefault(); dz.classList.add("is-drag"); };
      dz.ondragleave = () => dz.classList.remove("is-drag");
      dz.ondrop = e => {
        e.preventDefault();
        dz.classList.remove("is-drag");
        if (e.dataTransfer?.files) handleFiles(e.dataTransfer.files);
      };
    }
  }

  function openModal() {
    const app = getApp();
    const modal = app.openFeatureModal?.("photo-exif");
    if (!modal) return;
    modal.id = "jpgoFeatureModalBody";
    renderExifModal();
  }

  function close() {
    clearExifUrls();
    getApp().closeFeatureModal?.();
  }

  window.JpgoPhotoExif = {
    parseJpegExif,
    matchPhotosToTrip,
    markMatchedVisited,
    buildMemoryPlanFromPhotos,
    openModal,
    close,
  };

  // ============================================================
  // 🎬 #33 Relive-Style Canvas Route Replay Video (.webm)
  // ============================================================
  const replayState = {
    dayIdx: -1,
    aspect: "9:16",
    mapStyle: "dark",
    tiles: [],
    tilesToken: 0,
    speed: 1,
    chime: false,
    playing: false,
    recording: false,
    progress: 0,
    rafId: 0,
    lastTs: 0,
    lastStopIdx: -1,
    audioCtx: null,
  };

  function buildReplayTimeline(plan, opts = {}) {
    const app = getApp();
    const pMap = app.placeById || new Map();
    const colors = app.PLAN_DAY_COLORS || ["#0ea5e9", "#f97316", "#22c55e", "#a855f7", "#e11d48"];
    const dayIdxOpt = opts.dayIdx != null ? Number(opts.dayIdx) : -1;
    const durationSec = Math.max(4, Math.min(30, Number(opts.durationSec || 10)));
    const waypoints = [];

    const dayIndices = [];
    if (plan && Array.isArray(plan.days)) {
      if (dayIdxOpt >= 0 && plan.days[dayIdxOpt]) dayIndices.push(dayIdxOpt);
      else plan.days.forEach((_, i) => dayIndices.push(i));
    }

    let cumKm = 0;
    let prev = null;
    dayIndices.forEach(dIdx => {
      const ids = plan.days[dIdx] || [];
      ids.forEach((id, sIdx) => {
        const p = pMap.get(id);
        if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return;
        const segKm = prev ? distKm(prev.lat, prev.lng, p.lat, p.lng) * 1.15 : 0;
        cumKm += segKm;
        waypoints.push({
          id: p.id,
          title: app.displayPlaceTitle?.(p) || p.title,
          pref: app.displayPref?.(p.pref) || p.pref,
          cat: p.cat,
          lat: p.lat,
          lng: p.lng,
          dayIdx: dIdx,
          stopIdx: sIdx,
          color: colors[dIdx % colors.length] || "#38bdf8",
          segKm: Math.round(segKm * 10) / 10,
          cumKm: Math.round(cumKm * 10) / 10,
          nx: 0.5,
          ny: 0.5,
          tStart: 0,
          tEnd: 1,
        });
        prev = p;
      });
    });

    let viewport = null;
    if (waypoints.length > 0) {
      const isPortrait = (opts.aspect || "9:16") === "9:16";
      const vw = isPortrait ? 540 : 960;
      const vh = isPortrait ? 960 : 540;
      if (window.JpgoMapTiles?.computeFittedViewport) {
        viewport = window.JpgoMapTiles.computeFittedViewport(waypoints, vw, vh, isPortrait ? 86 : 96);
        waypoints.forEach(w => {
          const [px, py] = viewport.project(w.lat, w.lng);
          w.nx = px / vw;
          w.ny = py / vh;
        });
      } else {
        let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
        waypoints.forEach(w => {
          if (w.lat < minLat) minLat = w.lat;
          if (w.lat > maxLat) maxLat = w.lat;
          if (w.lng < minLng) minLng = w.lng;
          if (w.lng > maxLng) maxLng = w.lng;
        });
        const latSpan = Math.max(0.03, maxLat - minLat);
        const lngSpan = Math.max(0.03, maxLng - minLng);
        const padX = isPortrait ? 0.14 : 0.16;
        const padTop = isPortrait ? 0.20 : 0.20;
        const padBot = isPortrait ? 0.26 : 0.26;
        waypoints.forEach(w => {
          w.nx = padX + ((w.lng - minLng) / lngSpan) * (1 - padX * 2);
          w.ny = padTop + (1 - (w.lat - minLat) / latSpan) * (1 - padTop - padBot);
        });
      }

      const moveSpan = 0.82; // Last 18% reserved for outro summary + QR
      if (waypoints.length === 1) {
        waypoints[0].tStart = 0;
        waypoints[0].tEnd = moveSpan;
      } else {
        const segs = waypoints.length - 1;
        waypoints.forEach((w, i) => {
          w.tStart = (i / segs) * moveSpan;
          w.tEnd = (Math.min(segs, i + 1) / segs) * moveSpan;
        });
      }
    }

    return {
      title: plan?.title || "JPGO Japan Trip",
      daysCount: dayIndices.length,
      totalStops: waypoints.length,
      totalKm: Math.round(cumKm * 10) / 10,
      durationSec,
      aspect: opts.aspect || "9:16",
      viewport,
      waypoints,
    };
  }

  function playGentleChime() {
    if (!replayState.chime) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!replayState.audioCtx) replayState.audioCtx = new AC();
      const ctx = replayState.audioCtx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.17);
    } catch {}
  }

  function drawReplayFrame(ctx, w, h, timeline, progress, tilesArg) {
    if (!ctx || !timeline) return;
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    const app = getApp();
    const tiles = Array.isArray(tilesArg) ? tilesArg : replayState.tiles;

    // Backdrop gradient (fallback when tiles unavailable/offline)
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#020617");
    bg.addColorStop(0.55, "#0f172a");
    bg.addColorStop(1, "#1e293b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Draw real Web Mercator map tiles full-bleed behind route when loaded
    let drewTiles = false;
    if (tiles && tiles.length && timeline.viewport && window.JpgoMapTiles?.drawTilesBox) {
      const styleCfg = window.JpgoMapTiles.TILE_STYLES?.[replayState.mapStyle] || {};
      drewTiles = window.JpgoMapTiles.drawTilesBox(ctx, tiles, timeline.viewport, 0, 0, w, h, 0, {
        tintColor: replayState.mapStyle === "dark" ? "rgba(2, 6, 23, 0.30)" : "rgba(15, 23, 42, 0.16)",
        attribution: styleCfg.attr || "© OpenStreetMap",
      });
    }

    if (!drewTiles) {
      // Subtle radar grid
      ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
      ctx.lineWidth = 1;
      const grid = Math.max(36, Math.round(w / 10));
      for (let x = grid; x < w; x += grid) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = grid; y < h; y += grid) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      // Soft Japan archipelago watermark
      if (window.JP_PREF_SVG && Array.isArray(window.JP_PREF_SVG.prefs) && typeof Path2D === "function") {
        try {
          ctx.save();
          const scale = Math.min(w * 0.72 / 560, h * 0.56 / 560);
          ctx.translate(w * 0.5 - 280 * scale, h * 0.48 - 280 * scale);
          ctx.scale(scale, scale);
          ctx.fillStyle = "rgba(56, 189, 248, 0.06)";
          ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
          ctx.lineWidth = 1.2;
          window.JP_PREF_SVG.prefs.forEach(pr => {
            const path = new Path2D(pr.d);
            ctx.fill(path);
            ctx.stroke(path);
          });
          ctx.restore();
        } catch {}
      }
    }

    const wps = timeline.waypoints || [];
    if (!wps.length) {
      ctx.fillStyle = "#e2e8f0";
      ctx.font = `bold ${Math.round(w * 0.045)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("請先產生行程再播放路線動畫", w / 2, h / 2);
      return;
    }

    const moveP = Math.min(1, p / 0.82);
    const exactIdx = moveP * Math.max(0, wps.length - 1);
    const curIdx = Math.floor(exactIdx);
    const segFrac = exactIdx - curIdx;
    const nextIdx = Math.min(wps.length - 1, curIdx + 1);
    const curWp = wps[curIdx];
    const nextWp = wps[nextIdx];
    const curX = (curWp.nx + (nextWp.nx - curWp.nx) * segFrac) * w;
    const curY = (curWp.ny + (nextWp.ny - curWp.ny) * segFrac) * h;
    const liveKm = Math.round((curWp.cumKm + (nextWp.cumKm - curWp.cumKm) * segFrac) * 10) / 10;

    // Ghost full route
    ctx.beginPath();
    wps.forEach((pt, i) => {
      const px = pt.nx * w, py = pt.ny * h;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = Math.max(3, w * 0.008);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    // Active glowing trail
    ctx.save();
    ctx.shadowColor = curWp.color || "#38bdf8";
    ctx.shadowBlur = 16;
    ctx.strokeStyle = curWp.color || "#38bdf8";
    ctx.lineWidth = Math.max(4, w * 0.011);
    ctx.beginPath();
    for (let i = 0; i <= curIdx; i++) {
      const px = wps[i].nx * w, py = wps[i].ny * h;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.lineTo(curX, curY);
    ctx.stroke();
    ctx.restore();

    // Visited pins
    const pinR = Math.max(5, w * 0.014);
    for (let i = 0; i <= curIdx; i++) {
      const pt = wps[i];
      ctx.beginPath();
      ctx.arc(pt.nx * w, pt.ny * h, pinR, 0, Math.PI * 2);
      ctx.fillStyle = pt.color || "#38bdf8";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
    }

    // Pulsing moving marker
    const pulse = 1 + Math.sin(p * Math.PI * 16) * 0.25;
    ctx.beginPath();
    ctx.arc(curX, curY, pinR * 2.1 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(curX, curY, pinR * 1.15, 0, Math.PI * 2);
    ctx.fillStyle = "#facc15";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#0f172a";
    ctx.stroke();

    // Top HUD Header
    const pad = Math.round(w * 0.055);
    ctx.fillStyle = "rgba(15, 23, 42, 0.80)";
    roundRect(ctx, pad, pad, w - pad * 2, Math.round(h * 0.105), 16);
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#38bdf8";
    ctx.font = `800 ${Math.round(w * 0.028)}px sans-serif`;
    ctx.fillText(`JPGO REPLAY · DAY ${curWp.dayIdx + 1} / ${timeline.daysCount}`, pad + 18, pad + Math.round(h * 0.036));
    ctx.fillStyle = "#f8fafc";
    ctx.font = `900 ${Math.round(w * 0.042)}px sans-serif`;
    ctx.fillText(String(timeline.title).slice(0, 18), pad + 18, pad + Math.round(h * 0.078));

    ctx.textAlign = "right";
    ctx.fillStyle = "#facc15";
    ctx.font = `900 ${Math.round(w * 0.042)}px sans-serif`;
    ctx.fillText(`${liveKm.toFixed(1)} km`, w - pad - 18, pad + Math.round(h * 0.052));
    ctx.fillStyle = "#94a3b8";
    ctx.font = `700 ${Math.round(w * 0.026)}px sans-serif`;
    ctx.fillText(`${curIdx + 1} / ${timeline.totalStops} 站`, w - pad - 18, pad + Math.round(h * 0.084));

    // Bottom Stop Card
    const botH = Math.round(h * 0.13);
    const botY = h - pad - botH;
    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    roundRect(ctx, pad, botY, w - pad * 2, botH, 16);
    ctx.fill();
    ctx.strokeStyle = curWp.color || "#38bdf8";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillStyle = "#94a3b8";
    ctx.font = `700 ${Math.round(w * 0.026)}px sans-serif`;
    ctx.fillText(`${curWp.pref || ""} · ${app.CAT_ICONS?.[curWp.cat] || "📍"} ${app.displayCat?.(curWp.cat) || curWp.cat || ""}`, pad + 20, botY + Math.round(botH * 0.34));
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${Math.round(w * 0.042)}px sans-serif`;
    ctx.fillText(String(curWp.title).slice(0, 20), pad + 20, botY + Math.round(botH * 0.72));

    // Progress bar inside bottom card
    ctx.fillStyle = "rgba(148,163,184,0.22)";
    ctx.fillRect(pad + 20, botY + botH - 12, w - pad * 2 - 40, 5);
    ctx.fillStyle = curWp.color || "#38bdf8";
    ctx.fillRect(pad + 20, botY + botH - 12, (w - pad * 2 - 40) * p, 5);

    // Outro summary + QR overlay during final 18%
    if (p > 0.82) {
      const alpha = Math.min(1, (p - 0.82) / 0.10);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(2, 6, 23, 0.88)";
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = "center";
      ctx.fillStyle = "#38bdf8";
      ctx.font = `800 ${Math.round(w * 0.036)}px sans-serif`;
      ctx.fillText("JPGO｜日本玩爆地圖", w / 2, h * 0.25);
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 ${Math.round(w * 0.058)}px sans-serif`;
      ctx.fillText(String(timeline.title).slice(0, 14), w / 2, h * 0.34);
      ctx.fillStyle = "#facc15";
      ctx.font = `800 ${Math.round(w * 0.046)}px sans-serif`;
      ctx.fillText(`${timeline.daysCount} 天 · ${timeline.totalStops} 站 · ${timeline.totalKm} km`, w / 2, h * 0.43);

      const qrSize = Math.round(Math.min(w, h) * 0.30);
      const shareUrl = app.buildShareTripUrl?.() || (typeof location !== "undefined" ? location.href : "https://jpgo-japan-map.jl-dev3702.workers.dev/");
      drawQr(ctx, shareUrl, Math.round(w / 2 - qrSize / 2), Math.round(h * 0.50), qrSize);
      ctx.fillStyle = "#94a3b8";
      ctx.font = `700 ${Math.round(w * 0.028)}px sans-serif`;
      ctx.fillText("掃描 QR 打開同款日本路線", w / 2, h * 0.50 + qrSize + Math.round(h * 0.05));
      ctx.restore();
    }
  }

  function stopAnim() {
    replayState.playing = false;
    if (replayState.rafId) {
      try { cancelAnimationFrame(replayState.rafId); } catch {}
      replayState.rafId = 0;
    }
  }

  function startPlayback(onComplete) {
    const canvas = document.getElementById("jpgoReplayCanvas");
    const app = getApp();
    if (!canvas || !app.state?.plan) return;
    stopAnim();
    const timeline = buildReplayTimeline(app.state.plan, { dayIdx: replayState.dayIdx, aspect: replayState.aspect, durationSec: 10 });
    const ctx = canvas.getContext("2d");
    replayState.playing = true;
    replayState.lastTs = 0;
    replayState.lastStopIdx = -1;
    if (replayState.progress >= 0.99) replayState.progress = 0;

    const tick = ts => {
      if (!replayState.playing) return;
      if (!replayState.lastTs) replayState.lastTs = ts;
      const dt = Math.min(0.1, (ts - replayState.lastTs) / 1000);
      replayState.lastTs = ts;
      replayState.progress = Math.min(1, replayState.progress + (dt * replayState.speed) / timeline.durationSec);
      const stopNow = Math.floor(Math.min(1, replayState.progress / 0.82) * Math.max(0, timeline.totalStops - 1));
      if (stopNow !== replayState.lastStopIdx) {
        replayState.lastStopIdx = stopNow;
        if (stopNow >= 0) playGentleChime();
      }
      drawReplayFrame(ctx, canvas.width, canvas.height, timeline, replayState.progress);
      if (replayState.progress < 1) {
        replayState.rafId = requestAnimationFrame(tick);
      } else {
        replayState.playing = false;
        replayState.rafId = 0;
        if (typeof onComplete === "function") onComplete();
      }
    };
    replayState.rafId = requestAnimationFrame(tick);
  }

  async function recordAndDownload() {
    const app = getApp();
    const canvas = document.getElementById("jpgoReplayCanvas");
    const statusEl = document.getElementById("replayStatusTxt");
    if (!canvas || !app.state?.plan) return;
    if (typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      if (statusEl) statusEl.textContent = "⚠️ 此瀏覽器不支援 WebM 錄影，已為您改存高畫質關鍵影格 PNG！";
      const timeline = buildReplayTimeline(app.state.plan, { dayIdx: replayState.dayIdx, aspect: replayState.aspect });
      drawReplayFrame(canvas.getContext("2d"), canvas.width, canvas.height, timeline, 0.95);
      downloadBlobOrUrl(canvas.toDataURL("image/png"), "jpgo_route_replay.png");
      return;
    }

    const mimes = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    const mimeType = mimes.find(m => MediaRecorder.isTypeSupported?.(m)) || "";
    const stream = canvas.captureStream(30);
    let recorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      if (statusEl) statusEl.textContent = "⚠️ 錄影初始化失敗，改存 PNG 封面圖。";
      downloadBlobOrUrl(canvas.toDataURL("image/png"), "jpgo_route_replay.png");
      return;
    }

    const chunks = [];
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = () => {
      replayState.recording = false;
      const blob = new Blob(chunks, { type: mimeType || "video/webm" });
      const url = URL.createObjectURL(blob);
      downloadBlobOrUrl(url, `jpgo_replay_${replayState.aspect.replace(":", "x")}.webm`, true);
      if (statusEl) statusEl.textContent = `✅ 已輸出 WebM 影片（${Math.round(blob.size / 1024)} KB）！可直接傳到 IG／LINE／YouTube Shorts`;
    };

    replayState.recording = true;
    replayState.progress = 0;
    if (statusEl) statusEl.textContent = "🔴 錄製中，請保持畫面開啟約 10 秒...";
    recorder.start(200);
    startPlayback(() => {
      setTimeout(() => { try { if (recorder.state !== "inactive") recorder.stop(); } catch {} }, 250);
    });
  }

  function renderReplayModal() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;
    const plan = app.state?.plan;
    if (!plan || !plan.days?.length) {
      modal.innerHTML = `<div class="jpgo-modal-head"><span>🎬 路線回放動畫</span><button class="mini-btn" type="button" onclick="window.JpgoRouteReplay.close()">✕</button></div><div class="jpgo-modal-body"><div style="font-size:13px;color:var(--muted);">請先產生或載入一趟行程，即可製作 Relive 風格路線動畫影片！</div></div>`;
      return;
    }

    const isPort = replayState.aspect === "9:16";
    const cw = isPort ? 540 : 960;
    const ch = isPort ? 960 : 540;
    const dayOpts = [`<option value="-1" ${replayState.dayIdx === -1 ? "selected" : ""}>整趟 (${plan.days.length}天)</option>`]
      .concat(plan.days.map((_, i) => `<option value="${i}" ${replayState.dayIdx === i ? "selected" : ""}>Day ${i + 1}</option>`))
      .join("");

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🎬 ${esc(app.t?.("replayModalTitle") || "路線回放動畫影片 (Relive 風格)")}</span>
        <button class="mini-btn" type="button" onclick="window.JpgoRouteReplay.close()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:9px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button class="mini-btn ${isPort ? "on-starred" : ""}" type="button" onclick="window.JpgoRouteReplay.setAspect('9:16')">📱 9:16 限動</button>
          <button class="mini-btn ${!isPort ? "on-starred" : ""}" type="button" onclick="window.JpgoRouteReplay.setAspect('16:9')">🖥️ 16:9 橫版</button>
          <select id="replayDaySel" style="padding:4px 6px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12px;">${dayOpts}</select>
          <button class="mini-btn" type="button" onclick="window.JpgoRouteReplay.toggleMapStyle()">${replayState.mapStyle === "dark" ? "🌃 暗黑圖" : "🗺️ 彩色圖"}</button>
          <button class="mini-btn ${replayState.chime ? "on-starred" : ""}" type="button" onclick="window.JpgoRouteReplay.toggleChime()">${replayState.chime ? "🔔 音效開" : "🔕 靜音"}</button>
        </div>
        <div class="replay-canvas-wrap">
          <canvas id="jpgoReplayCanvas" width="${cw}" height="${ch}" style="max-height:${isPort ? "340px" : "240px"};"></canvas>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn" type="button" style="flex:1;" onclick="window.JpgoRouteReplay.togglePlay()">▶️ 播放 / 重播</button>
          <button class="btn btn-primary" type="button" style="flex:1.4;font-weight:800;" onclick="window.JpgoRouteReplay.recordAndDownload()">🎬 錄製並下載影片 (.webm)</button>
        </div>
        <div id="replayStatusTxt" style="font-size:11.5px;color:var(--muted);">純本機 Canvas 即時繪製，絕不擷取外部音樂版權音軌。</div>
      </div>
    `;

    const sel = document.getElementById("replayDaySel");
    if (sel) sel.onchange = e => { replayState.dayIdx = Number(e.target.value); replayState.progress = 0; renderReplayModal(); };
    const canvas = document.getElementById("jpgoReplayCanvas");
    if (canvas) {
      const timeline = buildReplayTimeline(plan, { dayIdx: replayState.dayIdx, aspect: replayState.aspect });
      replayState.tiles = [];
      replayState.tilesToken++;
      const myToken = replayState.tilesToken;
      drawReplayFrame(canvas.getContext("2d"), cw, ch, timeline, replayState.progress || 0.45, []);
      if (timeline.viewport && window.JpgoMapTiles?.loadTilesForViewport) {
        window.JpgoMapTiles.loadTilesForViewport(timeline.viewport, cw, ch, replayState.mapStyle).then(tiles => {
          if (myToken !== replayState.tilesToken || !tiles.length) return;
          replayState.tiles = tiles;
          const liveCanvas = document.getElementById("jpgoReplayCanvas");
          if (liveCanvas && !replayState.playing) {
            drawReplayFrame(liveCanvas.getContext("2d"), cw, ch, timeline, replayState.progress || 0.45, tiles);
          }
        }).catch(() => {});
      }
    }
  }

  function openModal() {
    const app = getApp();
    const modal = app.openFeatureModal?.("route-replay");
    if (!modal) return;
    modal.id = "jpgoFeatureModalBody";
    replayState.progress = 0.42;
    renderReplayModal();
  }

  function close() {
    stopAnim();
    getApp().closeFeatureModal?.();
  }

  window.JpgoRouteReplay = {
    buildReplayTimeline,
    drawReplayFrame,
    openModal,
    close,
    setAspect: a => { stopAnim(); replayState.aspect = a; replayState.progress = 0.42; renderReplayModal(); },
    toggleMapStyle: () => { replayState.mapStyle = replayState.mapStyle === "dark" ? "voyager" : "dark"; renderReplayModal(); },
    toggleChime: () => { replayState.chime = !replayState.chime; renderReplayModal(); },
    togglePlay: () => {
      if (replayState.playing) stopAnim();
      else { replayState.progress = 0; startPlayback(); }
    },
    recordAndDownload,
  };

  // ============================================================
  // 🏅 #35 Achievement Badges & Titles System
  // ============================================================
  const BADGE_STORE_KEY = "jpgo_unlocked_badges_v1";

  const ACHIEVEMENTS = [
    { id: "first_step", icon: "👣", tier: "bronze", title: "初踏東瀛", desc: "標記第 1 個去過的日本景點", eval: s => ({ unlocked: s.totalVisited >= 1, current: s.totalVisited, target: 1 }) },
    { id: "pref_3", icon: "🗺️", tier: "bronze", title: "三縣探索者", desc: "踩點滿 3 個都道府縣", eval: s => ({ unlocked: s.prefCount >= 3, current: s.prefCount, target: 3 }) },
    { id: "pref_10", icon: "🧭", tier: "silver", title: "列島行腳僧", desc: "踩點滿 10 個都道府縣", eval: s => ({ unlocked: s.prefCount >= 10, current: s.prefCount, target: 10 }) },
    { id: "pref_24", icon: "🗾", tier: "gold", title: "半壁江山制霸", desc: "征服日本過半（24 縣以上）", eval: s => ({ unlocked: s.prefCount >= 24, current: s.prefCount, target: 24 }) },
    { id: "pref_47", icon: "👑", tier: "legend", title: "47 都道府縣神話", desc: "全制霸日本全部 47 都道府縣！", eval: s => ({ unlocked: s.prefCount >= 47, current: s.prefCount, target: 47 }) },
    { id: "kanto_master", icon: "🗼", tier: "silver", title: "關東霸主", desc: "去過關東地區滿 8 處景點", eval: s => ({ unlocked: (s.byRegion["關東"] || 0) >= 8, current: s.byRegion["關東"] || 0, target: 8 }) },
    { id: "kansai_master", icon: "⛩️", tier: "silver", title: "關西制霸者", desc: "去過關西地區滿 8 處景點", eval: s => ({ unlocked: (s.byRegion["關西"] || 0) >= 8, current: s.byRegion["關西"] || 0, target: 8 }) },
    { id: "hokkaido_explorer", icon: "❄️", tier: "silver", title: "北國冒險家", desc: "去過北海道滿 5 處景點", eval: s => ({ unlocked: (s.byPref["北海道"] || 0) >= 5, current: s.byPref["北海道"] || 0, target: 5 }) },
    { id: "kyushu_hot", icon: "♨️", tier: "silver", title: "九州熱血派", desc: "去過九州・沖繩滿 5 處景點", eval: s => ({ unlocked: (s.byRegion["九州・沖繩"] || 0) >= 5, current: s.byRegion["九州・沖繩"] || 0, target: 5 }) },
    { id: "ramen_king", icon: "🍜", tier: "gold", title: "拉麵王", desc: "制霸 5 間以上拉麵／麵類名店", eval: s => ({ unlocked: (s.byCat["拉麵・麵類"] || 0) >= 5, current: s.byCat["拉麵・麵類"] || 0, target: 5 }) },
    { id: "cafe_hunter", icon: "☕", tier: "silver", title: "咖啡甜點獵人", desc: "踩點 5 間咖啡／甜點／烘焙店", eval: s => ({ unlocked: (s.byCat["咖啡・甜點・烘焙"] || 0) >= 5, current: s.byCat["咖啡・甜點・烘焙"] || 0, target: 5 }) },
    { id: "meat_lover", icon: "🍖", tier: "silver", title: "肉食暴君", desc: "吃過 4 間燒肉／肉料理／炸物", eval: s => ({ unlocked: (s.byCat["燒肉・肉料理・炸物"] || 0) >= 4, current: s.byCat["燒肉・肉料理・炸物"] || 0, target: 4 }) },
    { id: "shrine_pilgrim", icon: "🏯", tier: "gold", title: "朱印朝聖大師", desc: "參拜 6 處神社／寺廟／城堡", eval: s => ({ unlocked: (s.byCat["神社・寺廟・城堡・文化"] || 0) >= 6, current: s.byCat["神社・寺廟・城堡・文化"] || 0, target: 6 }) },
    { id: "onsen_sage", icon: "🧖", tier: "silver", title: "湯治仙人", desc: "體驗 3 處溫泉／旅宿飯店", eval: s => ({ unlocked: (s.byCat["溫泉・住宿飯店"] || 0) >= 3, current: s.byCat["溫泉・住宿飯店"] || 0, target: 3 }) },
    { id: "march_survivor", icon: "🥾", tier: "gold", title: "行軍鐵人", desc: "規劃單日 ≥10 站或累積已去過 30 處", eval: s => ({ unlocked: s.maxPlanDayStops >= 10 || s.totalVisited >= 30, current: Math.max(s.maxPlanDayStops, Math.min(30, s.totalVisited)), target: 10 }) },
    { id: "anime_otaku", icon: "🎬", tier: "bronze", title: "聖地巡禮者", desc: "開啟或造訪動漫聖地景點", eval: s => ({ unlocked: s.animeActiveCount >= 1 || s.animeVisited >= 1, current: s.animeActiveCount + s.animeVisited, target: 1 }) },
    { id: "pioneer_submit", icon: "🗺️", tier: "gold", title: "秘境開拓者", desc: "投稿 1 處私房景點給全站旅人分享", eval: s => ({ unlocked: (s.submittedSpots || 0) >= 1, current: Math.min(s.submittedSpots || 0, 1), target: 1 }) },
  ];

  function loadUnlockedSet() {
    try {
      const arr = JSON.parse(localStorage.getItem(BADGE_STORE_KEY) || "[]");
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function saveUnlockedSet(setObj) {
    try { localStorage.setItem(BADGE_STORE_KEY, JSON.stringify(Array.from(setObj))); } catch {}
  }

  function gatherStats() {
    const app = getApp();
    const byPref = {};
    const byRegion = {};
    const byCat = {};
    let animeVisited = 0;
    let totalVisited = 0;
    (app.userState?.visited || new Set()).forEach(id => {
      const p = app.placeById?.get(id);
      if (!p) return;
      totalVisited++;
      if (p.pref && p.pref !== "自訂" && p.pref !== "聖地") byPref[p.pref] = (byPref[p.pref] || 0) + 1;
      if (p.region && p.region !== "自訂" && p.region !== "聖地") byRegion[p.region] = (byRegion[p.region] || 0) + 1;
      if (p.cat) byCat[p.cat] = (byCat[p.cat] || 0) + 1;
      if (p.isAnimeStop) animeVisited++;
    });
    const maxPlanDayStops = (app.state?.plan?.days || []).reduce((m, d) => Math.max(m, (d || []).length), 0);
    let submittedSpots = 0;
    try { submittedSpots = Number(localStorage.getItem("jpgo_spot_submit_count_v1") || 0) || 0; } catch {}
    return {
      totalVisited,
      prefCount: Object.keys(byPref).length,
      byPref,
      byRegion,
      byCat,
      animeVisited,
      animeActiveCount: app.animeState?.active?.size || 0,
      maxPlanDayStops,
      submittedSpots,
    };
  }

  function computeRank(unlockedCount) {
    if (unlockedCount >= 14) return { title: "🇯🇵 列島傳說旅神", lv: "SSR", color: "#9333ea" };
    if (unlockedCount >= 10) return { title: "👑 特級日本遠征官", lv: "SR", color: "var(--warn)" };
    if (unlockedCount >= 6) return { title: "🚄 新幹線老司機", lv: "R", color: "var(--accent)" };
    if (unlockedCount >= 2) return { title: "🎒 進階自由行旅人", lv: "UC", color: "var(--ok)" };
    return { title: "🌱 日本新手冒險者", lv: "N", color: "var(--muted)" };
  }

  function evaluate(customStats) {
    const s = customStats || gatherStats();
    const prev = loadUnlockedSet();
    const items = ACHIEVEMENTS.map(a => {
      const r = a.eval(s);
      return { ...a, ...r };
    });
    const unlockedItems = items.filter(x => x.unlocked);
    const newlyUnlocked = unlockedItems.filter(x => !prev.has(x.id));
    return {
      stats: s,
      rank: computeRank(unlockedItems.length),
      unlockedCount: unlockedItems.length,
      totalCount: items.length,
      items,
      newlyUnlocked,
    };
  }

  function checkNewUnlocksAndToast() {
    const res = evaluate();
    if (res.newlyUnlocked.length > 0) {
      const prev = loadUnlockedSet();
      res.newlyUnlocked.forEach(b => prev.add(b.id));
      saveUnlockedSet(prev);
      const first = res.newlyUnlocked[0];
      getApp().showToast?.(`🏅 解鎖成就「${first.icon} ${first.title}」！（${res.unlockedCount}/${res.totalCount}）`);
    }
    return res;
  }

  function renderInlineCard(containerEl) {
    if (!containerEl) return;
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const res = evaluate();
    const pct = Math.round((res.unlockedCount / Math.max(1, res.totalCount)) * 100);
    const preview = res.items.slice(0, 8);
    containerEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <h3 style="margin:0;">🏅 ${esc(app.t?.("badgesCardHeading") || "日本旅人成就徽章與稱號")}</h3>
        <button class="mini-btn" type="button" onclick="window.JpgoBadges.openModal()">${esc(app.t?.("badgesOpenAllBtn") || "全部徽章 / 圖卡")}</button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12.5px;font-weight:800;">
        <span style="color:${res.rank.color};">[${res.rank.lv}] ${esc(res.rank.title)}</span>
        <span>${res.unlockedCount} / ${res.totalCount} (${pct}%)</span>
      </div>
      <div class="quiz-prog-track"><div class="quiz-prog-fill" style="width:${pct}%;background:${res.rank.color};"></div></div>
      <div class="jpgo-badge-grid">
        ${preview.map(b => `
          <div class="jpgo-badge-item ${b.unlocked ? `is-on tier-${b.tier}` : "is-lock"}" title="${esc(b.desc)}">
            <span class="jpgo-badge-ico">${b.icon}</span>
            <span class="jpgo-badge-name">${esc(b.title)}</span>
          </div>
        `).join("")}
      </div>
    `;
  }

  function downloadBadgeCardPng() {
    const app = getApp();
    const res = evaluate();
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
    bg.addColorStop(0, "#0f172a");
    bg.addColorStop(1, "#1e1b4b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1080, 1350);

    ctx.textAlign = "center";
    ctx.fillStyle = "#38bdf8";
    ctx.font = "800 32px sans-serif";
    ctx.fillText("JPGO｜日本玩爆地圖 · 成就圖鑑", 540, 92);
    ctx.fillStyle = res.rank.color;
    ctx.font = "900 54px sans-serif";
    ctx.fillText(`[${res.rank.lv}] ${res.rank.title}`, 540, 170);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 30px sans-serif";
    ctx.fillText(`已解鎖 ${res.unlockedCount} / ${res.totalCount} 枚徽章 · ${res.stats.prefCount} / 47 縣 · ${res.stats.totalVisited} 個足跡`, 540, 228);

    const cols = 4;
    const bw = 220, bh = 185, gap = 24;
    const startX = (1080 - (cols * bw + (cols - 1) * gap)) / 2;
    const startY = 278;
    res.items.forEach((b, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (bw + gap);
      const y = startY + row * (bh + gap);
      ctx.fillStyle = b.unlocked ? "rgba(56, 189, 248, 0.16)" : "rgba(148, 163, 184, 0.08)";
      roundRect(ctx, x, y, bw, bh, 20);
      ctx.fill();
      ctx.strokeStyle = b.unlocked ? "#facc15" : "rgba(148,163,184,0.2)";
      ctx.lineWidth = b.unlocked ? 3 : 1.5;
      ctx.stroke();
      ctx.globalAlpha = b.unlocked ? 1 : 0.35;
      ctx.font = "54px sans-serif";
      ctx.fillText(b.icon, x + bw / 2, y + 84);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "800 22px sans-serif";
      ctx.fillText(b.title, x + bw / 2, y + 132);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 18px sans-serif";
      ctx.fillText(`${Math.min(b.current, b.target)}/${b.target}`, x + bw / 2, y + 162);
      ctx.globalAlpha = 1;
    });

    drawQr(ctx, "https://jpgo-japan-map.jl-dev3702.workers.dev/", 460, 1138, 160);
    downloadBlobOrUrl(canvas.toDataURL("image/png"), "jpgo_achievement_badges.png");
    app.showToast?.("🏅 已下載成就徽章圖鑑卡 PNG！");
  }

  function openModal() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = app.openFeatureModal?.("badges");
    if (!modal) return;
    modal.id = "jpgoFeatureModalBody";
    const res = evaluate();
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🏅 ${esc(app.t?.("badgesModalTitle") || "日本旅人成就徽章館")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div class="hud-card" style="text-align:center;">
          <div style="font-size:18px;font-weight:900;color:${res.rank.color};">[${res.rank.lv}] ${esc(sc(res.rank.title))}</div>
          <div style="font-size:12px;color:var(--muted);margin-top:4px;">${sc(`已解鎖 ${res.unlockedCount} / ${res.totalCount} 枚徽章（去過 ${res.stats.totalVisited} 處 · ${res.stats.prefCount} / 47 都道府縣）`)}</div>
        </div>
        <div class="jpgo-badge-grid is-modal">
          ${res.items.map(b => `
            <div class="jpgo-badge-item ${b.unlocked ? `is-on tier-${b.tier}` : "is-lock"}">
              <span class="jpgo-badge-ico">${b.icon}</span>
              <span class="jpgo-badge-name">${esc(sc(b.title))}</span>
              <span class="jpgo-badge-desc">${esc(sc(b.desc))}</span>
              <span class="jpgo-badge-prog">${Math.min(b.current, b.target)} / ${b.target}</span>
            </div>
          `).join("")}
        </div>
        <button class="btn btn-primary" type="button" style="width:100%;min-height:42px;font-weight:800;" onclick="window.JpgoBadges.downloadBadgeCardPng()">${sc("📸 下載成就圖鑑卡 PNG")}</button>
      </div>
    `;
  }

  window.JpgoBadges = {
    ACHIEVEMENTS,
    evaluate,
    checkNewUnlocksAndToast,
    renderInlineCard,
    downloadBadgeCardPng,
    openModal,
  };
})();
