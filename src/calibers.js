// One published load for each cartridge: bullet weight (grains), muzzle speed (ft/s) and the
// barrel (inches) it was measured from, all from the page in `source`, read 2026-12-21.
// `bore` is the nominal bullet diameter in mm. `perInch` is the speed gained or lost per inch
// of barrel; where `perInchEstimate` is set, no figure was found for that cartridge and a
// similar one was used. `pierce` is game balance (see src/ballistics.js): 2 beats a handgun
// vest and 4 beats rifle plates. `opens` is balance too: extra damage from a slow bullet that is
// made to open up wide, which its energy alone does not show.
export const calibers = {
  '9mm': { grains: 124, fps: 1150, barrel: 4, bore: 9.0, perInch: 30, perInchEstimate: true, pierce: 1, handgun: true,
    source: 'https://le.vistaoutdoor.com/ammunition/federal/handgun/details.aspx?id=93' },   // 58 ft/s is published for 4 to 5 in; it falls off in longer barrels
  '.45 ACP': { grains: 230, fps: 830, barrel: 5, bore: 11.5, perInch: 15, perInchEstimate: true, pierce: 1, handgun: true,
    source: 'https://le.vistaoutdoor.com/ammunition/federal/handgun/details.aspx?id=1002' },
  '10mm Auto': { grains: 180, fps: 1275, barrel: 5, bore: 10.2, perInch: 30, perInchEstimate: true, pierce: 1.3, handgun: true,
    source: 'https://www.hornady.com/ammunition/handgun/10mm-auto-180-gr-xtp' },
  '5.56 NATO': { grains: 62, fps: 3085, barrel: 20, bore: 5.7, perInch: 44, pierce: 3,
    source: 'https://magtechammunition.com/products/ammunition/5-56x45mm-62gr-fmj/' },
  '.300 BLK': { grains: 125, fps: 2175, barrel: 16, bore: 7.8, perInch: 38, perInchEstimate: true, pierce: 2.9,
    subsonic: { grains: 220, fps: 1000, pierce: 1.5, source: 'https://www.ammunitiontogo.com/500rds-300-aac-blackout-federal-american-eagle-220gr-otm-subsonic-ammo' },
    source: 'https://www.hornady.com/ammunition/rifle/300-blackout-125-gr-hp-american-gunner' },
  '8.6 BLK': { grains: 190, fps: 2202, barrel: 16, bore: 8.6, perInch: 38, pierce: 3.1,
    subsonic: { grains: 285, fps: 1054, pierce: 1.8, opens: 1.3, source: 'https://www.ammunitiontogo.com/lodge/?p=81112' },
    source: 'https://www.ammunitiontogo.com/lodge/?p=81112' },   // a retailer's measured averages, not a factory rating; perInch is their 16 to 8 in loss
  '6.5 CM': { grains: 140, fps: 2710, barrel: 24, bore: 6.7, perInch: 23, perInchEstimate: true, pierce: 3.6,
    source: 'https://www.hornady.com/ammunition/rifle/6-5-creedmoor-140-gr-eld-match' },
  '7.62 NATO': { grains: 146, fps: 2690, barrel: 22.1, bore: 7.8, perInch: 23, pierce: 3.4,
    source: 'https://www.rws-technology.com/en/armed-forces-law-enforcement/product/762x51-nato-ball-m80-146gr-2426829' },   // measured 10 m out, so slightly low
  // The commercial load. No complete figures were found for the military round, which is hotter.
  '6.8x51 Common': { grains: 135, fps: 3000, barrel: 24, bore: 7.0, perInch: 31, pierce: 4.2,
    source: 'https://gundigest.com/gear-ammo/ammunition/277-fury' },
  '.300 NM': { grains: 230, fps: 2986, barrel: 26, bore: 7.8, perInch: 23, perInchEstimate: true, pierce: 4.6,
    source: 'https://www.norma-ammunition.com/governmental/products/otm/300-norma-mag-open-tip-match-230gr---40177862' },
  '.338 NM': { grains: 300, fps: 2657, barrel: 24, bore: 8.6, perInch: 23, perInchEstimate: true, pierce: 5,
    source: 'https://www.norma-ammunition.com/products/shooting/norma-match-king-r/norma-match-king-338-norma-magnum-300gr---20185272' },
  '.338 LM': { grains: 300, fps: 2690, barrel: 27, bore: 8.6, perInch: 23, perInchEstimate: true, pierce: 5,
    source: 'https://www.lapua.com/product/338-lapua-mag-tactical-target-cartridge-scenar-194g-300gr-4318013/' },
  '.50 BMG': { grains: 661, fps: 2800, barrel: 32, bore: 13.0, perInch: 20, pierce: 8,
    source: 'https://www.kygunco.com/product/barrett-14670-50-bmg-661gr-full-metal-jacket-10rd' },
};
