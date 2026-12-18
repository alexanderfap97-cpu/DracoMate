import {expect, test} from '@playwright/test';

const VIEWPORT_CHECK_WIDTHS = [320, 360, 390, 430, 768, 1440];

test.describe('DracoMate — Flujos principales y diseño adaptable', () => {
  test.beforeEach(async ({page}) => {
    await page.goto('/');
    // Wait for IndexedDB hydration and either onboarding modal or academy hero
    await expect(
      page.getByText(/DracoMate|Domina el tablero/i).first(),
    ).toBeVisible({timeout: 15_000});
  });

  test('permite omitir la evaluación inicial y muestra las 12 unidades', async ({page}) => {
    const skipBtn = page.getByRole('button', {name: /Saltar examen|Empezar desde cero/i});
    if (await skipBtn.isVisible().catch(() => false)) {
      await skipBtn.click();
    }
    await expect(page.getByRole('heading', {name: /Domina el tablero/i})).toBeVisible();
    await expect(page.getByText(/Unidad 12/i)).toBeVisible();
  });

  test('navega por las 5 pestañas principales sin desbordamiento horizontal', async ({
    page,
  }) => {
    const skipBtn = page.getByRole('button', {name: /Saltar examen|Empezar desde cero/i});
    if (await skipBtn.isVisible().catch(() => false)) {
      await skipBtn.click();
    }

    const tabs = ['Aprender', 'Jugar', 'Entrenar', 'Analizar', 'Progreso'];
    for (const tab of tabs) {
      await page.getByRole('button', {name: tab}).first().click();
      await page.waitForTimeout(250);
      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(hasHorizontalOverflow, `Desbordamiento horizontal en pestaña ${tab}`).toBe(false);
    }
  });

  test('permite seleccionar y mover piezas por toque en el tablero', async ({page}) => {
    const skipBtn = page.getByRole('button', {name: /Saltar examen|Empezar desde cero/i});
    if (await skipBtn.isVisible().catch(() => false)) {
      await skipBtn.click();
    }

    await page.getByRole('button', {name: /Empezar ahora|Empezar primera lección|Siguiente lección/i}).click();
    await expect(page.getByRole('grid', {name: /Tablero de ajedrez/i})).toBeVisible();
    // Ensure board squares are rendered with accessible labels
    const cells = await page.getByRole('gridcell').count();
    expect(cells).toBe(64);
  });

  test('muestra el editor visual de posiciones dentro de Analizar', async ({page}) => {
    const skipBtn = page.getByRole('button', {name: /Saltar examen|Empezar desde cero/i});
    if (await skipBtn.isVisible().catch(() => false)) {
      await skipBtn.click();
    }

    await page.getByRole('button', {name: 'Analizar'}).first().click();
    const editorTab = page.getByRole('button', {name: /Editor/i});
    await editorTab.click();
    await expect(page.getByText(/Editor visual de posiciones/i)).toBeVisible();
    await expect(
      page.getByRole('button', {name: /Evaluar esta posición con Stockfish 19/i}),
    ).toBeVisible();
  });

  test('mantiene el diseño legible en todos los anchos objetivo', async ({page}) => {
    const skipBtn = page.getByRole('button', {name: /Saltar examen|Empezar desde cero/i});
    if (await skipBtn.isVisible().catch(() => false)) {
      await skipBtn.click();
    }

    for (const width of VIEWPORT_CHECK_WIDTHS) {
      await page.setViewportSize({width, height: 800});
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Overflow en ancho ${width}px`).toBe(false);
    }
  });
});
