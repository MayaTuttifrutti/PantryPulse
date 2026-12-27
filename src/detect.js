/*
 * Detection layer.
 *
 * This prototype has NO real computer vision: detectItems() simulates what a
 * vision model would return. To make it real, replace the body of detectItems()
 * with a call to your model/API and keep the return shape:
 *
 *   {
 *     status: 'ok' | 'dark' | 'few',
 *     items: [{ id, confidence, box: { x, y, w, h } }]   // box in % of the photo
 *   }
 *
 * `confidence` below `LOW_CONFIDENCE` triggers the "Is this X?" confirm sheet.
 */
(function (root) {
  const LOW_CONFIDENCE = 0.6;

  // Mean luminance 0..1 of the image, sampled on a small canvas.
  function meanLuminance(canvas) {
    const w = 48, h = 36;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return sum / (d.length / 4) / 255;
  }

  // A fixed layout of plausible shelf positions (in % of the photo).
  const SLOTS = [
    { x: 5,  y: 14, w: 22, h: 24 }, { x: 33, y: 10, w: 22, h: 26 }, { x: 62, y: 12, w: 20, h: 28 },
    { x: 8,  y: 50, w: 26, h: 26 }, { x: 42, y: 54, w: 24, h: 24 }, { x: 70, y: 50, w: 24, h: 28 },
    { x: 20, y: 80, w: 22, h: 16 }, { x: 50, y: 80, w: 22, h: 16 }, { x: 76, y: 80, w: 18, h: 16 }
  ];

  async function detectItems(canvas, opts = {}) {
    await new Promise((r) => setTimeout(r, 1400)); // pretend to think
    const lum = meanLuminance(canvas);
    if (opts.forceDark || lum < 0.16) return { status: 'dark', items: [], luminance: lum };

    const catalog = root.PP.CATALOG;
    // Which items are "seen" depends on the photo so different photos feel different.
    const seed = Math.floor(lum * 1000) % catalog.length;
    const count = opts.forceFew ? 3 : 7;
    const items = [];
    for (let i = 0; i < count; i++) {
      const item = catalog[(seed + i * 2) % catalog.length];
      if (items.some((x) => x.id === item.id)) continue;
      items.push({ id: item.id, confidence: 0.82 + ((i * 7) % 15) / 100, box: SLOTS[i % SLOTS.length] });
    }
    // Exactly one uncertain item, to demo the confirm flow.
    if (!opts.forceFew && items.length > 2) items[2].confidence = 0.42;
    return { status: opts.forceFew ? 'few' : 'ok', items, luminance: lum };
  }

  root.PP = root.PP || {};
  root.PP.detectItems = detectItems;
  root.PP.LOW_CONFIDENCE = LOW_CONFIDENCE;
})(window);
