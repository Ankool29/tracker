// Grid8 — 8 séquenceurs à grille 16x8 pour VCV Rack 2 / RackDroid.
// Reprend le séquenceur grille du Tracker de poche (Ankool29/tracker),
// lui-même calqué sur le workflow d'un séquenceur grille matériel.
// Interface pensée pour un seul doigt : Shift, Copy, Paste, Init, End
// s'arment d'un appui (Shift : double appui = verrouillé), Mute reste
// actif jusqu'au prochain appui, un appui long sur un pas le sélectionne.
#include "plugin.hpp"
#include <cstring>
#include <algorithm>
#include <functional>

static const int NS = 128, NSEQ = 8;
enum { MONO, POLY, CHORD, MULTI };
static const char* MODEN[] = {"MONO", "POLY", "CHORD", "MULTI"};
struct ScaleDef { const char* name; int n; int iv[12]; };
static const ScaleDef SCALES[] = {
	{"CHROMATIC", 12, {0,1,2,3,4,5,6,7,8,9,10,11}}, {"MAJOR", 7, {0,2,4,5,7,9,11}}, {"MINOR", 7, {0,2,3,5,7,8,10}},
	{"DORIAN", 7, {0,2,3,5,7,9,10}}, {"PHRYGIAN", 7, {0,1,3,5,7,8,10}}, {"LYDIAN", 7, {0,2,4,6,7,9,11}},
	{"MIXOLYD", 7, {0,2,4,5,7,9,10}}, {"LOCRIAN", 7, {0,1,3,5,6,8,10}}, {"HARM MIN", 7, {0,2,3,5,7,8,11}},
	{"MEL MIN", 7, {0,2,3,5,7,9,11}}, {"PENTA MAJ", 5, {0,2,4,7,9}}, {"PENTA MIN", 5, {0,3,5,7,10}}, {"BLUES", 6, {0,3,5,6,7,10}}};
static const int NSC = 13, HI = NSC;  // scale == HI : HARMON
static const int DIVT[] = {3, 4, 6, 8, 12, 16, 24, 48, 96};
static const char* DIVN[] = {"1/32", "1/16T", "1/16", "1/8T", "1/8", "1/4T", "1/4", "1/2", "1/1"};
static const int NDIV = 9;
static const char* DIRN[] = {"FWD", "REV", "PING", "RND"};
struct ChordDef { const char* name; int n; int d[5]; };
static const ChordDef CHORDS[] = {{"TRIAD", 3, {0,2,4}}, {"7TH", 4, {0,2,4,6}}, {"SUS2", 3, {0,1,4}}, {"SUS4", 3, {0,3,4}}, {"9TH", 5, {0,2,4,6,8}}, {"POWER", 2, {0,4}}};
static const int NCH = 6;
static const char* AMODE[] = {"WRAP", "CLIP", "PEND", "HOLD"};
static const char* NNAME[] = {"C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"};
static const NVGcolor SCOL[] = {nvgRGB(0x9b,0x5c,0xff), nvgRGB(0x4f,0x7b,0xff), nvgRGB(0xe0,0x7b,0xe0), nvgRGB(0xff,0xd2,0x3f),
	nvgRGB(0xff,0x8c,0x2e), nvgRGB(0xff,0x5f,0xa2), nvgRGB(0x2e,0xe6,0xd6), nvgRGB(0x5f,0xd4,0xff)};

template <typename T> static T clampi(T v, T a, T b) { return v < a ? a : v > b ? b : v; }
static std::string noteName(int n) { return std::string(NNAME[((n % 12) + 12) % 12]) + std::to_string(n / 12); }
static std::string hex2(int v) { char b[4]; snprintf(b, 4, "%02X", v & 255); return b; }

struct Step {
	int8_t n[7] = {0,0,0,0,0,0,0};
	uint8_t nn = 0;      // nombre de notes (Multi : 1 = actif)
	uint8_t v = 75;      // vélocité 1..127
	int8_t o = 0;        // octave -3..3
	uint8_t g = 50;      // gate 2..99, 100 = TIE/legato
	uint8_t t = 0;       // tie : nombre de pas liés après celui-ci
	uint8_t r = 1;       // repeats 1..15
	uint8_t p = 100;     // probabilité %
	uint8_t m = 0;       // pas muté
	int8_t a = 0;        // accumulateur : pas (intervalles)
	uint8_t am = 0, ap = 7, an = 0;
	bool has(int x) const { for (int i = 0; i < nn; i++) if (n[i] == x) return true; return false; }
	void del(int x) { int k = 0; for (int i = 0; i < nn; i++) if (n[i] != x) n[k++] = n[i]; nn = k; }
	bool isDefault() const { Step d; return !nn && v == d.v && o == d.o && g == d.g && t == d.t && r == d.r && p == d.p && !m && !a && am == d.am && ap == d.ap && an == d.an; }
};
struct Lane { int note = 48; bool mute = false; Step s[NS]; };
struct Seq {
	int mode = MONO, scale = 0, root = 0, oct = 3, scroll = 0, st = 0, en = 15, div = 2, dir = 0, sw = 50, chord = 0, inv = 0, hl = 0;
	bool mute = false;
	Step s[NS];
	Lane L[8];
};
struct PlaySt { int i = -1, pp = 1, c = 0; int acc[NS]; int8_t ad[NS]; int cur[8]; int ncur = 0;
	void reset() { i = -1; pp = 1; c = 0; std::memset(acc, 0, sizeof(acc)); std::memset(ad, 1, sizeof(ad)); ncur = 0; } };
struct Voice { bool on = false; double el = 0, len = 0, ivl = 0; int rep = 1; float volt = 0, vel = 0, pvolt = 0, pvel = 0; bool started = true; };

struct Grid8 : Module {
	enum ParamId { PARAMS_LEN };
	enum InputId { CLK_INPUT, RESET_INPUT, RUN_INPUT, INPUTS_LEN };
	enum OutputId { ENUMS(VOCT_OUTPUT, 8), ENUMS(GATE_OUTPUT, 8), ENUMS(VEL_OUTPUT, 8), CLK_OUTPUT, OUTPUTS_LEN };
	enum LightId { LIGHTS_LEN };

	Seq seqs[NSEQ];
	PlaySt ps[NSEQ];
	Voice vc[NSEQ][8];
	int pos[NSEQ];
	float bpm = 120.f;
	bool running = false, rperf = false;
	volatile bool reqStart = false, reqStop = false;
	double phase = 0, tickSamples = 1000, sr = 48000;
	long gtick = 0;
	// horloge externe
	dsp::SchmittTrigger clkTrig, rstTrig, runTrig;
	double sinceClk = 0, clkPeriod = 0, extEl = 0; int extLeft = 0;
	dsp::PulseGenerator clkOut;
	// accumulateur aléatoire simple et thread-safe pour l'audio
	uint32_t rng = 0x12345678u;
	float rnd() { rng ^= rng << 13; rng ^= rng >> 17; rng ^= rng << 5; return (rng & 0xffffff) / 16777216.f; }

	Grid8() {
		config(PARAMS_LEN, INPUTS_LEN, OUTPUTS_LEN, LIGHTS_LEN);
		configInput(CLK_INPUT, "Horloge (1 impulsion par double-croche)");
		configInput(RESET_INPUT, "Reset");
		configInput(RUN_INPUT, "Run (bascule)");
		for (int i = 0; i < 8; i++) {
			configOutput(VOCT_OUTPUT + i, string::f("Seq %d V/Oct", i + 1));
			configOutput(GATE_OUTPUT + i, string::f("Seq %d Gate", i + 1));
			configOutput(VEL_OUTPUT + i, string::f("Seq %d Vélocité", i + 1));
		}
		configOutput(CLK_OUTPUT, "Horloge (double-croches)");
		for (int i = 0; i < NSEQ; i++) { ps[i].reset(); pos[i] = -1; }
		demo();
	}

	void demo() {
		for (int i = 0; i < NSEQ; i++) seqs[i] = Seq();
		Seq& d = seqs[0]; d.mode = MULTI; d.L[0].note = 36; d.L[1].note = 38; d.L[2].note = 42;
		for (int i : {0, 4, 8, 12}) d.L[0].s[i].nn = 1;
		for (int i : {4, 12}) d.L[1].s[i].nn = 1;
		for (int i = 2; i < 16; i += 4) d.L[2].s[i].nn = 1;
		d.L[2].s[14].r = 3;
		Seq& b = seqs[1]; b.scale = 2; b.oct = 2;
		int bs[][2] = {{0,0},{3,12},{6,0},{8,3},{10,0},{11,7},{14,10}};
		for (auto& x : bs) { Step& s = b.s[x[0]]; s.n[0] = 24 + x[1]; s.nn = 1; s.g = 40; }
		Seq& c = seqs[2]; c.mode = CHORD; c.scale = 2; c.oct = 4; c.div = 4;
		int cs[][2] = {{0,48},{4,44},{8,51},{12,46}};
		for (auto& x : cs) { Step& s = c.s[x[0]]; s.n[0] = x[1]; s.nn = 1; s.t = 3; }
		Seq& h = seqs[3]; h.scale = HI; h.hl = 2; h.oct = 3;
		int hs[] = {0, 2, 3, 5, 6, 8, 10, 13}, hd[] = {0, 1, 2, 3, 2, 1, 0, 2};
		for (int j = 0; j < 8; j++) { Step& s = h.s[hs[j]]; s.n[0] = 36 + hd[j]; s.nn = 1; s.g = 35; }
		h.s[0].a = 1; h.s[0].ap = 3;
	}

