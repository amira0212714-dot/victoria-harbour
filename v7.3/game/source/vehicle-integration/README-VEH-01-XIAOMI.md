# VEH-01 Xiaomi SU7 Ultra 交接包

## 交接範圍

這個交接包只新增 Xiaomi SU7 Ultra 車輛內容。基準 commit 是：

6a721a6fdc4c8880097254128b7930a589b77039

本次沒有重做或回退 V7.4，也沒有重建地圖、建築、地磚、植被、玻璃、室內或 loading/preload。沒有推送 GitHub，也沒有發布網站。交接包不包含任何視覺修復檔案。

## 工作區可用資料

本工作區實際只有使用者提供的 2025-xiaomi-su7-ultra.zip。工作區沒有專案 checkout，也沒有 v7.3/game/source/veh-c/、README、vehicle-physics.mjs 或 vehicle-physics.test.mjs。因此這次沒有修改或重新生成 VEH-C，也沒有假裝已經讀取 VEH-C 的內容。

設定檔引用的 VEH-C 版本是使用者提供的 a95f1324beba6d6816fc8384b0a33b21d997f1af。接入下一步需要在實際專案 checkout 以該版本的真實函式簽名驗證。

## 實際模型盤點

已解析使用者提供的 GLB，而不是建立替代模型。

- 檔案 source/xiaomi_su7_ultra_nurburgring.glb
- 來源 MattDoesBlender 的 Sketchfab 模型
- 授權資訊是檔案 metadata 內的 CC-BY-4.0
- 469,387 個三角形
- 41 個材質
- 43 個 GLB image entries
- 177 個 nodes
- 119 個 meshes
- 來源 GLB 的幾何尺寸是 2.1682597399 × 1.3987571895 × 5.3481335630 source units
- 前進方向依 headlight 位於負 Z、taillight 位於正 Z 的實際 node 位置判定為 -Z
- 車輪中心、車輪半徑、車燈和內裝 node 名稱都來自 GLB 內容
- source unit 沒有在檔案中確認，因此設定的 gameUnitsPerMeter: 1 是接入契約預設值，仍需在專案單位制中校準

完整資料在 vehicle-model-inventory.csv 和 vehicle-model-inventory.json。tools/parse-vehicle-model-inventory.py 是只讀盤點腳本。它會遞迴處理 GLB、GLTF、FBX、OBJ、ZIP 以及常見貼圖格式。無法由檔案驗證的欄位會保留為 unknown。

## 車輛設定

config/VEH-01-XIAOMI-SU7-ULTRA.json 包含：

- 車模路徑與來源 metadata
- body bounds、前進軸、上方向與右方向
- 四個車輪的 node、中心、半徑、轉向狀態和驅動狀態
- 車輪轉向軸和旋轉軸
- 頭燈、煞車燈、尾燈、倒車燈和方向燈 node
- 材質名稱、保留原始車色的策略
- 內裝證據 node、第一人稱座艙 anchor 和校準狀態
- LOD0 來源模型。沒有捏造 LOD1 或 LOD2
- 缺少模型、preset 或 VEH-C 時的安全 fallback
- realme Neo8 和 RTX 5060 Laptop 的 30 FPS 目標。這次沒有真機數據，因此效能狀態是「未測試」

## VEH-C 輸入輸出契約

src/su7-ultra-vehicle.mjs 是隔離接入層，不會取代 VEH-C。

輸入欄位：

- throttle，範圍 0 到 1
- brake，範圍 0 到 1
- steer，範圍 -1 到 1
- handbrake，布林值
- reverse，布林值
- 車燈和方向燈欄位只用於模型顯示

物理輸出欄位：

- curSpd，公尺每秒
- latSpd，公尺每秒
- yaw，弧度
- yawRate，弧度每秒
- displacement，每幀位移向量，單位是公尺

整合層永遠回傳 applyDisplacement: false，並標示 translationOwner: VEH-C。主遊戲必須只把 VEH-C 回傳的 displacement 套用一次。這個模組不直接寫 world position、碰撞、交通、隧道、電車或遊戲流程。

碰撞、傳送、強制停車和倒車模式切換都使用同一種狀態重設，會清除 curSpd、latSpd、yawRate 和 displacement。碰撞系統仍然由主遊戲擁有，接入層只負責在主遊戲通知後同步物理狀態。

