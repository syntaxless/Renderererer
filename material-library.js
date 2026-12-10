export const MATERIAL_CATEGORIES = [
  ['all', 'All materials'],
  ['plastics', 'Plastics'],
  ['rubbers', 'Rubbers'],
  ['metals', 'Metals'],
  ['coatings', 'Coatings'],
  ['labels', 'Labels'],
  ['transparent', 'Transparent'],
  ['custom', 'Custom'],
];

const material = (id, name, category, color, roughness, metalness, options = {}) => ({
  id, name, category, color, roughness, metalness,
  clearcoat: 0,
  clearcoatRoughness: .5,
  transmission: 0,
  ior: 1.5,
  opacity: 1,
  envMapIntensity: 1,
  normalStrength: 0,
  thickness: 0,
  surface: null,
  ...options,
});

export const FACTORY_MATERIALS = [
  material('pc-abs-textured-black', 'Textured black PC/ABS', 'plastics', '#111514', .64, 0, { clearcoat: .06, clearcoatRoughness: .7, ior: 1.46, envMapIntensity: .9, normalStrength: .18, surface: { type: 'fine-grain', scale: 7, amount: .22 } }),
  material('pc-abs-satin-black', 'Satin black PC/ABS', 'plastics', '#171b1a', .42, 0, { clearcoat: .18, clearcoatRoughness: .45, ior: 1.46, normalStrength: .09, surface: { type: 'fine-grain', scale: 10, amount: .12 } }),
  material('abs-light-gray', 'Light gray ABS', 'plastics', '#b6bbb9', .52, 0, { clearcoat: .08, clearcoatRoughness: .58, envMapIntensity: .9, normalStrength: .08, surface: { type: 'fine-grain', scale: 10, amount: .1 } }),
  material('epdm-rubber', 'EPDM rubber', 'rubbers', '#070908', .92, 0, { clearcoatRoughness: 1, ior: 1.52, envMapIntensity: .55, normalStrength: .3, surface: { type: 'rubber', scale: 5, amount: .34 } }),
  material('powder-coat-black', 'Black powder coat', 'coatings', '#121514', .5, 0, { clearcoat: .04, clearcoatRoughness: .7, envMapIntensity: .82, normalStrength: .16, surface: { type: 'fine-grain', scale: 8, amount: .2 } }),
  material('nickel-plated-steel', 'Nickel-plated steel', 'metals', '#c5cac8', .24, 1, { envMapIntensity: 1.25, normalStrength: .025, surface: { type: 'polished', scale: 4, amount: .04 } }),
  material('machined-aluminum', 'Machined aluminum', 'metals', '#b9c0c1', .34, 1, { envMapIntensity: 1.18, normalStrength: .11, surface: { type: 'brushed', scale: 5, amount: .16 } }),
  material('cast-aluminum', 'Cast aluminum', 'metals', '#aeb5b4', .52, 1, { envMapIntensity: 1.05, normalStrength: .24, surface: { type: 'cast', scale: 4, amount: .28 } }),
  material('brass-terminal', 'Brass terminal', 'metals', '#b88a39', .28, 1, { envMapIntensity: 1.18, normalStrength: .04, surface: { type: 'machined', scale: 6, amount: .07 } }),
  material('copper', 'Copper', 'metals', '#bc7048', .3, 1, { envMapIntensity: 1.15, normalStrength: .035, surface: { type: 'machined', scale: 6, amount: .06 } }),
  material('matte-label-vinyl', 'Matte label vinyl', 'labels', '#ffffff', .7, 0, { ior: 1.47, envMapIntensity: .75 }),
  material('gloss-label-vinyl', 'Gloss label vinyl', 'labels', '#ffffff', .22, 0, { clearcoat: .62, clearcoatRoughness: .18, ior: 1.47 }),
  material('clear-polycarbonate', 'Clear polycarbonate', 'transparent', '#dff7f4', .1, 0, { clearcoat: .28, clearcoatRoughness: .12, transmission: .88, ior: 1.585, envMapIntensity: 1.15, thickness: .2 }),
];

export const MATERIAL_RULES = [
  { test: /clear|lens|window|polycarbonate/i, material: 'clear-polycarbonate' },
  { test: /rubber|seal|gasket|o[-_ ]?ring|boot|bumper/i, material: 'epdm-rubber' },
  { test: /brass|terminal|post|lug/i, material: 'brass-terminal' },
  { test: /copper|bus[-_ ]?bar/i, material: 'copper' },
  { test: /aluminum|aluminium|heat[-_ ]?sink/i, material: 'machined-aluminum' },
  { test: /nickel|steel|screw|bolt|washer|nut|fastener|contact|stud/i, material: 'nickel-plated-steel' },
  { test: /powder|bracket|frame/i, material: 'powder-coat-black' },
  { test: /label|decal|sticker|graphic|print/i, material: 'matte-label-vinyl' },
  { test: /satin|button|knob/i, material: 'pc-abs-satin-black' },
  { test: /plastic|housing|enclosure|case|body|cover|lid|shell|cap/i, material: 'pc-abs-textured-black' },
];
