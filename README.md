# 🇯🇵 JPGO｜日本玩爆地圖

涵蓋日本 **47/47 都道府縣**、精選 **3,714 筆**（100% 全部定位）景點、美食、拉麵、咖啡甜點、溫泉住宿與秘境的純靜態互動旅遊地圖與資料庫。

<!-- 綁定 Cloudflare Pages 後預期公開網址：https://jpgo-japan-map.pages.dev -->

---

## ✨ 功能特色

- **App 級跨裝置體驗（電腦＋手機雙棲 PWA）**：
  - **桌機版**：滿版地圖＋左側毛玻璃浮動 4 分頁面板（支援一鍵收合全螢幕看地圖）。
  - **手機版**：100% 滿版地圖＋三段式可拖拉底部抽屜（Bottom Sheet）＋底部 4 分頁導覽列（`🗺️ 探索`、`🎬 聖地`、`⭐ 行程`、`📊 制霸`）＋滑出式詳情卡。
  - **可安裝至主畫面＆離線使用**：支援 iPhone（加入主畫面）與 Android（安裝應用程式），內建 Service Worker 離線快取核心點位與聖地資料。
- **亮色／深色雙色主題一鍵切換**：清爽日系白（日間戶外好閱讀）與深色毛玻璃自由切換，自動記憶偏好。
- **6 種免費免金鑰圖磚**：內建 OpenStreetMap、日本國土地理院（淡色／標準）、深色地圖、Esri 街圖與衛星影像。
- **多維度即時篩選**：支援大區域、47 都道府縣、10 大可橫滑分類標籤、關鍵字多詞搜尋、有筆記、視野內篩選與疑似重複提示。
- **旅途神隊友工具**：
  - 🔗 **一鍵行程分享網址（`?trip=...`）**：在「⭐ 行程」分頁可自訂行程名稱並產生精簡分享連結，旅伴點開即可在地圖預覽並一鍵匯入自己的行程。
  - 💾 **足跡備份還原**：支援「⭐ 本次行程」與「✅ 已去過」的 JSON 匯出備份與換機還原，並保留 CSV 匯出功能。
  - 📍 **雷達點選模式**：點地圖任一位置，立即找出周圍 1 / 3 / 10 / 30 km 內存過的口袋名單。
  - 🔥 **熱區密度圖**：一秒看出最常存點的區域聚落。
  - 🕒 **開源店鋪與景點資訊（OpenStreetMap + Wikidata + Wikimedia Commons）**：批次整合營業時間、電話、官方網站、料理細項與開源實景照片，並支援點擊地標即時搜尋附近 180m 開源實景照與一鍵開啟 Google 街景。
  - 🎬 **聖地巡禮圖層（開源秒開版）**：內建 16 部熱門日本動畫（共 84 個巡禮名場面座標與 Wikimedia Commons 實景照），零延遲秒開、支援同時多部疊加、即時搜尋（繁／簡／日文或場域名稱），還可從任一名場面一鍵啟動雷達找出周圍存過的口袋名單美食！
  - 🔗 **一鍵免費查詢**：每張地點詳情卡可直接開啟 **Google Maps 導航**、**Google 實景街景**、**官方網站**、**Tabelog 食べログ** 與 **Google 搜尋**。

---

## 📂 專案結構

