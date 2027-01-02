# VEH-01 INT-12 · 獨立動態首頁、按需啟動、重進快取
基準 a732cef075ba29f25053d50310fce385766023ec (INT-11)。玩家明確更正：「首頁是背景不是實景!!!」「開始頁也不用先加載了會卡死」。本版不重做遊戲場景或替換玩家既有車隊、地圖、預設出生點、存檔、材質品質。

## 對照影片
65 秒實際錄影前段 0–20s 為獨立桌布、主選單與設定；21s 約 15%、22s 約 53%、23s 約 97%；24–33s 由高空城市視角下降到街道。這只證明影片所示當次載入及飛入節奏，不揭露該遊戲的資產大小、快取架構或首次/再次的真實差距。影片無像素、音樂及素材用於遊戲。

## 首頁與載入
- 使用原向量 Logo 與既有首頁排版。全新獨立維港夕照背景 [lumoplank, CC0](https://commons.wikimedia.org/wiki/File:Hong_Kong,_Part_3_-_HongKong8643.jpg)，2160×1440 約 270 KiB WebP。水面局部動效、燈點、緩推鏡，支援降低動態；原 AI 圖未回歸，INT11 街廓 SVG 不再隨現版發佈。
- 移除首屏 modulepreload、engine.js、vh-media.js 及 game.js 靜態注入。只在玩家點開始（或既有明確診斷網址）時加載引擎及媒體解析器，成功後才啟動遊戲 module。設定使用原設定鍵，不在首頁建立 WebGL、跑 simulation 或載入任何車模/地圖。
- 中央實際進度指示；資產完整前不揭露場景。第一個安全空拍約從碼頭外海 435m、上方 340m 起始，按碰撞收短；街景貼圖與八方向實際暖機以已繪出空拍影像蓋住暫時鏡位切換。就緒後最長 6.2 秒平滑進場到玩家實際鏡頭（短距縮短、減少動態直入）。不在首頁做任何遊戲工作。這是本作真實場景，不是參考影片或預製白模。未刪舊載具/遊戲資產或變更夜景。
- 新增 `window.__hkArrivalTimings12` 實際啟動各階段耗時及 `window.__vhStreetCacheStats`，供後續針對真機區分下載、解碼與 GPU 編譯。

## 速度的具體原因與修改
現版完整 canonical manifest 約 688 MiB（含全部歷史資產與車輛；並非一次啟動下載量）。11.27 MiB 未壓縮遊戲 JS、158 個被拆到同源既有素材主機的街景媒體映射（23 GLB、135 KTX2，全部原始媒體合計 189.3 MiB，非全部啟動請求）。之前只有車模做長效內容地址快取，街景包用 script 包裝、base64 解碼與 SHA 檢驗，每次可能重驗/重新下載；原始站 Cache-Control max-age=0,must-revalidate 並不能證明每個資產都重新完整下載。既有完整資產及八方向 shader、GPU 預備也是每次必需工作。
- 街景媒體改用 CacheStorage，SHA-256 內容地址，而非隨版號改變。按需讀取、校驗及寫入，10 組真實 HTTP fixture + 模擬持久儲存測試：兩份真正遊戲資產首次 2 次包裝下載，3,206,249 raw bytes；新頁後同素材 0 次包裝下載、0 raw bytes、3,206,249 bytes 讀快取；改 hash 僅更新項重下載。損壞、失敗、配額/儲存不可用正常回退。磁碟寫入不阻擋進場。未把 fixture 當實機計時。
- 上傳貼圖去重（同一 texture/version），首次可見材質只由真實 draw 編譯，待 ground/litter 就緒後一次完整編譯；移除無條件每批等待 refresh，按 7ms CPU budget 讓步，GPU fence 至多合併兩方向。等量 96 texture recording driver fixture：refresh waits 46→16、fences 12→8、initTexture 128→97、explicit compile 3→2，11 draw/8 heading 不變。一個真實 version 改變測試仍重新上傳。

## 驗證及限制
- 管理瀏覽器實際開首頁、畫面設定，只有 title JS script、0 modulepreload、0 viewport canvas、無載入進度；回到首頁再按開始，媒體/引擎/遊戲 JS 才出現，實際進度 5%。雲端 WebGL2 disabled，驗證了錯誤頁可重試；未聲稱全城渲染通過。
- `node tests/launch-ui11.mjs`：現版本實際 JS 的 DOM 替身狀態檢查；0 閒置載入、實際 click 動態順序且避免重複、診斷入口、畫質/解析度及錯誤復原。
- `node tests/title-camera11.mjs`：48 例、5,008 個 Three r162 鏡頭測點，零提前或重複入場，還原玩家鏡頭；`node tests/boot-budget12.mjs`：GPU 失敗及中途 context generation 改變正確封閘。
- 地景 36/36 cells，58 layers，76 退役原節點，14/14 照片；八方向和原全部地圖／雷達/車輛測試，30 個車輛程式級測試、實際內容快取測試照常通過。
- 不保證 3 秒整個遊戲入場，也不保證每台裝置持久存放全部素材；實際讀盤時間、冷/暖啟動、GPU 編譯、空拍畫質和實機 FPS 需 Windows 玩家端驗證。
