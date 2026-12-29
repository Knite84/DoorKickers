// Draws the neighborhood from above: npm run neighborhood-map
import { writeFileSync } from 'node:fs';
import { lakeside as area } from '../src/neighborhoods/lakeside.js';
import { houseOutline, lotOutline } from '../src/neighborhoods/layout.js';

const { minX, maxX, minZ, maxZ } = area.bounds, path = (points, close = true) => 'M' + points.map(p => p.map(n => +n.toFixed(1)).join(' ')).join('L') + (close ? 'Z' : '');
const text = (x, z, words, more = '') => `<text x="${x}" y="${z}" ${more}>${words}</text>`;
const lot = id => area.lots.find(l => l.id === id).position, labels = {
  'shore-road': [-338, 86], 'hill-street': [-200, 270], 'mill-lane': [-30, 292], 'north-road': [-240, -326], 'point-lane': [-84, -146], 'boat-lane': [252, 132],
};
const roads = colour => (extra) => area.roads.map(r => `<path d="${path(r.points, false)}" fill="none" stroke="${colour}" stroke-width="${r.width + extra}" stroke-linejoin="round" stroke-linecap="round"/>${r.court ? `<circle cx="${r.points.at(-1)[0]}" cy="${r.points.at(-1)[1]}" r="${r.court + extra / 2}" fill="${colour}"/>` : ''}`).join('');
const colours = { harlow: '#c8452f', fenwick: '#d98a1f' };
const houses = area.lots.map(l => `<path d="${path(lotOutline(l))}" fill="#dfe6c9" stroke="#b9c49b" stroke-width=".7"/><path d="${path(houseOutline(l))}" fill="${colours[l.building] ?? (l.support ? '#5b4b8a' : '#8d8778')}"/>`).join('');
const key = [['#c8452f', 'Harlow House'], ['#d98a1f', 'Fenwick House'], ['#5b4b8a', 'Possible support house'], ['#8d8778', 'Closed house'], ['#1f2a22', 'Way in']];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minZ} ${maxX - minX} ${maxZ - minZ}" role="img" aria-label="Map of the invented Larkwater neighborhood" font-family="system-ui, sans-serif" font-size="13" fill="#1f2a22">
<rect x="${minX}" y="${minZ}" width="${maxX - minX}" height="${maxZ - minZ}" fill="#cfdcb4"/>
${area.woods.map(w => `<path d="${path(w.points)}" fill="#8fae7c"/>`).join('')}
${houses}
${roads('#f1eee4')(4)}${roads('#77756f')(0)}
${area.water.map(w => `<path d="${path(w.points)}" fill="#5e9bb5" stroke="#e8dfc0" stroke-width="2.5"/>`).join('')}
${area.islands.map(w => `<path d="${path(w.points)}" fill="#8fae7c" stroke="#e8dfc0" stroke-width="2"/>`).join('')}
${area.arrivals.map(a => `<circle cx="${a.position[0]}" cy="${a.position[1]}" r="7" fill="#1f2a22" stroke="#fff" stroke-width="2"/>`).join('')}
<g paint-order="stroke" stroke="#f6f4ea" stroke-width="3" stroke-linejoin="round">${area.roads.map(r => text(labels[r.id][0], labels[r.id][1], r.name)).join('')}${text(lot('harlow')[0], -44, 'Harlow', 'text-anchor="middle" font-weight="700"')}${text(lot('fenwick')[0], -61, 'Fenwick', 'text-anchor="middle" font-weight="700"')}</g>
${text(110, -150, area.name, 'fill="#fff" font-size="24" font-style="italic" text-anchor="middle"')}
<g transform="translate(${minX + 14} ${maxZ - 118})"><rect width="196" height="104" rx="4" fill="#f6f4ea"/>${key.map(([c, words], i) => `<rect x="10" y="${10 + i * 18}" width="12" height="12" fill="${c}"/>${text(30, 21 + i * 18, words)}`).join('')}</g>
<g transform="translate(${maxX - 122} ${maxZ - 20})" stroke="#1f2a22" stroke-width="2"><path d="M0 0H100M0-5V5M100-5V5"/>${text(50, -8, '100 m', 'text-anchor="middle" stroke="none"')}</g>
<g transform="translate(${maxX - 30} ${minZ + 50})"><path d="M0-22 7 0H-7Z"/>${text(0, 16, 'N', 'text-anchor="middle" font-weight="700"')}</g>
</svg>
`;
writeFileSync(new URL('../docs/neighborhood-map.svg', import.meta.url), svg);
console.log(`Drew ${area.lots.length} houses to docs/neighborhood-map.svg`);
