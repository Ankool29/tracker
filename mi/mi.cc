// Pont WebAssembly vers les moteurs Plaits et Rings de Mutable Instruments
// (code MIT, github.com/pichenettes/eurorack). 8 pistes ; par piste jusqu'à
// 4 voix Plaits et une instance Rings. Rendu à 48 kHz, sortie stéréo float.
#include <cstring>
#include "plaits/dsp/voice.h"
#include "rings/dsp/part.h"
#include "rings/dsp/string_synth_part.h"
#include "rings/dsp/strummer.h"

#define EXPORT extern "C" __attribute__((visibility("default")))

static const int NT = 8, NPV = 4, MAXN = 512;
static const int IDLE = 48000 * 12;  // échantillons de silence avant mise en veille

struct PVoice {
  plaits::Voice v;
  char buf[16384];
  plaits::Patch p;
  plaits::Modulations m;
  plaits::Voice::Frame fr[12];
  int pos = 12, trig = 0, idle = IDLE;
  bool init = false, gate = false, gateMode = false;
  float vel = 1.f, aux = 0.f;
};
struct RVoice {
  rings::Part part;
  rings::StringSynthPart ss;
  rings::Strummer strummer;
  uint16_t rev[32768];
  rings::Patch patch;
  rings::PerformanceState ps;
  float in[24], out[24], aux[24];
  int pos = 24, model = 0, poly = 1, idle = IDLE, strum = 0, fx = 0;
  bool init = false;
  float vel = 1.f;
};
static PVoice pv[NT][NPV];
static RVoice rv[NT];
static float outL[NT][MAXN], outR[NT][MAXN];

static void pInit(PVoice& x) {
  if (x.init) return;
  stmlib::BufferAllocator a(x.buf, sizeof(x.buf));
  x.v.Init(&a);
  std::memset(&x.p, 0, sizeof(x.p));
  std::memset(&x.m, 0, sizeof(x.m));
  x.p.note = 48; x.p.harmonics = .5f; x.p.timbre = .5f; x.p.morph = .5f;
  x.p.engine = 8; x.p.decay = .5f; x.p.lpg_colour = .5f;
  x.m.trigger_patched = true;
  x.init = true;
}
static void rInit(RVoice& x) {
  if (x.init) return;
  std::memset(x.rev, 0, sizeof(x.rev));
  x.part.Init(x.rev);
  x.ss.Init(x.rev);
  x.strummer.Init(0.01f, 48000.f / 24);
  std::memset(&x.ps, 0, sizeof(x.ps));
  x.ps.internal_exciter = true; x.ps.internal_strum = false; x.ps.internal_note = false;
  x.ps.tonic = 0; x.ps.note = 48;
  x.patch.structure = .4f; x.patch.brightness = .6f; x.patch.damping = .6f; x.patch.position = .3f;
  std::memset(x.in, 0, sizeof(x.in));
  x.init = true;
}

EXPORT float* out_l(int t) { return outL[t]; }
EXPORT float* out_r(int t) { return outR[t]; }

// ---- Plaits ----
// k : 0 moteur, 1 harmonics, 2 timbre, 3 morph, 4 decay, 5 lpg colour, 6 mode gate, 7 aux mix,
//     8 fm amt, 9 timbre mod amt, 10 morph mod amt
EXPORT void p_set(int t, int s, int k, float v) {
  PVoice& x = pv[t][s]; pInit(x);
  switch (k) {
    case 0: x.p.engine = (int)v; break;
    case 1: x.p.harmonics = v; break;
    case 2: x.p.timbre = v; break;
    case 3: x.p.morph = v; break;
    case 4: x.p.decay = v; break;
    case 5: x.p.lpg_colour = v; break;
    case 6: x.gateMode = v > .5f; x.m.level_patched = x.gateMode; break;
    case 7: x.aux = v; break;
    case 8: x.p.frequency_modulation_amount = v; break;
    case 9: x.p.timbre_modulation_amount = v; break;
    case 10: x.p.morph_modulation_amount = v; break;
  }
}
EXPORT void p_note(int t, int s, float midi) { PVoice& x = pv[t][s]; pInit(x); x.p.note = midi; }
EXPORT void p_trig(int t, int s, float midi, float vel) {
  PVoice& x = pv[t][s]; pInit(x);
  x.p.note = midi; x.vel = vel; x.trig = 4; x.gate = true; x.idle = IDLE;
}
EXPORT void p_gate(int t, int s, int on) { PVoice& x = pv[t][s]; x.gate = on != 0; if (on) x.idle = IDLE; }

