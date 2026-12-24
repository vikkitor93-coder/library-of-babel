// =====================================================================
// Sound levels: every sound goes through the gain of its kind, one master gain and a soft limit. Sliders in the settings.
// =====================================================================
const SND_KINDS = [['master', 'Master volume', 100], ['wind', 'Wind (falling)', 50], ['water', 'Water and room sounds', 100], ['voice', 'Voice (Listen)', 100]];
const SND_WIND = 0.233;   // the wind's gain at terminal speed with its slider at 100 % (the default, 50 %, is a third of 0.35)
const sndKey = k => 'vol_' + k;
const soundSet = k => { const v = Number(T[sndKey(k)] ?? SND_KINDS.find(x => x[0] === k)[2]); return Math.max(0, Math.min(100, isFinite(v) ? v : 0)) / 100; };
// what reaches the speaker of a kind, 0..1 (the voice is played by the phone and only takes a number)
const soundLevel = k => soundSet('master') * soundSet(k);
// to a new level over about 0.2 s; asked every picture, so only a changed target is passed on
function soundRamp(node, v) {
  if (!node || (node.to !== undefined && Math.abs(node.to - v) < 0.0005)) return; node.to = v;
  const g = node.gain, t = node.context.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(v, t, 0.06);
}
// the two buses and the master, made with the audio context. The limit leaves all below half of full scale as it is and rounds off the rest
function soundGraph(A) {
  const lim = A.createWaveShaper(), n = 1025, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = Math.abs(x); curve[i] = a <= 0.5 ? x : Math.sign(x) * (0.5 + 0.5 * Math.tanh((a - 0.5) / 0.5)); }
  lim.curve = curve; lim.connect(A.destination);
  const gain = (to, v) => { const g = A.createGain(); g.gain.value = v; g.connect(to); return g; }, master = gain(lim, T.sound ? soundSet('master') : 0);
  return { master, wind: gain(master, soundSet('wind')), water: gain(master, soundSet('water')) };
}
function soundApply() {
  if (audio && audio.bus) { soundRamp(audio.bus.master, T.sound ? soundSet('master') : 0); soundRamp(audio.bus.wind, soundSet('wind')); soundRamp(audio.bus.water, soundSet('water')); }
  window.dispatchEvent(new Event('babel-volume'));
}
(function soundUI() {
  const at = $('sndBox'); if (!at) return;
  at.innerHTML = SND_KINDS.map(([k, l]) => { const v = Math.round(soundSet(k) * 100); return `<label>${l}<span id="sv_${k}">${v} %</span><input type="range" id="sv_in_${k}" min="0" max="100" step="5" value="${v}"></label>`; }).join('');
  SND_KINDS.forEach(([k]) => { const r = $('sv_in_' + k); r.oninput = () => { T[sndKey(k)] = +r.value; $('sv_' + k).textContent = r.value + ' %'; LS.set('tweaks', T); audioWake(); soundApply(); }; });
})();
window.BabelSound = { level: soundLevel, apply: soundApply, state: () => ({ on: !!T.sound, set: Object.fromEntries(SND_KINDS.map(([k]) => [k, soundSet(k)])), made: !!(audio && audio.g), nodes: audio && audio.bus ? { master: audio.bus.master.to ?? audio.bus.master.gain.value, wind: audio.bus.wind.to ?? audio.bus.wind.gain.value, water: audio.bus.water.to ?? audio.bus.water.gain.value, windNow: audio.g.to ?? 0, windLive: audio.g.gain.value, waterNow: audio.wg ? audio.wg.to ?? 0 : null } : null }) };
