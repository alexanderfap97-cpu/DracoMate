import {test, expect} from '@playwright/test';
import {PLACEMENT_QUESTIONS} from '../../src/data/placement';
test('el diagnóstico completo recomienda una combinación y conserva el resultado al reiniciar', async ({
  page,
}, info) => {
  test.skip(!['desktop-1440', 'mobile-390'].includes(info.project.name), 'Diagnóstico en PC y móvil');
  test.setTimeout(60000);
  await page.goto('/');
  await page.getByRole('button', {name: /Hacer examen/}).click();
  for (const [i, q] of PLACEMENT_QUESTIONS.entries()) {
    const u = q.solutions[0];
    const grid = page.getByRole('grid', {name: 'Tablero de ajedrez'}).last();
    await grid.locator('[data-square="' + u.slice(0, 2) + '"]').click();
    await grid.locator('[data-square="' + u.slice(2, 4) + '"]').click();
    if (u.length === 5) await page.getByRole('button', {name: 'Dama', exact: true}).click();
    await expect(page.getByText('Respuesta acertada')).toBeVisible();
    await page.getByRole('button', {name: i === 14 ? 'Ver resultado' : 'Siguiente posición'}).click();
  }
  await expect(page.getByText('15 de 15 aciertos')).toBeVisible();
  await page.getByRole('button', {name: 'Entrar a la Academia'}).click();
  const next = page.getByText(/Siguiente: Abrir líneas con ataque descubierto/).filter({visible: true});
  await expect(next).toBeVisible();
  await page.reload();
  await expect(next).toBeVisible();
});
