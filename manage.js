// Verwaltung: Räder und Laufradsätze anlegen/bearbeiten, Foto-Upload
import { esc } from './views.js?v=23';

const S = (x) => (x === null || x === undefined ? x : String(x));
async function resizeToBlob(file, max = 1200) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Bild konnte nicht gelesen werden')); i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  } finally { URL.revokeObjectURL(url); }
}

export function openManage({ sb, state, shell, host, onExit }) {
  let wrap = host;
  if (!host) { document.getElementById('sheetwrap')?.remove(); wrap = document.createElement('div'); wrap.id = 'sheetwrap'; document.body.append(wrap); }
  const d = state.db; let mode = { k: 'list' }; let pending = null;
  const close = host ? () => onExit() : () => { wrap.remove(); shell(); };
  const stat = (id, cur) => `<div class="chiprow" data-group="${id}">${['aktiv', 'inaktiv'].map((s) => `<button type="button" class="chipbtn${s === cur ? ' on' : ''}" data-v="${s}">${s}</button>`).join('')}</div>`;
  const excl = (el) => el.parentElement.querySelectorAll('.chipbtn').forEach((x) => x.classList.toggle('on', x === el));
  const head = (t, back) => `<div class="row"><h2 class="sh">${t}</h2><button class="link big" id="${back ? 'mback' : 'shdone'}">${back ? 'Zurück' : 'Fertig'}</button></div>`;

  const list = () => `<div class="sheet" role="dialog" aria-label="Räder und Laufräder">${head('Räder & Laufräder')}
    <h3>Räder</h3>${d.bikes.slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map((b) => `<button type="button" class="mrow" data-bike="${b.id}"><span>${esc(b.label)}${b.full_name ? ` <em>${esc(b.full_name)}</em>` : ''}</span><span class="chip ${b.status === 'aktiv' ? 'ok' : 'warn'}">${esc(b.status)}</span></button>`).join('')}
    <button type="button" class="ghostbtn" data-newbike>+ Neues Rad</button>
    <h3>Laufradsätze</h3>${d.wheelsets.map((w) => `<button type="button" class="mrow" data-ws="${w.id}"><span>${esc(w.name)}</span><span class="chip ${w.status === 'aktiv' ? 'ok' : 'warn'}">${esc(w.status)}</span></button>`).join('')}
    <button type="button" class="ghostbtn" data-newws>+ Neuer Laufradsatz</button></div>`;

  const bikeForm = (b) => { const lk = new Set(d.links.filter((l) => b && String(l.bike_id) === String(b.id)).map((l) => String(l.wheelset_id)));
    const wsOpts = d.wheelsets.filter((w) => w.status === 'aktiv' || lk.has(String(w.id)));
    return `<div class="sheet" role="dialog" aria-label="Rad">${head(b ? 'Rad bearbeiten' : 'Neues Rad', true)}
    <div class="fld"><label for="m-label">Kurzname</label><div class="inp"><input id="m-label" value="${esc(b?.label || '')}" placeholder="z. B. TCR SL"></div></div>
    <div class="fld"><label for="m-full">Vollständiger Name</label><div class="inp"><input id="m-full" value="${esc(b?.full_name || '')}" placeholder="z. B. Giant TCR Advanced SL"></div></div>
    <div class="sub">Status</div>${stat('mstat', b?.status || 'aktiv')}
    <div class="sub">Fährt mit folgenden Laufradsätzen</div>${wsOpts.length ? `<div class="chiprow multi" data-group="mlinks">${wsOpts.map((w) => `<button type="button" class="chipbtn${lk.has(String(w.id)) ? ' on' : ''}" data-v="${w.id}">${esc(w.name)}</button>`).join('')}</div>` : '<div class="sub">Noch keine aktiven Laufradsätze vorhanden.</div>'}
    <div class="sub">Foto</div><div class="mfoto">${(pending?.preview || b?.photo_path) ? `<img src="${esc(pending?.preview || b.photo_path)}" alt="">` : '<span class="sub">Noch kein Foto</span>'}</div>
    <label class="ghostbtn filebtn">Foto wählen<input type="file" id="m-file" accept="image/*" hidden></label>
    <button type="button" id="msave" class="savebtn">Speichern</button><div id="merr"></div></div>`; };

  const wsForm = (w) => { const linked = new Set(d.links.filter((l) => w && String(l.wheelset_id) === String(w.id)).map((l) => String(l.bike_id)));
    return `<div class="sheet" role="dialog" aria-label="Laufradsatz">${head(w ? 'Laufradsatz bearbeiten' : 'Neuer Laufradsatz', true)}
    <div class="fld"><label for="m-name">Name</label><div class="inp"><input id="m-name" value="${esc(w?.name || '')}" placeholder="z. B. Leeze CC 38"></div></div>
    <div class="sub">Status</div>${stat('mstat', w?.status || 'aktiv')}
    <div class="sub">Passt an folgende Räder</div><div class="chiprow multi" data-group="mlinks">${d.bikes.filter((b) => b.status === 'aktiv' || linked.has(String(b.id))).map((b) => `<button type="button" class="chipbtn${linked.has(String(b.id)) ? ' on' : ''}" data-v="${b.id}">${esc(b.label)}</button>`).join('')}</div>
    <button type="button" id="msave" class="savebtn">Speichern</button><div id="merr"></div></div>`; };

  const syncLinks = async (T, side, id, want) => {
    const mine = (l) => String(l[side === 'bike' ? 'bike_id' : 'wheelset_id']) === String(id); const other = (l) => String(l[side === 'bike' ? 'wheelset_id' : 'bike_id']);
    const have = new Set(d.links.filter(mine).map(other));
    const add = [...want].filter((x) => !have.has(x)); const del = [...have].filter((x) => !want.has(x));
    const pair = (o) => (side === 'bike' ? { bike_id: Number(id), wheelset_id: Number(o) } : { bike_id: Number(o), wheelset_id: Number(id) });
    if (add.length) { const { error } = await T.from('bike_wheelsets').insert(add.map(pair)); if (error) return error; add.forEach((o) => d.links.push(side === 'bike' ? { bike_id: String(id), wheelset_id: o } : { bike_id: o, wheelset_id: String(id) })); }
    for (const o of del) { const p = pair(o); const { error } = await T.from('bike_wheelsets').delete().eq('bike_id', p.bike_id).eq('wheelset_id', p.wheelset_id); if (error) return error; d.links = d.links.filter((l) => !(String(l.bike_id) === String(p.bike_id) && String(l.wheelset_id) === String(p.wheelset_id))); }
    return null;
  };
  const draw = () => {
    const html = (mode.k === 'list' ? list() : mode.k === 'bike' ? bikeForm(mode.item) : wsForm(mode.item));
    wrap.innerHTML = host ? html.replace('class="sheet"', 'class="pgwrap"').replace('>Fertig<', '>Zurück<') : '<div class="scrim" id="scrim"></div>' + html;
    if (!host) wrap.querySelector('#scrim').onclick = close;
    const back = wrap.querySelector('#mback'); if (back) back.onclick = () => { mode = { k: 'list' }; pending = null; draw(); };
    const done = wrap.querySelector('#shdone'); if (done) done.onclick = close;
    wrap.querySelectorAll('[data-group=mstat] .chipbtn').forEach((b) => { b.onclick = () => excl(b); });
    wrap.querySelectorAll('[data-group=mlinks] .chipbtn').forEach((b) => { b.onclick = () => b.classList.toggle('on'); });
    wrap.querySelectorAll('[data-bike]').forEach((b) => { b.onclick = () => { mode = { k: 'bike', item: d.bikes.find((x) => String(x.id) === b.dataset.bike) }; draw(); }; });
    wrap.querySelectorAll('[data-ws]').forEach((b) => { b.onclick = () => { mode = { k: 'ws', item: d.wheelsets.find((x) => String(x.id) === b.dataset.ws) }; draw(); }; });
    wrap.querySelector('[data-newbike]')?.addEventListener('click', () => { mode = { k: 'bike', item: null }; draw(); });
    wrap.querySelector('[data-newws]')?.addEventListener('click', () => { mode = { k: 'ws', item: null }; draw(); });
    const err = (m) => { wrap.querySelector('#merr').innerHTML = `<div class="err" role="alert">${esc(m)}</div>`; };
    const file = wrap.querySelector('#m-file');
    if (file) file.onchange = async () => {
      const f = file.files[0]; if (!f) return;
      try { const blob = await resizeToBlob(f); pending = { blob, preview: URL.createObjectURL(blob) };
        mode.draft = { label: wrap.querySelector('#m-label').value, full: wrap.querySelector('#m-full').value, status: wrap.querySelector('[data-group=mstat] .on')?.dataset.v };
        const m = wrap.querySelector('.mfoto'); m.innerHTML = `<img src="${pending.preview}" alt="">`; } catch (e) { err(e.message); }
    };
    const save = wrap.querySelector('#msave'); if (!save) return;
    save.onclick = async () => {
      save.disabled = true; save.textContent = 'Wird gespeichert …';
      const status = wrap.querySelector('[data-group=mstat] .on')?.dataset.v || 'aktiv';
      const fail = (m) => { save.disabled = false; save.textContent = 'Speichern'; err(m); };
      const T = sb.schema('rad');
      if (mode.k === 'bike') {
        const label = wrap.querySelector('#m-label').value.trim(); if (!label) return fail('Bitte einen Kurznamen angeben.');
        const row = { label, key: mode.item?.key || label, full_name: wrap.querySelector('#m-full').value.trim() || null, status };
        if (pending) {
          const { data: u } = await sb.auth.getUser(); const path = `${u.user.id}/rad-${Date.now()}.jpg`;
          const up = await sb.storage.from('rad-fotos').upload(path, pending.blob, { contentType: 'image/jpeg', upsert: false });
          if (up.error) return fail('Foto-Upload fehlgeschlagen: ' + up.error.message);
          row.photo_path = sb.storage.from('rad-fotos').getPublicUrl(path).data.publicUrl;
        }
        let bk;
        if (mode.item) { const { data, error } = await T.from('bikes').update(row).eq('id', Number(mode.item.id)).select().single(); if (error) return fail(error.message); Object.assign(mode.item, { ...data, id: S(data.id) }); bk = mode.item; }
        else { row.sort = Math.max(-1, ...d.bikes.map((b) => b.sort ?? 0)) + 1; const { data, error } = await T.from('bikes').insert(row).select().single(); if (error) return fail(error.message); bk = { ...data, id: S(data.id) }; d.bikes.push(bk); }
        const wantW = new Set([...wrap.querySelectorAll('[data-group=mlinks] .on')].map((x) => x.dataset.v)); const le = await syncLinks(T, 'bike', bk.id, wantW); if (le) return fail('Rad gespeichert, Laufräder nicht: ' + le.message);
      } else {
        const name = wrap.querySelector('#m-name').value.trim(); if (!name) return fail('Bitte einen Namen angeben.');
        let w = mode.item;
        if (w) { const { error } = await T.from('wheelsets').update({ name, status }).eq('id', Number(w.id)); if (error) return fail(error.message); Object.assign(w, { name, status }); }
        else { const { data, error } = await T.from('wheelsets').insert({ name, status }).select().single(); if (error) return fail(error.message); w = { ...data, id: S(data.id) }; d.wheelsets.push(w); }
        const want = new Set([...wrap.querySelectorAll('[data-group=mlinks] .on')].map((x) => x.dataset.v)); const le = await syncLinks(T, 'ws', w.id, want); if (le) return fail(le.message);
      }
      pending = null; mode = { k: 'list' }; draw();
    };
  };
  draw();
}
