import * as THREE from 'three';

/** the page's brand fonts (next/font gives them generated names), English first when the page is in English */
const font = () => {
  const css = getComputedStyle(document.documentElement), ar = css.getPropertyValue('--font-ar'), en = css.getPropertyValue('--font-en');
  return `${document.documentElement.lang === 'en' ? `${en}, ${ar}` : `${ar}, ${en}`}, "Geeza Pro", sans-serif`;
};

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  // canvases with text are drawn again once the web font has loaded
  document.fonts?.ready.then(() => { g.clearRect(0, 0, w, h); draw(g); t.needsUpdate = true; });
  return t;
}

// tiny deterministic PRNG: the crowd and trees look the same on every load and render stays pure
export const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

let glow: THREE.Texture | null = null;
export const glowTexture = () => (glow ??= canvasTexture(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,.55)');
  r.addColorStop(0.5, 'rgba(255,255,255,.12)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
}, false));

export function grassTexture() {
  const t = canvasTexture(1024, 128, (g) => {
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#2c6a3d' : '#317544'; g.fillRect(i * 64, 0, 64, 128); }
    const rand = seeded(11);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${rand() < 0.5 ? '10,40,20' : '120,190,130'},${0.05 + rand() * 0.07})`;
      g.fillRect(rand() * 1024, rand() * 128, 2, 2);
    }
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** an LED wall: deep gradient, soft rings and the batch title */
export function ledTexture(small: string, big: string, w = 1024, h = 512) {
  return canvasTexture(w, h, (g) => {
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#003e51'); grd.addColorStop(0.55, '#00573f'); grd.addColorStop(1, '#008540');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, r, c] of [[w * 0.15, h * 0.2, h * 0.9, 'rgba(155,196,61,.22)'], [w * 0.9, h * 0.95, h, 'rgba(218,201,97,.2)']] as const) {
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    }
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = 'rgba(218,201,97,.22)'; g.lineWidth = 2;
    for (let r = 40; r < w; r += 46) { g.beginPath(); g.arc(w * 0.86, h * 1.05, r, 0, Math.PI * 2); g.stroke(); }
    g.textAlign = 'center'; g.direction = 'rtl';
    if (small) { g.fillStyle = '#dac961'; g.font = `600 ${h * 0.11}px ${font()}`; g.fillText(small, w / 2, h * 0.4); }
    g.fillStyle = '#ffffff'; g.font = `700 ${h * (small ? 0.24 : 0.3)}px ${font()}`; g.fillText(big, w / 2, h * (small ? 0.7 : 0.62));
    // LED pixel grid
    g.fillStyle = 'rgba(0,0,0,.18)';
    for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, h);
    for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
  });
}

/** a lit pylon with vertical text, like the towers either side of the Class 55 stage */
export function pylonTexture(text: string) {
  return canvasTexture(128, 640, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 640);
    grd.addColorStop(0, '#9bc43d'); grd.addColorStop(0.5, '#008540'); grd.addColorStop(1, '#00573f');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 640);
    g.save(); g.translate(64, 320); g.rotate(-Math.PI / 2);
    g.fillStyle = 'rgba(255,255,255,.92)'; g.textAlign = 'center'; g.direction = 'rtl';
    g.font = `700 44px ${font()}`; g.fillText(text, 0, 15);
    g.restore();
  });
}

/** lit floors and windows for the campus skyline behind the stage */
export function windowsTexture() {
  const t = canvasTexture(256, 256, (g) => {
    g.fillStyle = '#0a1220'; g.fillRect(0, 0, 256, 256);
    const rand = seeded(5);
    for (let y = 10; y < 256; y += 32) {
      g.fillStyle = 'rgba(60,200,120,.22)'; g.fillRect(0, y, 256, 10); // a lit floor
      for (let x = 4; x < 256; x += 12) if (rand() < 0.35) {
        g.fillStyle = rand() < 0.7 ? 'rgba(110,235,160,.85)' : 'rgba(255,232,180,.8)';
        g.fillRect(x, y + 1, 8, 8);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
