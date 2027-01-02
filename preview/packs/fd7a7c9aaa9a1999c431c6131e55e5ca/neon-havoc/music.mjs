export const tracks = [
  'A2Z (Instrumental).mp3',
  'Che - agenda (Instrumental).mp3',
  'Creo - Flow.mp3',
  'Curry Slide (Instrumental) - rexv2 (prod. rexv2 & waera).mp3',
  'Every End....mp3',
  'General Release.mp3',
  'Jumper.mp3',
  'che - MANNEQUIN (instrumental).mp3',
  'che x xtsy x rexv2 type beat - nwy.mp3',
  'luci4 - bodypartz instrumental [6VfxWVYq_2Q].mp3',
  'slayr - Sloppy Joe (Instrumental).mp3',
  'that one shteppi song (Instrumental).mp3',
  'xaviersobased - love hate (Instrumental).mp3',
];
// Use the existing archive files in place, including in the private preview.
const music = new Audio();
music.loop = true;
music.volume = 0.07;
let track;
export function startMusic(muted) {
  const options = tracks.filter((t) => t !== track);
  track = options[Math.floor(Math.random() * options.length)];
  music.src = '../ink-riot/music/' + encodeURIComponent(track);
  sound(!muted);
}
export function sound(on) {
  last = null;
  if (on) {
    enableEffects();
    if (music.src) music.play().catch(() => {});
  } else {
    if (output) output.gain.value = 0;
    music.pause();
  }
}

// Short local effects. Unlock audio from Play or Unmute, including on Safari.
let context, output, noise, last;
function enableEffects() {
  try {
    if (!context) {
      context = new (window.AudioContext || window.webkitAudioContext)();
      output = context.createGain();
      output.connect(context.destination);
      noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.35), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (context.state !== 'running') context.resume().catch(() => {});
    output.gain.value = 1;
  } catch {
    // A browser without Web Audio can still play the game and soundtrack.
    output = null;
  }
}
function sweep(type, from, to, duration, volume, delay = 0) {
  const t = context.currentTime + delay;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0, t);
  envelope.gain.linearRampToValueAtTime(volume, t + 0.006);
  envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  envelope.connect(output);
  let source, pitch;
  if (type === 'noise') {
    source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.2;
    source.connect(filter).connect(envelope);
    pitch = filter.frequency;
  } else {
    source = context.createOscillator();
    source.type = type;
    source.connect(envelope);
    pitch = source.frequency;
  }
  pitch.setValueAtTime(from, t);
  pitch.exponentialRampToValueAtTime(to, t + duration);
  source.start(t);
  source.stop(t + duration);
}

// Compare the local player's counters once per frame. This also works when
// a guest receives snapshots and replays inputs between server updates.
export function playerSounds(p) {
  if (!output || !output.gain.value || document.hidden) {
    last = null;
    return;
  }
  const prev = last;
  const { cd, dashCD, skim, k, hits, hp, dead } = p;
  last = { cd, dashCD, skim, k, hits, hp, dead };
  if (!prev) return;
  if (cd > prev.cd + 0.09) {
    sweep('triangle', 670, 115, 0.115, 0.082);
    sweep('sine', 176, 58, 0.09, 0.09);
  }
  if (skim > prev.skim + 0.08) {
    sweep('noise', 1600, 5800, 0.11, 0.12);
    sweep('sine', 710, 1650, 0.17, 0.067);
  } else if (dashCD > prev.dashCD + 0.2) {
    sweep('noise', 2300, 260, 0.26, 0.19);
    sweep('sine', 275, 68, 0.19, 0.062);
  }
  if (k > prev.k) {
    sweep('triangle', 475, 940, 0.15, 0.1);
    sweep('sine', 1140, 1380, 0.23, 0.068, 0.062);
  } else if (hits > prev.hits) {
    sweep('sine', 1230, 860, 0.075, 0.068);
  }
  if (dead && !prev.dead) {
    sweep('triangle', 310, 42, 0.42, 0.14);
    sweep('noise', 950, 150, 0.3, 0.22);
  } else if (prev.dead && !dead) {
    sweep('sine', 265, 830, 0.25, 0.076);
  } else if (hp < prev.hp) {
    sweep('noise', 1250, 390, 0.14, 0.2);
    sweep('triangle', 148, 65, 0.14, 0.11);
  }
}
