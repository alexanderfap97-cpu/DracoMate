import type {EngineEvaluation, EngineStatus} from '../types/index.ts';

interface SearchOptions {
  fen: string;
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
  signal?: AbortSignal;
  cache?:boolean;
  /** Native UCI calibrated limit; never used for analysis or beginner simulation. */
  eloLimit?:number;
  onInfo?: (ev: EngineEvaluation) => void;
}

/**
 * Real Stockfish 19.0.2 WASM Web Worker client (UCI protocol).
 * Never simulates engine evaluations or falls back silently to random moves.
 */
export class StockfishClient {
  private worker: Worker | null = null;
  private status: EngineStatus = {
    state: 'idle',
    engineName: null,
    engineVersion: null,
    errorMessage: null,
  };
  private listeners = new Set<(status: EngineStatus) => void>();
  private readyPromise: Promise<void> | null = null;
  private pendingSearch: {
    resolve: (results: EngineEvaluation[]) => void;
    reject: (err: Error) => void;
    multiPvMap: Map<number, EngineEvaluation>;
    limited:boolean;
    onInfo?: (ev: EngineEvaluation) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;
  private eloBounds:{min:number;max:number}|null=null;
  private supportsLimit=false;
  private cache=new Map<string,EngineEvaluation[]>();
  private searchChain: Promise<unknown> = Promise.resolve();

  subscribe(listener: (status: EngineStatus) => void): () => void {
    this.listeners.add(listener);
    listener({...this.status});
    return () => this.listeners.delete(listener);
  }

  getStatus(): EngineStatus {
    return {...this.status};
  }

  private setStatus(partial: Partial<EngineStatus>) {
    this.status = {...this.status, ...partial};
    const snapshot = {...this.status};
    this.listeners.forEach((cb) => cb(snapshot));
  }

  async init(): Promise<void> {
    if (this.status.state === 'ready' && this.worker) return;
    if (this.readyPromise) return this.readyPromise;

    this.setStatus({state: 'loading', errorMessage: null});

    this.readyPromise = new Promise<void>((resolve, reject) => {
      if (typeof Worker === 'undefined') {
        const msg = 'Web Workers no disponibles en este navegador.';
        this.setStatus({state: 'error', errorMessage: msg});
        this.readyPromise = null;
        reject(new Error(msg));
        return;
      }

      try {
        const worker = new Worker('/stockfish/stockfish-19-lite-single.js');
        this.worker = worker;

        let uciOk = false;
        this.eloBounds=null;this.supportsLimit=false;
        const timeout = setTimeout(() => {
          const msg = 'Stockfish 19 tardó demasiado en responder al iniciar.';
          this.terminateInternal();
          this.setStatus({state: 'error', errorMessage: msg});
          reject(new Error(msg));
        }, 18000);

        worker.onmessage = (event: MessageEvent) => {
          const line = typeof event.data === 'string' ? event.data.trim() : '';
          if (!line) return;

          if (line.startsWith('id name ')) {
            const name = line.slice(8).trim();
            const verMatch = name.match(/(\d+(?:\.\d+)*)/);
            this.setStatus({
              engineName: name,
              engineVersion: verMatch ? verMatch[1] : null,
            });
            return;
          }

          if(line.startsWith('option name UCI_Elo ')){
            const bounds=line.match(/min (\d+) max (\d+)/);if(bounds)this.eloBounds={min:+bounds[1],max:+bounds[2]};return;
          }
          if(line.startsWith('option name UCI_LimitStrength ')){this.supportsLimit=true;return;}
          if (line === 'uciok') {
            uciOk = true;
            worker.postMessage('isready');
            return;
          }

          if (line === 'readyok' && uciOk && this.status.state === 'loading') {
            clearTimeout(timeout);
            if(!this.status.engineVersion?.startsWith('19')){const msg='El motor no es Stockfish 19.';this.terminateInternal();this.setStatus({state:'error',errorMessage:msg});reject(new Error(msg));return;}
            this.setStatus({state: 'ready', errorMessage: null});
            resolve();
            return;
          }

          this.handleEngineLine(line);
        };

        worker.onerror = (err) => {
          clearTimeout(timeout);
          const msg = `No se pudo iniciar Stockfish 19 (${err.message || 'error del worker'}).`;
          this.terminateInternal();
          this.setStatus({state: 'error', errorMessage: msg});
          reject(new Error(msg));
        };

        worker.postMessage('uci');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error cargando Stockfish 19 WASM.';
        this.terminateInternal();
        this.setStatus({state: 'error', errorMessage: msg});
        reject(new Error(msg));
      }
    });

    return this.readyPromise;
  }

  private handleEngineLine(line: string) {
    if (!this.pendingSearch) return;

    if (line.startsWith('info ') && line.includes(' pv ')) {
      const depthMatch = line.match(/\bdepth (\d+)/);
      const multipvMatch = line.match(/\bmultipv (\d+)/);
      const cpMatch = line.match(/\bscore cp (-?\d+)/);
      const mateMatch = line.match(/\bscore mate (-?\d+)/);
      const pvMatch = line.match(/\bpv (.+)$/);
      if (!pvMatch) return;

      const pv = pvMatch[1].trim().split(/\s+/);
      const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;
      const ev: EngineEvaluation = {
        depth: depthMatch ? Number(depthMatch[1]) : 0,
        scoreCp: cpMatch ? Number(cpMatch[1]) : null,
        mateIn: mateMatch ? Number(mateMatch[1]) : null,
        bestMoveUci: pv[0] ?? '',
        pv,
        multipv,
      };
      this.pendingSearch.multiPvMap.set(multipv, ev);
      if (multipv === 1 && this.pendingSearch.onInfo) {
        this.pendingSearch.onInfo(ev);
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      const parts = line.split(/\s+/);
      const bestMove = parts[1];
      const current = this.pendingSearch;
      this.pendingSearch = null;
      clearTimeout(current.timer);

      const results = Array.from(current.multiPvMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map((entry) => entry[1]);

      if (bestMove && bestMove !== '(none)') {
        if (results.length === 0) {
          results.push({
            depth: 1,
            scoreCp: null,
            mateIn: null,
            bestMoveUci: bestMove,
            pv: [bestMove],
            multipv: 1,
          });
        } else if (results[0].bestMoveUci !== bestMove) {
          const matching = results.find((r) => r.bestMoveUci === bestMove);
          if (matching) {
            const ordered = [matching, ...results.filter((r) => r !== matching)];
            results.splice(0, results.length, ...ordered);
          } else if(current.limited){
            // Limited-strength bestmove can deliberately differ from the search PV.
            // Never attach the score of another move to the one actually played.
            results.unshift({depth:results[0].depth,scoreCp:null,mateIn:null,bestMoveUci:bestMove,pv:[bestMove],multipv:1});
          } else {
            current.reject(new Error('La evaluación del motor no coincide con su mejor jugada.'));
            this.setStatus({state:'ready'});return;
          }
        }
      }

      if (this.status.state === 'thinking') {
        this.setStatus({state: 'ready'});
      }
      current.resolve(results);
    }
  }

  newGame() {
    if (this.worker && this.status.state === 'ready') {
      this.worker.postMessage('ucinewgame');
    }
  }

  stop() {
    if (this.worker && this.pendingSearch) {
      this.worker.postMessage('stop');
    }
  }

  async analyze(options: SearchOptions): Promise<EngineEvaluation[]> {
    const key=`${options.fen}|${options.depth??10}|${options.movetimeMs??1500}|${options.multiPv??1}|${options.eloLimit??'full'}`;
    const task = async () => {
      if (options.signal?.aborted) {
        throw new Error('Análisis cancelado');
      }
      if(options.cache&&this.cache.has(key)){const cached=this.cache.get(key)!;this.cache.delete(key);this.cache.set(key,cached);return cached.map(r=>({...r,pv:[...r.pv]}));}
      await this.init();
      if(options.signal?.aborted)throw new Error('Análisis cancelado');
      if (!this.worker) throw new Error('Stockfish 19 no está disponible.');

      if(options.eloLimit!==undefined&&(!this.supportsLimit||!this.eloBounds||!Number.isInteger(options.eloLimit)||options.eloLimit<this.eloBounds.min||options.eloLimit>this.eloBounds.max)){
        throw new Error('El límite Elo pedido no es compatible con este motor.');
      }
      const multiPv = Math.max(1, Math.min(16, options.multiPv ?? 1));
      const depth = options.depth ?? 10;
      const movetimeMs = options.movetimeMs ?? 1500;

      return new Promise<EngineEvaluation[]>((resolve, reject) => {
        const timer = setTimeout(() => {
          if (this.pendingSearch) {
            this.terminateInternal();
            this.setStatus({state:'error',errorMessage:'Stockfish no respondió a tiempo. Reintenta.'});
          }
        }, movetimeMs + 8000);

        const onAbort = () => {
          if (this.worker && this.pendingSearch) {
            this.worker.postMessage('stop');
          }
        };
        if (options.signal) {
          options.signal.addEventListener('abort', onAbort, {once: true});
        }

        this.pendingSearch = {
          resolve: (res) => {
            options.signal?.removeEventListener('abort', onAbort);
            if(options.signal?.aborted)reject(new Error('Análisis cancelado'));else {
              if(options.cache&&res.length&&res[0].depth>0&&(res[0].scoreCp!==null||res[0].mateIn!==null)){
                this.cache.set(key,res.map(r=>({...r,pv:[...r.pv]})));if(this.cache.size>180)this.cache.delete(this.cache.keys().next().value!);
              }resolve(res);
            }
          },
          reject: (err) => {
            options.signal?.removeEventListener('abort', onAbort);
            reject(err);
          },
          multiPvMap: new Map(),
          limited:options.eloLimit!==undefined,
          onInfo: options.onInfo,
          timer,
        };

        this.setStatus({state: 'thinking'});
        // Reset on every search: a weak play request must never contaminate analysis.
        this.worker!.postMessage('setoption name Skill Level value 20');
        this.worker!.postMessage(`setoption name UCI_LimitStrength value ${options.eloLimit!==undefined?'true':'false'}`);
        if(options.eloLimit!==undefined)this.worker!.postMessage(`setoption name UCI_Elo value ${options.eloLimit}`);
        this.worker!.postMessage(`setoption name MultiPV value ${multiPv}`);
        this.worker!.postMessage(`position fen ${options.fen}`);
        this.worker!.postMessage(`go depth ${depth} movetime ${movetimeMs}`);
      });
    };

    const next = this.searchChain.then(task, task);
    this.searchChain = next.catch(() => {});
    return next;
  }

  private terminateInternal() {
    if (this.pendingSearch) {
      clearTimeout(this.pendingSearch.timer);
      this.pendingSearch.reject(new Error('Motor reiniciado'));
      this.pendingSearch = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.readyPromise = null;
  }

  async restart(): Promise<void> {
    this.terminateInternal();
    this.setStatus({state: 'idle', errorMessage: null});
    await this.init();
  }

  dispose() {
    this.terminateInternal();
    this.setStatus({state: 'idle'});
  }
}

export const stockfishClient = new StockfishClient();
