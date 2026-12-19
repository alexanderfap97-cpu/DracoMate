import {expect,test} from '@playwright/test';
test.describe('Dificultad, ritmo y transferencia',()=>{
 test.beforeEach(async({page},info)=>{
  test.skip(!['desktop-1440','mobile-390'].includes(info.project.name),'Pruebas intensivas de PC y móvil');
  await page.goto('/');
  await expect(page.getByRole('heading',{name:/Domina el tablero/})).toBeVisible();
  const skip=page.getByRole('button',{name:'Empezar desde fundamentos'});
  if(await skip.isVisible())await skip.click();
 });
 test('un bot piensa antes de responder; volver a rivales cancela un turno',async({page})=>{
  await page.getByRole('button',{name:'Jugar',exact:true}).filter({visible:true}).click();
  await expect(page.getByRole('checkbox',{name:/Practicar hasta el mate/})).toBeChecked();
  await page.getByRole('button',{name:/Brasa.*Aprendiz de Chispa/}).first().click();
  const board=page.getByRole('grid',{name:'Tablero de ajedrez'});
  await board.locator('[data-square="e2"]').click();
  await board.locator('[data-square="e4"]').click();
  const started=Date.now();
  await expect(page.getByRole('status').filter({hasText:'Pensando…'})).toBeVisible();
  await expect(page.getByRole('status').filter({hasText:/Turno de blancas/})).toBeVisible({timeout:20000});
  expect(Date.now()-started).toBeGreaterThan(1700);
  await board.locator('[data-square="d2"]').click();await board.locator('[data-square="d4"]').click();
  await page.getByRole('button',{name:'Rivales',exact:true}).click();
  await expect(page.getByRole('button',{name:/Brasa.*Aprendiz de Chispa/})).toBeVisible();
  await page.waitForTimeout(4500);
  await expect(board).toHaveCount(0);
 });
 test('Stockfish distingue práctica 250 de límite UCI nativo y produce respuestas reales',async({page})=>{
  await page.getByRole('button',{name:'Jugar',exact:true}).filter({visible:true}).click();
  await page.getByRole('button',{name:/Stockfish 19|Stockfish/,exact:true}).filter({visible:true}).click();
  const level=page.getByLabel('Fuerza objetivo');
  await level.selectOption('250');
  await expect(page.getByText(/referencia, no un rating certificado/)).toBeVisible();
  await page.getByRole('button',{name:'Iniciar partida'}).click();
  const board=page.getByRole('grid',{name:'Tablero de ajedrez'});
  await board.locator('[data-square="e2"]').click();await board.locator('[data-square="e4"]').click();
  await expect(page.getByRole('status').filter({hasText:/Turno de blancas/})).toBeVisible({timeout:20000});
  await page.getByRole('button',{name:'Rivales',exact:true}).click();
  await level.selectOption('1320');
  await expect(page.getByText(/UCI_LimitStrength y UCI_Elo reales/)).toBeVisible();
  await page.getByRole('button',{name:'Iniciar partida'}).click();
  await board.locator('[data-square="e2"]').click();await board.locator('[data-square="e4"]').click();
  await expect(page.getByRole('status').filter({hasText:/Turno de blancas/})).toBeVisible({timeout:20000});
 });
 test('la nueva variante táctica ejecuta la defensa y continúa sin exigir mate',async({page})=>{
  const all=page.getByRole('button',{name:'Ver todas',exact:true});if(await all.isVisible())await all.click();
  await page.getByRole('button',{name:/El ataque doble en partidas reales/}).filter({visible:true}).click();
  await page.getByRole('button',{name:/Comenzar práctica/}).click();
  const board=page.getByRole('grid',{name:'Tablero de ajedrez'});
  await board.locator('[data-square="f2"]').click();await board.locator('[data-square="e4"]').click();
  await expect(board.locator('[data-square="f4"]')).toHaveAttribute('aria-label',/Rey negro/i);
  await board.locator('[data-square="e4"]').click();await board.locator('[data-square="d6"]').click();
  await expect(page.getByRole('button',{name:'Siguiente posición'})).toBeVisible();
  await page.getByRole('button',{name:/Qué cambió con tu jugada/}).click();
  await expect(page.getByText(/Material: captura de torre/)).toBeVisible();
 });
 test('la medición independiente conserva respuestas sin corrección y termina con puntuación real',async({page})=>{
  await page.getByRole('button',{name:'Progreso',exact:true}).filter({visible:true}).click();
  await page.getByRole('button',{name:'Realiza la medición inicial'}).click();
  await expect(page.getByRole('status').filter({hasText:/Prueba A · 1\/12/})).toBeVisible();
  const board=page.getByRole('grid',{name:'Tablero de ajedrez'});
  await board.locator('[data-square="c3"]').click();await board.locator('[data-square="c5"]').click();
  await expect(page.getByRole('status').filter({hasText:/Prueba A · 2\/12/})).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'Progreso',exact:true}).filter({visible:true}).click();
  await expect(page.getByRole('status').filter({hasText:/Prueba A · 2\/12/})).toBeVisible();
  for(let i=2;i<=12;i++){
    await page.getByRole('button',{name:'No lo sé · pasar'}).click();
    if(i<12)await expect(page.getByRole('status').filter({hasText:new RegExp('Prueba A · '+(i+1)+'/12')})).toBeVisible();
  }
  await expect(page.getByText('1/12',{exact:true})).toBeVisible();
  await expect(page.getByText(/Disponible en 7 día/)).toBeVisible();
 });
});
