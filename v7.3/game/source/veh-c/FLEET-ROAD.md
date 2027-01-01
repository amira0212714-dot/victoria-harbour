# INT-05 · 3 款實體車與車庫

「暫停／載具」有 3 個車款按鈕。SU7 延續 INT-04 的開場位置與載入流程；點選 AMG 或 Cayenne 才讀取對應的完整車模和材質，沒有低模冒充或舊車替換。下載未完成時不離開現駕車；失敗可按相同按鈕重試。已載入的車停留原處，可步行按 F 或觸控上車鍵進出，在車內按 V 切換駕駛視角，按 O 開關真實車門。選目前座駕會切換視角，選別車才換車。遊戲全地圖：青色 SU7、橙色 AMG、紫色 Cayenne。

存檔沿用原格式：用固定車種識別碼找車，而不是依賴載入順序。未讀入的已存車輛仍會跟著下一次存檔；選它時恢復位置、耐久、輪胎及燈光。一般開場保留舊版步行入口，不自動載入兩款額外車；原有的 resume=1 續玩模式只會額外載入上次駕駛的車。未再選用的其他已存車留在記錄裡，不會單為背景展示自動串流。噴漆房改變真的烤漆色彩，不更換材質實例、玻璃與碳纖；兩款新車保留烘焙的牌面。平常行駛與低車況存檔不會製造車漆條紋，合資格的實際碰撞才會加局部刮痕。

## 動力與假設

| 車輛 | 使用資料 | 遊戲模型 |
|---|---|---|
| SU7 Ultra | INT-04 已驗收電動配置 | 原固定 120 Hz 四輪解算、預設路面模式與 BOOST 未調整。 |
| Mercedes-AMG GT Black Series 2021 | 537 kW / 800 Nm、後驅、7 速雙離合；美規標示 3,616 lb 車重（約 1,640 kg）、2.635 m 軸距、原廠齒比及終傳 3.88 | 只有後輪分配驅動扭矩；遊戲左右輪距按上傳模型約 1.657 m。 |
| Porsche Cayenne Turbo GT 2022（發表版） | 471 kW / 850 Nm、四驅、8 速 Tiptronic S、DIN 2,220 kg、軸距 2.895 m、平均輪距 1.6875 m；原廠齒比、終傳 2.95、風阻面積 1.022 m² | 前後軸可受驅動，含縱向載荷轉移的後偏扭矩分配；重心高於 AMG，俯仰與側傾也較大。 |

