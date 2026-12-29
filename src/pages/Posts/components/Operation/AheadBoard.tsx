import { CSSProperties, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { CheckIcon, ChevronDownIcon, ExternalLinkIcon, ImageIcon, Loader2Icon, RotateCwIcon, UploadIcon } from 'lucide-react'

import Modal from '@/components/common/Modal'
import { APP_ROUTES } from '@/constants/app'
import { countryInfo } from '@/constants/countries'
import { MonthPrepItem } from '@/interfaces/monthAhead'
import { ITemplate } from '@/interfaces/templates'
import { cn } from '@/lib/utils'
import NewTemplateDialog from '@/pages/Templates/Posts/NewTemplateDialog'
import { formatsOf, thumbOf } from '@/pages/Templates/Posts/lib'
import usePostTemplates from '@/pages/Templates/Posts/usePostTemplates'
import useCountryStore from '@/store/country'
import {
    agentText,
    AheadCountry,
    ARTIFACTS,
    buildBlocks,
    bySchedule,
    countFormats,
    countParts,
    FormatView,
    monthName,
    nameOfPart,
    OTHER_CAUTION,
    otherItems,
    PartView,
    periodParts,
    SectionView,
    servedStart,
    SOL_LANES,
    SOL_PERIODS,
    Urgency,
    urgencyOf,
} from '../../ahead.utils'
import { clock, num, pctLabel } from '../../operation.utils'
import { useMonthAhead, useMonthAheadMark } from '../../useMonthAhead'
import StatusIcon, { StatusKind } from './StatusIcon'
import './production.css'

const FMT_ICON: Record<string, 'vertical' | 'square' | 'video'> = { image: 'vertical', image_square: 'square', video: 'video' }

const FORMAT_WORD: Record<FormatView, string> = {
    ready: 'listo',
    reused: 'la de diciembre, sin revisar',
    uploaded: 'subido, falta encender',
    stale: 'es la del año pasado',
    missing: 'falta',
    none: 'no lleva',
}

const shortDate = (iso: string | Date) => new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })

/** El tono de lo que falta: rojo sólo si urge por fecha; ámbar si se acerca; si hay tiempo, neutro */
const toneOf = (status: PartView['status'], urgency: Urgency): 'ok' | 'bad' | 'warn' | 'calm' | 'run' => {
    if (status === 'ready' || status === 'none' || status === 'skipped') return 'ok'
    if (status === 'uploaded') return 'run'
    if (status === 'stale' || status === 'reused') return 'warn'
    return urgency
}
const KIND: Record<ReturnType<typeof toneOf>, StatusKind> = { ok: 'ok', bad: 'bad', warn: 'warn', calm: 'plain', run: 'run' }

const STATUS_TEXT: Record<PartView['status'], string> = {
    ready: 'Listo',
    reused: 'Revísala',
    uploaded: 'Falta encender',
    stale: 'Del año pasado',
    missing: 'Falta',
    none: 'No lleva',
    skipped: 'No va',
}

/** La miniatura de un diseño: la nueva si ya hay; si no, la que toma el motor (la del año pasado), en gris */
const Thumb = ({ view }: { view: PartView }) => {
    const template = view.fresh[0] ?? view.stale[0]
    const thumb = template ? thumbOf(template) : { url: null, kind: null }
    const old = !view.fresh.length && !!template
    return (
        <span className={cn('ahd-thumb', old && 'old')}>
            {thumb.url && thumb.kind !== 'video'
                ? <img src={thumb.url} alt="" loading="lazy" />
                : <ImageIcon className="size-3.5" aria-hidden="true" />}
        </span>
    )
}