	// ---- gammes, accords, harmonizer ----
	static bool isH(const Seq& s) { return s.scale >= HI; }
	int rowNote(const Seq& s, int row) const {
		if (isH(s)) return clampi(s.oct * 12 + s.scroll + (7 - row), 0, 119);
		const ScaleDef& sc = SCALES[s.scale]; int deg = s.scroll + (7 - row), L = sc.n;
		int o = (int)std::floor((double)deg / L), d = ((deg % L) + L) % L;
		return clampi(s.oct * 12 + s.root + o * 12 + sc.iv[d], 0, 119);
	}
	int scaleIndex(const Seq& s, int n, int& base) const {  // index dans la liste de la gamme, base = note de cet index
		if (isH(s)) { base = n; return n; }
		const ScaleDef& sc = SCALES[s.scale]; int best = -1, bk = 0;
		for (int o = 0; o < 10; o++) for (int j = 0; j < sc.n; j++) { int v = o * 12 + s.root + sc.iv[j]; if (v <= n && v > best) { best = v; bk = o * sc.n + j; } }
		if (best < 0) { best = s.root; bk = 0; }
		base = best; return bk;
	}
	int fromIndex(const Seq& s, int k) const {
		if (isH(s)) return k;
		const ScaleDef& sc = SCALES[s.scale]; if (k < 0) k = 0;
		return s.root + (k / sc.n) * 12 + sc.iv[k % sc.n];
	}
	int shiftIv(const Seq& s, int n, int v) const { if (!v) return n; int base; int k = scaleIndex(s, n, base); return clampi(fromIndex(s, k + v) + (n - base), 0, 119); }
	int chordNotes(const Seq& s, int n, int* out) const {
		const ChordDef& c = CHORDS[s.chord]; int base; int k = scaleIndex(s, n, base);
		for (int i = 0; i < c.n; i++) out[i] = clampi(fromIndex(s, k + c.d[i]) + (n - base) + (i < s.inv ? 12 : 0), 0, 119);
		return c.n;
	}
	const Seq* leaderOf(const Seq& s) const { const Seq& L = seqs[s.hl]; if (&L == &s || isH(L) || !(L.mode == CHORD || L.mode == POLY)) return nullptr; return &L; }
	int harmTones(const Seq& s, int& pc0, int* iv) const {
		const Seq* L = leaderOf(s);
		if (!L) { pc0 = 0; for (int i = 0; i < 12; i++) iv[i] = i; return 12; }
		const PlaySt& st = ps[s.hl];
		if (running && st.ncur > 0 && !L->mute) {
			int a[8], k = st.ncur; for (int i = 0; i < k; i++) a[i] = st.cur[i];
			std::sort(a, a + k); pc0 = ((a[0] % 12) + 12) % 12; int m = 0;
			for (int i = 0; i < k; i++) { int x = (((a[i] - a[0]) % 12) + 12) % 12; bool dup = false; for (int j = 0; j < m; j++) if (iv[j] == x) dup = true; if (!dup) iv[m++] = x; }
			std::sort(iv, iv + m); return m;
		}
		pc0 = L->root; const ScaleDef& sc = SCALES[L->scale]; for (int i = 0; i < sc.n; i++) iv[i] = sc.iv[i]; return sc.n;
	}
	int harmMap(const Seq& s, int n) const {
		int pc0, iv[12]; int k = harmTones(s, pc0, iv); int d = n - s.oct * 12;
		int q = (int)std::floor((double)d / k), r = ((d % k) + k) % k;
		return clampi(s.oct * 12 + pc0 + iv[r] + 12 * q, 0, 119);
	}
	int harmNear(const Seq& s, int n) const {
		int pc0, iv[12]; int k = harmTones(s, pc0, iv); int best = n, bd = 99;
		for (int o = -1; o <= 1; o++) for (int j = 0; j < k; j++) { int c = (n / 12 + o) * 12 + (pc0 + iv[j]) % 12, dd = std::abs(c - n); if (dd < bd) { bd = dd; best = c; } }
		return clampi(best, 0, 119);
	}
	static int accStep(const Step& x, int v, int8_t& dir) {
		int A = x.a, U = x.ap, Lo = -(int)x.an;
		if (x.am == 3) return clampi(v + A, Lo, U);
		if (x.am == 2) { int w = v + A * dir; for (int k = 0; k < 4 && (w > U || w < Lo); k++) { if (w > U) { w = 2 * U - w; dir = -dir; } if (w < Lo) { w = 2 * Lo - w; dir = -dir; } } return clampi(w, Lo, U); }
		int w = v + A;
		if (x.am == 0) { int span = U - Lo + 1; w = ((w - Lo) % span + span) % span + Lo; }
		else { if (w > U) w = Lo; else if (w < Lo) w = U; }
		return w;
	}

	// ---- transport ----
	void resetPos() { for (int i = 0; i < NSEQ; i++) { ps[i].reset(); pos[i] = -1; for (auto& v : vc[i]) v.on = false; } gtick = 0; phase = 1; }
	void nextIdx(const Seq& s, PlaySt& st) {
		int a = s.st, b = std::max(s.st, s.en);
		if (st.i < a || st.i > b) { st.i = s.dir == 1 ? b : a; return; }
		if (s.dir == 0) st.i = st.i >= b ? a : st.i + 1;
		else if (s.dir == 1) st.i = st.i <= a ? b : st.i - 1;
		else if (s.dir == 2) { if (a == b) return; st.i += st.pp; if (st.i > b) { st.i = b - 1; st.pp = -1; } if (st.i < a) { st.i = a + 1; st.pp = 1; } }
		else st.i = a + (int)(rnd() * (b - a + 1)) % (b - a + 1);
	}
	void fire(int si, int ch0, const int* notes, int k, const Step& x, double off, double sd, int nchMax) {
		if (x.m || rnd() * 100.f >= x.p) return;
		int o = x.o; int vel = x.v;
		if (rperf) { if (rnd() < .15f) return; vel = (int)(vel * (.55f + rnd() * .45f)); if (rnd() < .2f) o += rnd() < .5f ? -1 : 1; }
		int r = x.t > 0 ? 1 : x.r; double ivl = sd / r;
		double len = x.t > 0 ? (x.t + 1) * sd * .98 : x.g >= 100 ? ivl * 1.02 : std::max(.003 * sr, ivl * x.g / 100.0);
		if (r > 1) len = std::min(len, ivl * .9);
		for (int j = 0; j < k && ch0 + j < nchMax; j++) {
			Voice& v = vc[si][ch0 + j];
			v.on = true; v.el = -off; v.len = len; v.ivl = ivl; v.rep = r; v.started = false;
			v.pvolt = (clampi(notes[j] + o * 12, 0, 119) - 48) / 12.f; v.pvel = vel / 127.f * 10.f;
		}
	}
	void tick() {
		double td = tickSamples;
		int order[NSEQ], m = 0;
		for (int i = 0; i < NSEQ; i++) if ((seqs[i].mode == CHORD || seqs[i].mode == POLY) && !isH(seqs[i])) order[m++] = i;
		for (int i = 0; i < NSEQ; i++) if (!((seqs[i].mode == CHORD || seqs[i].mode == POLY) && !isH(seqs[i]))) order[m++] = i;
		if (gtick % 6 == 0) clkOut.trigger(1e-3f);
		for (int q = 0; q < NSEQ; q++) {
			int si = order[q]; Seq& s = seqs[si]; int D = DIVT[s.div];
			if (gtick % D) continue;
			PlaySt& st = ps[si]; nextIdx(s, st); pos[si] = st.i;
			double sd = D * td, off = (st.c++ % 2 == 1) ? (s.sw - 50) / 50.0 * sd * .5 : 0; if (off < 0) off = 0;
			int i = st.i;
			if (s.mode == MULTI) {
				if (s.mute) continue;
				for (int l = 0; l < 8; l++) { const Step& x = s.L[l].s[i]; if (x.nn && !s.L[l].mute) { int n = isH(s) ? harmNear(s, s.L[l].note) : s.L[l].note; fire(si, l, &n, 1, x, off, sd, 8); } }
				continue;
			}
			const Step& x = s.s[i]; if (!x.nn) continue;
			int ns[8], k = x.nn; for (int j = 0; j < k; j++) ns[j] = x.n[j];
			if (x.a && s.mode != CHORD) { int v = st.acc[i]; for (int j = 0; j < k; j++) ns[j] = shiftIv(s, ns[j], v); st.acc[i] = accStep(x, v, st.ad[i]); }
			if (s.mode == CHORD) k = chordNotes(s, ns[0], ns);
			else if (isH(s)) for (int j = 0; j < k; j++) ns[j] = harmMap(s, ns[j]);
			if (!x.m) { st.ncur = k; for (int j = 0; j < k; j++) st.cur[j] = clampi(ns[j] + x.o * 12, 0, 119); }
			if (s.mute) continue;
			if (s.mode == MONO) { for (auto& v : vc[si]) v.on = false; }
			fire(si, 0, ns, k, x, off, sd, 8);
		}
		gtick++;
	}
	int nchan(const Seq& s) const { return s.mode == MONO ? 1 : s.mode == POLY ? 7 : s.mode == CHORD ? 5 : 8; }