// ---- Rings ----
// k : 0 modèle (0-5 Part, 6 string synth), 1 polyphonie, 2 structure, 3 brightness, 4 damping, 5 position, 6 fx (string synth)
EXPORT void r_set(int t, int k, float v) {
  RVoice& x = rv[t]; rInit(x);
  switch (k) {
    case 0: x.model = (int)v; if (x.model < 6) x.part.set_model((rings::ResonatorModel)x.model); break;
    case 1: x.poly = (int)v; x.part.set_polyphony(x.poly); x.ss.set_polyphony(x.poly); break;
    case 2: x.patch.structure = v; break;
    case 3: x.patch.brightness = v; break;
    case 4: x.patch.damping = v; break;
    case 5: x.patch.position = v; break;
    case 6: x.fx = (int)v; x.ss.set_fx((rings::FxType)x.fx); break;
  }
}
EXPORT void r_trig(int t, float midi, float vel) { RVoice& x = rv[t]; rInit(x); x.ps.note = midi; x.vel = vel; x.strum = 1; x.idle = IDLE; }
EXPORT void r_note(int t, float midi) { RVoice& x = rv[t]; rInit(x); x.ps.note = midi; }

// ---- rendu : n échantillons de la piste t à partir de off ----
EXPORT void render(int t, int off, int n) {
  for (int i = off; i < off + n && i < MAXN; i++) { outL[t][i] = 0; outR[t][i] = 0; }
  for (int s = 0; s < NPV; s++) {
    PVoice& x = pv[t][s];
    if (!x.init || x.idle <= 0) continue;
    for (int i = off; i < off + n && i < MAXN; i++) {
      if (x.pos >= 12) {
        x.m.trigger = x.trig > 0 ? 1.f : 0.f; if (x.trig > 0) x.trig--;
        x.m.level = x.gate ? 1.f : 0.f;
        x.v.Render(x.p, x.m, x.fr, 12);
        x.pos = 0;
        if (!x.gate || !x.gateMode) x.idle -= 12;
      }
      float o = x.fr[x.pos].out / 32768.f, a = x.fr[x.pos].aux / 32768.f; x.pos++;
      float y = (o * (1.f - x.aux) + a * x.aux) * x.vel;
      outL[t][i] += y; outR[t][i] += y;
    }
  }
  RVoice& r = rv[t];
  if (r.init && r.idle > 0) {
    for (int i = off; i < off + n && i < MAXN; i++) {
      if (r.pos >= 24) {
        r.ps.strum = r.strum > 0; r.strum = 0;
        r.ps.chord = (int)(r.patch.structure * (rings::kNumChords - 1) + .5f);
        rings::Patch pa = r.patch;
        if (pa.structure > .9995f) pa.structure = .9995f;
        if (pa.damping > .9995f) pa.damping = .9995f;
        if (pa.position > .9995f) pa.position = .9995f;
        std::memset(r.in, 0, sizeof(r.in));
        if (r.model == 6) r.ss.Process(r.ps, pa, r.in, r.out, r.aux, 24);
        else r.part.Process(r.ps, pa, r.in, r.out, r.aux, 24);
        r.pos = 0; r.idle -= 24;
      }
      outL[t][i] += r.out[r.pos] * r.vel; outR[t][i] += r.aux[r.pos] * r.vel; r.pos++;
    }
  }
}
