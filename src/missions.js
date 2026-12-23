// Designed missions: a map, a few details of its own, and the setup rules that make it what it
// is. Which way in, the kit, the challenges and the weather stay the player's choice.
// `site` is laid over the map. `rounds` names the guard posts (the map's `posts`) that are always
// walked, in order: armored guards first. Guards beyond that list are drawn at random, so a
// mission is familiar but never identical. Everything in `intel` must be true; the tests check it.
import { resolveMap } from './maps/index.js';

const main = 3.2;
const frontWalk = { position: [1.54, 10.2], elevation: main, yaw: 0, label: 'Front walk · enter Main' };
const driveway = { position: [-9.1, 13], elevation: main, yaw: 0, label: 'Driveway · outside garage' };

export const missions = {
  ledger: {
    map: 'martelli', name: 'The Ledger', goal: 'Take the ledger', par: 4,
    hook: 'A second set of books, and a house that thinks nobody knows.',
    brief: 'The people renting this house keep two sets of accounts. The honest one is in a drawer in town. Bring out the other: it is in the primary closet, at the far end of the bedroom wing.',
    intel: ['Two guards stay on Main. One walks the great room, kitchen and dining room; the other keeps to the bedroom hall and primary bedroom.', 'A third goes where he likes.', 'Nobody is expecting trouble: no armor.'],
    success: 'The ledger is out, and so are you.',
    rules: { objective: 'archive', timeOfDay: 'dusk', guardCount: 3, armoredGuards: 0, guardGuns: 'mixed', guardVariation: true },
    site: {
      objective: { position: [7.65, -2.25], elevation: main, radius: 1.2, label: 'Primary closet', item: 'ledger' },
      rounds: [['great room', 'kitchen', 'dining'], ['bedroom hall', 'primary bedroom']],
    },
  },
  guest: {
    map: 'martelli', name: 'The Guest', goal: 'Bring out the captive', par: 6,
    hook: 'Someone downstairs has stayed longer than they wanted to.',
    brief: 'A witness is being kept in the lower level until someone decides what to do with them. Find the room and take them out to the lakeside lawn; the rest is arranged. The garden path brings you to the lower level without using the stairs; the front door does not.',
    intel: ['One guard never leaves Foundation, and wears a handgun vest.', 'Another walks between the great room and the rear deck.', 'Two more could be anywhere.'],
    success: 'The guest has checked out.',
    rules: { objective: 'rescue', timeOfDay: 'night', guardCount: 4, armoredGuards: 1, armorType: 'vest', guardGuns: 'mixed', guardVariation: true },
    site: {
      entries: { courtyard: frontWalk, 'west gallery': { position: [-10, -9], elevation: 0, yaw: -1.9, label: 'Garden path · outside Foundation' } },
      extraction: { position: [4, -11], elevation: 0, radius: 1.5 },
      captives: [{ position: [5.7, 3.3], elevation: 0, label: 'Gym' }, { position: [8.1, -6.1], elevation: 0, label: 'Bedroom 4' }, { position: [3.4, -6.4], elevation: 0, label: 'Bedroom 5' }],
      rounds: [['bar', 'family room', 'storage east'], ['rear deck', 'deck windows', 'great room']],
    },
  },
  sweep: {
    map: 'martelli', name: 'Closing Time', goal: 'Clear the house', par: 6,
    hook: 'They know someone is coming. They have dressed for it.',
    brief: 'The lease is up and nobody is leaving. Put down or take the surrender of every guard on both floors, then walk out of the front door.',
    intel: ['Two guards hold Foundation in rifle plates. Handgun rounds barely mark them, solid core or not: bring a rifle with solid core, or aim for the head and legs.', 'One works the great room and kitchen, another the bedroom wing. Four more could be anywhere.', 'Gunfire indoors brings most of the house. Choose where you want them to come from.'],
    success: 'Every room is yours.',
    rules: { objective: 'clear', timeOfDay: 'day', guardCount: 8, armoredGuards: 2, armorType: 'plate', guardGuns: 'mixed', guardVariation: true },
    site: {
      entries: { courtyard: { position: [-9.5, -11], elevation: 0, yaw: -2.3, label: 'Lakeside lawn · enter Foundation' }, 'west gallery': driveway },
      extraction: { ...frontWalk, radius: 1.2 },
      rounds: [['lower hall', 'archive', 'storage east'], ['stair foot', 'family room', 'bar'], ['great room', 'kitchen', 'deck windows'], ['bedroom hall', 'bedroom 3', 'bedroom 2']],
    },
  },
};
const order = Object.keys(missions);
// The designed missions set in one building.
export const missionsAt = map => order.filter(id => missions[id].map === map);
export const nextMission = id => order[order.indexOf(id) + 1 || order.length] ?? null;

// The map as this mission uses it. Kept, so a retry does not rebuild the house.
const built = new Map();
export function missionMap(id) {
  if (!built.has(id)) built.set(id, { ...resolveMap(missions[id].map), ...missions[id].site, mission: { id, ...missions[id] } });
  return built.get(id);
}
// Your rules with the mission's own setup over them. `null` is a custom mission: all yours.
export const missionRules = (rules, id) => ({ ...rules, ...missions[id]?.rules });
