// Moteurs Plaits, Rings et Braids (Mutable Instruments, licence MIT) en WebAssembly.
// Reçoit des événements datés (en échantillons) et rend 8 pistes stéréo.
class MIProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.q = []; this.e = null; this.act = new Uint8Array(8);
    this.port.onmessage = ev => {
      const d = ev.data;
      if (d.type === 'wasm') {
        try {
          const stub = new Proxy({}, { get: () => () => 0 });
          const inst = new WebAssembly.Instance(d.module, { wasi_snapshot_preview1: stub });
          this.e = inst.exports; if (this.e._initialize) this.e._initialize();
          this.port.postMessage({ type: 'ready' });
        } catch (err) { this.port.postMessage({ type: 'error', msg: String(err) }); }
      } else if (d.type === 'ev') {
        for (const x of d.list) this.q.push(x);
        this.q.sort((a, b) => a.f - b.f || a.n - b.n);
      } else if (d.type === 'flush') { this.q.length = 0; }
    };
  }
  apply(x) {
    const e = this.e; this.act[x.t] = 1;
    switch (x.k) {
      case 'pset': e.p_set(x.t, x.s, x.i, x.v); break;
      case 'ptrig': e.p_trig(x.t, x.s, x.note, x.vel); break;
      case 'pnote': e.p_note(x.t, x.s, x.note); break;
      case 'pgate': e.p_gate(x.t, x.s, x.on); break;
      case 'rset': e.r_set(x.t, x.i, x.v); break;
      case 'rtrig': e.r_trig(x.t, x.note, x.vel); break;
      case 'rnote': e.r_note(x.t, x.note); break;
      case 'bset': e.b_set(x.t, x.i, x.v); break;
      case 'btrig': e.b_trig(x.t, x.note, x.vel); break;
      case 'bnote': e.b_note(x.t, x.note); break;
      case 'bgate': e.b_gate(x.t, x.on); break;
    }
  }
  renderAll(off, len) { for (let t = 0; t < 8; t++) if (this.act[t]) this.e.render(t, off, len); }
  process(inputs, outputs) {
    const e = this.e; if (!e) return true;
    const N = outputs[0][0].length, f0 = currentFrame;
    let pos = 0;
    while (this.q.length && this.q[0].f < f0 + N) {
      const off = Math.max(0, Math.min(N, this.q[0].f - f0));
      if (off > pos) { this.renderAll(pos, off - pos); pos = off; }
      this.apply(this.q.shift());
    }
    if (pos < N) this.renderAll(pos, N - pos);
    const buf = e.memory.buffer;
    for (let t = 0; t < 8; t++) {
      if (!this.act[t]) continue;
      const o = outputs[t]; if (!o || !o[0]) continue;
      o[0].set(new Float32Array(buf, e.out_l(t), N));
      if (o[1]) o[1].set(new Float32Array(buf, e.out_r(t), N));
    }
    return true;
  }
}
registerProcessor('mi', MIProcessor);
