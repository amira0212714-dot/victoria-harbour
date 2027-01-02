# INT-13 ｜ 首頁、城市載入、第二次啟動
基準 3aeb50374611ed5d66c26ce5a502224b1509cd9b (INT-12)。玩家實際回報第二次進場仍約兩分鐘，且截圖顯示 25% 時仍停在首頁照片、舊式中心框。不得再把部分快取測試當成完整啟動時間。

## 介面
- 首頁獨立，以原版中英向量字標、暫停選單的宋體/無襯線字體、象牙紙白、朱紅色、細線為基礎重新布局。高解析度 3600×2413 AVIF 場景為 [Ray in Manila 的維港紅帆船照片](https://commons.wikimedia.org/wiki/File:Chinese_Junk,_Victoria_Harbour,_Hong_Kong.jpg)，CC BY 2.0，原圖完整保留，水面和鏡頭局部運動、標題細線、選取及子面板連貫轉場，頁腳有來源、授權及改動說明；不使用參考影片的素材。取消上一版橙色照片。
- 首頁不載入任何遊戲庫、地圖或車輛，已點開始才讀取程式。首頁照片立即退場，從北岸實際幾何開始獨立低細節白模；非成品場景或假裝正式 WebGL 已載入。
- 以 1,342 個實際建築位置、106 原型、85 原道路、244 綠地、213 樹、天星碼頭和鐘樓輪廓製作低負載 2D worker 投影三維 overview，畫面中 559 幢可見；按引擎實際里程碑從碼頭擴散道路/建築材質。載入資訊左下細線及百分比，無中心方框、無首頁背景；安全真實遊戲空拍就緒才銜接，保持既有八方向預載及最長 6.2 秒進場。
- 新增 Esc → 畫面 → 效能 → 本次載入報告，點擊後顯示實際按鈕到可操作時間、上個同分頁時間、最慢階段及素材/材質快取命中。複製按鈕及文字選取回退；沒有外部傳送。

## 慢啟動的實際重工
1. 前版快取的 158 拆分媒體原始位元仍須每次解析/烘焙/轉碼；新增 590 個同源靜態資源內容 SHA 快取（不是網頁導航、程式碼、存檔，也沒有 service worker）。實際入場素材 fixture 中 176 個原本未涵蓋的資產共 54,995,806 bytes；第二次零來源請求，176 個 SHA 全一致。各版本內容鍵、損壞修復、各消費者獨立取消及配額回退。
2. 135 Basis KTX2 來源需 WASM GPU-format 轉碼。以來源 SHA、Three r162/Basis worker/JS/WASM 版本和實際 GPU 支援組合為鍵，持久保存正確 mip bytes。重建 fresh Three texture，不儲存 GPU handles。重疊材質共享 single-flight、2/3 材質併行、16 區預飛有界 2/3。測試真實場景 99 張貼圖、1095 mip levels 全部 byte/format/colorSpace 相等。CPU 實際 Basis WASM + 本地測試儲存 5.625→0.526 秒，warm 零來源下載、零轉碼；約 201MB 讀取的 derivative cache。不是整個遊戲耗時。
3. INT-12 每次重新噪聲計算大量 512/1024px PBR。抽出真實 recipe kernel 到 worker, 保留完整原六通道與原解析度；依來源 recipe/色值/尺寸雙鍵，剝除冗餘通道後 lossless gzip，device-local 144MiB 上限。新頁重新開 cache，原 kernel、新 kernel、cold persisted/warm 480/480 SHA 皆一致；80 組配方共 498 MiB raw 變成 60.32 MiB 存儲。比較同等 SHA 驗證工作 INT12 45.176 秒 vs warm 5.400 秒（讀出+解壓 4.726 秒）；第一次計算並寫快取的 corpus 測試約 56.857 秒，非首次速度提升保證。worker error/fallback、配方改版與損壞重新計算。
4. 取消不使用的空操作 legacy vehicle material bake、只處理實際接收者存在的 finish assignments。原正式六車、實景模型及 PBR 品質不更動。增加針對場景逐段進度、主執行緒讓步以及 report 量測；不偷偷在遊戲開始後降低画質、省掉硬門檻或偷換舊模型。

## 驗證
管理 Chrome 實際檢視首頁（title script only、viewport canvas 0）；以僅替代 game bootstrap 的隔離 fixture 檢查實際 DOM、點開始、0% 白色背景、52% 真實幾何白模色彩擴散、下方 readout，不見舊照片或中心框。隔離 fixture 不上線，也不是實機啟動速度；完整 WebGL2 在此雲瀏覽器不支援，無法證明使用者裝置已達秒進。品牌圖片及概覽詳見各自報告。 
可重現：check74.py（含實際 EGL）、arrival-int06.mjs（36 cells/58 LOD、14/14、76 退役、8 headings/11 draws）、boot-budget12、title-camera11（48/5008）、launch-ui11、arrival-overview13（0/25/52/100 進度實際像素）、stamp-city13 --check 590、city-cache13、mip-cache13、pbr-boot13、pbr-worker13、street-cache12、map-int08（3840 rays）、radar-int10、30 既有車輛及車模快取測試。
首次更新需建立衍生資料，請在同一網站／同一正常視窗、不要清快取，完成首次入場後再正常刷新、同設定第二次點開始；從遊戲內報告比較實際時間。快取配額/清除可影響命中；GPU 編譯與 Three 場景結構仍每次需做。不宣稱整體已秒進，整體的未辨明瓶頸應根據此報告再縮短。