## 舊物理 fallback

建立 integration 時可注入既有 VEH-C physicsStep，也可注入舊物理 legacyPhysicsStep。若 VEH-C 不存在、拋出錯誤或 feature flag 關閉，模組不會崩潰，會使用 legacy step 或停止狀態。這個 fallback 沒有覆蓋既有物理模組。

## 測試

執行：

    bash v7.3/game/source/vehicle-integration/tests/run-veh-01-tests.sh

測試輸出已保存到 tests/VEH-01-test-output.txt。目前 10/10 通過，涵蓋：

- throttle 加速
- brake 和 handbrake
- steer、latSpd、yawRate 和側滑資料
- 前輪轉向、四輪旋轉
- 頭燈、煞車燈、尾燈、倒車燈、方向燈狀態
- 第一人稱 camera 資料
- collision、teleport、forcedStop 狀態重設
- reverse 切換
- 缺少 VEH-C 或 preset 時不崩潰
- 舊物理 fallback
- 不重複位移

這些是隔離契約測試，不是實際 V7.4 遊戲場景測試。實際 VEH-C 測試、真機 30 FPS、載入時間和遊戲內視覺校準都屬於未測試。

## 下一個 AI 的繼續步驟

1. 在實際專案 checkout 讀取 v7.3/game/source/veh-c/README、vehicle-physics.mjs 和 vehicle-physics.test.mjs，確認 a95f1324beba6d6816fc8384b0a33b21d997f1af 的真實 API。
2. 將 createSu7UltraIntegration 放入既有車輛建立流程的隔離 feature flag 分支，保留舊物理 fallback。
3. 只在車輛渲染初始化處把設定中的 node 名稱綁定到 GLB。不要修改地圖、建築、玻璃、室內或 loading/preload。
4. 用實際 scene unit 校準 gameUnitsPerMeter、座椅高度、碰撞盒和 wheel radius。
5. 在碰撞、傳送、強制停車和倒車切換的既有事件處呼叫 reset(reason)，並確認 displacement 只有一個擁有者。
6. 在目標裝置上實測 FPS、載入時間、碰撞同步和第一人稱視角。沒有測量前請保留「未測試」。

## 檔案與雜湊

VEH-01-XIAOMI-manifest.json 列出 added、modified、deleted 和每個交接檔案的 SHA-256。VEH-01-SHA256SUMS.txt 是包含 manifest 本身在內的 detached checksum 清單。manifest 的自我雜湊以 detached checksum 清單為準，避免自我引用造成雜湊循環。

## GitHub binary representation

The supplied GLB is retained in the original Library handoff. For the GitHub project, the same GLB was losslessly externalized into a glTF JSON file, five binary buffers, and its 43 embedded images so each repository object stays within the GitHub connector transfer limit. The config and integration module point to the `.gltf` entry. This is a format split, not a remodel or quality reduction.

## VEH-01 actual game integration (INT-01)

The playable hero Xiaomi SU7 Ultra is now wired into `v7.3/game/light/game.js` behind the existing `kind === 'xiaomi_su7_ultra'` path. The externalized glTF model replaces the procedural hero mesh asynchronously; the procedural mesh remains the load-failure fallback. Normal road driving uses the existing VEH-C module with the game's collision substep, coordinate mapping, reverse-mode preservation, handbrake, wetness/ice and tire fallback. Tunnels and transition locks retain the legacy path until scene acceptance.

Static verification for INT-01: `node --check v7.3/game/light/game.js`, VEH-C 14/14, and VEH-01 contract tests 10/10. Browser scene play, collision feel, first-person calibration, realme Neo8 and RTX 5060 Laptop measurements remain untested because the current cloud browser could not reach the local server and the headless Chromium binary was unavailable.


## INT-02 — 現行正式車模（取代上述 INT-01 的舊備用策略）

僅註冊真正 SU7 Ultra glTF；已移除舊車建模函式、材質池與車輛選單入口，不再建立其他無正式模型的車輛。原有交通路線、駕駛與存檔框架保留。網站的素材透過車輛專用公開媒體站校驗載入，離線版本使用本地 glTF。地面定位、透明車窗、清漆、原有左駕座艙與動態儀表實作見 light/su7-presentation.mjs；獨立驗收報告見 tests/VEH-01-INT-02-report.md。
