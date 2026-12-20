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
    idxArr[i] = index;
    valArr[i] = value;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (valArr[p] <= valArr[i]) break;
      const ti = idxArr[p];
      const tv = valArr[p];
      idxArr[p] = idxArr[i];
      valArr[p] = valArr[i];
      idxArr[i] = ti;
      valArr[i] = tv;
      i = p;
    }
  }

  pop() {
    const idxArr = this.idx;
    const valArr = this.val;
    const topIdx = idxArr[0];
    const last = --this.size;
    if (last > 0) {
      idxArr[0] = idxArr[last];
      valArr[0] = valArr[last];
      let i = 0;
      while (true) {
        let best = i;
        const l = (i << 1) + 1;
        const r = l + 1;
        if (l < last && valArr[l] < valArr[best]) best = l;
        if (r < last && valArr[r] < valArr[best]) best = r;
        if (best === i) break;
        const ti = idxArr[i];
        const tf = valArr[i];
        idxArr[i] = idxArr[best];
        valArr[i] = valArr[best];
        idxArr[best] = ti;
        valArr[best] = tf;
        i = best;
      }
    }
    return topIdx;
  }
}
