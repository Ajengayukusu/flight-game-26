// All sound is synthesized with WebAudio — no audio files to ship.
// A puttering engine whose pitch follows the throttle, wind that rises
// with speed, a two-note chime for a ring threaded, and honest thuds.

export function createAudio() {
  let ac = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let windGain = null;
  let beepOsc = null;
  let beepGain = null;

  function start() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return; }

    const master = ac.createGain();
    master.gain.value = 0.4;
    master.connect(ac.destination);

    // Engine: two detuned oscillators through a low-pass, gain by throttle.
    engineOsc = ac.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc2 = ac.createOscillator();
    engineOsc2.type = 'square';
    const engineFilter = ac.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ac.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();

    // Wind: looped noise through a band-pass, gain by airspeed.
    const noise = ac.createBufferSource();
    noise.buffer = noiseBuffer(ac);
    noise.loop = true;
    const windFilter = ac.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 640;
    windFilter.Q.value = 0.7;
    windGain = ac.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    noise.start();

    // Stall beeper, silent until needed.
    beepOsc = ac.createOscillator();
    beepOsc.type = 'square';
    beepOsc.frequency.value = 840;
    beepGain = ac.createGain();
    beepGain.gain.value = 0;
    beepOsc.connect(beepGain);
    beepGain.connect(master);
    beepOsc.start();

    this._master = master;
  }

  function noiseBuffer(context) {
    const buffer = context.createBuffer(1, context.sampleRate * 1.5, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function setFlight(s, now) {
    if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime;
    const rpm = 52 + s.throttle * 74 + s.speed * 0.22;
    engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.08);
    engineGain.gain.setTargetAtTime(s.engineDead ? 0.004 : 0.028 + s.throttle * 0.075, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.16, (s.speed / 108) ** 2 * 0.2), t, 0.15);
    const beeping = s.stalled && Math.floor(now * 2.4) % 2 === 0;
    beepGain.gain.setTargetAtTime(beeping ? 0.035 : 0, t, 0.03);
  }

  function blip(freqA, freqB, when = 0, dur = 0.16, gain = 0.12) {
    if (!ac || ac.state !== 'running') return;
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqA, t0);
    osc.frequency.setValueAtTime(freqB, t0 + dur * 0.55);
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this._master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function thud(strength) {
    if (!ac || ac.state !== 'running') return;
    const t0 = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac);
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 160;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.4 * strength, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.4);
    src.connect(filter);
    filter.connect(g);
    g.connect(this._master);
    src.start(t0);
    src.stop(t0 + 0.45);
  }

  return {
    start,
    setFlight,
    ring() { blip(880, 1318, 0, 0.22, 0.11); blip(1318, 1760, 0.07, 0.2, 0.08); },
    takeoff() { blip(523, 784, 0, 0.25, 0.09); },
    touchdown(hard) { thud(hard ? 1 : 0.55); },
    crash() { thud(1.6); blip(220, 55, 0, 0.7, 0.16); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => blip(f, f, i * 0.11, 0.3, 0.1)); },
  };
}