/** «Ver el arte»: las plantillas de ese diseño con sus formatos, las nuevas primero */
const ArtModal = ({ view, sectionTitle, onClose, footer }: { view: PartView | null, sectionTitle: string, onClose: () => void, footer?: React.ReactNode }) => {
    const list = view ? [...view.fresh.map(template => ({ template, old: false })), ...view.stale.map(template => ({ template, old: true }))] : []
    return (
        <Modal open={!!view} onOpenChange={next => { if (!next) onClose() }} size="xxl"
            title={view ? `${sectionTitle} · ${view.part.label}` : ''}
            description={view ? [view.part.moment, view.part.scope_label].filter(Boolean).join(' · ') : undefined}>
            {view && (
                <div className="art-scroll">
                    {view.status === 'reused' && (
                        <p className="ahd-intro-line">
                            El cierre sale con este mismo diseño de diciembre. Revisa que no diga cosas del en vivo («Así va…», «Posiciones al…») y que se vea bien en enero.
                        </p>
                    )}
                    {!list.length && <p className="prod-empty">Todavía no hay ningún diseño.</p>}
                    {list.map(({ template, old }) => {
                        const files = (template.variants ?? []).filter(variant => variant.enabled && variant.template_file_url)
                        const own = template === view.closeDesign
                        return (
                            <div key={template.id}>
                                <h3>
                                    {template.name}
                                    <span className={cn('prod-chip ml-2', old ? 'warn' : template.active ? 'ok' : 'off')}>
                                        {old ? `Del año pasado · ${shortDate(template.created_at)}` : own ? 'Su diseño de cierre' : template.active ? 'Encendida' : 'Apagada'}
                                    </span>
                                </h3>
                                <div className="art-grid">
                                    {files.length === 0 && <p className="prod-empty">Sin arte subido.</p>}
                                    {files.map(variant => (
                                        <a key={variant.id} href={variant.template_file_url ?? '#'} target="_blank" rel="noreferrer" className="min-w-0">
                                            <span className="art-tile">
                                                {/\.(mp4|mov|webm)(\?|$)/i.test(variant.template_file_url ?? '')
                                                    ? <video src={variant.template_file_url ?? undefined} muted preload="metadata" />
                                                    : <img src={variant.template_file_url ?? ''} alt="" loading="lazy" />}
                                            </span>
                                            <span className="art-title">{ARTIFACTS.find(item => item.key === variant.kind)?.label ?? variant.kind}</span>
                                        </a>
                                    ))}
                                </div>
                            </div>
                        )
                    })}
                    {footer}
                </div>
            )}
        </Modal>
    )
}

interface PartActions {
    onUpload: (view: PartView, sectionTitle: string) => void
    onArt: (view: PartView, sectionTitle: string) => void
    onMark: (view: PartView, state: 'done' | null) => void
    marking: boolean
    monthLabel: string
    currentLabel: string
    period: string
}

/** La nota de un diseño: UNA línea, la que más importa */
const noteOf = (view: PartView, actions: PartActions): { tone?: 'warn', text: string } | null => {
    if (view.manual) return { text: view.status === 'ready' && view.part.agent ? 'Marcada: Astra ya entregó su arte' : 'Revisada a mano: sirve así' }
    if (view.part.agent && SOL_LANES.has(view.part.agent) && !SOL_PERIODS.includes(actions.period) && !view.closeDesign) {
        return { tone: 'warn', text: `Sol todavía no tiene ${actions.monthLabel}: hay que dárselo, o las de foto no salen` }
    }
    if (view.status === 'reused') {
        return view.closeKey
            ? { tone: 'warn', text: `Usa la del en vivo de ${actions.currentLabel}: súbele su cierre o revísala` }
            : { tone: 'warn', text: `Sin diseño de cierre: usa la del en vivo de ${actions.currentLabel}. Revísala` }
    }
    if (view.closeDesign && view.status === 'ready') return { text: 'Tiene su propio diseño de cierre' }
    if (view.withLive && view.status === 'ready') return { text: `Sale con el diseño del en vivo de ${actions.currentLabel}` }
    if (view.status === 'stale') return { tone: 'warn', text: 'Sólo está la del año pasado: al subir la nueva, apaga ésa' }
    if (view.status === 'uploaded') return { text: view.fresh[0]?.active ? 'Subida; falta su acomodo en la ficha' : 'Subida pero apagada' }
    if (view.carried) return { text: `Es la de ${actions.currentLabel}: la siguen usando las que entran tarde` }
    const agent = agentText(view.part.agent)
    return agent ? { text: agent } : null
}