	void process(const ProcessArgs& args) override {
		sr = args.sampleRate;
		if (reqStart) { reqStart = false; resetPos(); running = true; }
		if (reqStop) { reqStop = false; running = false; resetPos(); }
		if (inputs[RUN_INPUT].isConnected() && runTrig.process(inputs[RUN_INPUT].getVoltage(), .1f, 1.f)) { running = !running; if (running) resetPos(); }
		if (rstTrig.process(inputs[RESET_INPUT].getVoltage(), .1f, 1.f)) resetPos();
		if (running) {
			if (inputs[CLK_INPUT].isConnected()) {
				sinceClk += 1;
				if (clkTrig.process(inputs[CLK_INPUT].getVoltage(), .1f, 1.f)) {
					if (sinceClk > 8) clkPeriod = sinceClk;
					sinceClk = 0;
					if (clkPeriod > 0) { tickSamples = clkPeriod / 6.0; bpm = (float)(60.0 * sr / (clkPeriod * 4.0)); }
					extEl = 0; extLeft = 5; tick();
				}
				else if (extLeft > 0 && clkPeriod > 0) { extEl += 1; if (extEl >= tickSamples * (6 - extLeft)) { extLeft--; tick(); } }
			}
			else {
				tickSamples = sr * 60.0 / (bpm * 24.0);
				phase += 1.0 / tickSamples;
				while (phase >= 1.0) { phase -= 1.0; tick(); }
			}
		}
		double gap = .0004 * sr;
		for (int s = 0; s < NSEQ; s++) {
			int nc = nchan(seqs[s]);
			outputs[VOCT_OUTPUT + s].setChannels(nc); outputs[GATE_OUTPUT + s].setChannels(nc); outputs[VEL_OUTPUT + s].setChannels(nc);
			for (int c = 0; c < nc; c++) {
				Voice& v = vc[s][c]; bool g = false;
				if (v.on) {
					v.el += 1;
					if (v.el >= 0) {
						if (!v.started) { v.started = true; v.volt = v.pvolt; v.vel = v.pvel; }
						int k = (int)(v.el / v.ivl);
						if (k >= v.rep && v.el >= v.len) v.on = false;
						else { double e = v.rep > 1 ? v.el - k * v.ivl : v.el; g = (k < v.rep || v.rep == 1) && e >= gap && e < v.len; }
					}
				}
				outputs[VOCT_OUTPUT + s].setVoltage(v.volt, c);
				outputs[GATE_OUTPUT + s].setVoltage(g ? 10.f : 0.f, c);
				outputs[VEL_OUTPUT + s].setVoltage(v.vel, c);
			}
		}
		outputs[CLK_OUTPUT].setVoltage(clkOut.process(args.sampleTime) ? 10.f : 0.f);
	}

	void onReset() override { demo(); resetPos(); running = false; }

	// ---- sauvegarde ----
	static json_t* stepJ(const Step& x, int i) {
		json_t* a = json_array();
		int vals[] = {i, x.nn, x.v, x.o, x.g, x.t, x.r, x.p, x.m, x.a, x.am, x.ap, x.an};
		for (int v : vals) json_array_append_new(a, json_integer(v));
		for (int j = 0; j < x.nn && j < 7; j++) json_array_append_new(a, json_integer(x.n[j]));
		return a;
	}
	static void stepFromJ(json_t* a, Step* arr) {
		if (json_array_size(a) < 13) return;
		int i = json_integer_value(json_array_get(a, 0)); if (i < 0 || i >= NS) return;
		Step& x = arr[i]; int k = 1;
		x.nn = json_integer_value(json_array_get(a, k++)); x.v = json_integer_value(json_array_get(a, k++)); x.o = json_integer_value(json_array_get(a, k++));
		x.g = json_integer_value(json_array_get(a, k++)); x.t = json_integer_value(json_array_get(a, k++)); x.r = json_integer_value(json_array_get(a, k++));
		x.p = json_integer_value(json_array_get(a, k++)); x.m = json_integer_value(json_array_get(a, k++)); x.a = json_integer_value(json_array_get(a, k++));
		x.am = json_integer_value(json_array_get(a, k++)); x.ap = json_integer_value(json_array_get(a, k++)); x.an = json_integer_value(json_array_get(a, k++));
		if (x.nn > 7) x.nn = 7;
		for (int j = 0; j < 7; j++) x.n[j] = (int)json_array_size(a) > k + j ? json_integer_value(json_array_get(a, k + j)) : 0;
	}
	json_t* dataToJson() override {
		json_t* root = json_object();
		json_object_set_new(root, "bpm", json_real(bpm));
		json_t* sa = json_array();
		for (int i = 0; i < NSEQ; i++) {
			const Seq& s = seqs[i]; json_t* o = json_object();
			int vals[] = {s.mode, s.scale, s.root, s.oct, s.scroll, s.st, s.en, s.div, s.dir, s.sw, s.chord, s.inv, s.hl, s.mute};
			json_t* cfg = json_array(); for (int v : vals) json_array_append_new(cfg, json_integer(v));
			json_object_set_new(o, "cfg", cfg);
			json_t* st = json_array(); for (int j = 0; j < NS; j++) if (!s.s[j].isDefault()) json_array_append_new(st, stepJ(s.s[j], j));
			json_object_set_new(o, "steps", st);
			json_t* la = json_array();
			for (int l = 0; l < 8; l++) {
				json_t* lo = json_object(); json_object_set_new(lo, "note", json_integer(s.L[l].note)); json_object_set_new(lo, "mute", json_boolean(s.L[l].mute));
				json_t* ls = json_array(); for (int j = 0; j < NS; j++) if (!s.L[l].s[j].isDefault()) json_array_append_new(ls, stepJ(s.L[l].s[j], j));
				json_object_set_new(lo, "steps", ls); json_array_append_new(la, lo);
			}
			json_object_set_new(o, "lanes", la); json_array_append_new(sa, o);
		}
		json_object_set_new(root, "seqs", sa);
		return root;
	}
	void dataFromJson(json_t* root) override {
		json_t* b = json_object_get(root, "bpm"); if (b) bpm = clampi((float)json_number_value(b), 20.f, 300.f);
		json_t* sa = json_object_get(root, "seqs"); if (!sa) return;
		for (int i = 0; i < NSEQ && i < (int)json_array_size(sa); i++) {
			json_t* o = json_array_get(sa, i); Seq& s = seqs[i]; s = Seq();
			json_t* cfg = json_object_get(o, "cfg");
			if (cfg && json_array_size(cfg) >= 14) {
				int* f[] = {&s.mode, &s.scale, &s.root, &s.oct, &s.scroll, &s.st, &s.en, &s.div, &s.dir, &s.sw, &s.chord, &s.inv, &s.hl};
				for (int k = 0; k < 13; k++) *f[k] = json_integer_value(json_array_get(cfg, k));
				s.mute = json_integer_value(json_array_get(cfg, 13));
				s.mode = clampi(s.mode, 0, 3); s.scale = clampi(s.scale, 0, HI); s.div = clampi(s.div, 0, NDIV - 1); s.st = clampi(s.st, 0, NS - 1); s.en = clampi(s.en, s.st, NS - 1);
				s.chord = clampi(s.chord, 0, NCH - 1); s.hl = clampi(s.hl, 0, 7); s.dir = clampi(s.dir, 0, 3);
			}
			json_t* st = json_object_get(o, "steps"); for (size_t j = 0; st && j < json_array_size(st); j++) stepFromJ(json_array_get(st, j), s.s);
			json_t* la = json_object_get(o, "lanes");
			for (int l = 0; la && l < 8 && l < (int)json_array_size(la); l++) {
				json_t* lo = json_array_get(la, l); json_t* n = json_object_get(lo, "note"); if (n) s.L[l].note = clampi((int)json_integer_value(n), 0, 119);
				s.L[l].mute = json_is_true(json_object_get(lo, "mute"));
				json_t* ls = json_object_get(lo, "steps"); for (size_t j = 0; ls && j < json_array_size(ls); j++) stepFromJ(json_array_get(ls, j), s.L[l].s);
			}
		}
	}
};

