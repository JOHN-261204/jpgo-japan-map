# 🇯🇵 JPGO｜日本玩爆地圖

涵蓋日本 **47/47 都道府縣**、精選 **3,714 筆**（100% 全部定位）景點、美食、拉麵、咖啡甜點、溫泉住宿與秘境的純靜態互動旅遊地圖與資料庫。

<!-- 綁定 Cloudflare Pages 後預期公開網址：https://jpgo-japan-map.pages.dev -->

---

## ✨ 功能特色

- **純靜態免後端**：只靠 `web/index.html` 與 `web/places_data.js` 即可在任何裝置秒開瀏覽。
- **6 種免費免金鑰圖磚**：內建 OpenStreetMap、日本國土地理院（淡色／標準）、深色地圖、Esri 街圖與衛星影像。
- **多維度即時篩選**：支援大區域、47 都道府縣、10 大自動分類、關鍵字多詞搜尋、有筆記、視野內篩選與疑似重複提示。
- **旅途神隊友工具**：
  - 📍 **雷達點選模式**：點地圖任一位置，立即找出周圍 1 / 3 / 10 / 30 km 內存過的口袋名單。
  - 🔥 **熱區密度圖**：一秒看出最常存點的區域聚落。
  - ⭐ / ✅ **本地行程與足跡紀錄**：瀏覽器自動記憶（`localStorage`），免登入即可標記。
  - 🎬 **聖地巡禮圖層（Anitabi 整合）**：支援同時疊加多部動畫聖地、即時搜尋（繁／簡／日文或貼上 Anitabi 網址 / Bangumi ID）、顯示實景對照截圖與集數時間，還可從任一名場面一鍵啟動雷達找出周圍存過的口袋名單美食！
  - 🔗 **一鍵免費查詢**：每張地點卡可直接開啟 **Google Maps**（實景照／營業狀態／導航）、**Tabelog 食べログ**（美食評分）、**Google 搜尋**（食記攻略）與 **Anitabi 附近聖地**。
  - 📤 **CSV 匯出**：可將目前篩選結果一鍵匯出為 UTF-8 BOM CSV（Excel / Google Sheets 直接開啟不亂碼）。

---

## 📂 專案結構

```text
japan-map/
├── web/
│   ├── index.html        # 互動地圖網頁主體（含 SITE_CONFIG 快速設定區）
│   └── places_data.js    # 前端精簡點位資料（3,714 筆 100% 已定位日本地點）
├── data/
│   ├── japan_places.csv  # 完整表格資料庫（3,714 筆，47/47 都道府縣）
│   └── summary.json      # 區域、都道府縣與分類統計摘要
└── scripts/
    └── process_places.py # S2 Cell ID 離線座標解碼 + 47 都道府縣定位 + 關鍵字分類腳本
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

## 🤝 歡迎一起貢獻與改善

目前資料庫尚有部分純店名暫歸於「其他待分類」。歡迎透過 **Issues** 或 **Pull Request** 一起升級這個日本地圖：

- 🏷️ 補充 `scripts/process_places.py` 裡的關鍵字分類規則
- 📱 優化手機版介面、篩選體驗或新增實用小功能

---

## 📜 聖地巡禮資料來源與授權

- **聖地巡禮地標與對照截圖**：透過 [Anitabi 動畫巡禮地圖](https://www.anitabi.cn/map) 公開 API 動態載入，依 [CC BY-NC-SA 4.0（姓名標示－非商業性－相同方式分享）](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans) 授權使用，並於地標彈窗保留原始出處與作品資訊連結。
- **作品搜尋索引**：採用 [Bangumi 番組計劃](https://bgm.tv/) 公開條目資料。