/** Un diseño en la cuadrícula: miniatura, nombre, los tres formatos y UNA acción */
const PartTile = ({ view, sectionTitle, urgency, actions }: { view: PartView, sectionTitle: string, urgency: Urgency, actions: PartActions }) => {
    const navigate = useNavigate()
    const tone = toneOf(view.status, urgency)
    const note = noteOf(view, actions)
    const target = view.fresh[0]
    const done = view.status === 'ready'
    const missingFormat = ARTIFACTS.find(({ key }) => view.formats[key] === 'missing' || view.formats[key] === 'stale')
    const { name, who } = nameOfPart(view.part)

    let action: React.ReactNode = null
    if (view.manual) {
        action = <button type="button" className="prod-link" disabled={actions.marking} onClick={() => actions.onMark(view, null)}>Quitar la marca</button>
    } else if (view.agentOnly) {
        action = <button type="button" className="vta-btn ahd-up" disabled={actions.marking} onClick={() => actions.onMark(view, 'done')}><CheckIcon className="size-3.5" />Marcar base entregada</button>
    } else if (view.status === 'reused') {
        action = view.closeKey
            ? <button type="button" className="vta-btn ahd-up" onClick={() => actions.onUpload(view, sectionTitle)}><UploadIcon className="size-3.5" />Subir su cierre</button>
            : <button type="button" className="vta-btn ahd-up" onClick={() => actions.onArt(view, sectionTitle)}><ImageIcon className="size-3.5" />Revisar el arte</button>
    } else if (!done && !target) {
        action = <button type="button" className={cn('vta-btn ahd-up', tone === 'bad' && 'gro-primary')} onClick={() => actions.onUpload(view, sectionTitle)}><UploadIcon className="size-3.5" />Subir diseño</button>
    } else if (!done && target) {
        action = (
            <button type="button" className="vta-btn ahd-up" onClick={() => navigate(APP_ROUTES.CONFIGURATIONS.TEMPLATE_DETAIL.replace(':id', target.id))}>
                <ExternalLinkIcon className="size-3.5" />
                {missingFormat && !formatsOf(target).includes(missingFormat.key)
                    ? `Subir ${missingFormat.key === 'video' ? 'el video' : `la ${missingFormat.label.toLowerCase()}`}`
                    : target.active ? 'Abrir su ficha' : 'Encenderla'}
            </button>
        )
    }
    const canSeeArt = (view.fresh.length > 0 || view.stale.length > 0) && !(view.status === 'reused' && !view.closeKey)

    return (
        <div className={cn('ahd-tile', tone)}>
            <Thumb view={view} />
            <div className="min-w-0">
                <div className="ahd-tile-name" title={who ?? name}>
                    <span>{name}</span>
                    {view.part.scope === 'area' && !name.includes('Plan Área') && <span className="ahd-scope">Plan Área</span>}
                </div>
                {who && <p className="ahd-who" title={who}>{who}</p>}
                <div className="ahd-dots">
                    {ARTIFACTS.filter(({ key }) => view.formats[key] !== 'none').map(({ key, label }) => (
                        <span key={key} className={cn('ahd-dot', view.formats[key])} title={`${label}: ${FORMAT_WORD[view.formats[key]]}`}>
                            <i className={cn('prod-fmt', FMT_ICON[key])} aria-hidden="true" />
                        </span>
                    ))}
                    <span className={cn('ahd-word', tone)}>{STATUS_TEXT[view.status]}</span>
                </div>
                {note && <p className={cn('ahd-note', note.tone)} title={note.text}>{note.text}</p>}
                <div className="ahd-tile-actions">
                    {action}
                    {canSeeArt && (
                        <button type="button" className="prod-link" onClick={() => actions.onArt(view, sectionTitle)}><ImageIcon className="size-3.5" />Ver el arte</button>
                    )}
                </div>
            </div>
        </div>
    )
}

