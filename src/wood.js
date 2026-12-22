// A wooden table top, painted once: under the loadout bench, and behind the paper screens.
export function paintWood(width = 2048, height = 1024) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d'), plank = Math.ceil(height / 6);
  let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;   // the same table every time
  for (let i = 0; i < 6; i++) {
    const top = i * plank, hue = 26 + Math.sin(i * 7) * 3, light = 24 + Math.sin(i * 3.3) * 3;
    g.fillStyle = `hsl(${hue} 33% ${light}%)`; g.fillRect(0, top, width, plank);
    g.save(); g.beginPath(); g.rect(0, top, width, plank); g.clip();
    for (let k = 0; k < 230; k++) {
      const y = top + random() * plank;
      g.strokeStyle = `hsla(${hue} 40% ${light - 12 + random() * 15}% / 0.22)`; g.lineWidth = 0.6 + random() * 2.4;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(width * 0.34, y + random() * 12 - 6, width * 0.68, y + random() * 12 - 6, width, y + random() * 8 - 4); g.stroke();
    }
    g.restore();
    g.fillStyle = '#0007'; g.fillRect(0, top + plank - 3, width, 3);
  }
  return canvas;
}
// Hands the table to the stylesheets as --wood.
export function woodBackdrop() {
  paintWood(1600, 900).toBlob(blob => { if (blob) document.documentElement.style.setProperty('--wood', `url(${URL.createObjectURL(blob)})`); }, 'image/jpeg', 0.86);
}