// =====================================================================
// Interface : un seul widget dessine et gère tout le panneau.
// =====================================================================
enum { K_PAD = 0, K_SEQ = 200, K_ENC = 300, K_BTN = 400 };
struct BtnDef { const char* id; const char* l; const char* s2; float x, y, w, h; };

struct Grid8Panel : Widget {
	Grid8* mod = nullptr;
	std::vector<BtnDef> btns;
	// état d'interface
	int sel = 0, lane = 0, page = 0, menu = 0, ed = 0;  // menu : 0 aucun,1 setup,2 track,3 gen,4 rnd ; ed : 0,'v','g','r'
	int spg = 0; bool scr = false, follow = false;
	bool shift = false, shiftLock = false, muteMode = false, initArm = false, endArm = false, copyArm = false, pasteArm = false;
	struct Held { int page, col, row; };
	std::vector<Held> held;
	std::vector<std::pair<int, std::string>> undoStack, redoStack;
	std::string clip; bool clipMulti = false; Seq seqClip; bool hasSeqClip = false;
	int gk = 4, gn = 16, grot = 0; int rbias = 0, rrang = 12, rrand = 25, rden = 70;
	float ang[4] = {0, 0, 0, 0};
	std::string msg; double msgT = 0;
	// geste en cours
	int down = -1; double downT = 0; float acc = 0; bool moved = false, longDone = false;
	double lastTap[64] = {0};

	Grid8Panel() {
		// colonnes de boutons (mm) — même disposition que le Tracker de poche en paysage
		const float y0 = 46, H = 78;
		auto add = [&](const char* id, const char* l, const char* s2, float x, float y, float w, float h) { btns.push_back({id, l, s2, x, y, w, h}); };
		const char* lc[][3] = {{"back", "Back", "config"}, {"arr", "Arrgr", ""}, {"kbd", "Keyb", "preview"}, {"arp", "Arp", "hold"}, {"shift", "Shift", ""}};
		for (int i = 0; i < 5; i++) add(lc[i][0], lc[i][1], lc[i][2], 3, y0 + i * H / 5, 14, H / 5 - 2);
		const char* rc[][3] = {{"perf", "Perf", "project"}, {"mod", "Mod", "ext mod"}, {"gen", "Gen", "euclid"}, {"flow", "Flow", "groove"}, {"mute", "Mute", "latch"}};
		for (int i = 0; i < 5; i++) add(rc[i][0], rc[i][1], rc[i][2], 75, y0 + i * H / 5, 14, H / 5 - 2);
		const char* mc[][3][3] = {
			{{"load", "Load", ""}, {"copy", "Copy", "dupl"}, {"undo", "Undo", "redo"}},
			{{"save", "Save", ""}, {"paste", "Paste", "clear"}, {"rand", "Rand", "gen"}},
			{{"init", "Init", "x2"}, {"bpage", "Page", "expand"}, {"lfo", "LFO", "condense"}},
			{{"end", "End", "/2"}, {"track", "Track", "follow"}, {"step", "Step", "chord"}}};
		float rh = H / 6;
		for (int r = 0; r < 4; r++) for (int c = 0; c < 3; c++) add(mc[r][c][0], mc[r][c][1], mc[r][c][2], 19 + c * 18.3f, y0 + r * rh, 17, rh - 2);
		const char* pg[][3] = {{"p0", "16", "<"}, {"p1", "32", "^"}, {"p2", "48", "v"}, {"p3", "64", ">"}};
		for (int c = 0; c < 4; c++) add(pg[c][0], pg[c][1], pg[c][2], 19 + c * 13.7f, y0 + 4 * rh, 12.7f, rh - 2);
		const char* tr[][3] = {{"stop", "Stop", "sync"}, {"rec", "Rec", ""}, {"play", "Play", "tap"}};
		for (int c = 0; c < 3; c++) add(tr[c][0], tr[c][1], tr[c][2], 19 + c * 18.3f, y0 + 5 * rh, 17, rh - 2);
	}

	// ---- géométrie (mm) ----
	static Rect padR(int col, int row) { return Rect(Vec(107 + col * 11.f, 6 + row * 11.f), Vec(10, 10)); }
	static Rect seqR(int i) { return Rect(Vec(94, 6 + i * 11.f), Vec(10, 10)); }
	static Vec encC(int i) { return Vec(14 + i * 22.f, 37); }
	int hit(Vec mm) {
		for (int r = 0; r < 8; r++) for (int c = 0; c < 16; c++) if (padR(c, r).contains(mm)) return K_PAD + r * 16 + c;
		for (int i = 0; i < 8; i++) if (seqR(i).contains(mm)) return K_SEQ + i;
		for (int i = 0; i < 4; i++) if (mm.minus(encC(i)).norm() < 7) return K_ENC + i;
		for (size_t i = 0; i < btns.size(); i++) { const BtnDef& b = btns[i]; if (Rect(Vec(b.x, b.y), Vec(b.w, b.h)).contains(mm)) return K_BTN + (int)i; }
		return -1;
	}
	static Vec toMM(Vec px) { return px.div(mm2px(Vec(1, 1))); }

	Seq& cur() { return mod->seqs[sel]; }
	bool sh() { return shift || shiftLock; }
	void toast(const std::string& s) { msg = s; msgT = system::getTime(); }
	bool dbl(int k) { double n = system::getTime(); bool d = n - lastTap[k] < .32; lastTap[k] = d ? 0 : n; return d; }
	void endShift() { if (!shiftLock) shift = false; }
	Step* stepAt(Seq& s, int step, int row) { return s.mode == MULTI ? &s.L[row].s[step] : &s.s[step]; }
	Step* lanesOf(Seq& s) { return s.mode == MULTI ? s.L[lane].s : s.s; }
	static bool act(const Seq& s, const Step& x) { return x.nn > 0; }
	void pushUndo() {
		std::string d((const char*)&cur(), sizeof(Seq));
		undoStack.push_back({sel, d}); if (undoStack.size() > 15) undoStack.erase(undoStack.begin()); redoStack.clear();
	}
	void undo(bool redo) {
		auto& A = redo ? redoStack : undoStack; auto& B = redo ? undoStack : redoStack;
		if (A.empty()) { toast(redo ? "RIEN A RETABLIR" : "RIEN A ANNULER"); return; }
		auto u = A.back(); A.pop_back();
		B.push_back({u.first, std::string((const char*)&mod->seqs[u.first], sizeof(Seq))});
		std::memcpy((void*)&mod->seqs[u.first], u.second.data(), sizeof(Seq)); sel = u.first; toast(redo ? "REDO" : "UNDO");
	}
	int tieOwner(Step* arr, int step, int note, bool multi) {
		for (int j = step - 1; j >= 0 && step - j <= 64; j--) { Step& x = arr[j]; if (x.t > 0 && j + x.t >= step && (multi || x.has(note))) return j; }
		return -1;
	}