/** Una sección: UN renglón (nombre, cuándo sale, barra y cuántos faltan); al abrirla, sus diseños en cuadrícula */
const SectionRow = ({ section, daysLeft, defaultOpen, actions }: { section: SectionView, daysLeft: number, defaultOpen: boolean, actions: PartActions }) => {
    const [open, setOpen] = useState(defaultOpen)
    const urgency = urgencyOf(daysLeft, section.release)
    const tone = toneOf(section.status, urgency)
    const pending = section.total - section.ready
    const shown = section.parts.filter(view => view.status !== 'none')
    const toReview = section.parts.filter(view => view.status === 'reused').length

    return (
        <div className={cn('ahd-sec', open && 'open')}>
            <button type="button" className="ahd-sec-row" aria-expanded={open} onClick={() => setOpen(value => !value)}>
                <StatusIcon kind={KIND[tone]} />
                <span className="ahd-sec-name">
                    <b>{section.title}</b>
                    <small>{section.release.text}</small>
                </span>
                <span className="ahd-sec-bar">
                    <span className={cn('prod-bar', tone === 'ok' ? 'ok' : tone === 'bad' ? 'bad' : tone === 'warn' ? 'warn' : '')}>
                        <i className="d" style={{ width: `${section.total ? (100 * section.ready) / section.total : 0}%` }} />
                    </span>
                    <span><b>{num(section.ready)}</b> de {num(section.total)}</span>
                </span>
                <span className={cn('ahd-sec-left', tone)}>{pending === 0 ? 'Lista' : toReview === pending ? `revisar ${num(pending)}` : `${pending === 1 ? 'falta' : 'faltan'} ${num(pending)}`}</span>
                <ChevronDownIcon className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
            </button>
            {open && (
                <div className="ahd-grid">
                    {shown.map(view => <PartTile key={view.part.key} view={view} sectionTitle={section.title} urgency={urgency} actions={actions} />)}
                </div>
            )}
        </div>
    )
}

/** Un bloque (cierre o en vivo): sus secciones, una por renglón, y las listas dobladas en una línea */
const Block = ({ title, aside, sections, daysLeft, openId, actions, empty }: {
    title: string, aside: string, sections: SectionView[], daysLeft: number, openId: string | null, actions: PartActions, empty: string,
}) => {
    const [showDone, setShowDone] = useState(false)
    const open = sections.filter(section => section.status !== 'ready')
    const done = sections.filter(section => section.status === 'ready')
    const ready = sections.reduce((sum, section) => sum + section.ready, 0)
    const total = sections.reduce((sum, section) => sum + section.total, 0)
    return (
        <section className="prod-board shell-glass pulse-rise min-w-0 rounded-3xl">
            <header>
                <h2>{title}</h2>
                <span className="aside">{aside} · {num(ready)} de {num(total)} listos</span>
            </header>
            {!sections.length && <p className="prod-empty px-5 pb-4">{empty}</p>}
            {open.map(section => <SectionRow key={section.id} section={section} daysLeft={daysLeft} defaultOpen={section.id === openId} actions={actions} />)}
            {done.length > 0 && (showDone || !open.length
                ? done.map(section => <SectionRow key={section.id} section={section} daysLeft={daysLeft} defaultOpen={false} actions={actions} />)
                : (
                    <button type="button" className="op-fold" onClick={() => setShowDone(true)}>
                        <StatusIcon kind="ok" />
                        <span><b>{num(done.length)} {done.length === 1 ? 'lista' : 'listas'}</b> · {done.map(section => section.title).join(', ')}</span>
                    </button>
                ))}
        </section>
    )
}

const OTHER_STATE: Record<MonthPrepItem['state'], { text: string, kind: StatusKind, cls: string }> = {
    ready: { text: 'Listo', kind: 'ok', cls: 'ok' },
    partial: { text: 'A medias', kind: 'warn', cls: 'warn' },
    missing: { text: 'Falta', kind: 'plain', cls: 'calm' },
    skipped: { text: 'No va', kind: 'plain', cls: 'calm' },
}

