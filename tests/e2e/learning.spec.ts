import {expect,test} from '@playwright/test';
test.describe('Inteligencia pedagógica',()=>{
 test.beforeEach(async({page},testInfo)=>{
  test.skip(!['desktop-1440','mobile-390'].includes(testInfo.project.name),'Flujos pedagógicos representativos de PC y móvil');
  await page.goto('/');
  await expect(page.getByRole('heading',{name:/Domina el tablero/})).toBeVisible();
  const skip=page.getByRole('button',{name:'Ir a la academia'});
  if(await skip.isVisible())await skip.click();
 });
 test('una selección incorrecta de casillas se convierte en un repaso real y persiste offline',async({page,context})=>{
  const all=page.getByRole('button',{name:'Ver todas',exact:true});
  if(await all.isVisible())await all.click();
  await page.getByRole('button',{name:/Piezas atacadas e indefensas/}).filter({visible:true}).first().click();
  await page.getByRole('button',{name:/Comenzar práctica/}).click();
  const board=page.getByRole('grid',{name:'Tablero de ajedrez'});
  await board.locator('[data-square="a1"]').click();
  await page.getByRole('button',{name:/Comprobar \(A1\)/}).click();
  await expect(page.getByRole('button',{name:'Reintentar',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Salir',exact:true}).click();
  const due=page.getByRole('button',{name:/Repasos pendientes · 1/});
  await expect(due).toBeVisible();await due.click();
  await board.locator('[data-square="d5"]').click();
  await page.getByRole('button',{name:'Comprobar selección'}).click();
  await expect(page.getByText(/Excelente repaso/).filter({visible:true}).first()).toBeVisible();
  await page.getByRole('button',{name:'Siguiente',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Todo al día'})).toBeVisible();
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);await page.reload();
  await expect(page.getByRole('button',{name:/Repasos pendientes · 0/})).toBeVisible();
 });
 test('práctica adaptativa contiene cinco posiciones y no altera el tablero al cargar datos',async({page})=>{
  await page.getByRole('button',{name:/Practicar 5 posiciones/}).click();
  await expect(page.getByText(/Sesión de dominio · 1\/5/)).toBeVisible();
  await expect(page.getByRole('grid',{name:'Tablero de ajedrez'})).toBeVisible();
  await expect(page.getByRole('button',{name:/Nueva sesión/})).toBeVisible();
 });
 test('lección de mate en dos ejecuta la respuesta forzada y espera la segunda jugada',async({page})=>{
  const all=page.getByRole('button',{name:'Ver todas',exact:true});
  if(await all.isVisible())await all.click();
  await page.getByRole('button',{name:/Calcula el mate en dos/}).filter({visible:true}).click();
  await page.getByRole('button',{name:/Comenzar práctica/}).click();
  const board=page.getByRole('grid',{name:'Tablero de ajedrez'});
  await board.locator('[data-square="d5"]').click();await board.locator('[data-square="d1"]').click();
  await expect(page.getByText(/Completa el jaque mate|Da mate ahora/).filter({visible:true}).first()).toBeVisible();
  await board.locator('[data-square="d1"]').click();await board.locator('[data-square="f1"]').click();
  await expect(page.getByRole('status').filter({hasText:/Jaque mate/})).toBeVisible();
  await expect(page.getByRole('button',{name:'Siguiente posición'})).toBeVisible();
 });
 test('la revisión permite entrenar una decisión crítica del bando elegido',async({page})=>{
  await page.getByRole('button',{name:'Analizar',exact:true}).filter({visible:true}).click();
  await page.getByRole('button',{name:'PGN',exact:true}).click();await page.getByRole('textbox').fill('[Event "Prueba pedagógica"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1');
  await page.getByRole('button',{name:'Validar e importar PGN'}).click();
  await page.getByRole('button',{name:'Analizar con Stockfish 19'}).click();
  await expect(page.getByText(/4\/4 jugadas revisadas/)).toBeVisible({timeout:30000});
  const lesson=page.getByRole('heading',{name:'Lección de tu partida'});await expect(lesson).toBeVisible();
  await page.getByRole('button',{name:/g4.*Corregir/}).first().click();
  await expect(page.getByText(/Corrige tu decisión/)).toBeVisible();
  const board=page.getByRole('grid',{name:'Tablero de ajedrez'});await board.locator('[data-square="g2"]').click();await board.locator('[data-square="g4"]').click();
  await expect(page.getByText(/No coincide con las alternativas verificadas/)).toBeVisible();
 });

 test('la alternativa válida de una partida guiada no se sustituye silenciosamente',async({page})=>{
  await page.getByRole('button',{name:'Jugar',exact:true}).filter({visible:true}).click();
  await page.getByRole('button',{name:/Partidas guiadas|Guiadas/,exact:true}).filter({visible:true}).click();
  await page.getByRole('button',{name:/Desarrollo perfecto en la apertura italiana/}).click();
  const board=page.getByRole('grid',{name:'Tablero de ajedrez'});
  await board.locator('[data-square="d2"]').click();await board.locator('[data-square="d4"]').click();
  await expect(board.locator('[data-square="d4"]')).toHaveAttribute('aria-label',/peón/i);
  await expect(page.getByRole('button',{name:'Volver a la línea estudiada'})).toBeVisible();
  await page.getByRole('button',{name:'Volver a la línea estudiada'}).click();
  await expect(board.locator('[data-square="e4"]')).toHaveAttribute('aria-label',/peón/i);
 });
 test('un bot ejecuta una jugada real de Stockfish y ofrece guía contextual',async({page})=>{
  await page.getByRole('button',{name:'Jugar',exact:true}).filter({visible:true}).click();
  await page.getByRole('button',{name:/Brasa.*Aprendiz de Chispa/}).first().click();
  const board=page.getByRole('grid',{name:'Tablero de ajedrez'});
  await board.locator('[data-square="e2"]').click();await board.locator('[data-square="e4"]').click();
  await expect(page.getByRole('status').filter({hasText:/Turno de blancas/})).toBeVisible({timeout:20000});
  await expect(page.getByText('Varkhan · guía de pensamiento')).toBeVisible();
  await expect(page.getByRole('button',{name:'Rendirse'})).toBeVisible();
 });
});
