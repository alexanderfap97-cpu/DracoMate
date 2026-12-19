import {test, expect} from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name: 'Empezar desde fundamentos'}).click();
});
test('reproduce el castigo y la alternativa en la misma posición, sin alterar la partida', async ({page}) => {
  const btn = (name: string) => page.getByRole('button', {name, exact: true}).filter({visible: true}).first();
  await btn('Analizar').click();
  await btn('PGN').click();
  await page.getByRole('textbox').fill('1. f3 e5 2. g4 Qh4# 0-1');
  await btn('Validar e importar PGN').click();
  await btn('Analizar con Stockfish 19').click();
  const panel = page.getByRole('region', {name: 'Explicación de la jugada'});
  const player = page.getByRole('region', {name: 'Reproducción guiada'});
  const square = (id: string) => page.getByRole('grid').locator('[data-square="' + id + '"]');
  await expect(panel).toContainText('Dh4#', {timeout: 20000});
  await panel.getByRole('button', {name: /Jugada real/}).click();
  await expect(player).toContainText('2… Dh4#', {timeout: 10000});
  await expect(square('h4')).toHaveAttribute('aria-label', /dama/i, {timeout: 8000});
  await expect(player).toContainText('dan mate');
  await btn('Paso anterior').click();
  await expect(square('d8')).toHaveAttribute('aria-label', /dama/i);
  await player.getByRole('button', {name: /Mejor opción/}).click();
  await expect(square('g2')).toHaveAttribute('aria-label', /peón/i);
  await btn('Paso siguiente').click();
  await expect(player).toContainText(/1\//);
  await btn('Cerrar secuencia').click();
  await expect(square('g4')).toHaveAttribute('aria-label', /peón/i);
  await btn('Siguiente').click();
  await expect(panel).toContainText('dan mate');
  await expect(page.getByText(/4\/4 jugadas revisadas/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});
test('desde la partida recién terminada se inicia la revisión y se puede practicar', async ({page}) => {
  const btn = (name: string) => page.getByRole('button', {name, exact: true}).filter({visible: true}).first();
  await btn('Jugar').click();
  await page
    .getByRole('button', {name: /Brasa.*Aprendiz de Chispa/})
    .first()
    .click();
  const board = page.getByRole('grid', {name: 'Tablero de ajedrez'});
  await board.locator('[data-square="e2"]').click();
  await board.locator('[data-square="e4"]').click();
  await expect(page.getByText('Turno de blancas', {exact: true}).filter({visible: true}).first()).toBeVisible({
    timeout: 15000,
  });
  await btn('Rendirse').click();
  await btn('Analizar partida').click();
  await expect(page.getByText(/2\/2 jugadas revisadas/)).toBeVisible({timeout: 20000});
  const panel = page.getByRole('region', {name: 'Explicación de la jugada'});
  await expect(panel).toContainText('e4');
  await page.emulateMedia({reducedMotion: 'reduce'});
  await panel.getByRole('button', {name: /Jugada real/}).click();
  await expect(btn('Reproducir')).toBeVisible();
  await btn('Paso siguiente').click();
  await btn('Probar otra jugada').click();
  await expect(page.getByText(/Variante libre/)).toBeVisible();
  await btn('Volver a la partida').click();
  await expect(panel).toBeVisible();
});
test('la variante guardada sigue disponible sin conexión y diferencia la respuesta realmente jugada', async ({
  page,
  context,
}) => {
  const btn = (name: string) => page.getByRole('button', {name, exact: true}).filter({visible: true}).first();
  await btn('Analizar').click();
  await btn('PGN').click();
  await page.getByRole('textbox').fill('1. f3 e5 2. g4 Nc6 3. e4 *');
  await btn('Validar e importar PGN').click();
  await btn('Analizar con Stockfish 19').click();
  await expect(page.getByText(/5\/5 jugadas revisadas/)).toBeVisible({timeout: 20000});
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await btn('Analizar').click();
  await page
    .getByRole('button', {name: /2\. g4/})
    .first()
    .click();
  const panel = page.getByRole('region', {name: 'Explicación de la jugada'});
  await expect(panel).toContainText('Cc6');
  await expect(panel).toContainText('Dh4#');
  await panel.getByRole('button', {name: 'Así se jugó'}).click();
  const player = page.getByRole('region', {name: 'Reproducción guiada'});
  await player.getByRole('button', {name: '2… Cc6'}).click();
  await expect(page.getByRole('grid').locator('[data-square="c6"]')).toHaveAttribute('aria-label', /caballo/i);
  await btn('Cerrar secuencia').click();
  await btn('Reintentar jugada').click();
  await expect(page.getByText(/Corrige tu decisión/)).toBeVisible();
});
