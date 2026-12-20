import {test, expect, type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
const btn = (p: Page, name: string) =>
  p.getByRole('button', {name, exact: true}).filter({visible: true}).first();
const board = (p: Page) => p.getByRole('grid', {name: 'Tablero de ajedrez'});
const fingerprint = (p: Page) =>
  board(p)
    .getByRole('gridcell')
    .evaluateAll((cells) => cells.map((c) => c.getAttribute('aria-label')).join('|'));
async function theme(p: Page, value: string, label: string) {
  if (p.viewportSize()!.width >= 768) await btn(p, label).click();
  else {
    const select = p.getByLabel('Tema de problemas');
    if (!(await select.isVisible())) await p.getByRole('button', {name: /Filtros de entrenamiento/}).click();
    await select.selectOption(value);
  }
}
test.beforeEach(async ({page}) => {
  await page.goto('/');
  await btn(page, 'Ir a la academia').click();
  await btn(page, 'Entrenar').click();
  await expect(board(page)).toBeVisible();
});
test('cada salto, filtro, sesión y apertura offline presenta otra posición', async ({page, context}) => {
  const seen = new Set<string>();
  async function check() {
    await expect(board(page)).toBeVisible();
    const key = await fingerprint(page);
    expect(seen.has(key)).toBe(false);
    seen.add(key);
  }
  await check();
  for (const [name, label] of [
    ['apertura', 'Apertura'],
    ['mate1', 'Mate en 1'],
    ['mate2', 'Mate en 2'],
    ['mate3', 'Mate en 3'],
    ['tactica', 'Táctica'],
    ['defensa', 'Defensa'],
    ['final', 'Finales'],
    ['mate1', 'Mate en 1'],
  ]) {
    await theme(page, name, label);
    await check();
    await btn(page, 'Otro ejercicio').click();
    await check();
  }
  await btn(page, 'Empezar').click();
  await check();
  await btn(page, 'Nueva sesión').click();
  await check();
  await btn(page, 'Aprender').click();
  await btn(page, 'Entrenar').click();
  await check();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await btn(page, 'Entrenar').click();
  await check();
  await theme(page, 'mate1', 'Mate en 1');
  await check();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});
test('mate en tres exige tres decisiones con las respuestas del rival', async ({page}) => {
  await theme(page, 'mate3', 'Mate en 3');
  const url = await page
    .getByRole('link', {name: /Lichess|Partida original/})
    .filter({visible: true})
    .first()
    .getAttribute('href');
  const puzzles = [400, 600, 800, 1000, 1200].flatMap((b) =>
    JSON.parse(readFileSync('public/data/lichess-' + b + '.json', 'utf8')),
  );
  const extra = [0, 1].flatMap((part) =>
    JSON.parse(readFileSync('public/data/v2-mate3-' + part + '.json', 'utf8')),
  );
  const p = puzzles.find((x) => x.sourceUrl === url) ?? {
    solutionMovesUci: extra.find((x) => url?.endsWith('/' + x[0]))[2].split(' '),
  };
  expect(p.solutionMovesUci.length).toBe(5);
  for (const i of [0, 2, 4]) {
    const m = p.solutionMovesUci[i];
    const b = board(page);
    await b.locator('[data-square="' + m.slice(0, 2) + '"]').click();
    await b.locator('[data-square="' + m.slice(2, 4) + '"]').click();
    if (m.length === 5) await btn(page, 'Dama').click();
    if (i !== 4) {
      await expect(page.getByText('Respuesta del rival…')).toBeHidden();
      await expect(btn(page, 'Siguiente')).toBeHidden();
    }
  }
  await expect(page.getByRole('status').filter({hasText: /Jaque mate/})).toBeVisible();
  await btn(page, 'Siguiente').click();
  await expect(board(page)).toBeVisible();
});
test('cuando se agota el grupo, solo se repite si lo decide el alumno', async ({page}) => {
  // Resume a nearly finished bank, avoiding hundreds of redundant clicks.
  const old = [0, 1]
    .flatMap((part) => JSON.parse(readFileSync('public/data/v2-defensa-' + part + '.json', 'utf8')))
    .filter((row) => row[3] >= 1200)
    .slice(3)
    .map((row) => row[1].split(' ').slice(0, 4).join(' '));
  await page.evaluate(
    (keys) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('dracomate_academy_db');
        req.onsuccess = () => {
          const tx = req.result.transaction('meta', 'readwrite');
          tx.objectStore('meta').put({key: 'seenPositions', value: JSON.stringify(keys)});
          tx.oncomplete = () => {
            req.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }),
    old,
  );
  await page.reload();
  await btn(page, 'Entrenar').click();
  await expect(board(page)).toBeVisible();
  await theme(page, 'defensa', 'Defensa');
  await page.getByLabel('Dificultad de problemas').filter({visible: true}).selectOption('hard');
  const seen = new Set<string>();
  while (await btn(page, 'Otro ejercicio').isVisible()) {
    const key = await fingerprint(page);
    expect(seen.has(key)).toBe(false);
    seen.add(key);
    await btn(page, 'Otro ejercicio').click();
  }
  expect(seen.size).toBeGreaterThan(1);
  await expect(page.getByText(/Ya viste todas/)).toBeVisible();
  await btn(page, 'Repetir en otro orden').click();
  await expect(board(page)).toBeVisible();
});
