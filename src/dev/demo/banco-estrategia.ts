// SÓLO DEV: el banco de «Tu estrategia» de EJEMPLO para la demo (productos, láminas y uso inventados; las miniaturas
// son dibujos con el nombre del producto). Vive en memoria: cargar, editar, apagar y encender cambian de verdad mientras
// la pestaña esté abierta, y el tablero de huecos se recalcula con lo que hay.
//   …&banco=vacio   el banco sin ninguna lámina (el tablero, todo «sin versión»)
//   …&banco=sin-existencias   nadie tiene nada en existencia
//   …&banco=error   el banco y el tablero no contestan (500)
//   …&banco=lento   todo tarda 1.5 s
// Al cargar: un archivo con «falla» en el nombre responde error del servidor; uno con «grande», el 422 de peso.

const VARIANT = new URLSearchParams(window.location.search).get('banco') ?? ''
const TZ = 'America/Mexico_City'
const DAY = 86400000

const BASES = [
    'Set If You Believe', 'Bálsamo para Labios con Color', 'CC Cream', 'TimeWise Limpiador 3 en 1', 'Crema Satin Hands', 'Máscara Lash Love',
    'Lápiz Labial Supreme Hydrating', 'Base Mineral en Polvo', 'Gel Desmaquillante para Ojos', 'Loción Satin Body', 'Fragancia Bella Belara',
    'Agua de Colonia Cityscape', 'Mascarilla Botanical Effects', 'Clear Proof Gel', 'Crema de Día TimeWise Repair Volu-Firm', 'Delineador Líquido para Ojos',
    'Sombra Chromafusion', 'Rubor Chromafusion', 'Polvo Translúcido', 'Corrector Perfecting Concealer', 'Primer Facial', 'Spray Fijador',
    'Mascarilla de Carbón', 'Set Microdermabrasión', 'Suero C+E', 'Exfoliante Satin Lips', 'Limpiador Botanical', 'Tónico Botanical',
    'Hidratante Botanical', 'Protector Solar FPS 30', 'Labial Gel Semi-Mate', 'Brillo Labial Unlimited', 'Delineador para Labios', 'Máscara Lash Intensity',
    'Brocha para Base', 'Esponja Aplicadora', 'Cosmetiquera de Viaje', 'Fragancia Thinking of You', 'Fragancia Belara Radiance', 'Crema de Noche TimeWise',
    'Gel Contorno de Ojos', 'Aceite Facial Clinical Solutions', 'Retinol 0.5', 'Loción Limpiadora Clinical', 'Set Navideño Satin Hands',
]
const SUFFIXES = ['', 'Mini', 'Set de Regalo', 'Dúo', 'Tamaño Viaje', 'Edición Navidad', 'Kit Completo', 'Recarga']

