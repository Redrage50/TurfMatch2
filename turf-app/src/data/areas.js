// Approximate centre points of Mumbai localities. Used to work out how far apart
// players, teams and turfs are when we only know their area name.
export const AREA_COORDS = {
  andheri: { lat: 19.1197, lng: 72.8464 },
  bandra: { lat: 19.0596, lng: 72.8295 },
  bkc: { lat: 19.0669, lng: 72.8679 },
  "bandra kurla": { lat: 19.0669, lng: 72.8679 },
  powai: { lat: 19.1176, lng: 72.906 },
  dadar: { lat: 19.0178, lng: 72.8478 },
  malad: { lat: 19.186, lng: 72.8485 },
  chembur: { lat: 19.0522, lng: 72.9005 },
  kandivali: { lat: 19.2043, lng: 72.852 },
  borivali: { lat: 19.2307, lng: 72.8567 },
  goregaon: { lat: 19.1663, lng: 72.8526 },
  jogeshwari: { lat: 19.136, lng: 72.849 },
  sion: { lat: 19.039, lng: 72.8619 },
  "lower parel": { lat: 18.993, lng: 72.83 },
  parel: { lat: 19.0, lng: 72.8397 },
  kurla: { lat: 19.0728, lng: 72.8826 },
  "vile parle": { lat: 19.099, lng: 72.844 },
  santacruz: { lat: 19.0817, lng: 72.841 },
  ghatkopar: { lat: 19.086, lng: 72.908 },
  vikhroli: { lat: 19.11, lng: 72.927 },
  bhandup: { lat: 19.144, lng: 72.937 },
  mulund: { lat: 19.1726, lng: 72.9425 },
  juhu: { lat: 19.1075, lng: 72.8263 },
  matunga: { lat: 19.027, lng: 72.857 },
  mahim: { lat: 19.041, lng: 72.84 },
  worli: { lat: 19.0176, lng: 72.8177 },
  wadala: { lat: 19.0176, lng: 72.8561 },
  byculla: { lat: 18.976, lng: 72.833 },
  colaba: { lat: 18.9067, lng: 72.8147 },
  airoli: { lat: 19.1590, lng: 72.9986 },
  ghansoli: { lat: 19.1170, lng: 73.0070 },
  "koparkhairane": { lat: 19.1030, lng: 73.0110 },
  mahape: { lat: 19.1130, lng: 73.0200 },
  rabale: { lat: 19.1370, lng: 73.0020 },
  turbhe: { lat: 19.0720, lng: 73.0170 },
  vashi: { lat: 19.0771, lng: 72.9986 },
  sanpada: { lat: 19.0660, lng: 73.0090 },
  nerul: { lat: 19.0330, lng: 73.0297 },
  belapur: { lat: 19.0230, lng: 73.0390 },
  kharghar: { lat: 19.0473, lng: 73.0699 },
  panvel: { lat: 18.9894, lng: 73.1175 },
  thane: { lat: 19.2183, lng: 72.9781 },
};

const KEYS_LONGEST_FIRST = Object.keys(AREA_COORDS).sort((a, b) => b.length - a.length);

// "Andheri West" -> andheri coords. Returns null when we don't recognise the area.
export function coordsForArea(areaText) {
  if (!areaText) return null;
  const text = String(areaText).toLowerCase();
  const key = KEYS_LONGEST_FIRST.find((k) => text.includes(k));
  return key ? AREA_COORDS[key] : null;
}
