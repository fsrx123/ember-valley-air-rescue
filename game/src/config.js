// config.js — aircraft, sorties, upgrades and tuning for Ember Valley Air Rescue.

export const WORLD = {
  size: 5200,          // metres, square valley
  ceiling: 950,        // soft service ceiling, metres
  runway: { x: 0, z: 1750, heading: 0, length: 620, width: 46, elev: 42 },
  mesaStrip: { x: -1450, z: -900, heading: Math.PI / 2, length: 430, width: 38, elev: 238 },
};

export const AIRCRAFT = [
  { id: 'kestrel', name: 'Kestrel K-2', role: 'nimble scout', body: '#f4f1e6', trim: '#e4572e',
    wing: '#293241', topSpeed: 74, climb: 1.0, turn: 1.18, tank: 100, hull: 100, bucket: 60,
    blurb: 'Light, eager, turns on a wingtip. Small bucket, big heart.' },
  { id: 'mule', name: 'Canyon Mule', role: 'water hauler', body: '#ffd166', trim: '#7f5539',
    wing: '#5e503f', topSpeed: 62, climb: 0.82, turn: 0.88, tank: 150, hull: 140, bucket: 140,
    blurb: 'Slow and stubborn, carries a lake under its belly.' },
  { id: 'swift', name: 'Dusk Swift', role: 'fast courier', body: '#90e0d8', trim: '#173f5f',
    wing: '#20639b', topSpeed: 92, climb: 1.22, turn: 1.0, tank: 120, hull: 85, bucket: 80,
    blurb: 'Built for the last light. Fast hands required on final.' },
];

export const UPGRADES = [
  { id: 'engine', name: 'Turbocharger', cost: 220, max: 3, blurb: '+8% top speed and climb per level' },
  { id: 'wings', name: 'Slotted Wings', cost: 180, max: 3, blurb: 'gentler stall, sharper roll per level' },
  { id: 'tank', name: 'Long-Range Tank', cost: 150, max: 3, blurb: '+25% fuel per level' },
  { id: 'armor', name: 'Belly Plating', cost: 160, max: 3, blurb: '+30% hull per level' },
];

// Each sortie: goal kinds are rings | fires | rescue | slalom | finale.
export const MISSIONS = [
  { id: 1, name: 'First Light Rings', kind: 'rings', time: 240, wind: 1.5, dusk: 0.25,
    brief: 'Thread six survey rings down the river bend, then land back at Ember Field.',
    rings: [[0, 190, 900], [-420, 230, 250], [-880, 300, -420], [-520, 260, -1150],
            [180, 220, -1500], [720, 200, -760]], fires: [], reward: 260 },
  { id: 2, name: 'Bucket Brigade', kind: 'fires', time: 330, wind: 2.5, dusk: 0.45,
    brief: 'Scoop water low over the river (bucket fills itself), drop it on three ridge fires with SPACE.',
    rings: [], fires: [[-1050, -350], [980, -1250], [1250, 420]], reward: 380 },
  { id: 3, name: 'Mesa Rescue', kind: 'rescue', time: 300, wind: 3.5, dusk: 0.6,
    brief: 'A climbing party is stranded on the west mesa. Land on the short mesa strip, pause, then bring them home.',
    rings: [[-700, 330, 350], [-1250, 360, -350]], fires: [], reward: 440 },
  { id: 4, name: 'Storm Slalom', kind: 'slalom', time: 270, wind: 8, dusk: 0.78,
    brief: 'A gust front is rolling over the valley. Fly the slalom gates in order and mind the crosswind on landing.',
    rings: [[650, 240, 700], [150, 300, 60], [-500, 260, -520], [80, 330, -1080],
            [760, 250, -1450], [1050, 210, -650], [620, 190, 250]], fires: [], reward: 520 },
  { id: 5, name: 'Ember Night', kind: 'finale', time: 420, wind: 5, dusk: 1,
    brief: 'Night shift: two fires, three lantern rings, one rescue pickup — then land by runway lights alone.',
    rings: [[-600, 280, -200], [300, 320, -1200], [950, 240, -300]],
    fires: [[-1250, 650], [1150, -1550]], reward: 800 },
];

export const KEYS_HELP = [
  ['W / S or Shift / Ctrl', 'throttle up / down'],
  ['Arrow keys / mouse drag', 'pitch and roll'],
  ['A / D', 'roll left / right'],
  ['Q / E', 'rudder'],
  ['SPACE', 'drop water bucket'],
  ['G', 'landing gear'],
  ['B', 'wheel brakes (hold)'],
  ['C', 'camera: chase / cockpit / tower'],
  ['P', 'pause'],
  ['M', 'sound on / off'],
  ['Enter', 'confirm / next sortie'],
];