const OtherBlock = ({ items, onMark, marking }: { items: MonthPrepItem[], onMark: (key: string, state: 'done' | null) => void, marking: boolean }) => {
    const navigate = useNavigate()
    return (
        <section className="prod-board shell-glass pulse-rise min-w-0 rounded-3xl">
            <header>
                <h2>Lo demás del mes</h2>
                <span className="aside">Boletín, Biblioteca y revistas</span>
            </header>
            {items.map(item => {
                const state = OTHER_STATE[item.state] ?? OTHER_STATE.missing
                const manual = item.mark?.state === 'done'
                const caution = item.state !== 'ready' ? OTHER_CAUTION[item.key] : null
                return (
                    <div key={item.key} className="ahd-other">
                        <StatusIcon kind={state.kind} />
                        <div className="min-w-0">
                            <div className="ahd-other-name">
                                <b>{item.title}</b>
                                <span className={cn('ahd-word', state.cls)}>{state.text}</span>
                                <span className="ahd-other-detail" title={item.detail}>{caution ?? item.detail}</span>
                            </div>
                        </div>
                        <div className="ahd-other-actions">
                            {item.key === 'newsletter:template' && (
                                <button type="button" className="prod-link" onClick={() => navigate(APP_ROUTES.TEMPLATES.REPORTS)}>
                                    <ExternalLinkIcon className="size-3.5" />Ir a sus plantillas
                                </button>
                            )}
                            {item.source === 'manual' && !manual && item.state !== 'ready' && (
                                <button type="button" className="prod-link" disabled={marking} onClick={() => onMark(item.key, 'done')}>Ya está</button>
                            )}
                            {manual && <button type="button" className="prod-link" disabled={marking} onClick={() => onMark(item.key, null)}>Quitar la marca</button>}
                        </div>
                    </div>
                )
            })}
        </section>
    )
}

const Skeleton = () => (
    <div className="grid min-w-0 grid-cols-1 gap-4" aria-busy aria-label="Revisando el mes que viene">
        <span className="pub-skel h-[170px] rounded-3xl" />
        <span className="pub-skel h-[320px] rounded-3xl" />
    </div>
)

/**
 * Operación → Adelantar el mes (16-dic-2026). Lo que el mes que viene va a pedir, para subirlo antes y que el día 1 todo
 * arranque con su diseño: la cifra del país que se mira arriba, el cierre del mes que termina y el en vivo del que empieza
 * por separado (cada sección en un renglón; abierta sólo la primera que urge) y lo demás del mes.
 */
