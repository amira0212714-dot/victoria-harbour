# INT-12：首頁視覺素材與啟動責任

首頁背景是獨立的維港攝影動態桌布，不是遊戲場景、幾何模型、參考影片截圖、AI 圖或影音串流。按下開始之前不建立 WebGL context，也不請求地圖、模型、貼圖或遊戲引擎；首頁只需要 HTML（含原選單向量字標）、介面 CSS/JS、本地圖片各一份。設定先存入原有 localStorage，進入遊戲才套用。

- 原始作品：[Hong Kong, Part 3 - HongKong8643](https://commons.wikimedia.org/wiki/File:Hong_Kong,_Part_3_-_HongKong8643.jpg)，[lumoplank 原攝影](https://www.flickr.com/photos/199350666@N08/55329131039)，5,187 × 3,458。香港島天際線與維港的黃昏剪影；不是當下的即時香港。
- 授權：[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)，Commons 檔案頁記載 Flickr 授權已複核。首頁下方保留原作連結；無參考影片像素或音訊。
- 網頁衍生圖片：`game/light/harbour-evening12.webp`，2,160 × 1,440；276,488 bytes，SHA-256 `e00c75819f6ef94fda5b02d41ec40aa1347b372b739965a9a019d4c59e3c33cf`。旋轉方向校正、縮圖、WebP 編碼，裝置尺寸決定顯示裁切，另加 CSS 暗角。桌布動效以緩慢推鏡、海面條帶獨立移動與雙層波紋、遠處模擬渡輪小燈點呈現；並非說原圖拍到一艘航行中的渡輪。支援減少動態。
- 點開始（或原有明確診斷網址）才載入媒體包解析器、經典引擎程式，再開啟遊戲 module。未收遊戲回報首個安全畫面前保持桌布在底，沒有「以白模先補位」的路徑。暖機及動畫時間、實機結果以另附進場報告為準。
- `node tests/launch-ui11.mjs` 直接測試現版程式的狀態轉換（DOM 替身）；不拿它當 WebGL 幀率或真機效能證明。

- python tests/title-network12.py（Playwright + Chromium，CHROMIUM_BIN 可指定既有安裝）：實際點擊首頁兩種設定面板，1366 × 768／390 × 844 兩種畫面均僅 4 請求，遊戲 WebGL context 次數為 0；自動比對無障礙減少動態。按開始後的控制器交接另使用 script 替身，這段不聲稱已在手機 GPU 實跑街景。