```text
japan-map/
├── web/
│   ├── index.html          # App 化互動地圖主體（亮暗雙色、Bottom Sheet、行程分享與 SITE_CONFIG）
│   ├── places_data.js      # 前端精簡點位資料（3,714 筆日本地點 + OSM 營業/官網/料理資訊）
│   ├── pilgrimage_data.js  # 16 部熱門動畫聖地巡禮開源座標與 Wikimedia 實景照
│   ├── manifest.json       # PWA 應用程式設定檔（支援安裝到桌面與全螢幕開啟）
│   ├── sw.js               # Service Worker 離線快取腳本
│   ├── icon.svg            # App 向量圖示
│   ├── icon-192.png        # App 圖示（192×192）
│   └── icon-512.png        # App 圖示（512×512）
├── data/
│   ├── japan_places.csv          # 完整表格資料庫（含 OSM 營業時間、電話、官網、料理細項）
│   ├── custom_places.csv         # 手動補點 / 網友投稿擴充表（免重匯 Takeout）
│   ├── extra_lists/              # 額外 Google Takeout 清單 CSV 放置資料夾
│   ├── osm_enrichment.json       # OpenStreetMap + Wikidata 批次補齊快取檔（穩定 ID）
│   └── summary.json              # 區域、都道府縣與分類統計摘要
└── scripts/
    ├── update_all.py             # 一鍵增量更新腳本（僅補抓新增點位，秒速完成）
    ├── process_places.py         # 穩定 ID 編碼 + S2 解碼 + 47 都道府縣定位 + 多來源合併
    ├── enrich_osm.py             # OpenStreetMap Overpass + Wikidata 批次補資料腳本
    ├── build_pilgrimage_data.py  # 開源動畫聖地巡禮與 Wikimedia 照片建置腳本
    └── generate_icons.py         # 純 Python 生成 192×192 / 512×512 App PNG 圖示腳本
```

---

## ⚙️ 自訂標題與 GitHub 連結

打開 [`web/index.html`](web/index.html)，在 `<script>` 最上方的 `SITE_CONFIG` 區塊即可直接修改（在 GitHub 網頁版也能直接編輯存檔，連動 Cloudflare Pages 後會自動更新網站）：

```js
const SITE_CONFIG = {
  brandTitle: "🇯🇵 JPGO｜日本玩爆地圖",
  pageTitle: "JPGO｜日本玩爆地圖 — 全日本 47 都道府縣景點美食資料庫",
  statsTitle: "📊 JPGO｜日本玩爆地圖 — 制霸統計儀表板",
  exportPrefix: "JPGO_日本玩爆地圖",
  githubUrl: "https://github.com/JOHN-261204/jpgo-japan-map",
  githubLabel: "GitHub",
};
```

---

## ➕ 未來如何輕鬆擴充景點與聖地

所有點位採用 **永久穩定 ID** 編碼（由 Google Maps 特徵碼 / 網址 / 座標計算），且介面 `web/index.html` 與資料完全分離，未來擴充**不會讓已儲存的「⭐ 行程」、「✅ 去過」或 `?trip=` 分享網址錯位**：

1. **零星補點／網友投稿**：直接將新地點填入 [`data/custom_places.csv`](data/custom_places.csv)（填地點名稱＋Google Maps 連結或經緯度即可）。
2. **新增其他 Google Takeout 清單**：把新的 `.csv` 清單放進 `data/extra_lists/` 資料夾，會自動合併並去除重複點。
3. **新增更多動漫聖地作品**：編輯 [`scripts/build_pilgrimage_data.py`](scripts/build_pilgrimage_data.py) 裡的 `WORKS` 清單，網頁面板與搜尋會自動抓出新作品（完全不用改 `web/index.html`）。
4. **一鍵增量更新**：執行以下指令即可自動合併新點、僅針對新增點位補抓 OSM 資訊並重建網站資料：
   ```bash
   python scripts/update_all.py
   ```
   最後將整個 `web/` 資料夾重新部署至 Cloudflare 即可上線！

---

## 🤝 歡迎一起貢獻與改善

目前資料庫尚有部分純店名暫歸於「其他待分類」。歡迎透過 **Issues** 或 **Pull Request** 一起升級這個日本地圖：

- 🏷️ 補充 `scripts/process_places.py` 裡的關鍵字分類規則
- 📱 優化手機版介面、篩選體驗或新增實用小功能

---

## 📜 開源資料來源與授權

- **店鋪營業資訊與地理座標**：© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)（依 ODbL 開放資料庫授權條款標示）與 [Wikidata](https://www.wikidata.org/)（CC0）。
- **景點與聖地實景照片**：透過 [Wikimedia Commons](https://commons.wikimedia.org/) 開放 API 取得（依各照片之 CC BY / CC BY-SA / Public Domain 授權標示並保留原始頁面連結）。
- **作品搜尋索引**：採用 [Bangumi 番組計劃](https://bgm.tv/) 公開條目 API。