const AheadBoard = ({ period, enabled }: { period: string, enabled: boolean }) => {
    const { data, loading, isRefetching, error, retry } = useMonthAhead(period, enabled)
    const { templates, loading: loadingTemplates, ready: templatesReady, failed: templatesFailed, retry: retryTemplates } = usePostTemplates()
    const { mark, marking } = useMonthAheadMark(period)
    const country = useCountryStore(state => state.country) as AheadCountry
    const [uploading, setUploading] = useState<{ view: PartView, title: string } | null>(null)
    const [art, setArt] = useState<{ view: PartView, title: string } | null>(null)

    /* La cifra depende también de las plantillas: se pinta UNA vez, cuando ya llegaron las dos cosas (antes salía con las
       plantillas a medias y un instante después cambiaba: «6 están y faltan 96» → «10 están y faltan 92») */
    const blocks = useMemo(() => (data && templatesReady ? buildBlocks(data, templates, country) : null), [data, templatesReady, templates, country])
    const retryAll = () => { if (error || !data) retry(); if (templatesFailed || !templatesReady) retryTemplates() }

    if (!data || !blocks) {
        if ((error && !loading) || (templatesFailed && !templatesReady && !loadingTemplates)) {
            return (
                <section className="shell-glass grid justify-items-start gap-2 rounded-3xl px-6 py-8" role="alert">
                    <h2 className="text-[16px] font-extrabold tracking-tight text-foreground">No se pudo revisar el mes que viene</h2>
                    <p className="text-[13px] text-muted-foreground">El servidor no contestó. Puede ser un momento; vuelve a intentarlo.</p>
                    <button type="button" className="op-retry" onClick={retryAll}><RotateCwIcon className="size-3.5" />Reintentar</button>
                </section>
            )
        }
        return <Skeleton />
    }

    const { year, month } = periodParts(period)
    const monthLabel = monthName(month)
    const previousLabel = monthName(month - 1)
    const all = [...blocks.closing, ...blocks.live]
    const counts = countParts(all)
    const formats = countFormats(all)
    const pending = counts.total - counts.ready
    const percent = counts.total ? (100 * counts.ready) / counts.total : null
    const queue = all.filter(section => section.status !== 'ready').sort(bySchedule)
    const openId = queue[0]?.id ?? null
    const first = queue.slice(0, 3).map(section => `${section.title}${section.when === 'closing' ? ' (cierre)' : ''}`)
    const firstUrgency = queue[0] ? urgencyOf(data.days_left, queue[0].release) : 'calm'

    const actions: PartActions = {
        period,
        monthLabel,
        currentLabel: data.current_label || previousLabel,
        marking,
        onUpload: (view, title) => setUploading({ view, title }),
        onArt: (view, title) => setArt({ view, title }),
        onMark: (view, state) => {
            void mark(`part:${view.part.key}`, state, state !== 'done' ? undefined
                : view.agentOnly ? 'Astra entregó su arte' : view.status === 'reused' ? 'Revisada: sirve para el cierre' : view.status === 'stale' ? 'Se usa otra vez la del año pasado' : undefined)
        },
    }

    const upload = uploading?.view
    const servedYear = upload ? servedStart(upload.part, period).getFullYear() : year
    const closingUpload = !!upload?.closeKey && upload.status === 'reused'
    /* El nombre lleva el mes y el AÑO (el `month` no lo trae): cabe en los 50 que acepta la API */
    const suffix = upload ? ` · ${closingUpload ? 'cierre ' : ''}${monthName(upload.part.month).slice(0, 3)} ${servedYear}` : ''
    const uploadName = upload ? `${`${uploading.title} · ${upload.part.label}`.slice(0, 50 - suffix.length).trimEnd()}${suffix}` : ''
    const uploadMeta = {
        ...(upload?.part.scope === 'col' ? { country: 'COL' } : upload?.part.scope === 'area' ? { audience: 'area' } : {}),
        // El diseño de cierre lleva su clave: así el en vivo de hoy no lo toma y se puede subir encendido
        ...(closingUpload ? { template_key: upload.closeKey } : {}),
    }
    const locked = !!upload?.risky && !closingUpload

    return (
        <div className="grid min-w-0 grid-cols-1 gap-3">
            <section className="prod-hero ahd-hero shell-glass pulse-rise rounded-3xl">
                <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                        {pending === 0 ? <span className="prod-chip ok">Todo listo</span> : <span className="prod-chip run">Adelantando</span>}
                        <span className="prod-chip off">{data.days_left === 0 ? 'Empieza hoy' : `Faltan ${num(data.days_left)} ${data.days_left === 1 ? 'día' : 'días'}`}</span>
                        {country !== 'MEX' && <span className="prod-chip off">{countryInfo(country).label}</span>}
                    </div>
                    <h2>{monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)} {year}</h2>
                    <p className="sub">
                        <b>Pide {num(counts.total)} diseños: {num(counts.ready)} {counts.ready === 1 ? 'está' : 'están'} y {pending === 1 ? 'falta 1' : `faltan ${num(pending)}`}</b>
                        {counts.reused > 0 && <> · {num(counts.reused)} por revisar</>}
                    </p>
                    {first.length > 0 && <p className={cn('ahd-first', firstUrgency)}>Empieza por: {first.join(', ')}</p>}
                    <div className="ahd-mini">
                        {ARTIFACTS.map(({ key }) => {
                            const format = formats[key]
                            return (
                                <span key={key} className="ahd-mini-item" title={`${num(format.ready)} de ${num(format.total)} diseños que lo llevan`}>
                                    <i className={cn('prod-fmt', FMT_ICON[key])} aria-hidden="true" />
                                    {{ image: 'Verticales', image_square: 'Cuadradas', video: 'Video' }[key]}
                                    <span className="prod-bar"><i className="d" style={{ width: `${format.total ? (100 * format.ready) / format.total : 0}%` }} /></span>
                                    <b>{num(format.ready)}/{num(format.total)}</b>
                                </span>
                            )
                        })}
                    </div>
                    <p className="ahd-stamp">
                        {isRefetching || loadingTemplates ? <Loader2Icon className="size-3 animate-spin" /> : null}
                        Revisado a las {clock(data.computed_at) || '—'}
                    </p>
                </div>
                <div className="prod-ring" style={{ '--p': Math.min(100, percent ?? 0) } as CSSProperties}>
                    <div><b>{pctLabel(percent)}</b><small>listo</small></div>
                </div>
            </section>

            <Block
                title={`Cierre de ${previousLabel}`}
                aside={`Se entrega los primeros días de ${monthLabel}`}
                sections={blocks.closing}
                daysLeft={data.days_left}
                openId={openId}
                actions={actions}
                empty={`El cierre de ${previousLabel} no pide diseños nuevos.`}
            />
            <Block
                title={`En vivo de ${monthLabel}`}
                aside={`Desde el 1 de ${monthLabel}`}
                sections={blocks.live}
                daysLeft={data.days_left}
                openId={openId}
                actions={actions}
                empty={`El en vivo de ${monthLabel} no pide diseños.`}
            />
            <OtherBlock items={otherItems(data)} marking={marking} onMark={(key, state) => { void mark(key, state) }} />

            <ArtModal
                view={art?.view ?? null}
                sectionTitle={art?.title ?? ''}
                onClose={() => setArt(null)}
                footer={art && art.view.status === 'reused' && !art.view.manual && (
                    <div className="ahd-art-foot">
                        <button type="button" className="vta-btn gro-primary ahd-up" disabled={marking} onClick={() => { actions.onMark(art.view, 'done'); setArt(null) }}>
                            <CheckIcon className="size-3.5" />Sirve así para el cierre
                        </button>
                    </div>
                )}
            />
            <NewTemplateDialog
                key={upload?.part.key ?? 'closed'}
                open={!!upload}
                onClose={() => { setUploading(null); retry() }}
                defaults={upload ? {
                    name: uploadName,
                    month: upload.part.month,
                    template_group: upload.part.section,
                    template_subgroup: upload.part.sub_section,
                    active: !locked,
                    ...(Object.keys(uploadMeta).length ? { metadata: { pink_circle_months: null, ...uploadMeta } } : {}),
                } : undefined}
                lockActive={locked ? `Nace apagada porque hoy ${actions.currentLabel} usa este mismo diseño. Enciéndela el 1 de ${monthLabel}.` : null}
                intro={upload && (
                    <div className="ahd-intro">
                        <b>{uploading.title} · {upload.part.label}</b>
                        <span>
                            {[upload.part.moment, upload.part.scope_label].filter(Boolean).join(' · ')}
                            {' · '}se guarda como plantilla de {monthName(upload.part.month)}
                            {closingUpload ? ', con su clave de cierre' : ''}
                        </span>
                        <span>Pide {ARTIFACTS.filter(({ key }) => upload.formats[key] !== 'none').map(({ label }) => label.toLowerCase()).join(', ')}. La cuadrada y el video se agregan después en su ficha.</span>
                        {upload.stale.length > 0 && <span className="warn">Al subir la nueva, apaga la del año pasado.</span>}
                    </div>
                )}
            />
        </div>
    )
}

export default AheadBoard
