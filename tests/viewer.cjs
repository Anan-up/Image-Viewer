// npm install --no-save playwright && npx playwright install chromium
// node --test tests/viewer.cjs
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const viewer = pathToFileURL(join(__dirname, '..', 'image-viewer.html')).href;
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="960"><rect width="100%" height="100%"/></svg>';
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
});
after(() => browser?.close());

async function openViewer(t, viewport = { width: 960, height: 720 }) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(5000);
  await page.addInitScript(() => {
    const create = URL.createObjectURL;
    const revoke = URL.revokeObjectURL;
    window.liveURLs = new Set();
    URL.createObjectURL = file => {
      const url = create(file);
      window.liveURLs.add(url);
      return url;
    };
    URL.revokeObjectURL = url => {
      window.liveURLs.delete(url);
      revoke(url);
    };
  });
  await page.goto(viewer);
  return page;
}

async function load(page, names) {
  // 固定修改时间，保证重复导入的文件与首次选择时完全一致。
  await page.locator('#fileInput').evaluate((input, { names, svg }) => {
    const files = new DataTransfer();
    for (const name of names) {
      const body = name === 'bad.svg' ? 'broken' : svg;
      files.items.add(new File([body], name, { type: 'image/svg+xml', lastModified: 1234567890000 }));
    }
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, { names, svg });
  await page.waitForFunction(() => {
    const img = document.querySelector('#img');
    return img.complete && img.naturalWidth && document.querySelector('#stage').style.transform;
  });
}

// 等待过渡实际结束，避免在动画中途测量。
async function imageBox(page) {
  await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.allSettled(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished));
  });
  return page.locator('#img').boundingBox();
}

test('文件名按数字排序，重复导入不增加图片', async t => {
  const page = await openViewer(t);
  await load(page, ['图10.svg', '图2.svg']);
  await load(page, ['图2.svg']);
  assert.equal(await page.locator('#fname').innerText(), '图2.svg');
  assert.equal(await page.locator('.thumb').count(), 2);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#fname').innerText(), '图10.svg');
});

test('适应窗口时图片完整显示在工具栏和缩略图条之间', async t => {
  const page = await openViewer(t);
  await load(page, ['a.svg', 'b.svg']);
  const image = await imageBox(page);
  const bar = await page.locator('#toolbar').boundingBox();
  const strip = await page.locator('#thumbs').boundingBox();
  assert.ok(image.y >= bar.y + bar.height - 1);
  assert.ok(image.y + image.height <= strip.y + 1);
});

test('滚轮进入沉浸模式时保持光标锚点，按 0 恢复原位', async t => {
  const page = await openViewer(t);
  await load(page, ['a.svg', 'b.svg']);
  const initial = await imageBox(page);
  const x = 420, y = 300;
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -120);
  await page.waitForSelector('body.immersive');
  const enlarged = await imageBox(page);
  const k = enlarged.width / initial.width;
  assert.ok(k > 1);
  assert.ok(Math.abs(enlarged.x + (x - initial.x) * k - x) < 1);
  assert.ok(Math.abs(enlarged.y + (y - initial.y) * k - y) < 1);
  await page.keyboard.press('0');
  await page.waitForSelector('body:not(.immersive)');
  const restored = await imageBox(page);
  for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(restored[key] - initial[key]) < 1);
});

test('移除其他缩略图保留当前图片、缩放和旋转', async t => {
  const page = await openViewer(t);
  await load(page, ['a.svg', 'b.svg', 'c.svg']);
  await page.keyboard.press('r');
  await page.keyboard.press('-');
  const rotated = await imageBox(page);
  assert.ok(rotated.width > rotated.height);
  const other = page.locator('.thumb').nth(1);
  await other.hover();
  await other.locator('.del').click();
  assert.equal(await page.locator('.thumb').count(), 2);
  assert.equal(await page.locator('#fname').innerText(), 'a.svg');
  assert.deepEqual(await imageBox(page), rotated);
});

test('清空后重新打开图片不继承旋转', async t => {
  const page = await openViewer(t);
  await load(page, ['a.svg']);
  await page.keyboard.press('r');
  await page.keyboard.press('Escape');
  await load(page, ['b.svg']);
  const image = await imageBox(page);
  assert.ok(image.height > image.width);
});

test('大批量加载仅挂载少量缩略图，支持首尾翻页并回收资源', async t => {
  const page = await openViewer(t);
  const names = Array.from({ length: 1200 }, (_, i) => String(i).padStart(4, '0') + '.svg');
  await load(page, names);
  for (let i = 150; i <= 900; i += 150) {
    await page.locator('#thumbs').evaluate((el, fraction) => el.scrollLeft = el.scrollWidth * fraction, i / names.length);
    await page.locator('.pick[title="' + names[i] + '"]').waitFor();
    assert.ok(await page.locator('.thumb').count() < 100);
    assert.ok(await page.evaluate(() => window.liveURLs.size < 100));
    assert.ok(await page.evaluate(() => window.liveURLs.has(document.querySelector('#img').src)));
  }
  await page.locator('.pick[title="0900.svg"]').click();
  assert.equal(await page.locator('#fname').innerText(), '0900.svg');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.locator('#fname').innerText(), '1199.svg');
  await page.waitForSelector('.thumb.active');
  const active = await page.locator('.thumb.active').boundingBox();
  assert.ok(active.x >= 0 && active.x + active.width <= 961);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.thumb').count(), 0);
  assert.equal(await page.evaluate(() => window.liveURLs.size), 0);
});