const ascii = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '')
const keyOf = (name: string) => ascii(name.toLowerCase()).replace(/\s+/g, ' ').trim()
const slug = (name: string) => ascii(name.toLowerCase()).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)
const hash = (text: string) => { let h = 2166136261; for (const char of text) { h ^= char.charCodeAt(0); h = Math.imul(h, 16777619) } return Math.abs(h) }
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Una lámina dibujada: degradado, el nombre del producto partido en renglones y la tanda. */
const art = (name: string, variant: string, w = 1080, h = 1920) => {
    const hue = hash(name) % 360
    const words = name.split(' ')
    const lines: string[] = []
    words.forEach(word => { const last = lines[lines.length - 1]; if (last && (last + ' ' + word).length <= 14) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word) })
    const text = lines.slice(0, 5).map((line, index) => `<text x="${w / 2}" y="${h * 0.42 + index * 112}" font-size="96" text-anchor="middle" fill="#fff" font-family="Arial, sans-serif" font-weight="700">${escape(line)}</text>`).join('')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},70%,55%)"/><stop offset="1" stop-color="hsl(${(hue + 50) % 360},65%,30%)"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${w * 0.8}" cy="${h * 0.16}" r="${w * 0.22}" fill="rgba(255,255,255,.14)"/><rect x="${w * 0.25}" y="${h * 0.66}" width="${w * 0.5}" height="${h * 0.17}" rx="40" fill="rgba(255,255,255,.18)"/>${text}<text x="${w / 2}" y="${h * 0.93}" font-size="54" text-anchor="middle" fill="rgba(255,255,255,.8)" font-family="Arial, sans-serif">${escape(variant)}</text></svg>`
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
const photo = (name: string) => {
    const hue = hash(name) % 360
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#fff"/><rect x="70" y="30" width="60" height="140" rx="14" fill="hsl(${hue},55%,60%)"/><rect x="80" y="18" width="40" height="22" rx="6" fill="hsl(${hue},40%,35%)"/></svg>`
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/* ── Los productos en existencia (332, como el número de hoy) ─────────────────────────────────────────────────── */
const stock = Array.from({ length: 332 }, (_, index) => {
    const base = BASES[index % BASES.length]
    const suffix = SUFFIXES[Math.floor(index / BASES.length) % SUFFIXES.length]
    const name = suffix ? `${base} ${suffix}` : base
    const accounts = Math.max(1, Math.round(90 * Math.exp(-index / 55)) + (hash(name) % 5))
    const units = accounts * (1 + (hash(name) % 4))
    const price = 189 + (hash(name) % 900)
    return {
        product_key: keyOf(name), name, accounts, units, value: Math.round(units * price * 1.16),
        countries: index % 11 === 0 ? ['MEX', 'COL'] : index % 17 === 0 ? ['COL'] : ['MEX'],
        skus: [`10${String(100000 + (hash(name) % 899999))}`],
        official_photo_url: index % 3 === 0 ? null : photo(name),
    }
})

/* ── El banco ────────────────────────────────────────────────────────────────────────────────────────────────── */
type Img = Record<string, unknown> & { id: string, key: string, kind: string, product_name: string | null, product_key: string | null, slot: string | null, batch: string | null, published_at: string, valid_from: string | null, valid_until: string | null, active: boolean, country: string | null, thumbnail_url: string, width: number, height: number }

const now = () => Date.now()
const iso = (ms: number) => new Date(ms).toISOString()
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
let seq = 0
const newId = () => `0000aaaa-bbbb-4ccc-8ddd-${String(++seq).padStart(12, '0')}`

const make = (kind: string, name: string | null, batch: string, publishedMs: number, extra: Partial<Img> = {}): Img => {
    const label = name ?? String(extra.slot ?? 'portada')
    return {
        id: newId(), key: `${slug(label)}_${(hash(label + seq) % 1e6).toString(36)}`, kind,
        product_name: kind === 'product' || kind === 'howto' ? name : null, product_key: (kind === 'product' || kind === 'howto') && name ? keyOf(name) : null,
        skus: [], slot: null, moment: null, title: null, company: 'mary_kay', country: null, batch,
        published_at: iso(publishedMs), valid_from: null, valid_until: null, active: true, source: batch.startsWith('lote') || batch === 'buen_fin' ? 'repo' : 'panel',
        width: 1080, height: 1920, bytes: 380000 + (hash(label) % 400000), notes: null,
        thumbnail_url: art(label, batch), created_at: iso(publishedMs - 300000), ...extra,
    }
}

