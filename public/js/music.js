/*
 * Background music. One original track that loops without a gap from the
 * countdown to the last page. Browsers only allow sound after a tap, so
 * start() must be called while handling one.
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});

  const FILE = "audio/end-credits.mp3";
  // The file has half a second of extra music at both ends. Looping inside it
  // hides the short silence that MP3 files add.
  const LOOP_START = 0.5;
  const LOOP_LENGTH = 32 * 4 * (60 / 112);
  const VOLUME = 0.55;
  const FADE_IN = 1.6;
  const FADE_OUT = 0.7;
  const STORAGE_KEY = "end-credits:muted";

  let muted = readMuted();
  let wanted = false;
  let context = null;
  let gain = null;
  let source = null;
  let loading = null;
  let element = null; // used when the page cannot load the file as data, such as from a folder
  let sleepTimer = 0;

  function readMuted() {
    try {
      return localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  }

  function saveMuted() {
    try {
      localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
    } catch {
      // The choice still holds until the page closes.
    }
  }

  const audible = () => wanted && !muted && !document.hidden;

  function fadeTo(volume, seconds) {
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(volume, now + seconds);
  }

  function load() {
    loading =
      loading ||
      fetch(FILE)
        .then((response) => {
          if (!response.ok) throw new Error(`Music answered ${response.status}`);
          return response.arrayBuffer();
        })
        .then((data) => context.decodeAudioData(data))
        .then((buffer) => {
          source = context.createBufferSource();
          source.buffer = buffer;
          source.loop = true;
          source.loopStart = LOOP_START;
          source.loopEnd = LOOP_START + LOOP_LENGTH;
          source.connect(gain);
          source.start(0, LOOP_START);
        })
        .catch(() => {
          element = new Audio(FILE);
          element.loop = true;
          element.volume = VOLUME;
        })
        .then(apply);
    return loading;
  }

  /** Make what we hear match what we want. Safe to call at any time. */
  function apply() {
    clearTimeout(sleepTimer);
    if (element) {
      if (audible()) element.play().catch(() => {});
      else element.pause();
      return;
    }
    if (!context) return;
    if (audible()) {
      if (context.state !== "running") context.resume().catch(() => {});
      if (source) fadeTo(VOLUME, FADE_IN);
      return;
    }
    fadeTo(0, FADE_OUT);
    // Rest the audio engine after the fade, to save battery.
    sleepTimer = setTimeout(() => {
      if (!audible()) context.suspend().catch(() => {});
    }, FADE_OUT * 1000 + 100);
  }

  function prepare() {
    if (context || element) return;
    const AudioEngine = root.AudioContext || root.webkitAudioContext;
    if (!AudioEngine) return;
    context = new AudioEngine();
    gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(context.destination);
    load();
  }

  function start() {
    wanted = true;
    if (!muted) prepare();
    apply();
  }

  function stop() {
    if (!wanted) return;
    wanted = false;
    apply();
  }

  function describe(button) {
    const label = muted ? "Turn music on" : "Turn music off";
    button.setAttribute("aria-label", label);
    button.title = label;
    button.replaceChildren(EC.icon(muted ? "soundOff" : "soundOn"));
  }

  function toggle() {
    muted = !muted;
    saveMuted();
    if (!muted && wanted) prepare();
    apply();
    document.querySelectorAll("[data-music]").forEach(describe);
  }

  /** A button that turns the music on and off. All of them stay in step. */
  function musicButton(className) {
    const button = EC.h("button", { type: "button", class: className, "data-music": true, onclick: toggle });
    describe(button);
    return button;
  }

  document.addEventListener("visibilitychange", apply);
  // Phones can cut the sound for a call or an alarm. The next tap brings it back.
  document.addEventListener("pointerup", () => {
    if (context && audible() && context.state !== "running") apply();
  });

  Object.assign(EC, { music: { start, stop, toggle }, musicButton });
})(globalThis);