test('360px 窗口内工具栏按钮不超出屏幕', async t => {
  const page = await openViewer(t, { width: 360, height: 740 });
  await load(page, ['a.svg', 'b.svg']);
  const clipped = await page.locator('#toolbar [data-act]:visible').evaluateAll(buttons =>
    buttons.filter(button => {
      const box = button.getBoundingClientRect();
      return box.left < 0 || box.right > innerWidth;
    }).map(button => button.dataset.act));
  assert.deepEqual(clipped, []);
});

test('跳过损坏的文件并显示下一张图', async t => {
  const page = await openViewer(t);
  await load(page, ['bad.svg', 'good.svg']);
  assert.equal(await page.locator('#fname').innerText(), 'good.svg');
});

test('仅指定 viewBox 的 SVG 在画布上有实际尺寸', async t => {
  const page = await openViewer(t);
  await page.locator('#fileInput').setInputFiles({
    name: 'example.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100"/></svg>')
  });
  await page.waitForSelector('#img');
  const box = await imageBox(page);
  assert.ok(box.width > 0 && Math.abs(box.width / box.height - 2) < 0.01);
});

test('双指捏合以中点为锚，松开一指后可以继续拖动', async t => {
  const page = await openViewer(t, { width: 390, height: 844 });
  await load(page, ['a.svg']);
  const initial = await imageBox(page);
  await page.locator('#viewport').evaluate(el => {
    function point(type, id, x, y) {
      el.dispatchEvent(new PointerEvent(type, { pointerType:'touch', pointerId:id, clientX:x, clientY:y }));
    }
    point('pointerdown', 1, 140, 400);
    point('pointerdown', 2, 240, 400);
    point('pointermove', 1, 90, 400);
    point('pointermove', 2, 290, 400);
    point('pointerup', 1, 90, 400);
    point('pointermove', 2, 310, 410);
    point('pointerup', 2, 310, 410);
  });
  const final = await imageBox(page);
  assert.ok(Math.abs(final.width - 2 * initial.width) < 1);
  assert.ok(Math.abs(final.x - (2 * initial.x - 190 + 20)) < 1);
  assert.ok(Math.abs(final.y - (2 * initial.y - 400 + 10)) < 1);
});

test('拖入多批目录保留同名图片，跳过读取失败项，取消后忽略迟到的文件', async t => {
  const page = await openViewer(t);
  await page.evaluate(svg => {
    const file = new File([svg], 'same.svg', { type: 'image/svg+xml' });
    const entry = { isFile: true, name: file.name, file: resolve => resolve(file) };
    const failed = { isFile: true, name: 'bad.svg', file: (_, reject) => reject(new Error()) };
    const dir = (name, ...batches) => ({
      name, isDirectory: true,
      createReader: () => ({ readEntries: resolve => resolve(batches.shift() || []) })
    });
    function drop(root) {
      const item = { kind: 'file', webkitGetAsEntry: () => root };
      window.dispatchEvent(Object.assign(new Event('drop'), { dataTransfer: { items: [item] } }));
    }
    drop(dir('album', [dir('b', [entry])], [failed, dir('a', [entry])]));
    window.startSlowDrop = () => drop(dir('slow', [{
      ...entry, file: resolve => { window.finishRead = () => resolve(file); }
    }]));
  }, svg);
  await page.waitForSelector('#img');
  assert.equal(await page.locator('#fname').innerText(), 'album/a/same.svg');
  assert.match(await page.locator('#notice').innerText(), /跳过 1/);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#fname').innerText(), 'album/b/same.svg');

  await page.keyboard.press('Escape');
  await page.evaluate(() => window.startSlowDrop());
  await page.waitForFunction(() => !!window.finishRead);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.finishRead());
  assert.equal(await page.locator('#img').count(), 0);
  assert.equal(await page.evaluate(() => window.liveURLs.size), 0);
});

test('粘贴图片后可用 Home / End 跳转，Esc 只关闭快捷键帮助', async t => {
  const page = await openViewer(t);
  await page.evaluate(svg => {
    const clipboardData = new DataTransfer();
    for (const name of ['a.svg', 'b.svg', 'c.svg']) {
      clipboardData.items.add(new File([svg], name, { type: 'image/svg+xml' }));
    }
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData }));
  }, svg);
  await page.keyboard.press('End');
  assert.equal(await page.locator('#fname').innerText(), 'c.svg');
  await page.keyboard.press('?');
  await page.waitForSelector('#shortcuts[open]');
  await page.keyboard.press('Home');
  await page.keyboard.press('Escape');
  await page.locator('#shortcuts').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#fname').innerText(), 'c.svg');
  await page.keyboard.press('Home');
  assert.equal(await page.locator('#fname').innerText(), 'a.svg');
});