	// ---- actions grille ----
	void padTap(int row, int col) {
		Seq& s = cur(); int step = page * 16 + col; bool M = s.mode == MULTI;
		if (muteMode) { pushUndo(); if (col == 0 && page == 0 && !M) s.mute = !s.mute; else if (col == 0 && M) s.L[row].mute = !s.L[row].mute; else { Step* x = stepAt(s, step, row); x->m = !x->m; } return; }
		if (initArm) { s.st = std::min(step, s.en); initArm = false; toast("INIT " + std::to_string(s.st + 1)); return; }
		if (endArm) { s.en = std::max(step, s.st); endArm = false; toast("END " + std::to_string(s.en + 1)); return; }
		if (copyArm) { copyArm = false; clipMulti = M; clip.clear(); if (M) for (int l = 0; l < 8; l++) clip += std::string((const char*)&s.L[l].s[step], sizeof(Step)); else clip = std::string((const char*)&s.s[step], sizeof(Step)); toast("PAS " + std::to_string(step + 1) + " COPIE"); return; }
		if (pasteArm) { pasteArm = false; if (clip.empty() || clipMulti != M) { toast("RIEN A COLLER"); return; } pushUndo(); if (M) for (int l = 0; l < 8; l++) std::memcpy((void*)&s.L[l].s[step], clip.data() + l * sizeof(Step), sizeof(Step)); else std::memcpy((void*)&s.s[step], clip.data(), sizeof(Step)); toast("COLLE"); return; }
		if (ed) { pushUndo(); Step* x = stepAt(s, step, M ? lane : 0); int lv = 8 - row; if (ed == 'v') x->v = clampi(lv * 16 - 1, 1, 127); else if (ed == 'g') x->g = lv == 8 ? 99 : (int)(lv * 12.5f); else x->r = lv; return; }
		// tie : un pas sélectionné (appui long) puis un pas plus loin sur la même rangée
		for (size_t h = 0; h < held.size(); h++) {
			Held& hp = held[h];
			if (hp.row == row && hp.page * 16 + hp.col < step) {
				pushUndo(); int first = hp.page * 16 + hp.col; Step* x = stepAt(s, first, row);
				if (!x->nn) { x->nn = 1; if (!M) x->n[0] = mod->rowNote(s, row); }
				x->t = step - first;
				for (int j = first + 1; j <= step; j++) { Step* y = stepAt(s, j, row); if (M) y->nn = 0; else y->nn = 0; }
				held.clear(); toast("TIE " + std::to_string(first + 1) + ">" + std::to_string(step + 1)); return;
			}
			if (hp.row == row && hp.page == page && hp.col == col) { held.erase(held.begin() + h); return; }
		}
		held.clear();
		pushUndo();
		if (M) {
			lane = row; Step* arr = s.L[row].s; Step& x = arr[step]; int ow = tieOwner(arr, step, 0, true);
			if (ow >= 0 && !x.nn) arr[ow].t = step - ow - 1;
			x.nn = x.nn ? 0 : 1; x.t = 0; return;
		}
		int n = mod->rowNote(s, row); Step& x = s.s[step]; int ow = tieOwner(s.s, step, n, false);
		if (ow >= 0 && !x.has(n)) s.s[ow].t = step - ow - 1;
		if (s.mode == POLY) { if (x.has(n)) x.del(n); else if (x.nn < 7) x.n[x.nn++] = n; }
		else { if (x.nn && x.n[0] == n) x.nn = 0; else { x.n[0] = n; x.nn = 1; } }
		if (!x.nn) x.t = 0;
	}
	void padLong(int row, int col) {
		Seq& s = cur(); if (s.mode == MULTI) lane = row;
		held.push_back({page, col, row}); spg = 0;
	}
	void seqTap(int i) {
		if (copyArm) { copyArm = false; seqClip = mod->seqs[i]; hasSeqClip = true; toast("SEQ " + std::to_string(i + 1) + " COPIEE"); return; }
		if (pasteArm) { pasteArm = false; if (!hasSeqClip) { toast("RIEN A COLLER"); return; } sel = i; pushUndo(); mod->seqs[i] = seqClip; toast("COLLE DANS SEQ " + std::to_string(i + 1)); return; }
		if (muteMode && !sh()) { mod->seqs[i].mute = !mod->seqs[i].mute; return; }
		if (sel != i) { sel = i; lane = 0; ed = 0; held.clear(); }
		if (sh()) { menu = 1; endShift(); }
	}
	// ---- menus (4 paramètres sur les 4 encodeurs) ----
	struct PM { std::string l, v; std::function<void(int)> step; std::function<void()> tap; };
	std::vector<PM> menuItems() {
		std::vector<PM> m; Seq& s = cur(); Grid8* M = mod;
		auto none = PM{"-", "", [](int) {}, nullptr};
		if (menu == 1) {
			m.push_back({"Mode", MODEN[s.mode], [&s](int d) { s.mode = (s.mode + d + 4) % 4; }, nullptr});
			if (s.mode == MULTI) {
				Lane& L = s.L[lane];
				m.push_back({"Trck", std::to_string(lane + 1), [this](int d) { lane = clampi(lane + d, 0, 7); }, nullptr});
				m.push_back({"Note", noteName(L.note), [&L](int d) { L.note = clampi(L.note + d, 0, 119); }, nullptr});
				m.push_back(none);
			}
			else if (s.mode == CHORD) {
				m.push_back({"Chrd", CHORDS[s.chord].name, [&s](int d) { s.chord = (s.chord + d + NCH) % NCH; }, nullptr});
				m.push_back({"Inv", std::to_string(s.inv), [&s](int d) { s.inv = clampi(s.inv + d, 0, 3); }, nullptr});
				m.push_back(none);
			}
			else { m.push_back(none); m.push_back(none); m.push_back(none); }
		}
		else if (menu == 2) {
			m.push_back({"Dir", DIRN[s.dir], [&s](int d) { s.dir = (s.dir + d + 4) % 4; }, nullptr});
			m.push_back({"Div", DIVN[s.div], [&s](int d) { s.div = clampi(s.div + d, 0, NDIV - 1); }, nullptr});
			m.push_back({"Init", std::to_string(s.st + 1), [&s](int d) { s.st = clampi(s.st + d, 0, s.en); }, nullptr});
			m.push_back({"End", std::to_string(s.en + 1), [&s](int d) { s.en = clampi(s.en + d, s.st, NS - 1); }, nullptr});
		}
		else if (menu == 3) {
			m.push_back({"Puls", std::to_string(gk), [this](int d) { gk = clampi(gk + d, 0, gn); applyEuc(); }, nullptr});
			m.push_back({"Stps", std::to_string(gn), [this](int d) { gn = clampi(gn + d, 1, 64); gk = std::min(gk, gn); applyEuc(); }, nullptr});
			m.push_back({"Rot", std::to_string(grot), [this](int d) { grot = ((grot + d) % gn + gn) % gn; applyEuc(); }, nullptr});
			m.push_back({"Trck", s.mode == MULTI ? std::to_string(lane + 1) : "-", [this, &s](int d) { if (s.mode == MULTI) lane = clampi(lane + d, 0, 7); }, nullptr});
		}
		else if (menu == 4) {
			m.push_back({"Bias", (rbias > 0 ? "+" : "") + std::to_string(rbias), [this](int d) { rbias = clampi(rbias + d, -10, 10); }, nullptr});
			m.push_back({"Rang", "+" + std::to_string(rrang) + "iv", [this](int d) { rrang = clampi(rrang + d, 0, 24); }, nullptr});
			m.push_back({"Rand", std::to_string(rrand) + "%", [this](int d) { rrand = clampi(rrand + d * 5, 0, 100); }, nullptr});
			m.push_back({"Den", std::to_string(rden) + "%", [this](int d) { rden = clampi(rden + d * 5, 1, 100); }, [this]() { randGen(); toast("PATTERN GENERE"); }});
		}
		(void)M;
		return m;
	}
	void applyEuc() {
		Seq& s = cur(); bool M = s.mode == MULTI; Step* arr = lanesOf(s); int base = M ? 0 : mod->rowNote(s, 7); pushUndo();
		for (int i = 0; i < gn && s.st + i < NS; i++) {
			int j = (i + grot) % gn; bool on = gk > 0 && (j == 0 || (j * gk) / gn != ((j - 1) * gk) / gn);
			Step& x = arr[s.st + i];
			if (M) x.nn = on; else if (on) { if (!x.nn) { x.nn = 1; x.n[0] = base; } } else x.nn = 0;
		}
		s.en = std::min(NS - 1, s.st + gn - 1);
	}
	void randGen() {
		Seq& s = cur(); Step* arr = lanesOf(s); pushUndo(); int base; int k0 = mod->scaleIndex(s, s.oct * 12 + s.root, base) + rbias; int c = k0;
		for (int i = s.st; i <= s.en; i++) {
			Step& x = arr[i]; x.t = 0;
			if (random::uniform() * 100 >= rden) { x.nn = 0; continue; }
			if (s.mode == MULTI) { x.nn = 1; continue; }
			if (random::uniform() * 100 < rrand) c = k0 + (int)std::round((random::uniform() * 2 - 1) * rrang);
			x.n[0] = clampi(mod->fromIndex(s, std::max(0, c)), 0, 119); x.nn = 1;
			if (s.mode == POLY && random::uniform() < .3f) { x.n[1] = clampi(mod->fromIndex(s, std::max(0, c + 2)), 0, 119); x.nn = 2; }
			if (random::uniform() < .1f && i < s.en) x.t = 1;
		}
	}
	void moveSeq(char d) {
		Seq& s = cur(); pushUndo();
		if (d == 'l' || d == 'r') {
			int dd = d == 'r' ? 1 : -1, n = s.en - s.st + 1;
			auto rot = [&](Step* a) { std::vector<Step> seg(a + s.st, a + s.en + 1); for (int i = 0; i < n; i++) a[s.st + ((i + dd) % n + n) % n] = seg[i]; };
			if (s.mode == MULTI) for (int l = 0; l < 8; l++) rot(s.L[l].s); else rot(s.s);
		}
		else if (s.mode != MULTI) {
			int dd = d == 'u' ? 1 : -1;
			for (int i = 0; i < NS; i++) for (int j = 0; j < s.s[i].nn; j++) s.s[i].n[j] = mod->shiftIv(s, s.s[i].n[j], dd);
		}
	}
	void divMul(float f) { Seq& s = cur(); int t = (int)(DIVT[s.div] * f); for (int j = 0; j < NDIV; j++) if (DIVT[j] == t) { s.div = j; toast(std::string("DIV ") + DIVN[j]); return; } }

