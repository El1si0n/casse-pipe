/**
 * Rôle : Files de priorité min-heap (objets génériques et version TypedArray sans allocation).
 * Exports : MinHeap, TypedMinHeap.
 * Dépendances : aucune.
 */

export class MinHeap {
  constructor() {
    this.items = [];
  }

  get length() {
    return this.items.length;
  }

  push(node) {
    const a = this.items;
    a.push(node);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].score <= a[i].score) break;
      const tmp = a[p];
      a[p] = a[i];
      a[i] = tmp;
      i = p;
    }
  }

  pop() {
    const a = this.items;
    if (a.length === 0) return null;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      const n = a.length;
      while (true) {
        let best = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < n && a[l].score < a[best].score) best = l;
        if (r < n && a[r].score < a[best].score) best = r;
        if (best === i) break;
        const tmp = a[i];
        a[i] = a[best];
        a[best] = tmp;
        i = best;
      }
    }
    return top;
  }
}

export class TypedMinHeap {
  constructor(capacity) {
    this.idx = new Int32Array(capacity);
    this.val = new Float32Array(capacity);
    this.size = 0;
  }

  clear() {
    this.size = 0;
  }

  push(index, value) {
    let i = this.size++;
    const idxArr = this.idx;
    const valArr = this.val;
    // Valeur relue après rangement : comparaisons faites à la précision stockée
    valArr[i] = value;
    const v = valArr[i];
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (valArr[p] <= v) break;
      idxArr[i] = idxArr[p];
      valArr[i] = valArr[p];
      i = p;
    }
    idxArr[i] = index;
    valArr[i] = v;
  }

  pop() {
    const idxArr = this.idx;
    const valArr = this.val;
    const topIdx = idxArr[0];
    const last = --this.size;
    if (last > 0) {
      const movedIdx = idxArr[last];
      const v = valArr[last];
      let i = 0;
      let c = 1;
      while (c < last) {
        const r = c + 1;
        if (r < last && valArr[r] < valArr[c]) c = r;
        if (!(valArr[c] < v)) break;
        idxArr[i] = idxArr[c];
        valArr[i] = valArr[c];
        i = c;
        c = (i << 1) + 1;
      }
      idxArr[i] = movedIdx;
      valArr[i] = v;
    }
    return topIdx;
  }
}
