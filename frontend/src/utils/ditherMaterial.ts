import * as THREE from 'three';

/**
 * Injects a crisp 4x4 ordered Bayer dithering + retro palette quantization pass
 * directly into a MeshStandardMaterial (matching Pino's World's retro 3D look).
 */
export function applyBayerDither(
  material: THREE.MeshStandardMaterial,
  options?: { pixelScale?: number; levels?: number; strength?: number }
): THREE.MeshStandardMaterial {
  const pixelScale = options?.pixelScale ?? 2.2;
  const levels = options?.levels ?? 5.5;
  const strength = options?.strength ?? 0.92;

  material.customProgramCacheKey = () => `bayer-dither-${pixelScale}-${levels}-${strength}`;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      #include <dithering_fragment>
      vec2 _bCoord = floor(mod(gl_FragCoord.xy / ${pixelScale.toFixed(1)}, 4.0));
      int _bx = int(_bCoord.x);
      int _by = int(_bCoord.y);
      int _bIdx = _bx + _by * 4;
      float _bayer = 0.0;
      if (_bIdx == 0) _bayer = 0.0 / 16.0;
      else if (_bIdx == 1) _bayer = 8.0 / 16.0;
      else if (_bIdx == 2) _bayer = 2.0 / 16.0;
      else if (_bIdx == 3) _bayer = 10.0 / 16.0;
      else if (_bIdx == 4) _bayer = 12.0 / 16.0;
      else if (_bIdx == 5) _bayer = 4.0 / 16.0;
      else if (_bIdx == 6) _bayer = 14.0 / 16.0;
      else if (_bIdx == 7) _bayer = 6.0 / 16.0;
      else if (_bIdx == 8) _bayer = 3.0 / 16.0;
      else if (_bIdx == 9) _bayer = 11.0 / 16.0;
      else if (_bIdx == 10) _bayer = 1.0 / 16.0;
      else if (_bIdx == 11) _bayer = 9.0 / 16.0;
      else if (_bIdx == 12) _bayer = 15.0 / 16.0;
      else if (_bIdx == 13) _bayer = 7.0 / 16.0;
      else if (_bIdx == 14) _bayer = 13.0 / 16.0;
      else _bayer = 5.0 / 16.0;
      float _lv = ${levels.toFixed(1)};
      gl_FragColor.rgb = clamp(floor(gl_FragColor.rgb * _lv + (_bayer - 0.5) * ${strength.toFixed(2)} + 0.5) / _lv, 0.0, 1.0);
      `
    );
  };
  material.needsUpdate = true;
  return material;
}

/**
 * Generates a tiled cobalt-blue sidewalk grid texture like the town ground in Pino's World.
 */
export function createSidewalkTileTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3b3ea8';
  ctx.fillRect(0, 0, size, size);

  // Subtle dithered noise dots on tile surface
  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      if ((x + y) % 8 === 0) {
        ctx.fillStyle = 'rgba(199, 210, 254, 0.08)';
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  // Crisp light cream/lavender grid grout lines (every 1 block)
  ctx.strokeStyle = '#d8dcf8';
  ctx.lineWidth = 5;
  ctx.strokeRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a twilight brick-wall texture for the alley & town buildings.
 */
export function createBrickTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5c2d62';
  ctx.fillRect(0, 0, size, size);

  const rows = 4;
  const cols = 2;
  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offset;
      const by = r * rh;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#69346f' : '#53285b';
      ctx.fillRect(bx + 3, by + 3, cw - 6, rh - 6);
    }
  }

  // Mortar lines
  ctx.strokeStyle = '#2a183b';
  ctx.lineWidth = 4;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * rh);
    ctx.lineTo(size, r * rh);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