資料來源：[Mercedes-AMG 美國技術資料（齒比、尺寸、重量）](https://media.mbusa.com/news/2021-mercedes-amg-gt-black-series-specifications)、[Mercedes-Benz 原廠性能資料](https://media.mercedes-benz.com/en/article/7a2a0a76-0920-4ec1-a868-37d316a1e27b)、[Porsche 2021-06 歐規技術資料 PDF](https://newsroom.porsche.com/dam/jcr%3A55db0d6f-6767-435b-9781-728df022bdd4/PAG_Cayenne_Turbo_GT_Coupe_TD_EN-neu.pdf)。不同市場的重量定義不相同；以上是本車款設定用值，而不是現場秤重。

遊戲模擬不是廠商數位孿生。輪胎摩擦、抓地輔助、驅動效率、前後軸分配、重心、側傾與換檔控制為遊戲假設；沒有複製原廠差速器或主動防傾控制器。燃油車依引擎扭矩、實際齒比與車速算檔位、轉速、輪上動力，換檔短暫斷扭；Shift 選較積極的動力與換檔程式，不給它們虛構電動加速器。各車同用已驗收的轉向、固定步進、地面接觸及碰撞規則。

## 重現

從儲存庫根目錄執行：

- `node --test v7.3/game/source/veh-c/su7-road.test.mjs v7.3/game/source/veh-c/fleet-menu.test.mjs`：24 項。透過正式遊戲程式函式測試實際模式分支、鍵盤 F、觸控進出、停車、失敗重試、競態、駕駛及存讀。虛擬 UI、資產延遲與開放無障礙測試路面並不等於真機。
- `node v7.3/tests/su7-render-audit.cjs`：原 SU7 glTF、材質、上下車、受損與局部刮痕回歸。
- `node v7.3/tests/fleet-drive-visual-audit.cjs`：使用者提供的兩個授權模型檔由 GLTFLoader 解析，執行正式車門、轉向、車輪、煞車燈、接觸傷痕、噴漆與修復流程，驗證所有模型節點的材質和幾何參照前後皆相同。需測試用 `@napi-rs/canvas`；不屬遊戲執行依賴。

固定乾路、高動力模式、無起步滑行預扣：AMG 模擬 0–100 km/h **3.192 秒**、100–0 **29.65 m**；Cayenne **3.200 秒**、**32.60 m**。這些是遊戲數值，不是實車性能宣稱或 PC／手機幀率。渲染資源檢查為 AMG 67 個可見 mesh（68 個組裝後 mesh，1 個隱藏重複窗面）及 Cayenne 75 個可見 mesh；實際螢幕畫質、幀率由對應瀏覽器／裝置驗收。

# INT-06 · 六款正式車隊（新增 GT3 RS、Mission X 與 Phantom）

本節為目前車隊更新，前文 INT-05 保留作已發佈版本的歷史記錄。六款車均對應 **唯一車種 ID、原始車模的 glTF、獨立呈現工廠、車身尺寸與物理**。開場仍只預載既有 SU7，新增車首次點選才取得其來源資產、驗證、解碼及建立；不替換成舊模型。未載入時載具選單保持開啟、有真實檔案載入進度、失敗可重試。切換後原車停放並保存，再選同款只切換機位，並不新增第二台。新車如果找不到無障礙位置則提示重試，不能生成至重疊的停車位。

## 來源與動力

| 新增車 | 物理參考／保留 | 遊戲校準假設 |
|---|---|---|
| Porsche 911 GT3 RS Weissach（992） | 386 kW、465 Nm、DIN 1,450 kg、2.457m 軸距、原廠 7 速 PDK 齒比 3.75/2.38/1.72/1.34/1.11/.96/.84，終傳 4.27，倒檔 3.42；風阻面積 .862 m²，極速 296 km/h；後驅與後輪轉向 | 依模型輪心距使用 1.60364 / 1.57047 m 前後輪距；低速反向、高速同向後輪轉向，轉向比例及下壓力用遊戲校準。 |
| Porsche Mission X Concept（2023） | 官方概念目標約 1 PS/kg、2.73m 軸距、20/21 吋前後輪；設計為電動概念車，原廠未公布量產完整曲線 | 明確使用假設 1,500 kg、1.103 MW、1,060 Nm（合計馬達軸輸出）、前40/後60基礎扭矩分配、固定減速 9.3:1 與設定上限 330 km/h；恆扭到功率限幅，無虛構引擎空轉或多檔換檔。此設定並非真實量產車的公布規格。 |
| Rolls-Royce Phantom Extended Series II（2022 車款） | Phantom VIII 長軸原廠 APAC 中文市場手冊為 420 kW、900 Nm、2,745 kg、3.772 m 軸距、250 km/h；2022 Series II 原廠是既有 Phantom VIII 的改款，延續 V12 架構 | 八速 ZF 類型實際度近似齒比（不是該車原廠校準檔），較慢油門反應、柔和懸吊感、較大慣性、後驅、後輪轉向。依上傳模型輪心距約 1.657 m、輪胎半徑 .3958m。後門為原車後鉸鏈對開。 |

原始規格來源：[Porsche 技術數據 2022-08 PDF](https://download.newsroom.porsche.com/dam/jcr%3A1d390f77-93c3-49c0-89c7-634f5f02b26a/S22_3515_en.pdf)、[GT3 RS 官方空力說明](https://newsroom.porsche.com/en/2022/products/porsche-911-gt3-rs-world-premiere-29177.html)、[Mission X 2023 官方概念發布](https://newsroom.porsche.com/en/2023/products/porsche-mission-x-hypercar-concept-32709.html)、[Rolls-Royce Phantom Extended 技術資料（APAC 手冊）](https://www.rolls-roycemotorcars-apac.com/pdf/Phantom.pdf)、[Rolls-Royce 2022 Series II 發布](https://www.press.bmwgroup.com/portugal/article/detail/T0389533PT)。

原始車模由使用者上傳，授權標示保留至車庫頁和 CREDITS.md：GT3 RS 為 VTDAT23（CC BY 4.0），Mission X 為 Ddiaz Design（CC BY-NC-SA 4.0，限非商業），Phantom 為 ig.ghazigfx（CC BY 4.0）。遊戲中的輪胎摩擦、懸吊姿態、電子驅動輔助、重量分布、後輪轉向、空氣動力及換檔時序皆為近似模型，不聲稱是廠商模擬器或真車道路測試。保留各車實際方向盤與輪胎動畫、駕駛視角、對應材質及可動車門。特殊車門工廠接管單一次自動開關計時，避免引擎和工廠重複計時。

## 本次整合驗證

- 使用 `node --test v7.3/game/source/veh-c/su7-road.test.mjs v7.3/game/source/veh-c/fleet-menu.test.mjs`：29 項控制、車隊競態、六車 ID／存讀、碰撞、物理、選單和停車測試。原三款的 21 個既有控制回歸及歷史三車選單流程保留；新增三車實際遊戲求解分支濕乾 30/60/120 Hz 一致、後輪轉向與概念單速邏輯。封閉的程式測試使用替身 UI 與碰撞環境，並非真機 FPS 驗收。
- 額外以 GitHub INT-05 `fc547512` 的原版求解器對照三款既有車，各跑 11,520 幀／合計 34,560 幀包含隨機油門轉向、雨冰坡面、煞車、受損、物理接觸，位置與全部數值狀態逐幀位元級一致。
- 0–100 km/h（遊戲乾路高動力模式，不含起步滑行扣除）：GT3 RS 約 2.958 s，Mission X 概念約 2.092 s，Phantom 約 5.358 s。轉至全煞車的 100–0 距離約 28.87 / 29.08 / 38.41 m。這些是遊戲測試數據，不宣稱廠商實測性能。
- `node v7.3/tests/fleet-drive-visual-audit.cjs <kind>` 擴充至五款非 SU7 車，逐一載入**實際**來源 glTF、重組拆分圖檔並驗證 SHA-256（GT3），使用正式遊戲 Three.js/GLTFLoader 與車門動畫、車輪轉向、碰撞刮痕、玻璃、噴漆、修復函式。新增車實際結果：

| 車款 | 運行時 mesh | 車漆／玻璃 mesh | 實際碰撞局部痕跡頂點 | 修復後 |
|---|---:|---:|---:|---|
| 911 GT3 RS | 144 | 3 / 4 | 911 | 車漆、幾何和材質參照不變、清除痕跡 |
| Mission X | 119 | 5 / 3 | 823 | 同上 |
| Phantom Extended | 59 | 6 / 7 | 33,791 | 同上 |

以上測試確認正式模型資料和程式路徑，未單靠手工方塊測試。完整城市實際畫面、首次載入時間、RTX 5060 Laptop 或 realme Neo8 幀率仍需真機確認。