const seedBank = (): Img[] => {
    if (VARIANT === 'vacio') return []
    const t = now()
    const lots = Date.parse('2026-10-28T18:00:00Z'), lot4 = Date.parse('2026-11-09T18:00:00Z'), bf = Date.parse('2026-11-03T18:00:00Z')
    const list: Img[] = []
    // Lotes 1 a 3: una lámina para los 60 de siempre
    stock.slice(0, 60).forEach((item, index) => list.push(make('product', item.name, `lote${1 + (index % 3)}`, lots)))
    // Lote 4: una segunda versión de 20
    stock.slice(0, 20).forEach(item => list.push(make('product', item.name, 'lote4', lot4)))
    // Buen Fin: 51 de temporada, vencidas el 17-nov, y su portada
    stock.slice(10, 61).forEach(item => list.push(make('product', item.name, 'buen_fin', bf, { valid_until: '2026-11-17', moment: 'buen_fin' })))
    list.push(make('cover', null, 'buen_fin', bf, { slot: 'buen_fin', valid_until: '2026-11-17' }))
    // La tanda de diciembre de Astra: 10 ya publicadas, 6 programadas
    stock.slice(60, 70).forEach(item => list.push(make('product', item.name, '2026-12', t - 2 * DAY)))
    stock.slice(70, 76).forEach(item => list.push(make('product', item.name, '2026-12', t + 3 * DAY)))
    list.push(make('cover', null, '2026-12', t - 2 * DAY, { slot: 'navidad', valid_until: '2026-12-25' }))
    list.push(make('cover', null, 'lote1', lots, { slot: 'duo' }))
    list.push(make('howto', stock[2].name, 'lote2', lots, { title: 'Cómo aplicar la CC Cream' }))
    // Una que no mide 1080×1920 y dos apagadas
    Object.assign(list[5], { width: 1080, height: 1350, thumbnail_url: art(String(list[5].product_name), 'lote3', 1080, 1350) })
    list[8].active = false
    list[64].active = false
    return list
}
const bank: Img[] = seedBank()

const statusOf = (image: Img) => {
    if (!image.active) return 'inactive'
    const day = today()
    if (image.valid_until && image.valid_until < day) return 'expired'
    if (Date.parse(image.published_at) > now() || (image.valid_from && image.valid_from > day)) return 'scheduled'
    return 'active'
}
const versionsOf = (key: string | null) => key ? bank.filter(image => image.product_key === key && image.kind === 'product' && !image.moment && statusOf(image) === 'active').length : null
const usageOf = (image: Img) => {
    const monday = (() => { const d = new Date(`${today()}T12:00:00`); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d })()
    const weeks = Array.from({ length: 4 }, (_, index) => {
        const d = new Date(monday); d.setDate(d.getDate() - 7 * index)
        const week = new Intl.DateTimeFormat('en-CA').format(d)
        const live = statusOf(image) !== 'scheduled' && Date.parse(image.published_at) <= d.getTime() + 7 * DAY
        const served = live ? hash(image.key + week) % 60 : 0
        return { week, served, shared: live ? Math.round(served * ((hash(week + image.key) % 30) / 100)) : 0 }
    })
    return { served: weeks.reduce((sum, week) => sum + week.served, 0), shared: weeks.reduce((sum, week) => sum + week.shared, 0), weeks }
}
const present = (image: Img) => ({
    ...image, status: statusOf(image),
    is_new: statusOf(image) === 'active' && now() - Date.parse(image.published_at) < 14 * DAY,
})

