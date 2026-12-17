/*
 * Tiếng ếch cóc nhái kêu – tổng hợp bằng Web Audio, không cần file âm thanh.
 * Mỗi tiếng "ộp" là sóng răng cưa trầm, bị băm nhịp nhanh (tiếng rè của túi kêu),
 * lọc qua dải tần giọng ếch. Cao độ và số tiếng ngẫu nhiên để nghe tự nhiên.
 */
(function () {
  let ctx = null;

  function audio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function ribbit(c, t0, base, dur, vol) {
    const osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base * 1.15, t0);
    osc.frequency.exponentialRampToValueAtTime(base * .82, t0 + dur);

    // băm nhịp ~40–55 lần/giây tạo tiếng rè đặc trưng
    const lfo = c.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 40 + Math.random() * 15;
    const lfoGain = c.createGain(); lfoGain.gain.value = .5;
    const am = c.createGain(); am.gain.value = .5;
    lfo.connect(lfoGain).connect(am.gain);

    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700 + Math.random() * 300; bp.Q.value = 1.6;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;

    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(vol, t0 + .012);
    env.gain.exponentialRampToValueAtTime(vol * .6, t0 + dur * .6);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(am).connect(bp).connect(lp).connect(env).connect(c.destination);
    osc.start(t0); lfo.start(t0);
    osc.stop(t0 + dur + .02); lfo.stop(t0 + dur + .02);
  }

  // Một lần kêu: "ộp" hoặc "ộp ộp" (đôi khi 3 tiếng)
  function croak() {
    const c = audio();
    if (!c) return;
    const now = c.currentTime + .01;
    const base = 95 + Math.random() * 55;
    const r = Math.random();
    const n = r < .35 ? 1 : r < .85 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      ribbit(c, now + i * .19, base * (i ? .9 : 1), i ? .15 : .12, .32);
    }
  }

  window.cocSound = { croak };
})();