	// ---- encodeurs ----
	void encTurn(int e, int d) {
		Seq& s = cur(); ang[e] += d * 0.3f;
		if (menu) { auto m = menuItems(); if (e < (int)m.size() && m[e].step) m[e].step(d); return; }
		if (!held.empty()) {
			for (auto& h : held) {
				Step* x = stepAt(s, h.page * 16 + h.col, h.row);
				if (spg == 1) { if (e == 0) x->r = clampi(x->r + d, 1, 15); }
				else if (spg == 2) { if (e == 0) x->a = clampi(x->a + d, -24, 24); else if (e == 1) x->am = (x->am + d + 4) % 4; else if (e == 2) x->ap = clampi(x->ap + d, 0, 24); else x->an = clampi(x->an + d, 0, 24); }
				else if (e == 0) x->v = clampi(x->v + d * 2, 1, 127); else if (e == 1) x->o = clampi(x->o + d, -3, 3); else if (e == 2) x->g = clampi(x->g + d * 2, 2, 100); else x->p = clampi(x->p + d * 5, 0, 100);
			}
			return;
		}
		if (sh()) {
			if (e == 0) mod->bpm = clampi(mod->bpm + d, 20.f, 300.f);
			else if (e == 1) s.sw = clampi(s.sw + d, 10, 90);
			else if (e == 2) s.scale = (s.scale + d + HI + 1) % (HI + 1);
			else if (Grid8::isH(s)) s.hl = (s.hl + d + 8) % 8; else s.root = (s.root + d + 12) % 12;
			return;
		}
		Step* arr = lanesOf(s);
		for (int i = s.st; i <= s.en; i++) {
			Step& x = arr[i]; if (!x.nn) continue;
			if (e == 0) x.v = clampi(x.v + d * 2, 1, 127);
			else if (e == 2) { if (x.g < 100) x.g = clampi(x.g + d * 2, 2, 99); }
			else if (e == 3) x.r = clampi(x.r + d, 1, 15);
		}
		if (e == 1) { if (s.mode == MULTI) s.L[lane].note = clampi(s.L[lane].note + d, 0, 119); else if (scr) s.scroll = clampi(s.scroll + d, -24, 48); else s.oct = clampi(s.oct + d, 0, 8); }
	}
	void encTap(int e) {
		Seq& s = cur();
		if (menu) { auto m = menuItems(); if (e < (int)m.size() && m[e].tap) m[e].tap(); return; }
		if (sh()) { if (e == 0) mod->bpm = 80; else if (e == 1) s.sw = 50; else if (e == 2) s.scale = 0; else s.root = 0; toast("RESET"); endShift(); return; }
		if (!held.empty()) { if (e == 0) { for (auto& h : held) { Step* x = stepAt(s, h.page * 16 + h.col, h.row); x->m = !x->m; } toast("MUTE PAS"); } return; }
		if (e == 1) { if (s.mode != MULTI) { scr = !scr; toast(scr ? "OCT : DEFILEMENT" : "OCT : OCTAVE"); } return; }
		int k = e == 0 ? 'v' : e == 2 ? 'g' : 'r'; ed = ed == k ? 0 : k;
	}
	// ---- boutons ----
	void btn(const std::string& id, int bi) {
		Seq& s = cur();
		if (!held.empty() && (id == "shift" || id == "bpage" || (id[0] == 'p' && id.size() == 2))) { spg = (spg + 1) % 3; return; }
		if (id == "shift") { if (dbl(bi)) { shiftLock = !shiftLock; shift = false; toast(shiftLock ? "SHIFT VERROUILLE" : "SHIFT LIBRE"); } else shift = !shift; return; }
		bool S = sh(); if (id != "shift") endShift();
		if (id == "back") { if (dbl(bi) || !(menu || ed || !held.empty())) { menu = 0; ed = 0; scr = false; held.clear(); } else if (!held.empty()) held.clear(); else if (menu) menu = 0; else ed = 0; }
		else if (id == "undo") undo(S);
		else if (id == "copy") { if (S) { pushUndo(); int a = s.st, n = s.en - s.st + 1; if (s.en + n >= NS) { toast("PLUS DE PLACE"); return; } auto dup = [&](Step* arr) { for (int i = 0; i < n; i++) arr[s.en + 1 + i] = arr[a + i]; }; if (s.mode == MULTI) for (int l = 0; l < 8; l++) dup(s.L[l].s); else dup(s.s); s.en += n; toast("DUPLIQUE"); } else { copyArm = !copyArm; pasteArm = false; } }
		else if (id == "paste") { if (S) { pushUndo(); for (int i = 0; i < NS; i++) { s.s[i] = Step(); for (int l = 0; l < 8; l++) s.L[l].s[i] = Step(); } toast("SEQ EFFACEE"); } else { pasteArm = !pasteArm; copyArm = false; } }
		else if (id == "rand") { if (S) menu = menu == 4 ? 0 : 4; else { mod->rperf = !mod->rperf; toast(mod->rperf ? "RANDOM PERFORM ON" : "RANDOM PERFORM OFF"); } }
		else if (id == "init") { if (S) divMul(.5f); else { initArm = !initArm; endArm = false; } }
		else if (id == "end") { if (S) divMul(2); else { endArm = !endArm; initArm = false; } }
		else if (id == "track") { if (S) { follow = !follow; toast(follow ? "FOLLOW ON" : "FOLLOW OFF"); } else menu = menu == 2 ? 0 : 2; }
		else if (id == "gen") menu = menu == 3 ? 0 : 3;
		else if (id == "mute") muteMode = !muteMode;
		else if (id == "stop") { mod->reqStop = true; }
		else if (id == "play") { if (S) { tapTempo(); } else if (!mod->running) mod->reqStart = true; }
		else if (id == "bpage") { if (menu) toast("1 PAGE"); else toast(S ? "EXPAND : A VENIR" : "PAS DE PAGE"); }
		else if (id.size() == 2 && id[0] == 'p') {
			int p = id[1] - '0';
			if (initArm) { s.st = std::min(p * 16, s.en); initArm = false; toast("INIT " + std::to_string(s.st + 1)); }
			else if (endArm) { s.en = std::max(p * 16 + 15, s.st); endArm = false; toast("END " + std::to_string(s.en + 1)); }
			else if (S) moveSeq("ludr"[p] == 'l' ? 'l' : (p == 1 ? 'u' : p == 2 ? 'd' : 'r'));
			else if (dbl(bi) && page == p) page = p + 4; else page = p;
		}
		else toast(std::string(btns[bi].l) + " : A VENIR");
	}
	std::vector<double> taps;
	void tapTempo() {
		double n = system::getTime(); std::vector<double> k; for (double t : taps) if (n - t < 2) k.push_back(t); k.push_back(n); taps = k;
		if (taps.size() > 1) { double iv = (taps.back() - taps.front()) / (taps.size() - 1); mod->bpm = clampi((float)(60.0 / iv), 20.f, 300.f); toast("TAP " + std::to_string((int)mod->bpm) + " BPM"); }
	}

	// ---- événements ----
	// Seules les commandes consomment le toucher : le reste du panneau sert
	// toujours à déplacer le module. L'appui long de RackDroid (clic droit à
	// 0,6 s) est absorbé sur les commandes pour ne pas ouvrir le menu.
	void onButton(const ButtonEvent& e) override {
		if (!mod) return;
		int h = hit(toMM(e.pos)); if (h < 0) return;
		if (e.button == GLFW_MOUSE_BUTTON_RIGHT) { e.consume(this); return; }
		if (e.button == GLFW_MOUSE_BUTTON_LEFT && e.action == GLFW_PRESS) { down = h; downT = system::getTime(); acc = 0; moved = false; longDone = false; e.consume(this); }
	}
	void onDragMove(const DragMoveEvent& e) override {
		if (!mod || down < K_ENC || down >= K_BTN) return;
		acc += -e.mouseDelta.y + e.mouseDelta.x;
		if (std::fabs(acc) > 4) moved = true;
		while (acc >= 8) { acc -= 8; encTurn(down - K_ENC, 1); }
		while (acc <= -8) { acc += 8; encTurn(down - K_ENC, -1); }
	}
	void onDragEnd(const DragEndEvent& e) override {
		if (!mod || down < 0) { down = -1; return; }
		int d = down; down = -1;
		if (longDone) return;
		if (d < K_SEQ) padTap(d / 16, d % 16);
		else if (d < K_ENC) seqTap(d - K_SEQ);
		else if (d < K_BTN) { if (!moved) encTap(d - K_ENC); }
		else btn(btns[d - K_BTN].id, d - K_BTN);
	}
	void step() override {
		Widget::step();
		if (mod && down >= 0 && down < K_SEQ && !longDone && system::getTime() - downT > .35) { longDone = true; padLong(down / 16, down % 16); }
		if (mod && follow && mod->running && mod->pos[sel] >= 0) page = mod->pos[sel] / 16;
		if (!msg.empty() && system::getTime() - msgT > 1.6) msg.clear();
	}

