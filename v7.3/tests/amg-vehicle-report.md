# 2021 Mercedes-Benz AMG GT Black Series：模型接入與驗收

**輸入是上傳的真車模型，不是 SU7 改名、換漆或原始方塊替身。** 維港車庫 ID：`mercedes_amg_gt_black_series`。分發標示與授權見[素材署名](../game/source/vehicle-integration/assets/mercedes-amg-gt-black-series/CREDITS.md)。

| 檢查 | 本次結果 |
|---|---|
| 不失真拆包 | 原始 39 個網格、23 個材質、29 張 PNG、230,426 個三角形。5 個幾何 bufferView、29 張圖片都直接取自原始位元組；重新打包逐檔相同。glTF 只改 URI、bufferView 定位並增加來源索引和分區標記。|
| 執行時預算 | 靜態車姿有 **67 個可見單材質網格、229,859 個三角形**：230,426 減 70 個同材質精確重疊面、減 497 個被取代的內層窗面。影子、多 pass 或編輯器統計不保證剛好 67 個 GPU draw calls，更不是全城的預算。 |
| 方向、尺寸、接地 | 車頭朝 −Z。實際資產外框（含後視鏡）長 **4.5994**、寬 **2.0742**、高 **1.2903 m**；軸距 **2.6294 m**；前/後輪距 **1.656/1.658 m**。輪半徑 **0.3428/0.3583 m**；靜止最低點比路面高 4 mm。這是資產實測，不是原廠型錄。|
| 底盤 | 輪序 FL、FR、RL、RR，輪圈、煞車碟隨轉、前輪各有獨立轉向，卡鉗跟轉向但不跟輪胎滾，車殼俯仰側傾不帶動輪胎。測試比對世界座標矩陣。 |
| 車艙與出入 | 作者原始左駕內裝、座椅、橙色縫線、原廠儀表及中控貼圖。兩個真實車門各由九個渲染網格構成，含鈑金、內襯、側窗、鏡座、方向燈；旋轉 1.02 rad 時門尾朝外移動逾 0.77 m。原始 7,342 三角形方向盤沿傾斜轉向柱轉動。 |
| 漆面、碳纖與玻璃 | 保留來源銀色基底、碳紋、胎壁字樣與法線圖；輪胎與輪圈仍使用作者原始圖集，但分別會有橡膠/金屬粗糙度。漆面接同城天空／街景及透明漆層；透明擋風、側窗與後窗會反射，沒有再蓋雙層黑片。碰撞前無刮花，左側受撞僅對應頂點產生刮花，修車歸零。 |
| 車燈 | 使用原始前燈、上方紅煞車燈、後視鏡方向燈和左右後方琥珀色發光 UV 區域（各 30 個原始三角形）。倒車時僅下方中央中性燈組兩側 68 個實際朝後表面發白光，不改顏色給下保桿的紅色反光片或牌照燈。此處是資產的遊戲綁定，不是原車光型或法規認證。[原廠尾燈零件目錄](https://mbparts.mbusa.com/v/2021/mercedes-benz/amg-gt-black-series/electrical-system--rear-illumination) |
| 保留範圍 | 儀表圖像是來源資產的固定圖示，而非即時模擬原廠儀表；遊戲速度／檔位由遊戲 HUD 提供。未加入開合式引擎蓋或可調尾翼；未量測真機手機／顯示卡 FPS。 |

### 可重現檢查

1. 在 `v7.3/` 下執行 `node tests/amg-asset-audit.cjs`（使用現有 `@napi-rs/canvas`）。以遊戲附帶 Three.js r162 與 GLTFLoader 讀取全部真實網格及解碼 29 張圖，測車輪、玻璃、光照、門、方向盤、碰撞烤漆、獨立車況及燈組響應。
2. 用 HTTP 提供 `v7.3/`；打開 [AMG 攝影棚測試頁](amg-studio.html)。以下相片由同一份車模與接入模組，使用 Chromium / ANGLE SwiftShader WebGL2 實際成像，不是生成概念圖。這是獨立測試場，而非真機街頭幀率或公開遊戲連線品質的證明。
   - [全車／接地](fleet-studio/amg/outside.jpg) · [窗外看車艙](fleet-studio/amg/glass.jpg) · [輪胎與碟煞](fleet-studio/amg/wheel.jpg)
   - [原始鈑件開門](fleet-studio/amg/door.jpg) · [駕駛座](fleet-studio/amg/cockpit.jpg)
   - [尾燈關閉](fleet-studio/amg/rear.jpg) · [煞車](fleet-studio/amg/brake.jpg) · [倒車](fleet-studio/amg/reverse.jpg)
3. 有原 GLB 時，`python tests/amg-source-prepare.py ORIGINAL.glb OUTPUT` 會先核對原檔 SHA-256，再產生可逐檔比對的模型及 34 個依賴。此離線工具需 NumPy/SciPy，遊戲執行不需要 Python。
4. 模型及衍生攝影棚畫面的來源模型：Ddiaz Design，[2021 Mercedes-Benz AMG GT Black Series](https://sketchfab.com/3d-models/2021-mercedes-benz-amg-gt-black-series-df992f65277e4865a2531408a6f7c096)，[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。原始貼圖、廠徽與名稱並不表示廠商認可。
