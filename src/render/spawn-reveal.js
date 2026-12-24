/**
 * Rôle : Animation d'apparition organique et aléatoire (rythme Poisson + éclosion radiale) des nations et tribus.
 * Exports : SpawnRevealFX.
 * Dépendances : aucune.
 */

export class SpawnRevealFX {
  constructor() {
    this._state = null;
  }

  get active() {
    return this._state !== null;
  }

  reset() {
    this._state = null;
  }

  _capturePixels(map, engine, territoryU32) {
    const owner = engine.shownGrid;
    if (!map || !owner || !territoryU32) return null;

    const { width } = map;
    const entities = engine.entities;
    let maxId = 1;
    for (let i = 0; i < entities.length; i++) {
      if (entities[i].id > maxId) maxId = entities[i].id;
    }

    const cx = new Float32Array(maxId + 1);
    const cy = new Float32Array(maxId + 1);
    const maxR = new Float32Array(maxId + 1);
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      cx[ent.id] = ent.centerX || ent.labelX;
      cy[ent.id] = ent.centerY || ent.labelY;
    }

    let count = 0;
    for (let i = 0; i < owner.length; i++) {
      const id = owner[i];
      if (id === 0 || territoryU32[i] === 0) continue;
      count++;
      const x = i % width;
      const y = (i / width) | 0;
      const d = Math.hypot(x - cx[id], y - cy[id]);
      if (d > maxR[id]) maxR[id] = d;
    }

    const idxArr = new Int32Array(count);
    const ownerArr = new Uint16Array(count);
    const colorArr = new Uint32Array(count);
    const normRArr = new Float32Array(count);
    let k = 0;

    for (let i = 0; i < owner.length; i++) {
      const id = owner[i];
      if (id === 0 || territoryU32[i] === 0) continue;
      const x = i % width;
      const y = (i / width) | 0;
      const dx = x - cx[id];
      const dy = y - cy[id];
      const angle = Math.atan2(dy, dx);
      const wobble =
        Math.sin(angle * 3 + id * 1.37) * 0.12 + Math.cos(angle * 2 - id * 2.13) * 0.08;
      const rNorm = Math.hypot(dx, dy) / Math.max(1, maxR[id]) + wobble;

      idxArr[k] = i;
      ownerArr[k] = id;
      colorArr[k] = territoryU32[i];
      normRArr[k] = Math.max(0, Math.min(1, rNorm));
      k++;
    }

    return { maxId, idxArr, ownerArr, colorArr, normRArr };
  }

  start(map, engine, territoryCtx, territoryImageData, territoryU32) {
    const captured = this._capturePixels(map, engine, territoryU32);
    if (!captured || captured.idxArr.length === 0) {
      this._state = null;
      return;
    }

    const alive = [];
    for (let i = 0; i < engine.entities.length; i++) {
      if (engine.entities[i].alive) alive.push(engine.entities[i]);
    }
    if (alive.length === 0) {
      this._state = null;
      return;
    }

    // Mélange Fisher-Yates (purement visuel, indépendant du PRNG de simulation)
    for (let i = alive.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = alive[i];
      alive[i] = alive[j];
      alive[j] = tmp;
    }

    // Intervalles de type Poisson : crée de vrais micro-groupes et de courtes respirations organiques
    const raw = new Float32Array(alive.length);
    let cursor = 0;
    for (let i = 0; i < alive.length; i++) {
      const u = Math.min(0.994, Math.random());
      cursor += Math.pow(-Math.log(1 - u), 1.2);
      raw[i] = cursor;
    }
    const totalRaw = Math.max(0.001, cursor);

    const delays = new Float32Array(captured.maxId + 1);
    const durations = new Float32Array(captured.maxId + 1);
    const fronts = new Float32Array(captured.maxId + 1);
    const labelAlphas = new Float32Array(captured.maxId + 1);

    const spanStart = 0.16;
    const spanLen = 1.24;
    let maxEnd = 0.6;

    for (let i = 0; i < alive.length; i++) {
      const ent = alive[i];
      const normT = raw[i] / totalRaw;
      const delay = spanStart + normT * spanLen;
      const dur = 0.2 + Math.random() * 0.15;
      delays[ent.id] = delay;
      durations[ent.id] = dur;
      if (delay + dur > maxEnd) maxEnd = delay + dur;
    }

    for (let k = 0; k < captured.idxArr.length; k++) {
      territoryU32[captured.idxArr[k]] = 0;
    }
    territoryCtx.putImageData(territoryImageData, 0, 0);

    this._state = {
      startedAt: performance.now(),
      maxEnd,
      delays,
      durations,
      fronts,
      labelAlphas,
      idxArr: captured.idxArr,
      ownerArr: captured.ownerArr,
      colorArr: captured.colorArr,
      normRArr: captured.normRArr,
    };
  }

  refreshCapturedColors(map, engine, territoryU32) {
    if (!this._state) return;
    if (engine.state !== 'SPAWN') {
      this._state = null;
      return;
    }
    const captured = this._capturePixels(map, engine, territoryU32);
    if (!captured) {
      this._state = null;
      return;
    }
    this._state.idxArr = captured.idxArr;
    this._state.ownerArr = captured.ownerArr;
    this._state.colorArr = captured.colorArr;
    this._state.normRArr = captured.normRArr;
  }

  step(engine, territoryCtx, territoryImageData, territoryU32, now) {
    const s = this._state;
    if (!s) return null;
    if (engine.state !== 'SPAWN') {
      this._state = null;
      return null;
    }

    const elapsed = (now - s.startedAt) * 0.001;
    const { idxArr, ownerArr, colorArr, normRArr, delays, durations, fronts, labelAlphas } = s;

    if (elapsed >= s.maxEnd) {
      for (let k = 0; k < idxArr.length; k++) {
        territoryU32[idxArr[k]] = colorArr[k];
      }
      territoryCtx.putImageData(territoryImageData, 0, 0);
      this._state = null;
      return null;
    }

    for (let i = 0; i < engine.entities.length; i++) {
      const ent = engine.entities[i];
      if (!ent.alive) continue;
      const dur = durations[ent.id] || 0.26;
      const t = Math.max(0, Math.min(1, (elapsed - delays[ent.id]) / dur));
      fronts[ent.id] = 1 - Math.pow(1 - t, 2.5);
      const lt = Math.max(0, Math.min(1, (t - 0.25) / 0.75));
      labelAlphas[ent.id] = 1 - Math.pow(1 - lt, 2.4);
    }

    const edge = 0.24;
    const scale = 1 + edge;
    for (let k = 0; k < idxArr.length; k++) {
      const f = fronts[ownerArr[k]];
      if (f <= 0.002) {
        territoryU32[idxArr[k]] = 0;
      } else if (f >= 0.998) {
        territoryU32[idxArr[k]] = colorArr[k];
      } else {
        const pxA = (f * scale - normRArr[k]) / edge;
        if (pxA <= 0.01) {
          territoryU32[idxArr[k]] = 0;
        } else if (pxA >= 0.99) {
          territoryU32[idxArr[k]] = colorArr[k];
        } else {
          const col = colorArr[k];
          const nextA = Math.round(((col >>> 24) & 0xff) * pxA);
          territoryU32[idxArr[k]] = (col & 0x00ffffff) | (nextA << 24);
        }
      }
    }

    territoryCtx.putImageData(territoryImageData, 0, 0);
    return labelAlphas;
  }
}