	// ---- dessin ----
	void rrect(NVGcontext* vg, Rect r, float rad, NVGcolor c) { Rect p(mm2px(r.pos), mm2px(r.size)); nvgBeginPath(vg); nvgRoundedRect(vg, p.pos.x, p.pos.y, p.size.x, p.size.y, mm2px(rad)); nvgFillColor(vg, c); nvgFill(vg); }
	void text(NVGcontext* vg, int font, float x, float y, float size, NVGcolor c, const std::string& s, int align = NVG_ALIGN_CENTER | NVG_ALIGN_MIDDLE) {
		if (font < 0) return; nvgFontFaceId(vg, font); nvgFontSize(vg, mm2px(size)); nvgFillColor(vg, c); nvgTextAlign(vg, align);
		Vec p = mm2px(Vec(x, y)); nvgText(vg, p.x, p.y, s.c_str(), nullptr);
	}
	int fontId() { std::shared_ptr<window::Font> f = APP->window->loadFont(asset::system("res/fonts/ShareTechMono-Regular.ttf")); return f ? f->handle : -1; }

	void draw(const DrawArgs& args) override {
		NVGcontext* vg = args.vg; int f = fontId();
		// étiquettes des prises
		const char* ol[] = {"V/OCT", "GATE", "VEL"};
		for (int k = 0; k < 3; k++) text(vg, f, 292 + k * 11, 99.5f, 2.3f, nvgRGB(0x9a, 0xa1, 0xb0), ol[k]);
		const char* il[] = {"CLK", "RESET", "RUN", "CLK OUT"};
		for (int k = 0; k < 4; k++) text(vg, f, 120 + k * 22, 118.5f, 2.3f, nvgRGB(0x9a, 0xa1, 0xb0), il[k]);
		text(vg, f, 207, 108, 5.5f, nvgRGB(0xd6, 0xda, 0xe3), "GRID8", NVG_ALIGN_LEFT | NVG_ALIGN_MIDDLE);
		text(vg, f, 207, 115, 2.4f, nvgRGB(0x5f, 0x66, 0x76), "8 x seq  Ankool29", NVG_ALIGN_LEFT | NVG_ALIGN_MIDDLE);
		for (int i = 0; i < 8; i++) text(vg, f, 289, 11 + i * 11, 2.4f, SCOL[i], std::to_string(i + 1), NVG_ALIGN_RIGHT | NVG_ALIGN_MIDDLE);
		// encodeurs
		for (int i = 0; i < 4; i++) {
			Vec c = mm2px(encC(i)); nvgBeginPath(vg); nvgCircle(vg, c.x, c.y, mm2px(5.2f)); nvgFillColor(vg, nvgRGB(0x2a, 0x2e, 0x36)); nvgFill(vg);
			nvgBeginPath(vg); nvgCircle(vg, c.x, c.y, mm2px(4.4f)); nvgFillColor(vg, nvgRGB(0x3a, 0x3f, 0x49)); nvgFill(vg);
			float a = ang[i]; nvgBeginPath(vg); nvgMoveTo(vg, c.x + std::sin(a) * mm2px(1.2f), c.y - std::cos(a) * mm2px(1.2f)); nvgLineTo(vg, c.x + std::sin(a) * mm2px(4), c.y - std::cos(a) * mm2px(4));
			nvgStrokeColor(vg, nvgRGB(0xe9, 0xed, 0xf5)); nvgStrokeWidth(vg, mm2px(.7f)); nvgStroke(vg);
		}
		Widget::draw(args);
	}
	void drawLayer(const DrawArgs& args, int layer) override {
		if (layer == 1) drawLive(args);
		Widget::drawLayer(args, layer);
	}
	bool btnOn(const std::string& id) {
		Seq& s = cur(); (void)s;
		if (id == "shift") return sh(); if (id == "mute") return muteMode; if (id == "track") return menu == 2 || follow; if (id == "gen") return menu == 3;
		if (id == "rand") return mod->rperf || menu == 4; if (id == "init") return initArm; if (id == "end") return endArm; if (id == "copy") return copyArm; if (id == "paste") return pasteArm;
		if (id == "play") return mod->running; if (id.size() == 2 && id[0] == 'p') return page % 4 == id[1] - '0';
		return false;
	}
	void drawLive(const DrawArgs& args) {
		NVGcontext* vg = args.vg; int f = fontId();
		if (!mod) { text(vg, f, 46, 17, 4, nvgRGB(0x3d, 0xf2, 0xb0), "GRID8"); return; }
		Seq& s = cur(); bool M = s.mode == MULTI; int pos = mod->running ? mod->pos[sel] : -1;
		NVGcolor sc = SCOL[sel];
		// grille
		int top = M ? 0 : mod->rowNote(s, 0), bot = M ? 0 : mod->rowNote(s, 7);
		int pc0 = 0, iv[12]; int hk = Grid8::isH(s) ? mod->harmTones(s, pc0, iv) : 0;
		for (int r = 0; r < 8; r++) for (int c = 0; c < 16; c++) {
			int step = page * 16 + c; NVGcolor col = (c % 4 == 0) ? nvgRGB(0x23, 0x27, 0x2f) : nvgRGB(0x18, 0x1b, 0x21);
			bool out = step < s.st || step > s.en;
			if (ed) {
				Step* x = stepAt(s, step, M ? lane : 0); int lv = ed == 'v' ? (x->v + 15) / 16 : ed == 'g' ? (int)std::ceil(x->g / 12.5f) : std::min(8, (int)x->r);
				if (x->nn && 8 - r <= lv) col = sc;
			}
			else if (M) {
				Lane& L = s.L[r]; Step& x = L.s[step];
				bool ti = false; for (int j = step - 1; j >= 0 && step - j <= 64; j--) if (L.s[j].nn && L.s[j].t > 0 && j + L.s[j].t >= step) { ti = true; break; }
				if (x.nn) col = x.m ? nvgRGB(0x4a, 0x2f, 0x6b) : sc; else if (ti) col = nvgRGB(0xc9, 0xce, 0xd8);
				if (L.mute) col.a = .35f;
			}
			else {
				int n = mod->rowNote(s, r); Step& x = s.s[step];
				bool root = Grid8::isH(s) ? ((n - s.oct * 12) % std::max(1, hk) == 0) : (((n - s.root) % 12 + 12) % 12 == 0);
				if (root && !x.has(n)) col = nvgRGB(0x2c, 0x30, 0x38);
				int ow = tieOwner(s.s, step, n, false);
				if (x.has(n)) col = x.m ? nvgRGB(0x4a, 0x2f, 0x6b) : sc; else if (ow >= 0) col = nvgRGB(0xc9, 0xce, 0xd8);
			}
			if (muteMode && c == 0) col = nvgRGB(0x5a, 0x5f, 0x68);
			if (out) col.a *= .35f;
			Rect pr = padR(c, r); rrect(vg, pr, .8f, col);
			if (!M && !ed) {
				Step& x = s.s[step]; int n = mod->rowNote(s, r);
				if (r == 0) for (int j = 0; j < x.nn; j++) if (x.n[j] > top) { rrect(vg, Rect(pr.pos, Vec(10, .8f)), .2f, nvgRGB(0xff, 0xff, 0xff)); break; }
				if (r == 7) for (int j = 0; j < x.nn; j++) if (x.n[j] < bot) { rrect(vg, Rect(pr.pos.plus(Vec(0, 9.2f)), Vec(10, .8f)), .2f, nvgRGB(0xff, 0x4d, 0x4d)); break; }
				if (x.a && x.has(n)) { Vec cc = mm2px(pr.pos.plus(Vec(8.3f, 1.7f))); nvgBeginPath(vg); nvgCircle(vg, cc.x, cc.y, mm2px(.8f)); nvgFillColor(vg, nvgRGB(255, 255, 255)); nvgFill(vg); }
			}
			bool hd = false; for (auto& h : held) if (h.page == page && h.col == c && h.row == r) hd = true;
			if (step == pos || hd) { Rect p(mm2px(pr.pos), mm2px(pr.size)); nvgBeginPath(vg); nvgRoundedRect(vg, p.pos.x + 1, p.pos.y + 1, p.size.x - 2, p.size.y - 2, mm2px(.8f)); nvgStrokeColor(vg, hd ? nvgRGB(0xff, 0xcf, 0x5c) : nvgRGB(255, 255, 255)); nvgStrokeWidth(vg, 2); nvgStroke(vg); }
		}
		// boutons séquenceurs
		for (int i = 0; i < 8; i++) {
			Rect r = seqR(i); NVGcolor c = i == sel ? nvgRGB(0xe9, 0xed, 0xf5) : nvgRGB(0x23, 0x27, 0x2f);
			if (mod->seqs[i].mute) c.a = .35f; rrect(vg, r, 1, c); rrect(vg, Rect(r.pos, Vec(1.2f, 10)), .4f, SCOL[i]);
			text(vg, f, r.pos.x + 5.6f, r.pos.y + 5, 3.4f, i == sel ? nvgRGB(0x07, 0x08, 0x0a) : nvgRGB(0x9a, 0xa1, 0xb0), std::to_string(i + 1));
		}
		// boutons de fonction
		for (auto& b : btns) {
			bool on = btnOn(b.id), shb = std::string(b.id) == "shift";
			rrect(vg, Rect(Vec(b.x, b.y), Vec(b.w, b.h)), 1, on ? nvgRGB(0xe9, 0xed, 0xf5) : shb ? nvgRGB(0x0e, 0x5a, 0x63) : nvgRGB(0x23, 0x27, 0x2f));
			bool has2 = b.s2[0] != 0;
			text(vg, f, b.x + b.w / 2, b.y + b.h / 2 - (has2 ? 1.3f : 0), 2.9f, on ? nvgRGB(0x07, 0x08, 0x0a) : nvgRGB(0xd6, 0xda, 0xe3), b.l);
			if (has2) text(vg, f, b.x + b.w / 2, b.y + b.h / 2 + 2.2f, 2.1f, on ? nvgRGB(0x0e, 0x5a, 0x63) : nvgRGB(0x2e, 0xe6, 0xd6), b.s2);
		}
		// écran
		rrect(vg, Rect(Vec(3, 5), Vec(88, 24)), 1, nvgRGB(0, 0, 0));
		auto scName = [&](const Seq& q) { return Grid8::isH(q) ? std::string("HARMON") : std::string(SCALES[q.scale].name); };
		auto rootName = [&](const Seq& q) { return Grid8::isH(q) ? "Sq" + std::to_string(q.hl + 1) + " " + std::to_string(q.oct) : std::string(NNAME[q.root]) + std::to_string(q.oct); };
		std::string hd = std::string(MODEN[s.mode]) + "  " + std::to_string(s.sw) + "%" + (follow ? "  F" : "") + (mod->rperf ? "  RND" : "") + (inputs() ? "  EXT" : "  INT");
		char bp[16]; snprintf(bp, 16, "%s%.1f", mod->running ? "> " : "", mod->bpm);
		std::string sub; std::string vals[4], labs[4];
		Step* arr = lanesOf(s);
		auto rng = [&](int which) { int lo = 999, hi = -1; for (int i = s.st; i <= s.en; i++) if (arr[i].nn) { int v = which == 0 ? arr[i].v : which == 1 ? arr[i].g : arr[i].r; lo = std::min(lo, v); hi = std::max(hi, v); } if (hi < 0) return std::string("--"); return lo == hi ? std::to_string(lo) : std::to_string(lo) + "-" + std::to_string(hi); };
		if (menu) {
			const char* tn[] = {"", "Setup", "Track Menu", "Euclidean Gen", "Random Gen"};
			sub = (menu == 1 ? "SEQ" + std::to_string(sel + 1) + " - " : std::string()) + tn[menu];
			auto m = menuItems(); for (int i = 0; i < 4 && i < (int)m.size(); i++) { vals[i] = m[i].v; labs[i] = m[i].l; }
		}
		else if (!held.empty()) {
			Held& h = held[0]; int st = h.page * 16 + h.col; Step* x = stepAt(s, st, h.row);
			sub = "Stp " + std::to_string(st + 1) + (M ? " Trk" + std::to_string(h.row + 1) : Grid8::isH(s) ? " Deg " + std::to_string(mod->rowNote(s, h.row) - s.oct * 12 + 1) : " " + noteName(mod->rowNote(s, h.row))) + (held.size() > 1 ? " Multi" : "") + "  " + std::to_string(spg + 1) + "/3";
			if (spg == 1) { vals[0] = std::to_string(x->r); labs[0] = "Rept"; }
			else if (spg == 2) { vals[0] = (x->a >= 0 ? "+" : "") + std::to_string(x->a) + "iv"; vals[1] = AMODE[x->am]; vals[2] = "+" + std::to_string(x->ap); vals[3] = "-" + std::to_string(x->an); labs[0] = "Amt"; labs[1] = "Mode"; labs[2] = "Acml+"; labs[3] = "Acml-"; }
			else { vals[0] = std::to_string(x->v); vals[1] = (x->o > 0 ? "+" : "") + std::to_string(x->o); vals[2] = x->g >= 100 ? "TIE" : std::to_string(x->g); vals[3] = std::to_string(x->p) + "%"; labs[0] = "Vel"; labs[1] = "Oct"; labs[2] = "Gate"; labs[3] = "Trig"; }
		}
		else if (sh()) { sub = std::string(DIVN[s.div]) + "  " + scName(s) + " - " + rootName(s); char b[8]; snprintf(b, 8, "%d", (int)mod->bpm); vals[0] = b; vals[1] = std::to_string(s.sw); vals[2] = scName(s).substr(0, 9); vals[3] = Grid8::isH(s) ? "Sq" + std::to_string(s.hl + 1) : NNAME[s.root]; labs[0] = "BPM"; labs[1] = "SWNG"; labs[2] = "SCAL"; labs[3] = "ROOT"; }
		else {
			sub = std::string(DIVN[s.div]) + "  " + scName(s) + " - " + rootName(s) + (M ? "  Trk" + std::to_string(lane + 1) : "") + "  " + std::to_string(s.st + 1) + ">" + std::to_string(s.en + 1) + "  p" + std::to_string(page + 1);
			if (ed) sub = std::string(ed == 'v' ? "Velocity" : ed == 'g' ? "Gate" : "Repeat") + " editor";
			vals[0] = rng(0); vals[1] = M ? noteName(s.L[lane].note) : scr ? "~" + std::to_string(s.scroll) : "C" + std::to_string(s.oct); vals[2] = rng(1); vals[3] = rng(2);
			labs[0] = "VEL"; labs[1] = M ? "NOTE" : "OCT"; labs[2] = "GATE"; labs[3] = "REPT";
		}
		if (!msg.empty()) sub = msg;
		NVGcolor oc = nvgRGB(0x9f, 0xe9, 0xff), ac = nvgRGB(0x3d, 0xf2, 0xb0);
		text(vg, f, 5, 8.5f, 2.9f, oc, hd, NVG_ALIGN_LEFT | NVG_ALIGN_MIDDLE);
		text(vg, f, 89, 8.5f, 2.9f, oc, bp, NVG_ALIGN_RIGHT | NVG_ALIGN_MIDDLE);
		text(vg, f, 5, 13.5f, 2.9f, (menu || !held.empty() || ed || !msg.empty()) ? ac : nvgRGB(0xd9, 0xf7, 0xff), sub, NVG_ALIGN_LEFT | NVG_ALIGN_MIDDLE);
		for (int i = 0; i < 4; i++) { text(vg, f, 14 + i * 22, 20.5f, 3.6f, nvgRGB(0xff, 0xff, 0xff), vals[i]); text(vg, f, 14 + i * 22, 25.8f, 2.4f, nvgRGB(0x5f, 0x6b, 0x7a), labs[i]); }
	}
	bool inputs() { return mod && mod->inputs[Grid8::CLK_INPUT].isConnected(); }
};

