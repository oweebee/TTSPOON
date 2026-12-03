// Historique des générations (50 dernières), stocké dans ce navigateur (IndexedDB).
// Garde uniquement le texte formaté et les paramètres de génération (pas les MP3).
(function () {
	const MAX = 50
	const $ = id => document.getElementById(id)
	const dialog = $('history-dialog')
	const list = $('history-list')

	// ---------- Stockage IndexedDB ----------
	let dbp = null
	function db() {
		if (!dbp) dbp = new Promise((ok, ko) => {
			const r = indexedDB.open('ttspoon', 1)
			r.onupgradeneeded = () => r.result.createObjectStore('history', { keyPath: 'id', autoIncrement: true })
			r.onsuccess = () => ok(r.result)
			r.onerror = () => ko(r.error)
		})
		return dbp
	}
	async function tx(mode, fn) {
		const d = await db()
		return new Promise((ok, ko) => {
			const t = d.transaction('history', mode)
			const res = fn(t.objectStore('history'))
			t.oncomplete = () => ok(res && res.result)
			t.onerror = () => ko(t.error)
		})
	}
	const getAll = () => tx('readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => y.id - x.id))
	const del = id => tx('readwrite', s => s.delete(id))
	const clearAll = () => tx('readwrite', s => s.clear())
	async function add(entry) {
		await tx('readwrite', s => s.add(entry))
		const all = await getAll()
		for (const old of all.slice(MAX)) await del(old.id)
	}

	// ---------- Capture au lancement de la génération ----------
	function snapshot() {
		let text, name
		if (!book_loaded || !book) {
			text = textArea.value
			name = text.trim().split('\n')[0].slice(0, 60) || 'Texte'
		} else {
			// Livre(s) ouvert(s) : texte tel que découpé pour la synthèse
			text = book.all_sentences.join('\n\n')
			const names = book.file_names.map(f => f[0]).filter(n => n && n !== 'Livre')
			name = names.length > 1 ? names[0] + ' (+' + (names.length - 1) + ')' : (names[0] || 'Livre')
		}
		return {
			date: Date.now(), name, text,
			params: {
				lang: $('lang-filter').value, voice: voice.value, rate: rate.value, pitch: pitch.value,
				mergefiles: mergefiles.value, lexxUse: cbLexxUse.checked, lexxRegister: cbLexxRegister.checked
			}
		}
	}
	const original_get_audio = window.get_audio
	window.get_audio = function () {
		try {
			const entry = snapshot()
			if (entry.text.trim()) add(entry).catch(e => console.log('Historique :', e))
		} catch (e) { console.log('Historique :', e) }
		return original_get_audio.apply(this, arguments)
	}

	// ---------- Restauration ----------
	function restore(e) {
		const p = e.params
		lite_mod(true)
		textArea.value = e.text
		textArea.dispatchEvent(new Event('input'))
		const lf = $('lang-filter')
		if ([...lf.options].some(o => o.value === p.lang)) { lf.value = p.lang; lf.dispatchEvent(new Event('change')) }
		if ([...voice.options].some(o => o.value === p.voice)) { voice.value = p.voice; voice.dispatchEvent(new Event('change')) }
		for (const [el, v] of [[rate, p.rate], [pitch, p.pitch], [mergefiles, p.mergefiles]]) { el.value = v; el.dispatchEvent(new Event('input')) }
		cbLexxUse.checked = p.lexxUse
		cbLexxRegister.checked = p.lexxRegister
		save_settings()
		dialog.close()
	}

	// ---------- Affichage ----------
	const fmtDate = t => new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
	const voiceLabel = v => { const o = [...voice.options].find(x => x.value === v); return o ? o.textContent : v }
	const sign = (v, u) => (v >= 0 ? '+' : '') + v + u

	async function render() {
		list.textContent = ''
		let all = []
		try { all = await getAll() } catch (e) { list.textContent = 'Historique indisponible dans ce navigateur.'; return }
		if (!all.length) { list.innerHTML = '<p class="history-empty">Aucune génération pour le moment.</p>'; return }
		for (const e of all) {
			const li = document.createElement('li')
			li.className = 'history-item'
			const info = document.createElement('div')
			info.className = 'history-info'
			const t = document.createElement('div'); t.className = 'history-name'; t.textContent = e.name
			const m = document.createElement('div'); m.className = 'history-meta'
			m.textContent = `${fmtDate(e.date)} · ${voiceLabel(e.params.voice)} · ${sign(e.params.rate, '%')} · ${sign(e.params.pitch, 'Hz')} · ${e.text.length.toLocaleString('fr-FR')} car.`
			info.append(t, m)
			const actions = document.createElement('div')
			actions.className = 'history-actions'
			const r = document.createElement('button'); r.className = 'btn small primary'; r.textContent = 'Restaurer'; r.onclick = () => restore(e)
			const d = document.createElement('button'); d.className = 'btn small ghost'; d.textContent = 'Supprimer'; d.title = 'Supprimer de l\'historique'
			d.onclick = async () => { await del(e.id); render() }
			actions.append(r, d)
			li.append(info, actions)
			list.appendChild(li)
		}
	}

	$('history-button').addEventListener('click', () => { render(); dialog.showModal() })
	$('history-close').addEventListener('click', () => dialog.close())
	$('history-clear').addEventListener('click', async () => { await clearAll(); render() })
	dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close() })
})();
