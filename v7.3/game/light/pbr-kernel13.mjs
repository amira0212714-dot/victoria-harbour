// Exact deterministic production PBR recipe, shared by the module worker and its fallback.
// Colour conversion stays in THREE.Color at the call site. Three r162 lerp order must not change.
const lerp=(a,b,t)=>(1-t)*a+t*b,clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function planes13(bytes,size){
  const n=size*size*4;if(bytes.byteLength!==6*n)throw Error('PBR plane length mismatch');
  return Array.from({length:6},(_,i)=>bytes.subarray(i*n,(i+1)*n));
}
export function bake13({spec,st,size,rgb:[br,bg,bb]}) {
      function hash2P(ix, iy, period, seed) {
        const wx = ((ix % period) + period) % period;
        const wy = ((iy % period) + period) % period;
        let n = (wx * 374761393 + wy * 668265263 + seed * 1442695041) | 0;
        n = (n ^ (n >>> 13)) * 1274126177;
        return ((n ^ (n >>> 16)) >>> 0) / 4294967295.0;
      }

      // Adjacent texels share the exact same integer noise lattice points; calculate each
      // once per recipe. A strict working-set bound keeps high-frequency/varying seeds cheap.
      const lattices=[], latticeCap=1024*1024/8;
      let latticeCount=0;
      function lattice(freq,seed){
        if(freq>256||freq<1||!Number.isInteger(freq))return null;
        const bySeed=lattices[freq]??(lattices[freq]=new Map());
        let grid=bySeed.get(seed);if(grid!==undefined)return grid;
        if(latticeCount+(freq+1)**2>latticeCap){bySeed.set(seed,null);return null;}
        grid=new Float64Array((freq+1)**2);latticeCount+=grid.length;
        for(let y=0;y<=freq;y++)for(let x=0;x<=freq;x++)grid[y*(freq+1)+x]=hash2P(x,y,freq,seed);
        bySeed.set(seed,grid);return grid;
      }
      function periodicValueNoise(u, v, freq, seed) {
        const x = u * freq, y = v * freq;
        const ix = Math.floor(x), iy = Math.floor(y);
        const fx = x - ix, fy = y - iy;
        const ux = fx * fx * (3.0 - 2.0 * fx);
        const uy = fy * fy * (3.0 - 2.0 * fy);
        const grid=lattice(freq,seed);
        let a,b,c,d;
        if(grid){
          const wx=((ix%freq)+freq)%freq,wy=((iy%freq)+freq)%freq,k=wy*(freq+1)+wx;
          a=grid[k];b=grid[k+1];c=grid[k+freq+1];d=grid[k+freq+2];
        }else{
          a=hash2P(ix,iy,freq,seed);b=hash2P(ix+1,iy,freq,seed);
          c=hash2P(ix,iy+1,freq,seed);d=hash2P(ix+1,iy+1,freq,seed);
        }
        return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
      }

      function periodicFBM(u, v, baseFreq, octaves, seed) {
        let sum = 0, amp = 0.5, norm = 0, f = baseFreq;
        for (let o = 0; o < octaves; o++) {
          sum += amp * periodicValueNoise(u, v, f, seed + o * 97);
          norm += amp;
          amp *= 0.5;
          f *= 2;
        }
        return sum / (norm || 1);
      }

      function periodicVoronoi(u, v, freq, seed) {
        const x = u * freq, y = v * freq;
        const ix = Math.floor(x), iy = Math.floor(y);
        const gx=lattice(freq,seed),gy=lattice(freq,seed+313);
        let f1 = 9.0, f2 = 9.0, cellH = 0.5;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const cx = ix + dx, cy = iy + dy;
            const k=gx&&gy?(((cy%freq)+freq)%freq)*(freq+1)+((cx%freq)+freq)%freq:-1;
            const jx=k<0?hash2P(cx,cy,freq,seed):gx[k],jy=k<0?hash2P(cx,cy,freq,seed+313):gy[k];
            const rx = (cx + jx) - x;
            const ry = (cy + jy) - y;
            const d = Math.sqrt(rx * rx + ry * ry);
            if (d < f1) { f2 = f1; f1 = d; cellH = jx; }
            else if (d < f2) { f2 = d; }
          }
        }
        return { f1, edge: f2 - f1, cellH };
      }

      function smoothstepJS(e0, e1, x) {
        const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0.0, 1.0);
        return t * t * (3.0 - 2.0 * t);
      }
        const seed = Array.from(spec.id).reduce((acc, ch) => ((acc * 131 + ch.charCodeAt(0)) | 0), 7919);

        // 16-bit 等級高精度浮點高度緩衝區 (Float32Array 具備 24-bit 尾數精度，超越 16-bit 65536 階高度解析度！)
        const heightF32 = new Float32Array(size * size);
        // One transferable backing buffer, same six independent RGBA8 planes.
        const stride=size*size*4;
        const bytes=new Uint8ClampedArray(stride*6);
        const [albArr,normArr,roughArr,metalArr,heightU8,extraArr]=planes13(bytes,size);

        const pat = spec.pattern;

        // Pass 1: 逐像素計算微觀物理結構 + 19 項表面不完美細節 (刮痕、孔隙、磨損、水漬、指紋、氧化、風化、灰塵)
        for (let y = 0; y < size; y++) {
          const v = y / size;
          for (let x = 0; x < size; x++) {
            const u = x / size;
            const pIdx = y * size + x;

            const nMacro = periodicFBM(u, v, 4, 3, seed);
            const nMid   = periodicFBM(u, v, 12, 3, seed + 401);
            const nFine  = periodicValueNoise(u, v, 48, seed + 911);

            let h = 0.5;
            let colMul = 1.0;
            let rShift = 0.0;
            let mVal   = spec.baseMetal;
            let ao     = 1.0;
            let hueR = br, hueG = bg, hueB = bb;

            // --- 依 45 種真實微觀結構模型生成獨立物理紋理（嚴禁同一紋理冒充不同材質！） ---
            if (pat === 'brushed_linear' || pat === 'brushed_fine') {
              const streakFreq = pat === 'brushed_linear' ? 96 : 64;
              const streak = periodicFBM((u * 0.08) % 1.0, v, streakFreq, 2, seed + 17);
              const crossMicro = periodicValueNoise(u, v, 32, seed + 53) * 0.08;
              h = 0.45 + streak * 0.36 + crossMicro;
              colMul = 0.90 + streak * 0.18;
              rShift = (1.0 - streak) * 0.10 - 0.04;
            } else if (pat === 'mirror_micro') {
              h = 0.50 + (nFine - 0.5) * 0.05 + (nMid - 0.5) * 0.04;
              colMul = 0.98 + (nFine - 0.5) * 0.04;
            } else if (pat === 'milled_metal') {
              const mill = Math.sin((u * 36.0 + Math.sin(v * Math.PI * 6.0) * 0.5) * Math.PI * 2.0) * 0.5 + 0.5;
              h = 0.42 + mill * 0.24 + nFine * 0.10;
              colMul = 0.92 + mill * 0.14;
              rShift = mill * 0.06;
            } else if (pat === 'bead_blasted' || pat === 'fine_speckle' || pat === 'orange_peel') {
              const amp = pat === 'orange_peel' ? 0.22 : 0.16;
              h = 0.46 + nFine * amp + nMid * 0.12;
              colMul = 0.94 + nFine * 0.12;
              rShift = (nFine - 0.5) * 0.08;
            } else if (pat === 'hammered_metal' || pat === 'cast_pitted') {
              const vor = periodicVoronoi(u, v, pat === 'hammered_metal' ? 10 : 22, seed + 77);
              h = pat === 'hammered_metal' ? (0.35 + vor.f1 * 0.55) : (0.58 - (vor.f1 < 0.18 ? (0.18 - vor.f1) * 1.8 : 0.0) + nFine * 0.14);
              ao = clamp(0.76 + h * 0.32, 0.5, 1.0);
              colMul = 0.86 + h * 0.24;
            } else if (pat === 'rust_layered' || pat === 'patina_metal') {
              const mask = smoothstepJS(0.32, 0.68, nMacro * 0.65 + nMid * 0.35);
              h = 0.34 + mask * 0.42 + nFine * 0.18;
              if (pat === 'rust_layered') {
                hueR = lerp(0.36, 0.64, mask);
                hueG = lerp(0.38, 0.23, mask);
                hueB = lerp(0.42, 0.12, mask);
                mVal = lerp(0.88, 0.06, mask);
                rShift = mask * 0.32;
              } else {
                hueR = lerp(0.72, 0.26, mask);
                hueG = lerp(0.48, 0.62, mask);
                hueB = lerp(0.30, 0.52, mask);
                mVal = lerp(0.92, 0.12, mask);
                rShift = mask * 0.34;
              }
              ao = 0.75 + (1.0 - mask) * 0.25;
            } else if (pat === 'diamond_plate') {
              const gx = (u * 8) % 1.0, gy = (v * 8) % 1.0;
              const cellAlt = ((Math.floor(u * 8) + Math.floor(v * 8)) % 2) === 0;
              const rx = gx - 0.5, ry = gy - 0.5;
              const rotA = cellAlt ? (rx + ry) * 0.707 : (rx - ry) * 0.707;
              const rotB = cellAlt ? (rx - ry) * 0.707 : (rx + ry) * 0.707;
              const lug = Math.max(0, 1.0 - (Math.abs(rotA) * 4.8 + Math.abs(rotB) * 1.9));
              h = 0.38 + smoothstepJS(0.05, 0.55, lug) * 0.52 + nFine * 0.04;
              colMul = 0.88 + smoothstepJS(0.05, 0.55, lug) * 0.22;
              ao = lug > 0.02 ? 1.0 : 0.84;
            } else if (pat === 'silk_brocade' || pat === 'persian_rug' || pat === 'acoustic_slat' || pat === 'amber_onyx' || pat === 'fluted_glass') {
              const nMicro = periodicValueNoise(u, v, Math.min(256, Math.max(96, Math.floor(size * 0.35))), seed + 1777);
              if (pat === 'silk_brocade') {
                // 高支真絲緞面經緯紗線 + 銳利浮雕金線巴洛克提花
                const satinWarp = Math.sin(u * Math.PI * 180.0) * 0.5 + 0.5;
                const satinWeft = Math.sin(v * Math.PI * 90.0) * 0.5 + 0.5;
                const dmX = Math.abs(((u * 4.0) % 1.0) - 0.5) * 2.0;
                const dmY = Math.abs(((v * 4.0) % 1.0) - 0.5) * 2.0;
                const petal = Math.cos(Math.atan2(dmY - 0.5, dmX - 0.5) * 6.0) * 0.14;
                const distM = Math.hypot(dmX - 0.5, dmY - 0.5) + petal;
                const filigree = smoothstepJS(0.06, 0.02, Math.abs(distM - 0.32)) + smoothstepJS(0.11, 0.05, distM) * 0.85;
                const lattice = smoothstepJS(0.045, 0.015, Math.abs(dmX + dmY - 1.0));
                const goldThread = clamp(filigree + lattice * 0.82, 0, 1);
                const threadTwist = 0.85 + 0.15 * Math.sin((u + v) * Math.PI * 220.0);
                h = 0.40 + satinWarp * 0.05 + goldThread * 0.32 * threadTwist + (nMicro - 0.5) * 0.03;
                hueR = lerp(br * (0.95 + satinWarp * 0.08), 0.91, goldThread);
                hueG = lerp(bg * (0.95 + satinWarp * 0.08), 0.74, goldThread);
                hueB = lerp(bb * (0.95 + satinWeft * 0.06), 0.32, goldThread);
                mVal = goldThread * 0.72;
                rShift = goldThread > 0.25 ? -0.08 : (0.04 - satinWarp * 0.05);
                ao = clamp(0.80 + goldThread * 0.18 + satinWarp * 0.04, 0.55, 1.0);
              } else if (pat === 'persian_rug') {
                // 高清手工打結羊毛波斯地毯：逐像素經緯毛簇結節 (Knotted Wool Pile) + 銳利幾何邊框與16瓣團花紋章
                const knotFreq = Math.max(128, Math.floor(size * 0.36));
                const ku = (u * knotFreq) % 1.0, kv = (v * knotFreq) % 1.0;
                const woolKnot = Math.sin(ku * Math.PI) * Math.sin(kv * Math.PI);
                const yarnVar = (nMicro - 0.5) * 0.14;

                const dx = Math.abs(u - 0.5) * 2.0, dy = Math.abs(v - 0.5) * 2.0;
                const boxD = Math.max(dx, dy);
                const ang = Math.atan2(v - 0.5, u - 0.5);
                const rad = Math.hypot(dx, dy);

                // 多重精細邊框：外深藍穗邊、雙金護線、主幾何蔓草邊框、內珍珠護帶
                const outerNavy = boxD >= 0.91 ? 1.0 : 0.0;
                const guardLine = (Math.abs(boxD - 0.895) < 0.012 || Math.abs(boxD - 0.755) < 0.012) ? 1.0 : 0.0;
                const inMainBorder = (boxD > 0.768 && boxD < 0.882);
                const borderCellU = ((u * 24.0) % 1.0) - 0.5, borderCellV = ((v * 24.0) % 1.0) - 0.5;
                const borderRosette = inMainBorder ? (1.0 - smoothstepJS(0.18, 0.30, Math.abs(borderCellU) + Math.abs(borderCellV))) : 0.0;
                const cornerSpandrel = (dx + dy > 1.24 && boxD < 0.745) ? 1.0 : 0.0;

                // 中央星形多瓣紋章 + 全幅細密菱格花卉底紋（銳利階梯邊緣，徹底消除模糊正弦團塊！）
                const starR = 0.34 + 0.075 * Math.cos(ang * 16.0) + 0.03 * Math.cos(ang * 8.0);
                const inMedallion = rad < starR ? 1.0 : 0.0;
                const medRing = smoothstepJS(0.024, 0.006, Math.abs(rad - starR)) + smoothstepJS(0.02, 0.005, Math.abs(rad - starR * 0.52));
                const innerCore = rad < 0.13 + 0.025 * Math.cos(ang * 8.0) ? 1.0 : 0.0;

                const latU = Math.abs(((u * 14.0) % 1.0) - 0.5) * 2.0;
                const latV = Math.abs(((v * 14.0) % 1.0) - 0.5) * 2.0;
                const fieldVine = (1.0 - smoothstepJS(0.04, 0.11, Math.abs(latU + latV - 1.0))) * 0.65
                                + (1.0 - smoothstepJS(0.10, 0.20, Math.hypot(latU - 0.5, latV - 0.5))) * 0.55;

                // 精確分色：皇室深紅底 (#6b111b)、午夜靛藍 (#121c36)、古董金線 (#cfa24a)、象牙白點綴 (#ebe3d0)
                let cR = 0.44, cG = 0.07, cB = 0.11;
                if (inMainBorder || cornerSpandrel > 0.5 || innerCore > 0.5 || outerNavy > 0.5) {
                  cR = 0.09; cG = 0.14; cB = 0.25;
                } else if (inMedallion > 0.5) {
                  cR = 0.56; cG = 0.11; cB = 0.15;
                }
                const goldAccent = clamp(guardLine + borderRosette * 0.92 + medRing + fieldVine * (1.0 - outerNavy) * 0.72, 0, 1);
                const ivoryDot = (inMedallion > 0.5 && fieldVine > 0.45) ? 0.65 : (cornerSpandrel > 0.5 && fieldVine > 0.4 ? 0.5 : 0.0);

                cR = lerp(cR, 0.84, goldAccent);
                cG = lerp(cG, 0.65, goldAccent);
                cB = lerp(cB, 0.28, goldAccent);
                cR = lerp(cR, 0.92, ivoryDot);
                cG = lerp(cG, 0.89, ivoryDot);
                cB = lerp(cB, 0.81, ivoryDot);

                const pileShade = 0.82 + woolKnot * 0.26 + yarnVar;
                hueR = clamp(cR * pileShade, 0, 1);
                hueG = clamp(cG * pileShade, 0, 1);
                hueB = clamp(cB * pileShade, 0, 1);
                h = 0.30 + woolKnot * 0.42 + goldAccent * 0.07 + yarnVar * 0.35;
                ao = clamp(0.54 + woolKnot * 0.44, 0.38, 1.0);
                rShift = (1.0 - woolKnot) * 0.08;
              } else if (pat === 'acoustic_slat') {
                // 縱向清晰木紋導管胡桃木吸音條 + 深色吸音毛氈底槽
                const slatU = (u * 12.0) % 1.0;
                const slatId = Math.floor(u * 12.0);
                const bevel = smoothstepJS(0.11, 0.16, slatU) * (1.0 - smoothstepJS(0.84, 0.89, slatU));
                const onWood = bevel > 0.02;
                const longFiber = periodicFBM((u * 3.0 + slatId * 0.37) % 1.0, v, 96, 2, seed + 51);
                const cathRing = Math.sin((slatU * 3.2 + periodicFBM(u, v * 0.25, 6, 3, seed + slatId * 19) * 3.6) * Math.PI * 2.0) * 0.5 + 0.5;
                const woodPore = (nMicro < 0.16) ? -0.14 : 0.0;
                if (onWood) {
                  h = 0.45 + bevel * 0.38 + cathRing * 0.05 + (longFiber - 0.5) * 0.06 + woodPore;
                  ao = 0.72 + bevel * 0.28 + (woodPore < 0 ? -0.15 : 0);
                  const tone = 0.82 + cathRing * 0.24 + (longFiber - 0.5) * 0.14 + (slatId % 3) * 0.04;
                  hueR = clamp(br * tone, 0, 1);
                  hueG = clamp(bg * tone, 0, 1);
                  hueB = clamp(bb * tone, 0, 1);
                  rShift = (woodPore < 0 ? 0.16 : -0.06);
                } else {
                  // 黑色PET吸音毛氈纖維底板
                  h = 0.10 + nMicro * 0.08;
                  ao = 0.22;
                  hueR = 0.045 + nMicro * 0.02; hueG = 0.045 + nMicro * 0.02; hueB = 0.052 + nMicro * 0.02;
                  rShift = 0.46;
                }
              } else if (pat === 'amber_onyx') {
                // 天然結晶層理透光蜂蜜瑪瑙（銳利結晶裂隙與雲霧玉髓帶）
                const warp1 = periodicFBM(u, v, 4, 4, seed + 29);
                const warp2 = periodicFBM(u + warp1 * 0.25, v - warp1 * 0.25, 10, 3, seed + 83);
                const strata = Math.sin((u * 2.0 + v * 1.5 + warp1 * 2.4 + warp2 * 0.55) * Math.PI * 2.0) * 0.5 + 0.5;
                const ridgeVein = Math.pow(clamp(1.0 - Math.abs(warp2 * 2.0 - 1.0) * 3.2, 0, 1), 2.5);
                const fineFissure = Math.pow(clamp(1.0 - Math.abs(Math.sin((u * 6.0 - v * 4.0 + warp1 * 3.1) * Math.PI)), 0, 1), 18.0);
                hueR = clamp(0.68 + strata * 0.28 + ridgeVein * 0.22 + fineFissure * 0.25, 0, 1);
                hueG = clamp(0.34 + strata * 0.38 + ridgeVein * 0.36 + fineFissure * 0.48, 0, 1);
                hueB = clamp(0.06 + strata * 0.16 + ridgeVein * 0.40 + fineFissure * 0.62, 0, 1);
                h = 0.50 + strata * 0.03 - fineFissure * 0.05 + (nMicro - 0.5) * 0.015;
                rShift = fineFissure * 0.06 - 0.02;
              } else {
                // 長虹豎紋玻璃：精密半圓柱光學凹槽法線，表面清透光潔
                const flutePhase = (u * 24.0) % 1.0;
                const cylProfile = Math.sqrt(Math.max(0.0, 1.0 - Math.pow(flutePhase * 2.0 - 1.0, 2.0)));
                h = 0.22 + cylProfile * 0.68;
                ao = 0.86 + cylProfile * 0.14;
                colMul = 0.96 + cylProfile * 0.06;
                rShift = (1.0 - cylProfile) * 0.06;
              }
            } else if (pat === 'glass_pure' || pat === 'glass_tempered') {
              // 清澈光學玻璃：嚴格禁止套用塑膠咬花雜訊，僅保留極微米級光學平整度與鋼化微熱彎波紋
              const rollerWave = pat === 'glass_tempered' ? Math.sin(u * Math.PI * 4.0) * 0.010 : 0.0;
              h = 0.50 + rollerWave + (nMacro - 0.5) * 0.005;
              colMul = 1.0;
              rShift = 0.0;
              ao = 1.0;
            } else if (pat === 'marble_vein' || pat === 'calacatta_vein' || pat === 'black_marble') {
              // 高清天然大理石：多尺度斷裂礦脈 + 毛細副脈 + 方解石微晶顆粒質感
              const nMicro = periodicValueNoise(u, v, Math.min(256, Math.max(96, Math.floor(size * 0.35))), seed + 1901);
              const w1 = periodicFBM(u, v, 3, 4, seed + 37);
              const w2 = periodicFBM((u + w1 * 0.3) % 1.0, (v + nMacro * 0.3) % 1.0, 9, 3, seed + 149);
              const mainR = 1.0 - Math.abs(Math.sin((u * 1.5 + v * 1.0 + w1 * 1.85 + w2 * 0.42) * Math.PI));
              const veinPrimary = Math.pow(clamp(mainR, 0, 1), 11.0);
              const secR = 1.0 - Math.abs(Math.sin((u * 4.0 - v * 3.0 + w2 * 2.1) * Math.PI));
              const veinCapillary = Math.pow(clamp(secR, 0, 1), 22.0) * 0.72;
              const cloud = smoothstepJS(0.38, 0.72, w1 * 0.6 + w2 * 0.4) * 0.12;
              const vMask = clamp(veinPrimary + veinCapillary, 0, 1);
              const crystalSpark = (nMicro - 0.5) * 0.035;
              h = 0.53 - vMask * 0.065 + crystalSpark * 0.45;
              if (pat === 'calacatta_vein') {
                const goldCore = Math.pow(veinPrimary, 2.2);
                hueR = lerp(br - cloud * 0.06, 0.62, vMask);
                hueG = lerp(bg - cloud * 0.06, 0.54, vMask);
                hueB = lerp(bb - cloud * 0.05, 0.46, vMask);
                hueR = lerp(hueR, 0.78, goldCore * 0.65);
                hueG = lerp(hueG, 0.61, goldCore * 0.65);
                hueB = lerp(hueB, 0.30, goldCore * 0.65);
              } else if (pat === 'black_marble') {
                hueR = lerp(br * (0.92 + crystalSpark), 0.95, vMask);
                hueG = lerp(bg * (0.92 + crystalSpark), 0.93, vMask);
                hueB = lerp(bb * (0.92 + crystalSpark), 0.89, vMask);
              } else {
                colMul = (1.0 - cloud * 0.5 - vMask * 0.40) + crystalSpark;
              }
              rShift = vMask * 0.06 + Math.abs(crystalSpark) * 0.4;
            } else if (pat === 'granite_crystal' || pat === 'terrazzo_chip') {
              const vor = periodicVoronoi(u, v, pat === 'terrazzo_chip' ? 14 : 36, seed + 199);
              const chip = vor.f1 < (pat === 'terrazzo_chip' ? 0.34 : 0.48);
              h = 0.48 + (chip ? 0.06 : -0.04) + nFine * 0.08;
              const cTone = chip ? (0.68 + vor.cellH * 0.58) : 0.96;
              colMul = cTone;
              rShift = chip ? -0.08 : 0.08;
            } else if (pat === 'sedimentary' || pat === 'sandstone_strata' || pat === 'slate_cleft') {
              const strata = Math.sin((v * 10.0 + nMacro * 1.4) * Math.PI * 2.0) * 0.5 + 0.5;
              h = 0.34 + strata * 0.34 + nMid * 0.20 + nFine * 0.12;
              colMul = 0.85 + strata * 0.24 + (nFine - 0.5) * 0.10;
              ao = 0.78 + h * 0.25;
            } else if (pat === 'travertine_pore' || pat === 'porous_rock' || pat === 'foam_microcell') {
              const strU = pat === 'travertine_pore' ? u * 0.35 : u;
              const pNoise = periodicValueNoise(strU % 1.0, v, 32, seed + 251);
              const pit = pNoise < 0.24 ? (0.24 - pNoise) * 3.2 : 0.0;
              h = clamp(0.58 - pit + nMid * 0.12, 0.05, 0.95);
              ao = clamp(1.0 - pit * 0.85, 0.32, 1.0);
              colMul = 0.92 - pit * 0.38;
              rShift = pit * 0.25;
            } else if (pat === 'jade_cloud' || pat === 'agate_bands') {
              const band = pat === 'agate_bands'
                ? (Math.sin((Math.hypot(u - 0.5, v - 0.5) * 14.0 + nMacro * 2.2) * Math.PI * 2.0) * 0.5 + 0.5)
                : (nMacro * 0.65 + nMid * 0.35);
              h = 0.48 + band * 0.08;
              colMul = 0.74 + band * 0.46;
            } else if (pat === 'crystal_facets' || pat === 'conchoidal') {
              const vor = periodicVoronoi(u, v, 10, seed + 307);
              h = clamp(0.25 + (1.0 - vor.f1) * 0.65, 0.1, 0.98);
              colMul = 0.82 + vor.cellH * 0.34;
              ao = clamp(0.68 + vor.edge * 1.2, 0.6, 1.0);
            } else if (pat === 'herringbone_parquet') {
              // 真實 90° 交錯人字拼實木地板：每塊木條具備獨立早晚材年輪與縱向木纖維導管方向！
              const scale = 6.0;
              const su = u * scale, sv = v * scale;
              const diagA = Math.floor(su + sv);
              const isHoriz = (diagA % 2) === 0;
              const blockId = isHoriz ? Math.floor(sv * 2.0) * 17 + Math.floor(su * 0.5) : Math.floor(su * 2.0) * 31 + Math.floor(sv * 0.5);
              const along = isHoriz ? ((su * 0.5) % 1.0) : ((sv * 0.5) % 1.0);
              const across = isHoriz ? ((sv * 2.0) % 1.0) : ((su * 2.0) % 1.0);
              const seam = (across < 0.045 || across > 0.955 || along < 0.018 || along > 0.982);
              const bSeed = ((blockId % 29) + 29) % 29;
              const fiber = periodicValueNoise(isHoriz ? (u * 0.25) % 1.0 : u, isHoriz ? v : (v * 0.25) % 1.0, 128, seed + bSeed * 13);
              const ring = Math.sin((across * 4.5 + fiber * 0.8 + bSeed * 0.7) * Math.PI * 2.0) * 0.5 + 0.5;
              const pore = (fiber < 0.18) ? -0.14 : 0.0;
              const boardTone = 0.88 + (bSeed / 29.0) * 0.24;
              h = seam ? 0.16 : clamp(0.54 + ring * 0.10 + (fiber - 0.5) * 0.08 + pore, 0.1, 0.95);
              ao = seam ? 0.36 : (pore < 0 ? 0.78 : 0.98);
              colMul = seam ? 0.32 : boardTone * (0.86 + ring * 0.20 + (fiber - 0.5) * 0.10);
              rShift = seam ? 0.35 : ((1.0 - ring) * 0.07 + (pore < 0 ? 0.14 : -0.03));
            } else if (pat.startsWith('wood_') || pat === 'bamboo_nodes' || pat === 'charred_gator') {
              const planks = pat === 'wood_plank' ? 5 : 1;
              const pId = Math.floor(u * planks);
              const lu = (u * planks) % 1.0;
              const longStreaks = periodicValueNoise(u, (v * 0.14) % 1.0, 128, seed + 47 + pId * 23);
              const vesselPore = periodicValueNoise((u * 2.0) % 1.0, (v * 0.22) % 1.0, 160, seed + 91);
              const cathWarp = periodicFBM(u, (v * 0.35) % 1.0, 4, 3, seed + pId * 37);
              const ringF = pat === 'wood_fine' ? 22 : (pat === 'wood_cathedral' ? 10 : 14);
              const ring = Math.pow(Math.sin((lu * ringF + cathWarp * 3.4 + pId * 1.7) * Math.PI * 2.0) * 0.5 + 0.5, 0.75);
              const pore = ((pat === 'wood_open_pore' || pat === 'wood_cathedral' || pat === 'wood_plank') && vesselPore < 0.17) ? -0.18 : 0.0;
              const crossJoint = (pat === 'wood_plank' && Math.abs(((v + (pId % 3) * 0.33) % 1.0) - 0.5) < 0.008);
              const seam = (pat === 'wood_plank' && (lu < 0.022 || lu > 0.978 || crossJoint)) ? -0.34 : 0.0;
              if (pat === 'charred_gator') {
                const vor = periodicVoronoi(u, v * 3.0, 18, seed + 88);
                h = clamp(0.25 + smoothstepJS(0.04, 0.22, vor.edge) * 0.55, 0.1, 0.95);
                ao = clamp(0.45 + vor.edge * 2.2, 0.35, 1.0);
                colMul = 0.75 + h * 0.35;
              } else if (pat === 'bamboo_nodes') {
                const nodeDist = Math.abs(((v * 3.0) % 1.0) - 0.5);
                const nodeRidge = Math.exp(-Math.pow(nodeDist * 22.0, 2.0)) * 0.32;
                h = clamp(0.44 + longStreaks * 0.16 + nodeRidge + seam, 0.05, 0.98);
                colMul = 0.88 + longStreaks * 0.20 - nodeRidge * 0.35;
              } else {
                h = clamp(0.50 + ring * 0.13 + (longStreaks - 0.5) * 0.09 + pore + seam, 0.05, 0.96);
                colMul = (0.83 + ring * 0.25 + (longStreaks - 0.5) * 0.12 + (pId % 3) * 0.04) * (seam < 0 ? 0.32 : (pore < 0 ? 0.82 : 1.0));
                rShift = (1.0 - ring) * 0.08 + (pore < 0 ? 0.18 : -0.02);
                ao = seam < 0 ? 0.35 : (pore < 0 ? 0.72 : 0.98);
              }
            } else if (pat === 'carbon_twill' || pat.startsWith('weave_') || pat === 'knit_loops' || pat === 'hex_mesh') {
              const gFreq = pat === 'hex_mesh' ? 24 : (pat === 'carbon_twill' ? 32 : 40);
              const gx = Math.floor(u * gFreq), gy = Math.floor(v * gFreq);
              const fx = (u * gFreq) % 1.0, fy = (v * gFreq) % 1.0;
              if (pat === 'hex_mesh') {
                const vor = periodicVoronoi(u, v, 20, seed + 61);
                const web = smoothstepJS(0.08, 0.20, vor.edge);
                h = 0.20 + web * 0.65;
                ao = 0.35 + web * 0.65;
                colMul = 0.55 + web * 0.55;
              } else {
                const isWarp = pat === 'carbon_twill' || pat === 'weave_twill'
                  ? (((gx + gy) % 4) < 2)
                  : (((gx + gy) % 2) === 0);
                const prof = isWarp ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
                h = 0.30 + prof * 0.52 + nFine * 0.06;
                ao = clamp(0.58 + prof * 0.44, 0.45, 1.0);
                colMul = (isWarp ? 1.06 : 0.88) * (0.82 + prof * 0.26);
                rShift = isWarp ? -0.04 : 0.05;
              }
            } else if (pat === 'leather_pebble' || pat === 'leather_fine' || pat === 'suede_nap') {
              const microPore = periodicValueNoise(u, v, Math.min(256, Math.max(96, Math.floor(size * 0.35))), seed + 883);
              if (pat === 'suede_nap') {
                const nap = periodicFBM(u, v, 64, 3, seed + 73);
                h = 0.38 + nap * 0.28 + (microPore - 0.5) * 0.14;
                ao = 0.74 + nap * 0.26;
                colMul = 0.82 + nap * 0.26 + (microPore - 0.5) * 0.10;
              } else {
                // 雙頻天然真皮毛孔與細微皮紋皺褶（徹底消除塑膠平滑感與呆板規則圓點）
                const vor1 = periodicVoronoi(u + (nMid - 0.5) * 0.03, v + (nMacro - 0.5) * 0.03, pat === 'leather_pebble' ? 36 : 56, seed + 83);
                const vor2 = periodicVoronoi(u, v, pat === 'leather_pebble' ? 72 : 108, seed + 281);
                const cellBump = smoothstepJS(0.02, 0.20, vor1.edge) * 0.72 + smoothstepJS(0.02, 0.18, vor2.edge) * 0.28;
                const crease = Math.pow(clamp(1.0 - Math.abs(Math.sin((u * 5.0 + v * 4.0 + nMid * 2.2) * Math.PI)), 0, 1), 16.0) * 0.14;
                const poreDimple = microPore < 0.14 ? -0.09 : 0.0;
                h = clamp(0.36 + cellBump * 0.40 - crease + poreDimple, 0.1, 0.95);
                ao = clamp(0.70 + cellBump * 0.30 - crease * 0.8, 0.45, 1.0);
                colMul = 0.90 + cellBump * 0.15 - crease * 0.25;
                rShift = (1.0 - cellBump) * 0.16 + crease * 0.12 + (poreDimple < 0 ? 0.10 : -0.02);
              }
            } else if (pat === 'brick_bond' || pat === 'tile_grid' || pat === 'tile_large' || pat === 'mosaic_grid') {
              const sandGrain = periodicValueNoise(u, v, Math.min(256, Math.max(96, Math.floor(size * 0.35))), seed + 1213);
              const cols = pat === 'mosaic_grid' ? 16 : (pat === 'tile_large' ? 2 : 4);
              const rows = pat === 'mosaic_grid' ? 16 : (pat === 'tile_large' ? 2 : 8);
              const rowId = Math.floor(v * rows);
              const stagger = (pat === 'brick_bond' && (rowId % 2 === 1)) ? 0.5 : 0.0;
              const cu = ((u * cols) + stagger) % 1.0;
              const cv = (v * rows) % 1.0;
              const colId = Math.floor(((u * cols) + stagger));
              const mW = pat === 'brick_bond' ? 0.065 : 0.032;
              const inUnit = (cu > mW && cu < 1.0 - mW && cv > mW * 1.35 && cv < 1.0 - mW * 1.35);
              const unitVar = hash2P(colId, rowId, 32, seed + 111);
              if (!inUnit) {
                // 真實水泥石英砂漿填縫顆粒
                h = 0.16 + sandGrain * 0.12;
                const gTone = 0.48 + sandGrain * 0.16;
                hueR = gTone; hueG = gTone * 0.99; hueB = gTone * 0.95;
                rShift = 0.48;
                ao = 0.48 + sandGrain * 0.12;
              } else {
                const edgeDist = Math.min(Math.min(cu - mW, 1.0 - mW - cu), Math.min(cv - mW * 1.35, 1.0 - mW * 1.35 - cv));
                const pillowBevel = smoothstepJS(0.0, 0.045, edgeDist);
                const microTex = pat === 'brick_bond' ? ((nMid - 0.5) * 0.16 + (sandGrain - 0.5) * 0.10) : ((nMid - 0.5) * 0.025 + (sandGrain - 0.5) * 0.015);
                h = 0.42 + pillowBevel * 0.26 + microTex + (unitVar - 0.5) * 0.04;
                ao = 0.82 + pillowBevel * 0.18;
                colMul = (0.91 + unitVar * 0.16) + (pat === 'brick_bond' ? (sandGrain - 0.5) * 0.08 : 0.0);
              }
            } else if (pat === 'concrete_tiehole' || pat === 'concrete_raw' || pat === 'plaster_trowel' || pat === 'asphalt_agg') {
              const sandMicro = periodicValueNoise(u, v, Math.min(256, Math.max(96, Math.floor(size * 0.36))), seed + 1451);
              const pinhole = (sandMicro < 0.07) ? -0.14 : 0.0;
              h = 0.46 + nMacro * 0.12 + nMid * 0.14 + (pat === 'asphalt_agg' ? nFine * 0.24 : (sandMicro - 0.5) * 0.11) + pinhole;
              colMul = 0.90 + (nMacro - 0.5) * 0.14 + (sandMicro - 0.5) * (pat === 'asphalt_agg' ? 0.22 : 0.09);
              rShift = (sandMicro - 0.5) * 0.08 + (pinhole < 0 ? 0.15 : 0.0);
              ao = pinhole < 0 ? 0.65 : 0.96;
              if (pat === 'concrete_tiehole') {
                const pu = (u * 2.0) % 1.0, pv = (v * 2.0) % 1.0;
                const holeD = Math.min(Math.hypot(pu - 0.2, pv - 0.2), Math.hypot(pu - 0.8, pv - 0.8));
                const seam = (pu < 0.012 || pv < 0.012) ? -0.22 : 0.0;
                const cone = holeD < 0.048 ? -0.38 : 0.0;
                h = clamp(h + seam + cone, 0.05, 0.95);
                if (cone < 0 || seam < 0) { ao = 0.40; colMul *= 0.64; }
              }
            } else if (pat === 'crackle_glaze' || pat === 'cracked_mud') {
              const vor = periodicVoronoi(u, v, pat === 'crackle_glaze' ? 14 : 8, seed + 419);
              const crack = 1.0 - smoothstepJS(0.0, pat === 'crackle_glaze' ? 0.045 : 0.08, vor.edge);
              h = clamp(0.65 - crack * 0.48 + nMid * 0.06, 0.05, 0.96);
              ao = clamp(1.0 - crack * 0.72, 0.25, 1.0);
              colMul = 1.0 - crack * (pat === 'crackle_glaze' ? 0.52 : 0.45);
              rShift = crack * 0.35;
            } else if (pat === 'rubber_studs' || pat === 'tire_tread') {
              if (pat === 'rubber_studs') {
                const su = ((u * 6.0) % 1.0) - 0.5, sv = ((v * 6.0) % 1.0) - 0.5;
                const stud = 1.0 - smoothstepJS(0.26, 0.33, Math.hypot(su, sv));
                h = 0.32 + stud * 0.45 + nFine * 0.04;
                ao = 0.76 + stud * 0.24;
                colMul = 0.88 + stud * 0.18;
              } else {
                const rib = Math.abs(((u * 6.0) % 1.0) - 0.5);
                const chev = Math.abs((((v * 8.0 + (u > 0.5 ? u : -u) * 3.0) % 1.0) + 1.0) % 1.0 - 0.5);
                const block = smoothstepJS(0.10, 0.16, rib) * smoothstepJS(0.08, 0.14, chev);
                h = 0.20 + block * 0.62 + nFine * 0.04;
                ao = 0.45 + block * 0.55;
                colMul = 0.72 + block * 0.32;
              }
            } else if (pat.startsWith('liquid_') || pat === 'droplets_bead' || pat === 'molten_lava') {
              if (pat === 'droplets_bead') {
                const vor = periodicVoronoi(u, v, 16, seed + 521);
                const drop = Math.max(0, 1.0 - Math.pow(vor.f1 / 0.28, 2.0));
                h = 0.35 + Math.sqrt(drop) * 0.55;
                colMul = 0.92 + drop * 0.22;
              } else if (pat === 'liquid_caustics') {
                const vor = periodicVoronoi(u + Math.sin(v * Math.PI * 2) * 0.04, v, 8, seed + 613);
                const caus = Math.pow(clamp(1.0 - vor.edge * 2.2, 0, 1), 3.0);
                h = 0.45 + caus * 0.35;
                colMul = 0.82 + caus * 0.85;
              } else if (pat === 'molten_lava') {
                const crust = smoothstepJS(0.42, 0.65, nMacro * 0.65 + nMid * 0.35);
                h = 0.30 + crust * 0.52;
                hueR = lerp(1.0, 0.16, crust);
                hueG = lerp(0.45, 0.12, crust);
                hueB = lerp(0.05, 0.10, crust);
                rShift = crust * 0.58;
              } else {
                const w1 = Math.sin((u * 4.0 + v * 3.0) * Math.PI * 2.0) * 0.5 + 0.5;
                const w2 = Math.cos((u * 7.0 - v * 5.0) * Math.PI * 2.0) * 0.5 + 0.5;
                h = 0.38 + (w1 * 0.55 + w2 * 0.45) * 0.28 + nMid * 0.08;
                colMul = 0.92 + w1 * 0.15;
              }
            } else if (pat === 'iridescent_film' || pat === 'dichroic_wave' || pat === 'metallic_flake' || pat === 'crinkled_foil') {
              if (pat === 'crinkled_foil') {
                const vor = periodicVoronoi(u, v, 14, seed + 701);
                h = 0.28 + Math.abs(vor.f1 - 0.22) * 1.9 + nMid * 0.15;
                colMul = 0.88 + vor.cellH * 0.22;
              } else if (pat === 'metallic_flake') {
                const flake = hash2P(x, y, size, seed + 777);
                h = 0.48 + (flake > 0.72 ? 0.08 : 0.0);
                colMul = 0.90 + (flake > 0.75 ? 0.28 : 0.0);
              } else {
                const phase = (u * 2.0 + v * 1.0 + nMacro * 1.4) * Math.PI * 2.0;
                hueR = clamp(br * (0.75 + 0.45 * Math.sin(phase)), 0, 1);
                hueG = clamp(bg * (0.75 + 0.45 * Math.sin(phase + 2.09)), 0, 1);
                hueB = clamp(bb * (0.75 + 0.45 * Math.sin(phase + 4.18)), 0, 1);
                h = 0.48 + Math.sin(phase) * 0.06;
              }
            } else if (pat === 'tree_bark' || pat === 'leaf_veins' || pat === 'turf_blades' || pat === 'sand_ripples' || pat === 'soil_clumps' || pat === 'snow_sparkle' || pat === 'petal_cells') {
              if (pat === 'tree_bark') {
                const ridge = Math.sin((u * 10.0 + nMacro * 1.8) * Math.PI * 2.0) * 0.5 + 0.5;
                h = 0.20 + ridge * 0.58 + nMid * 0.18;
                ao = 0.48 + ridge * 0.52;
                colMul = 0.72 + ridge * 0.42;
              } else if (pat === 'sand_ripples') {
                const rip = Math.pow(Math.sin((v * 14.0 + Math.sin(u * Math.PI * 4.0) * 0.4 + nMacro * 0.6) * Math.PI), 2.0);
                h = 0.34 + rip * 0.36 + nFine * 0.08;
                colMul = 0.90 + rip * 0.16;
              } else if (pat === 'leaf_veins' || pat === 'petal_cells') {
                const midrib = Math.exp(-Math.pow((u - 0.5) * 26.0, 2.0));
                const sideV = Math.pow(Math.max(0, Math.sin((v * 16.0 - Math.abs(u - 0.5) * 10.0) * Math.PI)), 10.0);
                const vNet = clamp(midrib + sideV * 0.65, 0, 1);
                h = 0.44 + vNet * 0.24 + nFine * 0.06;
                colMul = 0.92 + vNet * 0.22;
              } else {
                h = 0.36 + nMid * 0.38 + nFine * 0.24;
                ao = 0.70 + h * 0.34;
                colMul = 0.84 + nFine * 0.32;
              }
            } else if (pat.startsWith('asphalt_')) {
              const freq = pat === 'asphalt_coarse' ? 32 : (pat === 'asphalt_fine' ? 72 : (pat === 'asphalt_porous' ? 44 : 52));
              const aggVor = periodicVoronoi(u, v, freq, seed + 131);
              const stone = smoothstepJS(0.05, 0.36, 0.42 - aggVor.f1);
              const binder = periodicValueNoise(u, v, 64, seed + 257);
              const voidPit = (pat === 'asphalt_porous' && binder < 0.34) ? (0.34 - binder) * 1.65 : (binder < 0.16 ? (0.16 - binder) * 0.9 : 0.0);
              h = clamp(0.46 + stone * (pat === 'asphalt_coarse' ? 0.30 : 0.18) - voidPit + (nFine - 0.5) * 0.08, 0.06, 0.96);
              ao = clamp(0.82 + stone * 0.18 - voidPit * 1.25, 0.22, 1.0);
              const chipBright = (pat === 'asphalt_aged' ? 1.24 : 1.0) * (0.82 + aggVor.cellH * 0.42);
              colMul = lerp(0.84, chipBright, stone) * (1.0 - voidPit * 0.55);
              rShift = (stone * -0.06) + voidPit * 0.24;
              if (pat === 'asphalt_urban' || pat === 'asphalt_highway') {
                const rut = Math.exp(-Math.pow((u - 0.26) * 8.5, 2)) + Math.exp(-Math.pow((u - 0.74) * 8.5, 2));
                rShift -= rut * 0.18;
                colMul *= (1.0 - rut * 0.08);
              }
              if (pat === 'asphalt_patched' || pat === 'asphalt_rural' || pat === 'asphalt_indust') {
                const patchMask = smoothstepJS(0.56, 0.62, nMacro);
                const tarSeam = Math.exp(-Math.pow((nMacro - 0.58) * 32.0, 2.0));
                h = lerp(h, 0.50 + nFine * 0.07, patchMask * 0.65) + tarSeam * 0.06;
                colMul = lerp(colMul, 0.66, patchMask * 0.7) * (1.0 - tarSeam * 0.42);
                rShift = lerp(rShift, -0.24, tarSeam);
                if (pat === 'asphalt_indust') {
                  const oilSpot = smoothstepJS(0.64, 0.80, nMid);
                  hueR = lerp(hueR, hueR * 0.55 + 0.04 * Math.sin(nMid * 25.0), oilSpot);
                  hueG = lerp(hueG, hueG * 0.55 + 0.05 * Math.cos(nMid * 25.0), oilSpot);
                  rShift -= oilSpot * 0.30;
                }
              }
            } else if (pat === 'conc_broom' || pat === 'conc_jointed' || pat === 'conc_patched' || pat === 'conc_spalled') {
              if (pat === 'conc_broom') {
                const groove = Math.sin((v * 96.0 + nMid * 0.8) * Math.PI * 2.0) * 0.5 + 0.5;
                h = 0.42 + groove * 0.20 + nFine * 0.08;
                ao = 0.82 + groove * 0.18;
                colMul = 0.90 + groove * 0.16;
              } else if (pat === 'conc_jointed') {
                const ju = (u * 2.0) % 1.0, jv = (v * 2.0) % 1.0;
                const inJoint = (ju < 0.024 || ju > 0.976 || jv < 0.024 || jv > 0.976);
                const edgeChip = (!inJoint && (ju < 0.045 || jv < 0.045) && nFine > 0.68) ? -0.18 : 0.0;
                h = inJoint ? 0.16 : (0.56 + (nMid - 0.5) * 0.12 + edgeChip);
                ao = inJoint ? 0.34 : (0.94 + edgeChip);
                colMul = inJoint ? 0.28 : (0.92 + (nMacro - 0.5) * 0.14);
                rShift = inJoint ? -0.18 : 0.04;
              } else if (pat === 'conc_spalled') {
                const spall = smoothstepJS(0.46, 0.58, nMacro * 0.7 + nMid * 0.3);
                const gravel = periodicVoronoi(u, v, 36, seed + 509);
                h = lerp(0.62 + nFine * 0.06, 0.28 + (0.45 - gravel.f1) * 0.55, spall);
                ao = lerp(0.96, 0.62 + gravel.edge * 0.6, spall);
                colMul = lerp(0.98, 0.72 + gravel.cellH * 0.38, spall);
              } else {
                const pMask = smoothstepJS(0.48, 0.54, nMacro);
                h = lerp(0.52 + nMid * 0.14, 0.55 + nFine * 0.06, pMask);
                colMul = lerp(0.86, 1.08, pMask);
              }
            } else if (pat.startsWith('paver_')) {
              if (pat === 'paver_cobble' || pat === 'paver_euro_sett') {
                const freq = pat === 'paver_euro_sett' ? 12 : 10;
                const fanV = pat === 'paver_euro_sett' ? (v + Math.sin(u * Math.PI * 4.0) * 0.08) : v;
                const vor = periodicVoronoi(u, (fanV + 1.0) % 1.0, freq, seed + 331);
                const stone = smoothstepJS(0.04, 0.16, vor.edge);
                h = 0.18 + stone * 0.58 + (nFine - 0.5) * 0.06;
                ao = 0.38 + stone * 0.62;
                colMul = stone < 0.2 ? 0.42 : (0.78 + vor.cellH * 0.38);
                rShift = stone < 0.2 ? 0.28 : -0.06;
              } else if (pat === 'paver_herring') {
                const gx=u*16,gy=v*16,ix=Math.floor(gx),iy=Math.floor(gy),q=(ix+iy)&3;
                const ax=ix-(q===1?1:0),ay=iy-(q===3?1:0);
                const x=gx-ax,y=gy-ay,w=q<2?2:1,d=q<2?1:2;
                const edge=Math.min(x,w-x,y,d-y);
                const grout=clamp((.07-edge)*16,0,1);
                const bTone=hash2P(ax&15,ay&15,16,seed+67);
                h=.55-grout*.155+(nFine-.5)*.055;
                ao=.96-grout*.21;
                colMul=.87+bTone*.175-grout*.16+(nFine-.5)*.04;
              } else {
                const row = Math.floor(v * 6.0);
                const cu = ((u * 3.0) + (row % 2) * 0.5) % 1.0;
                const cv = (v * 6.0) % 1.0;
                const seam = (cu < 0.03 || cu > 0.97 || cv < 0.05 || cv > 0.95);
                const tVar = hash2P(Math.floor((u * 3.0) + (row % 2) * 0.5), row, 12, seed + 93);
                h = seam ? 0.20 : (0.58 + (nFine - 0.5) * 0.10);
                ao = seam ? 0.42 : 0.96;
                colMul = seam ? 0.44 : (0.88 + tVar * 0.20);
              }
            } else if (pat === 'thermo_paint' || pat === 'thermo_worn') {
              const bead = periodicValueNoise(u, v, 64, seed + 733);
              const wornOut = pat === 'thermo_worn' ? smoothstepJS(0.36, 0.68, nMacro * 0.6 + nMid * 0.4) : 0.0;
              h = lerp(0.60 + bead * 0.16, 0.36 + nFine * 0.12, wornOut);
              colMul = lerp(0.95 + (bead > 0.78 ? 0.20 : 0.0), 0.34, wornOut);
              rShift = lerp(bead > 0.78 ? -0.18 : 0.0, 0.32, wornOut);
            } else if (pat === 'tactile_bar' || pat === 'tactile_blister') {
              const seam = (u < 0.03 || u > 0.97 || v < 0.03 || v > 0.97);
              let bump = 0.0;
              if (!seam) {
                if (pat === 'tactile_blister') {
                  const su = ((u * 5.0) % 1.0) - 0.5, sv = ((v * 5.0) % 1.0) - 0.5;
                  bump = 1.0 - smoothstepJS(0.22, 0.32, Math.hypot(su, sv));
                } else {
                  const bu = ((u * 4.0) % 1.0) - 0.5;
                  bump = (v > 0.12 && v < 0.88) ? (1.0 - smoothstepJS(0.18, 0.26, Math.abs(bu))) : 0.0;
                }
              }
              h = seam ? 0.18 : (0.46 + bump * 0.42);
              ao = seam ? 0.42 : (0.80 + bump * 0.20);
              colMul = seam ? 0.48 : (0.90 + bump * 0.16);
            } else if (pat === 'manhole_waffle' || pat === 'drain_grate' || pat === 'galv_spangle' || pat === 'pothole_damage') {
              if (pat === 'manhole_waffle') {
                const rC = Math.hypot(u - 0.5, v - 0.5) * 2.0;
                const rim = Math.abs(rC - 0.92) < 0.06 || Math.abs(rC - 0.24) < 0.04;
                const waf = (Math.sin(u * Math.PI * 24.0) > 0.25 || Math.sin(v * Math.PI * 24.0) > 0.25) && rC < 0.88;
                h = rC > 0.98 ? 0.20 : ((rim || waf) ? 0.74 : 0.34);
                ao = (rim || waf) ? 0.98 : 0.52;
                colMul = (rim || waf) ? 1.12 : 0.74;
                rShift = (rim || waf) ? -0.16 : 0.18;
              } else if (pat === 'drain_grate') {
                const slot = (((v * 10.0) % 1.0) > 0.35 && ((v * 10.0) % 1.0) < 0.82 && u > 0.08 && u < 0.92 && Math.abs(u - 0.5) > 0.05);
                h = slot ? 0.06 : 0.72;
                ao = slot ? 0.16 : 0.96;
                colMul = slot ? 0.14 : 1.06;
              } else if (pat === 'galv_spangle') {
                const vor = periodicVoronoi(u, v, 18, seed + 887);
                h = 0.48 + (vor.cellH - 0.5) * 0.06;
                colMul = 0.82 + vor.cellH * 0.34;
                rShift = (0.5 - vor.cellH) * 0.16;
              } else {
                const pitR = Math.hypot(u - 0.5, v - 0.5) * 2.0 + (nMacro - 0.5) * 0.45;
                if (pitR < 0.56) {
                  const gVor = periodicVoronoi(u, v, 28, seed + 991);
                  h = 0.10 + (0.45 - gVor.f1) * 0.38;
                  ao = 0.35 + gVor.edge * 0.4;
                  colMul = 0.58 + gVor.cellH * 0.35;
                  rShift = -0.25;
                } else {
                  const crkV = periodicVoronoi(u, v, 12, seed + 997);
                  const crk = 1.0 - smoothstepJS(0.0, 0.05, crkV.edge);
                  h = 0.58 - crk * 0.36 + nFine * 0.08;
                  ao = 1.0 - crk * 0.65;
                  colMul = 0.95 - crk * 0.45;
                  if (crk > 0.55 && nMid > 0.62) { hueR = 0.20; hueG = 0.48; hueB = 0.18; }
                }
              }
            } else if (pat === 'maybach_pinstripe') {
              // 圖 1 & 圖 2：Maybach Exclusive 鏡面鋼琴黑烤漆嵌 0.7mm 銀白流線水平細紋 (Flowing Lines Piano Lacquer)！
              const linePhase = (v * 7.0) % 1.0;
              const pin = 1.0 - smoothstepJS(0.012, 0.036, Math.abs(linePhase - 0.5));
              h = 0.52 + pin * 0.06;
              hueR = lerp(0.035, 0.86, pin);
              hueG = lerp(0.040, 0.89, pin);
              hueB = lerp(0.052, 0.93, pin);
              colMul = 1.0;
              mVal = pin * 0.88;
              rShift = -0.02 + (1.0 - pin) * -0.01;
            } else if (pat === 'mansory_twill') {
              // 圖 3 & 圖 4：Mansory 高對比銀灰×深炭黑 2x2 斜紋清漆碳纖維 (Mansory Signature Silver-Charcoal 3K Twill Carbon)
              const cu = (u * 16.0) % 4.0, cv = (v * 16.0) % 4.0;
              const idxTwill = (Math.floor(cu) + Math.floor(cv)) % 4;
              const isWarp = idxTwill < 2;
              const fU = cu - Math.floor(cu), fV = cv - Math.floor(cv);
              const archVal = isWarp ? Math.sin(fU * Math.PI) : Math.sin(fV * Math.PI);
              h = 0.42 + archVal * 0.34;
              ao = 0.62 + archVal * 0.38;
              const sheen = isWarp ? (0.62 + archVal * 0.68) : (0.24 + archVal * 0.34);
              hueR = sheen * 0.34; hueG = sheen * 0.36; hueB = sheen * 0.40;
              colMul = 1.0;
              mVal = isWarp ? 0.52 : 0.22;
              rShift = -0.06;
            } else if (pat === 'mansory_chevron') {
              // 圖 1 & 圖 3：Mansory 座椅中央極地純白 V 字幾何編織立體打孔真皮 (3D V-Chevron Perforated Arctic White Nappa)
              const cellU = (u * 10.0) % 1.0;
              const zig = Math.abs(cellU - 0.5) * 2.0;
              const waveV = (v * 14.0 + zig * 0.85) % 1.0;
              const band = Math.sin(waveV * Math.PI);
              const seam = 1.0 - smoothstepJS(0.0, 0.11, Math.min(waveV, 1.0 - waveV));
              // 真實微打孔陣列 (Micro-Perforation Holes)
              const pu = ((u * 40.0) % 1.0) - 0.5, pv = ((v * 40.0) % 1.0) - 0.5;
              const perf = 1.0 - smoothstepJS(0.14, 0.23, Math.hypot(pu, pv));
              h = 0.56 + band * 0.24 - seam * 0.28 - perf * 0.38 + (nFine - 0.5) * 0.04;
              ao = clamp(0.98 - seam * 0.32 - perf * 0.62, 0.28, 1.0);
              colMul = 1.01 - seam * 0.16 - perf * 0.52;
              rShift = perf * 0.25;
            } else if (pat === 'mansory_quilt') {
              // 圖 1, 圖 3 & 圖 4：門板、中央扶手、中控側壁與純白菱格真皮地墊 (Plump Diamond-Quilted Arctic White Leather)
              const dA = Math.abs((((u * 5.0 + v * 5.0) % 1.0) + 1.0) % 1.0 - 0.5) * 2.0;
              const dB = Math.abs((((u * 5.0 - v * 5.0) % 1.0) + 1.0) % 1.0 - 0.5) * 2.0;
              const edgeDist = Math.min(dA, dB);
              const stitchGroove = 1.0 - smoothstepJS(0.0, 0.11, edgeDist);
              const pillow = Math.pow(clamp(edgeDist, 0.0, 1.0), 0.58);
              h = 0.34 + pillow * 0.52 - stitchGroove * 0.24 + (nFine - 0.5) * 0.035;
              ao = clamp(0.76 + pillow * 0.24 - stitchGroove * 0.34, 0.38, 1.0);
              colMul = 0.95 + pillow * 0.08 - stitchGroove * 0.18;
            } else if (pat === 'burmester_spiral') {
              // 圖 4：A 柱與頂棚 Burmester 柏林之聲費馬螺旋精密雷射沖孔鋁網
              const dx = u - 0.5, dy = v - 0.5;
              const rad = Math.hypot(dx, dy) * 2.0;
              const ang = Math.atan2(dy, dx);
              const spiral = Math.sin(rad * 28.0 + ang * 6.0) * Math.cos(rad * 28.0 - ang * 6.0);
              const hole = (rad > 0.14 && rad < 0.92 && spiral > 0.32) ? 1.0 : 0.0;
              h = hole > 0.5 ? 0.12 : 0.78;
              ao = hole > 0.5 ? 0.22 : 0.98;
              colMul = hole > 0.5 ? 0.18 : 1.06;
              mVal = hole > 0.5 ? 0.20 : 0.96;
            } else if (pat === 'conti_sc6_tread') {
              // 圖 6：馬牌 Continental SportContact 6 四道寬幅縱向排水主溝 + 橫向刀槽跑胎紋
              const groove = [0.20, 0.40, 0.60, 0.80].some((g) => Math.abs(u - g) < 0.036);
              const sipe = !groove && Math.abs(((v * 18.0 + (u < 0.5 ? u : -u) * 2.5) % 1.0) - 0.5) < 0.055;
              h = groove ? 0.10 : (sipe ? 0.32 : 0.76 + (nFine - 0.5) * 0.04);
              ao = groove ? 0.24 : (sipe ? 0.55 : 0.96);
              colMul = groove ? 0.45 : (sipe ? 0.72 : 1.02);
            } else if (pat === 'chesterfield_tuft') {
              // 高清深拉扣天鵝絨：放射狀張力皺褶 + 包布鈕扣立體凹窩 + 細密絲絨短毛纖維
              const velvetNap = periodicValueNoise(u, v, Math.min(256, Math.max(120, Math.floor(size * 0.4))), seed + 3011);
              const du = ((u * 4.0 + v * 4.0) % 1.0 + 1.0) % 1.0 - 0.5;
              const dv = ((u * 4.0 - v * 4.0) % 1.0 + 1.0) % 1.0 - 0.5;
              const btnDist = Math.hypot(du, dv);
              const radAng = Math.atan2(dv, du);
              const radialPleat = Math.pow(Math.abs(Math.cos(radAng * 4.0)), 6.0) * Math.exp(-btnDist * 5.5) * 0.18;
              const crease = Math.min(Math.abs(du), Math.abs(dv));
              const buttonCap = 1.0 - smoothstepJS(0.035, 0.062, btnDist);
              const buttonPit = (1.0 - smoothstepJS(0.05, 0.14, btnDist)) * (1.0 - buttonCap);
              const fold = 1.0 - smoothstepJS(0.0, 0.048, crease);
              const puff = Math.pow(clamp(btnDist * 1.48, 0.0, 1.0), 0.52);
              h = clamp(0.30 + puff * 0.54 - fold * 0.24 - radialPleat - buttonPit * 0.36 + buttonCap * 0.12 + (velvetNap - 0.5) * 0.06, 0.06, 0.96);
              ao = clamp(0.50 + puff * 0.50 - fold * 0.38 - buttonPit * 0.52 - radialPleat * 0.9, 0.20, 1.0);
              colMul = 0.82 + puff * 0.25 + buttonCap * 0.16 + (velvetNap - 0.5) * 0.09;
              rShift = (velvetNap - 0.5) * 0.12 - puff * 0.06;
            } else if (pat === 'saddle_stitched') {
              // 義大利雙針車縫植鞣鞍革：雙尺度真皮毛孔皺褶 + 針孔凹窩 + 立體蠟線雙縫線
              const microP = periodicValueNoise(u, v, Math.min(256, Math.max(120, Math.floor(size * 0.4))), seed + 3119);
              const vorA = periodicVoronoi(u + (nMid - 0.5) * 0.025, v + (nMacro - 0.5) * 0.025, 44, seed + 311);
              const vorB = periodicVoronoi(u, v, 88, seed + 317);
              const hideGrain = smoothstepJS(0.02, 0.20, vorA.edge) * 0.68 + smoothstepJS(0.02, 0.16, vorB.edge) * 0.32;
              const border = Math.min(Math.min(u, 1.0 - u), Math.min(v, 1.0 - v));
              const grooveSeam = 1.0 - smoothstepJS(0.0, 0.012, Math.abs(border - 0.046));
              const stitchCoord = (u < 0.08 || u > 0.92) ? v : u;
              const stitchPhase = (stitchCoord * 48.0) % 1.0;
              const isThread = (Math.abs(border - 0.046) < 0.0075) && (stitchPhase > 0.18 && stitchPhase < 0.82);
              const needleHole = (Math.abs(border - 0.046) < 0.009) && (stitchPhase <= 0.18 || stitchPhase >= 0.82);
              if (isThread) {
                const threadArch = Math.sin(((stitchPhase - 0.18) / 0.64) * Math.PI);
                h = 0.68 + threadArch * 0.22;
                ao = 0.96;
                hueR = 0.93; hueG = 0.85; hueB = 0.68;
                rShift = 0.16;
              } else {
                h = clamp(0.42 + hideGrain * 0.30 - grooveSeam * 0.16 - (needleHole ? 0.24 : 0) + (microP - 0.5) * 0.06, 0.08, 0.95);
                ao = clamp(0.76 + hideGrain * 0.24 - grooveSeam * 0.35 - (needleHole ? 0.45 : 0), 0.32, 1.0);
                colMul = 0.91 + hideGrain * 0.15 + (nMacro - 0.5) * 0.08;
                rShift = (1.0 - hideGrain) * 0.14 + (microP - 0.5) * 0.06;
              }
            } else if (pat === 'viola_marble') {
              // 高清卡拉卡塔紫金奢石：角礫岩塊狀晶體結構 (Breccia Clasts) + 紫紅鐵質網脈 + 24K金絲細脈
              const microCryst = periodicValueNoise(u, v, Math.min(256, Math.max(120, Math.floor(size * 0.38))), seed + 3209);
              const warpA = periodicFBM(u, v, 3, 4, seed + 109);
              const warpB = periodicFBM((u + warpA * 0.35) % 1.0, (v + warpA * 0.28) % 1.0, 8, 3, seed + 211);
              const clastVor = periodicVoronoi((u + warpA * 0.22) % 1.0, (v + warpB * 0.22) % 1.0, 5, seed + 307);
              const matrixVein = 1.0 - smoothstepJS(0.02, 0.15, clastVor.edge);
              const fineFissure = Math.pow(clamp(1.0 - Math.abs(Math.sin((u * 5.0 + v * 3.0 + warpB * 2.4) * Math.PI)), 0, 1), 20.0);
              const goldVein = smoothstepJS(0.11, 0.15, clastVor.edge) * (1.0 - smoothstepJS(0.15, 0.185, clastVor.edge));
              const violaMask = clamp(matrixVein * 0.92 + fineFissure * 0.65, 0, 1);
              h = 0.54 - violaMask * 0.07 + goldVein * 0.03 + (microCryst - 0.5) * 0.025;
              const clastWarm = 0.97 + clastVor.cellH * 0.05;
              hueR = lerp(br * clastWarm, 0.35, violaMask);
              hueG = lerp(bg * clastWarm, 0.10, violaMask);
              hueB = lerp(bb * clastWarm, 0.20, violaMask);
              hueR = lerp(hueR, 0.84, goldVein);
              hueG = lerp(hueG, 0.66, goldVein);
              hueB = lerp(hueB, 0.26, goldVein);
              rShift = violaMask * 0.05 + Math.abs(microCryst - 0.5) * 0.06;
            } else if (pat === 'terrazzo_brass') {
              const brassStrip = (Math.abs((u * 2.0) % 1.0 - 0.5) < 0.011) || (Math.abs((v * 2.0) % 1.0 - 0.5) < 0.011);
              if (brassStrip) {
                h = 0.59; hueR = 0.89; hueG = 0.74; hueB = 0.37; mVal = 0.98; rShift = -0.05;
              } else {
                const chipL = periodicVoronoi(u, v, 18, seed + 521);
                const fineSpeck = periodicValueNoise(u, v, 96, seed + 631);
                const inL = chipL.f1 < 0.26 && chipL.edge > 0.04;
                const inS = !inL && fineSpeck > 0.76;
                h = 0.51 + (inL ? 0.025 : 0.0) + (nFine - 0.5) * 0.02;
                if (inL || inS) {
                  const ch = inL ? chipL.cellH : fineSpeck;
                  if (ch < 0.25)      { hueR = 0.22; hueG = 0.24; hueB = 0.27; }
                  else if (ch < 0.52) { hueR = 0.76; hueG = 0.62; hueB = 0.52; }
                  else if (ch < 0.78) { hueR = 0.46; hueG = 0.55; hueB = 0.49; }
                  else                { hueR = 0.94; hueG = 0.92; hueB = 0.88; }
                  rShift = -0.05;
                } else {
                  colMul = 0.96 + (nFine - 0.5) * 0.08;
                  rShift = 0.05;
                }
                mVal = 0.0;
              }
            } else if (pat === 'boucle_weave') {
              // 法式 Bouclé 粗花呢圈絨：雙向多股結子紗線交織 + 立體捲曲毛圈顆粒
              const yarnFreq = 48.0;
              const wu = (u * yarnFreq) % 1.0, wv = (v * yarnFreq) % 1.0;
              const gx = Math.floor(u * yarnFreq), gy = Math.floor(v * yarnFreq);
              const isWarp = ((gx + gy) % 2) === 0;
              const strand = isWarp ? Math.sin(wu * Math.PI) : Math.sin(wv * Math.PI);
              const slub = periodicVoronoi(u, v, 40, seed + 613);
              const curlLoop = Math.max(0, 0.42 - slub.f1) * 1.65;
              const fineFib = periodicValueNoise(u, v, 192, seed + 647);
              h = clamp(0.26 + strand * 0.34 + curlLoop * 0.34 + (fineFib - 0.5) * 0.08, 0.06, 0.96);
              ao = clamp(0.45 + strand * 0.38 + curlLoop * 0.22, 0.28, 1.0);
              colMul = (0.85 + slub.cellH * 0.22) * (0.88 + strand * 0.18) + (fineFib - 0.5) * 0.06;
              rShift = (1.0 - strand) * 0.08;
            } else if (pat === 'inox_hairline') {
              // 商用高密度單向防指紋拉絲不鏽鋼髮絲紋
              const fineHair = periodicValueNoise((u * 0.03) % 1.0, v, Math.min(256, Math.max(140, Math.floor(size * 0.45))), seed + 41);
              const medBand = periodicFBM((u * 0.06) % 1.0, v, 64, 2, seed + 97);
              const streak = fineHair * 0.65 + medBand * 0.35;
              h = 0.46 + streak * 0.22;
              colMul = 0.92 + streak * 0.16;
              rShift = (0.5 - streak) * 0.08;
            } else if (pat === 'subway_bevel_tile') {
              const sandG = periodicValueNoise(u, v, Math.min(256, Math.max(120, Math.floor(size * 0.36))), seed + 3407);
              const row = Math.floor(v * 8.0);
              const col = Math.floor((u * 4.0) + (row % 2) * 0.5);
              const tu = ((u * 4.0) + (row % 2) * 0.5) % 1.0;
              const tv = (v * 8.0) % 1.0;
              const grout = (tu < 0.030 || tu > 0.970 || tv < 0.052 || tv > 0.948);
              const bevel = Math.min(Math.min(tu, 1.0 - tu) * 3.4, Math.min(tv, 1.0 - tv) * 2.1);
              const ramp = smoothstepJS(0.07, 0.30, bevel);
              const glazeRipple = Math.sin((tu * 3.0 + tv * 2.0 + hash2P(col, row, 16, seed + 71) * 6.28) * Math.PI) * 0.015;
              h = grout ? (0.14 + sandG * 0.10) : (0.38 + ramp * 0.46 + glazeRipple);
              ao = grout ? 0.44 : (0.84 + ramp * 0.16);
              colMul = grout ? (0.56 + sandG * 0.12) : (0.97 + glazeRipple * 1.5);
              rShift = grout ? 0.66 : 0.0;
            } else if (pat === 'wilton_carpet') {
              // 高清酒店威爾頓幾何提花地毯：逐像素簇絨毛圈紗線 + 銳利金色菱格紋章
              const tuftFreq = Math.max(112, Math.floor(size * 0.34));
              const tu = (u * tuftFreq) % 1.0, tv = (v * tuftFreq) % 1.0;
              const loopPile = Math.sin(tu * Math.PI) * Math.sin(tv * Math.PI);
              const fibNoise = periodicValueNoise(u, v, Math.min(256, tuftFreq * 2), seed + 3511);

              const gx = Math.abs(((u * 4.0) % 1.0) - 0.5) * 2.0;
              const gy = Math.abs(((v * 4.0) % 1.0) - 0.5) * 2.0;
              const trellis = 1.0 - smoothstepJS(0.035, 0.085, Math.abs(gx + gy - 1.0));
              const innerFrame = 1.0 - smoothstepJS(0.025, 0.065, Math.abs(Math.max(gx, gy) - 0.42));
              const rosette = 1.0 - smoothstepJS(0.10, 0.18, Math.hypot(gx, gy));
              const goldMotif = clamp(trellis * 0.85 + innerFrame * 0.65 + rosette * 0.90, 0, 1);

              h = 0.28 + loopPile * 0.40 + goldMotif * 0.09 + (fibNoise - 0.5) * 0.08;
              ao = clamp(0.52 + loopPile * 0.44, 0.36, 1.0);
              const pileMod = 0.84 + loopPile * 0.24 + (fibNoise - 0.5) * 0.08;
              hueR = clamp(lerp(br, 0.82, goldMotif * 0.72) * pileMod, 0, 1);
              hueG = clamp(lerp(bg, 0.66, goldMotif * 0.72) * pileMod, 0, 1);
              hueB = clamp(lerp(bb, 0.30, goldMotif * 0.72) * pileMod, 0, 1);
              rShift = (1.0 - loopPile) * 0.08;
            } else if (pat === 'granite_bush_hammer') {
              // 荔枝面防滑花崗岩收邊石：高密度石英/長石/黑雲母礦物結晶顆粒 + 精切石磚接縫
              const cryst1 = periodicVoronoi(u, v, 56, seed + 3607);
              const cryst2 = periodicVoronoi(u, v, 128, seed + 3671);
              const microG = periodicValueNoise(u, v, Math.min(256, Math.max(128, Math.floor(size * 0.42))), seed + 3701);
              const blockJoint = (u < 0.012 || u > 0.988);
              const mica = cryst1.cellH < 0.16 ? 1.0 : 0.0;
              const quartz = cryst1.cellH > 0.76 ? 1.0 : 0.0;
              const hammerBump = (0.5 - cryst2.f1) * 0.32 + (microG - 0.5) * 0.18;
              h = blockJoint ? 0.18 : clamp(0.54 + hammerBump, 0.15, 0.95);
              ao = blockJoint ? 0.38 : clamp(0.84 + hammerBump * 0.45, 0.55, 1.0);
              colMul = blockJoint ? 0.42 : (0.94 - mica * 0.36 + quartz * 0.16 + (cryst2.cellH - 0.5) * 0.12);
              rShift = blockJoint ? 0.32 : (quartz > 0.5 ? -0.14 : (mica > 0.5 ? -0.08 : 0.06));
            } else {
              // mold_grain / glass_tempered / ceramic_pure default micro-surface
              h = 0.48 + (nFine - 0.5) * 0.14 + (nMid - 0.5) * 0.08;
              colMul = 0.96 + (nMid - 0.5) * 0.08;
            }

            // --- 疊加 10 段物理狀態變體（刮痕、磨損、水漬、灰塵、氧化、裂紋、潮濕水膜） ---
            // 1) 微細刮痕 (Micro Scratches)
            if (st.scratch > 0.01) {
              const scA = Math.pow(Math.max(0, 1.0 - Math.abs(Math.sin((u * 11.0 + v * 7.0 + nMacro * 0.3) * Math.PI))), 42.0);
              const scB = Math.pow(Math.max(0, 1.0 - Math.abs(Math.sin((u * 5.0 - v * 13.0 + nMid * 0.25) * Math.PI))), 48.0);
              const sc = clamp((scA + scB) * st.scratch, 0, 1);
              h -= sc * 0.14;
              rShift += sc * (mVal > 0.5 ? -0.10 : 0.18);
              colMul += sc * (mVal > 0.5 ? 0.18 : 0.10);
            }
            // 2) 表面與邊緣磨損 (Surface & Edge Wear)
            if (st.wear > 0.02) {
              const wMask = smoothstepJS(0.62 - st.wear * 0.32, 0.85, nMacro * 0.6 + nMid * 0.4);
              rShift += wMask * 0.16 * st.wear;
              colMul = lerp(colMul, colMul * 1.14, wMask * st.wear);
            }
            // 3) 氧化與風化斑 (Oxidation & Weathering)
            if (st.ox > 0.02) {
              const oxMask = smoothstepJS(0.58 - st.ox * 0.28, 0.82, periodicFBM(u, v, 8, 3, seed + 881));
              const oxAmt = oxMask * st.ox;
              hueR = lerp(hueR, mVal > 0.5 ? 0.46 : hueR * 0.85, oxAmt * 0.65);
              hueG = lerp(hueG, mVal > 0.5 ? 0.35 : hueG * 0.86, oxAmt * 0.65);
              hueB = lerp(hueB, mVal > 0.5 ? 0.24 : hueB * 0.82, oxAmt * 0.65);
              mVal *= (1.0 - oxAmt * 0.55);
              rShift += oxAmt * 0.26;
            }
            // 4) 局部損壞裂紋 (Damaged Cracks & Chips)
            if (st.crack > 0.05) {
              const cvor = periodicVoronoi(u, v, 7, seed + 953);
              const crk = (1.0 - smoothstepJS(0.0, 0.045, cvor.edge)) * st.crack;
              h -= crk * 0.42;
              ao *= (1.0 - crk * 0.68);
              colMul *= (1.0 - crk * 0.48);
            }
            // 5) 污漬與水漬環 (Stains, Fingerprints & Water Rings)
            if (st.stain > 0.02) {
              const stN = periodicFBM(u, v, 6, 3, seed + 1021);
              const ring = Math.exp(-Math.pow((stN - 0.56) * 18.0, 2.0)) * st.stain;
              const grime = smoothstepJS(0.55, 0.85, stN) * st.stain;
              hueR *= (1.0 - grime * 0.34);
              hueG *= (1.0 - grime * 0.36);
              hueB *= (1.0 - grime * 0.38);
              rShift += (ring * 0.25 + grime * 0.22);
            }
            // 6) 積塵層 (Settled Dust)
            if (st.dust > 0.02) {
              const dMask = clamp((0.45 + h * 0.55) * periodicFBM(u, v, 10, 2, seed + 1117) * 1.35 * st.dust, 0, 0.88);
              hueR = lerp(hueR, 0.68, dMask);
              hueG = lerp(hueG, 0.65, dMask);
              hueB = lerp(hueB, 0.59, dMask);
              rShift += dMask * 0.38;
              mVal *= (1.0 - dMask * 0.72);
            }
            // 7) 潮濕水膜 (Wet Porosity Darkening + Specular Puddle Film)
            let wetCoat = spec.ext.coat || 0.0;
            if (st.wet > 0.02) {
              const puddle = smoothstepJS(0.36, 0.66, nMacro) * st.wet;
              // 非金屬多孔表面吸水後因內反射率變化而自然變深 (Physically Accurate Wet Porosity Darkening!)
              const darken = (1.0 - mVal) * st.wet * 0.28;
              colMul *= (1.0 - darken);
              h = lerp(h, 0.56, puddle * 0.68);
              rShift -= st.wet * 0.32;
              wetCoat = Math.max(wetCoat, st.wet * 0.94);
            }

            h = clamp(h, 0.0, 1.0);
            heightF32[pIdx] = h;

            const finalR = clamp(hueR * colMul, 0.0, 1.0);
            const finalG = clamp(hueG * colMul, 0.0, 1.0);
            const finalB = clamp(hueB * colMul, 0.0, 1.0);
            const finalRough = clamp(spec.baseRough + st.roughAdd + rShift, 0.015, 0.99);
            const finalMetal = clamp(mVal, 0.0, 1.0);
            const finalAO    = clamp(ao, 0.15, 1.0);

            const o = pIdx * 4;
            albArr[o]   = Math.round(finalR * 255);
            albArr[o+1] = Math.round(finalG * 255);
            albArr[o+2] = Math.round(finalB * 255);
            albArr[o+3] = (spec.ext.alphaCut && h < 0.34) ? 0 : 255;

            const rU8 = Math.round(finalRough * 255);
            roughArr[o] = roughArr[o+1] = roughArr[o+2] = rU8; roughArr[o+3] = 255;

            const mU8 = Math.round(finalMetal * 255);
            metalArr[o] = metalArr[o+1] = metalArr[o+2] = mU8; metalArr[o+3] = 255;

            const hU8 = Math.round(h * 255);
            heightU8[o] = heightU8[o+1] = heightU8[o+2] = hU8; heightU8[o+3] = 255;

            extraArr[o]   = Math.round(finalAO * 255);
            extraArr[o+1] = Math.round(clamp(spec.ext.trans || spec.ext.aniso || 0.0, 0, 1) * 255);
            extraArr[o+2] = Math.round(clamp(wetCoat || spec.ext.sss || spec.ext.sheen || 0.0, 0, 1) * 255);
            extraArr[o+3] = 255;
          }
        }

        // Pass 2: 由 16-bit Float32 高度場直接透過環面無縫 Sobel 算子計算 OpenGL (+Y Up) 切線空間法線貼圖！
        const normStrength = 2.65;
        const sampleHF = (sx, sy) => {
          const wx = ((sx % size) + size) % size;
          const wy = ((sy % size) + size) % size;
          return heightF32[wy * size + wx];
        };
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const tl = sampleHF(x - 1, y - 1), t = sampleHF(x, y - 1), tr = sampleHF(x + 1, y - 1);
            const l  = sampleHF(x - 1, y),                             r  = sampleHF(x + 1, y);
            const bl = sampleHF(x - 1, y + 1), b = sampleHF(x, y + 1), brS= sampleHF(x + 1, y + 1);
            const dX = ((tr + 2.0 * r + brS) - (tl + 2.0 * l + bl)) * normStrength;
            // OpenGL 標準 (+Y Up)：上方較高時法線朝下 (-Y)，下方較高時法線朝上 (+Y)
            const dY = ((tl + 2.0 * t + tr) - (bl + 2.0 * b + brS)) * normStrength;
            const invL = 1.0 / Math.sqrt(dX * dX + dY * dY + 1.0);
            const o = (y * size + x) * 4;
            normArr[o]   = Math.round((-dX * invL * 0.5 + 0.5) * 255);
            normArr[o+1] = Math.round(( dY * invL * 0.5 + 0.5) * 255);
            normArr[o+2] = Math.round(( 1.0 * invL * 0.5 + 0.5) * 255);
            normArr[o+3] = 255;
          }
        }

        return bytes;
}