struct Grid8Widget : ModuleWidget {
	Grid8Widget(Grid8* module) {
		setModule(module);
		setPanel(createPanel(asset::plugin(pluginInstance, "res/Grid8.svg")));
		Grid8Panel* p = new Grid8Panel(); p->mod = module; p->box.pos = Vec(0, 0); p->box.size = box.size; addChild(p);
		for (int i = 0; i < 8; i++) {
			float y = 11 + i * 11;
			addOutput(createOutputCentered<ThemedPJ301MPort>(mm2px(Vec(292, y)), module, Grid8::VOCT_OUTPUT + i));
			addOutput(createOutputCentered<ThemedPJ301MPort>(mm2px(Vec(303, y)), module, Grid8::GATE_OUTPUT + i));
			addOutput(createOutputCentered<ThemedPJ301MPort>(mm2px(Vec(314, y)), module, Grid8::VEL_OUTPUT + i));
		}
		addInput(createInputCentered<ThemedPJ301MPort>(mm2px(Vec(120, 110)), module, Grid8::CLK_INPUT));
		addInput(createInputCentered<ThemedPJ301MPort>(mm2px(Vec(142, 110)), module, Grid8::RESET_INPUT));
		addInput(createInputCentered<ThemedPJ301MPort>(mm2px(Vec(164, 110)), module, Grid8::RUN_INPUT));
		addOutput(createOutputCentered<ThemedPJ301MPort>(mm2px(Vec(186, 110)), module, Grid8::CLK_OUTPUT));
	}
	void appendContextMenu(Menu* menu) override {
		Grid8* m = getModule<Grid8>(); if (!m) return;
		menu->addChild(new MenuSeparator);
		menu->addChild(createMenuItem("Charger la démo", "", [=]() { m->demo(); }));
		menu->addChild(createMenuItem("Tout effacer", "", [=]() { for (auto& s : m->seqs) s = Seq(); }));
	}
};

Model* modelGrid8 = createModel<Grid8, Grid8Widget>("Grid8");
