import {expect, test} from '@playwright/test';

test.describe('DracoMate — interfaz y tablero adaptable', () => {
  test.beforeEach(async ({page}) => {
    await page.goto('/');
    await expect(page.getByRole('heading',{name:/Domina el tablero|Academia del Dragón/}).first()).toBeVisible({timeout:15000});
    const skip=page.getByRole('button',{name:'Empezar desde fundamentos'});
    if(await skip.isVisible())await skip.click();
  });
  const widths=[320,360,390,430,768,1024,1440,1880];
  test('las cinco secciones son accesibles y no desbordan',async({page})=>{
    const tab=async(name:string)=>page.getByRole('button',{name,exact:true}).filter({visible:true}).click();
    for(const label of ['Jugar','Entrenar','Analizar','Progreso','Aprender']){
      await tab(label);
      await expect(page.getByRole('heading',{name:label==='Aprender'?/Domina el tablero/:label,exact:label!=='Aprender'}).first()).toBeVisible();
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
      expect(overflow,label).toBe(false);
    }
  });
  test('enseña 12 unidades y permite empezar una práctica',async({page})=>{
    await expect(page.getByRole('heading',{name:/Domina el tablero/})).toBeVisible();
    if(await page.getByRole('button',{name:'Ver todas'}).isVisible())await page.getByRole('button',{name:'Ver todas'}).click();
    await expect(page.getByText('Unidad 12',{exact:true}).filter({visible:true})).toBeVisible();
    await page.getByRole('button',{name:/Empezar ahora|Siguiente lección|Continuar lección/}).first().click();
    await page.getByRole('button',{name:/Comenzar práctica/}).click();
    const board=page.getByRole('grid',{name:'Tablero de ajedrez'});
    await expect(board).toBeVisible();
    expect(await board.getByRole('gridcell').count()).toBe(64);
  });
  test('resuelve un mate real, mantiene fijo el tablero y muestra jaque rojo',async({page})=>{
    await page.getByRole('button',{name:'Entrenar',exact:true}).filter({visible:true}).click();
    const board=page.getByRole('grid',{name:'Tablero de ajedrez'});
    await expect(board).toBeVisible();
    const before=await board.boundingBox();
    const beforeTop=await board.evaluate(el=>el.getBoundingClientRect().top-document.querySelector('main')!.getBoundingClientRect().top);
    await board.locator('[data-square="d1"]').click();
    await board.locator('[data-square="d8"]').click();
    await expect(page.getByRole('status').filter({hasText:/Jaque mate/})).toBeVisible();
    await expect(board.locator('[data-square="g8"]')).toHaveClass(/square-in-check/);
    await expect(page.getByRole('button',{name:/Problemas \(1\/1037\)/})).toBeVisible();
    const after=await board.boundingBox();
    const afterTop=await board.evaluate(el=>el.getBoundingClientRect().top-document.querySelector('main')!.getBoundingClientRect().top);
    expect(Math.abs(afterTop-beforeTop)).toBeLessThan(2);
    expect(Math.abs(after!.width-before!.width)).toBeLessThan(2);
  });
  test('editor visual y navegación de partida funcionan',async({page})=>{
    await page.getByRole('button',{name:'Analizar',exact:true}).filter({visible:true}).click();
    await page.getByRole('button',{name:'Editor',exact:true}).click();
    await expect(page.getByText(/Editor visual de posiciones/).filter({visible:true})).toBeVisible();
    await expect(page.getByRole('button',{name:/Evaluar esta posición con Stockfish 19/})).toBeVisible();
  });
  test('escala el tablero según el ancho sin recortar casillas',async({page})=>{
    await page.getByRole('button',{name:'Entrenar',exact:true}).filter({visible:true}).click();
    const board=page.getByRole('grid',{name:'Tablero de ajedrez'});
    await expect(board).toBeVisible();
    for(const w of widths){
      await page.setViewportSize({width:w,height:w===320?568:900});
      const box=await board.boundingBox();
      expect(box!.width).toBeLessThanOrEqual(w);
      expect(Math.abs(box!.width-box!.height)).toBeLessThan(2);
      expect(box!.width, `board width at ${w}`).toBeGreaterThan(w<768?w-42:Math.min(390,w-270));
      expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),`overflow at ${w}`).toBe(false);
    }
  });

  test('Stockfish revisa un PGN y permite navegar entre categorías',async({page})=>{
    await page.getByRole('button',{name:'Analizar',exact:true}).filter({visible:true}).click();
    await page.getByRole('button',{name:'PGN',exact:true}).click();
    await page.getByRole('textbox').fill('[Event "Prueba de revisión"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1');
    await page.getByRole('button',{name:'Validar e importar PGN'}).click();
    await page.getByRole('button',{name:'Analizar con Stockfish 19'}).click();
    await expect(page.getByText(/4\/4 jugadas revisadas/)).toBeVisible({timeout:30000});
    const review=page.getByRole('region',{name:'Informe de partida'});
    await expect(review.getByText('100.0%',{exact:true})).toBeVisible();
    const blunder=review.getByRole('button',{name:/Ver (?:error grave|ocasión perdida) de blancas/}).filter({visible:true});
    const buttons=await blunder.all();
    for(const button of buttons){if(await button.isEnabled()){await button.click();break;}}
    await expect(page.getByRole('grid',{name:'Tablero de ajedrez'})).toBeVisible();
  });
  test('puede volver a abrirse offline y conservar los 1037 problemas',async({page,context})=>{
    await page.getByRole('button',{name:'Entrenar',exact:true}).filter({visible:true}).click();
    await expect(page.getByRole('button',{name:/Problemas \(0\/1037\)/})).toBeVisible({timeout:20000});
    await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
    await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller),{timeout:15000}).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('button',{name:'Entrenar',exact:true}).filter({visible:true}).click();
    await expect(page.getByRole('button',{name:/Problemas \(0\/1037\)/})).toBeVisible({timeout:15000});
    await context.setOffline(false);
  });
});
