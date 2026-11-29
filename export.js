// CSV-Export (Excel-DE-tauglich: Semikolon, Dezimalkomma, UTF-8 mit BOM)
const cell = (v) => {
  if (v === null || v === undefined) return '';
  let s = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
  if (/[;"\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
};
export function toCsv(rows, cols) {
  return '﻿' + [cols.join(';'), ...rows.map((r) => cols.map((c) => cell(r[c])).join(';'))].join('\r\n');
}
export function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export function exportSet(kind, db) {
  const stamp = new Date().toISOString().slice(0, 10);
  const bname = (id) => db.bikes.find((b) => String(b.id) === String(id))?.label ?? '';
  const wname = (id) => { const w = db.wheelsets.find((x) => String(x.id) === String(id)); return w?.name ?? w?.label ?? ''; };
  if (kind === 'rides') {
    const rows = db.rides.slice().sort((a, b) => (a.datum + (a.uhrzeit || '')).localeCompare(b.datum + (b.uhrzeit || ''))).map((r) => ({ ...r, rad: bname(r.bike_id), laufraeder: wname(r.wheelset_id) }));
    const cols = ['datum', 'uhrzeit', 'name', 'ort', 'art', 'strava_activity_id', 'rad', 'laufraeder', 'km', 'total_time_s', 'ride_time_s', 'avg_speed', 'max_speed', 'avg_power', 'norm_power', 'elevation_m', 'avg_hr', 'max_hr', 'avg_cadence', 'max_cadence', 'avg_temp', 'beschreibung'];
    download(`rennrad_fahrten_${stamp}.csv`, toCsv(rows, cols)); return rows.length;
  }
  if (kind === 'changes') {
    const rows = db.changes.slice().sort((a, b) => a.datum.localeCompare(b.datum)).map((c) => ({ ...c, rad: bname(c.bike_id), laufraeder: wname(c.wheelset_id) }));
    download(`rennrad_wechsel_${stamp}.csv`, toCsv(rows, ['datum', 'part', 'rad', 'laufraeder', 'note'])); return rows.length;
  }
  const rows = [...db.bikes.map((b) => ({ typ: 'Rad', ...b })), ...db.wheelsets.map((w) => ({ typ: 'Laufradsatz', ...w }))];
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  download(`rennrad_raeder_${stamp}.csv`, toCsv(rows, cols)); return rows.length;
}