const gapsOf = (country: string | null) => {
    const items = (VARIANT === 'sin-existencias' ? [] : stock)
        .filter(item => !country || item.countries.includes(country))
        .map(item => {
            const versions = bank.filter(image => image.product_key === item.product_key && image.kind === 'product' && !image.moment)
            const current = versions.filter(image => statusOf(image) === 'active')
            return {
                ...item, versions: current.length, scheduled: versions.filter(image => statusOf(image) === 'scheduled').length,
                last_published_at: current.map(image => image.published_at).sort().pop() ?? null,
            }
        })
        .sort((a, b) => Math.min(a.versions, 2) - Math.min(b.versions, 2) || b.accounts - a.accounts || b.value - a.value)
    const all = items.reduce((sum, item) => sum + item.accounts, 0)
    return {
        generated_at: iso(now() - 4 * 60000), country,
        totals: {
            products: items.length, without_image: items.filter(item => item.versions === 0).length, with_one: items.filter(item => item.versions === 1).length,
            with_more: items.filter(item => item.versions > 1).length,
            coverage: all ? Math.round(1000 * items.filter(item => item.versions > 0).reduce((sum, item) => sum + item.accounts, 0) / all) / 10 : null,
        },
        items,
    }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown) => json({ success: true, data, message: 'OK' })
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** Contesta las rutas del banco, o null si la ruta no es del banco. */
export const strategyBankMock = async (path: string, method: string, url: URL, init: RequestInit | undefined, uploads: Map<string, string>): Promise<Response | null> => {
    if (!path.startsWith('/strategy-images')) return null
    if (VARIANT === 'lento') await wait(1500)
    else await wait(250)

    if (VARIANT === 'error' && method === 'GET' && path !== '/strategy-images/batches') return json({ success: false, message: 'Error del servidor (simulado)' }, 500)

    if (path === '/strategy-images' && method === 'GET') {
        const perPage = Number(url.searchParams.get('perPage') ?? 50)
        const page = Number(url.searchParams.get('page') ?? 1)
        const sorted = [...bank].sort((a, b) => b.published_at.localeCompare(a.published_at) || a.key.localeCompare(b.key))
        const items = sorted.slice((page - 1) * perPage, page * perPage).map(image => ({ ...present(image), product_versions: versionsOf(image.product_key), usage: usageOf(image) }))
        const lastPage = Math.max(1, Math.ceil(sorted.length / perPage))
        return ok({ current_page: page, per_page: perPage, total_items: sorted.length, last_page: lastPage, is_last_page: page >= lastPage, items })
    }
    if (path === '/strategy-images/batches') return ok([...new Set(bank.map(image => image.batch).filter(Boolean))].sort().reverse())
    if (path === '/strategy-images/gaps') {
        if (url.searchParams.get('refresh')) await wait(1200)
        return ok(gapsOf(url.searchParams.get('country')))
    }

    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
    const productWarning = (image: Img) => image.product_key && (image.kind === 'product' || image.kind === 'howto') && !stock.some(item => item.product_key === image.product_key)
        ? [`Ninguna cuenta tiene hoy «${image.product_name}» en existencia: revisa que el nombre sea como lo enseña la estrategia (sin «Mary Kay», sin ® y sin el tono).`]
        : []
    const apply = (image: Img, data: Record<string, unknown>) => {
        const fields = ['kind', 'product_name', 'skus', 'slot', 'title', 'country', 'batch', 'valid_from', 'valid_until', 'active', 'notes'] as const
        fields.forEach(field => { if (field in data) (image as Record<string, unknown>)[field] = data[field] })
        if (!Array.isArray(image.skus)) image.skus = []
        if ('product_name' in data) image.product_key = data.product_name ? keyOf(String(data.product_name)) : null
        if (data.published_at) image.published_at = new Date(`${String(data.published_at).replace(' ', 'T')}:00-06:00`).toISOString()
    }

    if (path === '/strategy-images' && method === 'POST') {
        const uri = String(body.file_uri ?? '')
        if (uri.includes('falla')) return json({ success: false, message: 'No se pudo guardar la imagen (error simulado)' }, 500)
        if (uri.includes('grande')) return json({ message: 'La imagen pesa 9.4 MB; el tope es 8 MB.', errors: { file_uri: ['La imagen pesa 9.4 MB; el tope es 8 MB.'] } }, 422)
        const image = make(String(body.kind ?? 'product'), (body.product_name as string) ?? null, String(body.batch ?? today().slice(0, 7)), now(), { slot: (body.slot as string) ?? null })
        apply(image, body)
        image.thumbnail_url = uploads.get(uri) ?? image.thumbnail_url
        bank.push(image)
        return ok({ image: present(image), warnings: productWarning(image) })
    }
    const match = /^\/strategy-images\/([\w-]+)$/.exec(path)
    const image = match ? bank.find(item => item.id === match[1]) : undefined
    if (match && !image) return json({ success: false, message: 'Esa imagen no existe' }, 404)
    if (image && method === 'PUT') {
        if (body.valid_from && body.valid_until && String(body.valid_until) < String(body.valid_from)) return json({ message: 'La vigencia termina antes de empezar.', errors: {} }, 422)
        apply(image, body)
        return ok({ image: present(image), warnings: productWarning(image) })
    }
    if (image && method === 'DELETE') {
        image.active = false
        return ok(present(image))
    }
    return null
}
