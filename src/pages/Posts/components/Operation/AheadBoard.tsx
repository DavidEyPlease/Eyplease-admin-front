import { CSSProperties, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { ChevronDownIcon, ClockIcon, ExternalLinkIcon, ImageIcon, Loader2Icon, RotateCwIcon, UploadIcon } from 'lucide-react'

import Modal from '@/components/common/Modal'
import { APP_ROUTES } from '@/constants/app'
import { MonthPrepItem, MonthPrepResponse } from '@/interfaces/monthAhead'
import { ITemplate } from '@/interfaces/templates'
import { cn } from '@/lib/utils'
import NewTemplateDialog from '@/pages/Templates/Posts/NewTemplateDialog'
import { formatsOf, thumbOf } from '@/pages/Templates/Posts/lib'
import usePostTemplates from '@/pages/Templates/Posts/usePostTemplates'
import {
    agentText,
    ARTIFACTS,
    buildBlocks,
    countFormats,
    countParts,
    FormatView,
    monthName,
    OTHER_CAUTION,
    otherItems,
    PartView,
    periodParts,
    SectionView,
    servedStart,
} from '../../ahead.utils'
import { clock, num, pctLabel } from '../../operation.utils'
import { useMonthAhead, useMonthAheadMark } from '../../useMonthAhead'
import StatusIcon, { StatusKind } from './StatusIcon'
import './production.css'

const FMT_ICON: Record<string, 'vertical' | 'square' | 'video'> = { image: 'vertical', image_square: 'square', video: 'video' }

const FORMAT_WORD: Record<FormatView, string> = {
    ready: 'Listo',
    uploaded: 'Subido, falta encender',
    stale: 'Del año pasado',
    missing: 'Falta',
    none: 'No lleva',
}

const STATUS_KIND: Record<PartView['status'], StatusKind> = { ready: 'ok', uploaded: 'run', stale: 'warn', missing: 'bad', none: 'plain', skipped: 'plain' }

const STATUS_CHIP: Record<PartView['status'], { cls: string, text: string }> = {
    ready: { cls: 'ok', text: 'Listo' },
    uploaded: { cls: 'run', text: 'Falta encender' },
    stale: { cls: 'warn', text: 'Es la del año pasado' },
    missing: { cls: 'bad', text: 'Falta' },
    none: { cls: 'off', text: 'No lleva' },
    skipped: { cls: 'off', text: 'No va este mes' },
}

const shortDate = (iso: string | Date) => new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })

/** Lo que el motor buscará: «mes 12 · Plan Área» */
const partWhere = (view: PartView) => [view.part.moment, view.part.scope_label].filter(Boolean).join(' · ')

/** La miniatura de un diseño: la nueva si ya hay; si no, la que toma el motor (la del año pasado), marcada */
const Thumb = ({ view }: { view: PartView }) => {
    const template = view.fresh[0] ?? view.stale[0]
    const thumb = template ? thumbOf(template) : { url: null, kind: null }
    const old = !view.fresh.length && !!template
    return (
        <span className={cn('ahd-thumb', old && 'old')}>
            {thumb.url && thumb.kind !== 'video'
                ? <img src={thumb.url} alt="" loading="lazy" />
                : <ImageIcon className="size-4" aria-hidden="true" />}
            {old && <small>año pasado</small>}
        </span>
    )
}

/** «Ver el arte»: las plantillas de ese diseño con sus formatos, las nuevas primero */
const ArtModal = ({ view, sectionTitle, onClose }: { view: PartView | null, sectionTitle: string, onClose: () => void }) => {
    const list = view ? [...view.fresh.map(template => ({ template, old: false })), ...view.stale.map(template => ({ template, old: true }))] : []
    return (
        <Modal open={!!view} onOpenChange={next => { if (!next) onClose() }} size="xxl"
            title={view ? `${sectionTitle} · ${view.part.label}` : ''}
            description={view ? partWhere(view) : undefined}>
            {view && (
                <div className="art-scroll">
                    {!list.length && <p className="prod-empty">Todavía no hay ninguna plantilla de este diseño.</p>}
                    {list.map(({ template, old }) => {
                        const files = (template.variants ?? []).filter(variant => variant.enabled && variant.template_file_url)
                        return (
                            <div key={template.id}>
                                <h3>
                                    {template.name}
                                    {(template.metadata as { template_key?: string } | undefined)?.template_key && (
                                        <span className="prod-chip run ml-2" title="Un diseño con clave sólo sale en la pieza que lo pide: no se mezcla con los demás">
                                            Con clave «{(template.metadata as { template_key?: string }).template_key}»
                                        </span>
                                    )}
                                    <span className={cn('prod-chip ml-2', old ? 'warn' : template.active ? 'ok' : 'off')}>
                                        {old ? `Del año pasado · ${shortDate(template.created_at)}` : template.active ? 'Encendida' : 'Apagada'}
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

const PartRow = ({ view, sectionTitle, actions }: { view: PartView, sectionTitle: string, actions: PartActions }) => {
    const navigate = useNavigate()
    const chip = STATUS_CHIP[view.status]
    const agent = agentText(view.part.agent)
    const target = view.fresh[0]
    const missingFormats = ARTIFACTS.filter(({ key }) => view.formats[key] === 'missing' || view.formats[key] === 'stale')
    const needsNew = !target && view.status !== 'ready'
    const notes: { tone?: 'warn' | 'bad', text: string }[] = []

    if (view.carried) notes.push({ text: `Es el diseño de ${actions.currentLabel}: lo siguen usando en ${actions.monthLabel} las que iniciaron en ${actions.currentLabel} y entran tarde. Lo que le falte se agrega en esa misma plantilla y sirve desde hoy.` })
    if (view.risky && view.status !== 'ready') notes.push({ tone: 'warn', text: `El en vivo de ${actions.currentLabel} usa este mismo apartado: súbela APAGADA y enciéndela el día 1. Encendida hoy, cambia lo que sale hoy.` })
    if (view.status === 'stale' && !view.manual) {
        const old = view.stale[0]
        notes.push({ tone: 'warn', text: `Lo único que hay es la del año pasado${old ? ` (${shortDate(old.created_at)})` : ''}, y el motor toma la más vieja de las encendidas: al subir la nueva, apaga ésa.` })
    }
    if (view.status === 'uploaded') notes.push({ text: target?.active ? 'Ya está subida y encendida; le falta el acomodo de ese formato en su ficha.' : 'Ya está subida pero apagada: el motor no la toma hasta encenderla.' })
    if (agent) notes.push({ text: `${agent}. Su base vive en el servidor del agente y aquí no se ve: márcala cuando la entregue.` })
    // El agente tiene Ordenantes fijo en diciembre de 2026 (ops/consultant-images/agente.py, receta_de): otro mes no lo toma
    if (view.part.agent === 'ordenantes' && actions.period !== '2026-12') notes.push({ tone: 'warn', text: `El agente sólo tiene dadas de alta las Ordenantes de diciembre de 2026: para ${actions.monthLabel} hay que agregarlas en su código; si no, una plantilla con su marca no saca piezas.` })
    if (view.manual) notes.push({ text: `Marcado a mano como listo${view.part.mark?.by ? ` por ${view.part.mark.by}` : ''}.` })

    return (
        <div className={cn('ahd-part', view.status)}>
            <Thumb view={view} />
            <div className="min-w-0">
                <div className="ahd-part-name">
                    <span>{view.part.label}</span>
                    {view.part.scope_label && <span className="prod-chip off">{view.part.scope_label}</span>}
                    <span className={cn('prod-chip', chip.cls)}>{chip.text}</span>
                </div>
                <div className="ahd-fmts">
                    {ARTIFACTS.filter(({ key }) => view.formats[key] !== 'none').map(({ key, label }) => (
                        <span key={key} className={cn('ahd-fmt', view.formats[key])} title={`${label}: ${FORMAT_WORD[view.formats[key]]}`}>
                            <i className={cn('prod-fmt', FMT_ICON[key])} aria-hidden="true" />
                            {label} · {FORMAT_WORD[view.formats[key]].toLowerCase()}
                        </span>
                    ))}
                </div>
                {notes.length > 0 && (
                    <ul className="ahd-notes">
                        {notes.map(note => <li key={note.text} className={note.tone}>{note.text}</li>)}
                    </ul>
                )}
                <div className="prod-sec-actions ahd-actions">
                    {needsNew && (
                        <button type="button" className="vta-btn gro-primary ahd-up" onClick={() => actions.onUpload(view, sectionTitle)}>
                            <UploadIcon className="size-3.5" />Subir diseño
                        </button>
                    )}
                    {target && view.status !== 'ready' && (
                        <button type="button" className="vta-btn ahd-up" onClick={() => navigate(APP_ROUTES.CONFIGURATIONS.TEMPLATE_DETAIL.replace(':id', target.id))}>
                            <ExternalLinkIcon className="size-3.5" />
                            {missingFormats.length && !formatsOf(target).includes(missingFormats[0].key)
                                ? `Subir ${missingFormats[0].key === 'video' ? 'el video' : `la ${missingFormats[0].label.toLowerCase()}`} en su ficha`
                                : target.active ? 'Abrir su ficha' : 'Abrir su ficha para encenderla'}
                        </button>
                    )}
                    {(view.fresh.length > 0 || view.stale.length > 0) && (
                        <button type="button" className="prod-link" onClick={() => actions.onArt(view, sectionTitle)}>
                            <ImageIcon className="size-3.5" />Ver el arte
                        </button>
                    )}
                    {view.part.agent && !view.manual && view.status !== 'ready' && (
                        <button type="button" className="prod-link" disabled={actions.marking} onClick={() => actions.onMark(view, 'done')}>Su base ya está</button>
                    )}
                    {view.status === 'stale' && !view.manual && (
                        <button type="button" className="prod-link" disabled={actions.marking} onClick={() => actions.onMark(view, 'done')}>Se usa otra vez la del año pasado</button>
                    )}
                    {view.manual && (
                        <button type="button" className="prod-link" disabled={actions.marking} onClick={() => actions.onMark(view, null)}>Quitar la marca</button>
                    )}
                </div>
            </div>
        </div>
    )
}

const SectionRow = ({ section, actions }: { section: SectionView, actions: PartActions }) => {
    const [open, setOpen] = useState(section.status !== 'ready')
    const done = section.status === 'ready'
    const pending = section.parts.filter(view => view.status !== 'ready' && view.status !== 'skipped' && view.status !== 'none')
    const ready = section.parts.filter(view => view.status === 'ready')
    const [showReady, setShowReady] = useState(false)
    const worst = STATUS_CHIP[section.status]

    return (
        <div className={cn('prod-sec', done && 'done', section.status === 'missing' && 'bad', !open && 'slim')}>
            <div className="head">
                <StatusIcon kind={STATUS_KIND[section.status]} />
                <div className="min-w-0">
                    <div className="name">
                        <span>{section.title}</span>
                        <span className={cn('prod-chip', worst.cls)}>{done ? 'Lista' : `${worst.text}${pending.length > 1 ? ` · ${pending.length}` : ''}`}</span>
                    </div>
                    <div className="prod-sec-bar">
                        <span className={cn('prod-bar', done ? 'ok' : section.status === 'missing' ? 'bad' : 'warn')}>
                            <i className="d" style={{ width: `${section.total ? (100 * section.ready) / section.total : 0}%` }} />
                        </span>
                        <span><b>{num(section.ready)}</b> de {num(section.total)} {section.total === 1 ? 'diseño listo' : 'diseños listos'}</span>
                    </div>
                </div>
                <div className="big">{num(section.total - section.ready)}<small>{section.total - section.ready === 1 ? 'falta' : 'faltan'}</small></div>
            </div>

            {open && (
                <div className="prod-open ahd-parts">
                    {pending.map(view => <PartRow key={view.part.key} view={view} sectionTitle={section.title} actions={actions} />)}
                    {ready.length > 0 && (pending.length === 0 || showReady
                        ? ready.map(view => <PartRow key={view.part.key} view={view} sectionTitle={section.title} actions={actions} />)
                        : (
                            <button type="button" className="ahd-fold" onClick={() => setShowReady(true)}>
                                <StatusIcon kind="ok" />
                                <span><b>{num(ready.length)} {ready.length === 1 ? 'lista' : 'listas'}</b> · {ready.map(view => view.part.label).join(', ')}</span>
                            </button>
                        ))}
                </div>
            )}

            <div className="prod-sec-actions">
                <button type="button" className="prod-link" aria-expanded={open} onClick={() => setOpen(value => !value)}>
                    <ChevronDownIcon className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
                    {open ? 'Ocultar los diseños' : 'Ver los diseños'}
                </button>
            </div>
        </div>
    )
}

/** Un bloque (cierre o en vivo): lo que falta arriba y las secciones listas dobladas en una línea */
const Block = ({ title, aside, sections, actions, empty }: { title: string, aside: string, sections: SectionView[], actions: PartActions, empty: string }) => {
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
            {open.map(section => <SectionRow key={section.id} section={section} actions={actions} />)}
            {done.length > 0 && (showDone || !open.length
                ? done.map(section => <SectionRow key={section.id} section={section} actions={actions} />)
                : (
                    <button type="button" className="op-fold" onClick={() => setShowDone(true)}>
                        <StatusIcon kind="ok" />
                        <span><b>{num(done.length)} {done.length === 1 ? 'sección lista' : 'secciones listas'}</b> · {done.map(section => section.title).join(', ')}</span>
                    </button>
                ))}
        </section>
    )
}

const OTHER_STATE: Record<MonthPrepItem['state'], { cls: string, text: string, kind: StatusKind }> = {
    ready: { cls: 'ok', text: 'Listo', kind: 'ok' },
    partial: { cls: 'warn', text: 'A medias', kind: 'warn' },
    missing: { cls: 'bad', text: 'Falta', kind: 'bad' },
    skipped: { cls: 'off', text: 'No va este mes', kind: 'plain' },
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
                return (
                    <div key={item.key} className={cn('prod-sec slim', item.state === 'ready' && 'done')}>
                        <div className="head">
                            <StatusIcon kind={state.kind} />
                            <div className="min-w-0">
                                <div className="name">
                                    <span>{item.title}</span>
                                    <span className={cn('prod-chip', state.cls)}>{state.text}</span>
                                </div>
                                <div className="meta">{item.detail}{item.when ? ` · ${item.when.charAt(0).toLowerCase()}${item.when.slice(1)}` : ''}</div>
                                {OTHER_CAUTION[item.key] && item.state !== 'ready' && <div className="ahd-caution">{OTHER_CAUTION[item.key]}</div>}
                            </div>
                        </div>
                        <div className="prod-sec-actions">
                            {item.key === 'newsletter:template' && (
                                <button type="button" className="prod-link" onClick={() => navigate(APP_ROUTES.TEMPLATES.REPORTS)}>
                                    <ExternalLinkIcon className="size-3.5" />Ir a las plantillas del boletín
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
        <span className="pub-skel h-[150px] rounded-3xl" />
        <div className="prod-meters">{[0, 1, 2].map(index => <span key={index} className="pub-skel h-[96px] rounded-3xl" />)}</div>
        <span className="pub-skel h-[320px] rounded-3xl" />
    </div>
)

/**
 * Operación → Adelantar el mes (16-dic-2026). Lo que el mes que viene va a pedir, para subirlo antes y que el día 1 todo
 * arranque con su diseño: la cifra (cuántos pide, cuántos están, cuántos faltan y los días que quedan), el cierre del mes
 * que termina y el en vivo del que empieza por separado, y lo demás del mes. Cada diseño con su arte y «Subir diseño», que
 * abre el alta de plantillas de siempre con todo puesto.
 */
const AheadBoard = ({ period, enabled }: { period: string, enabled: boolean }) => {
    const { data, loading, isRefetching, error, retry } = useMonthAhead(period, enabled)
    const { templates, loading: loadingTemplates } = usePostTemplates()
    const { mark, marking } = useMonthAheadMark(period)
    const [uploading, setUploading] = useState<{ view: PartView, title: string } | null>(null)
    const [art, setArt] = useState<{ view: PartView, title: string } | null>(null)

    const blocks = useMemo(() => (data ? buildBlocks(data, templates) : null), [data, templates])

    if (!data || !blocks) {
        if (error && !loading) {
            return (
                <section className="shell-glass grid justify-items-start gap-2 rounded-3xl px-6 py-8" role="alert">
                    <h2 className="text-[16px] font-extrabold tracking-tight text-foreground">No se pudo revisar el mes que viene</h2>
                    <p className="text-[13px] text-muted-foreground">El servidor no contestó. Puede ser un momento; vuelve a intentarlo.</p>
                    <button type="button" className="op-retry" onClick={retry}><RotateCwIcon className="size-3.5" />Reintentar</button>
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
    const first = all.filter(section => section.status === 'missing').slice(0, 3).map(section => `${section.title}${section.when === 'closing' ? ` (cierre)` : ''}`)

    const actions: PartActions = {
        period,
        monthLabel,
        currentLabel: data.current_label || previousLabel,
        marking,
        onUpload: (view, title) => setUploading({ view, title }),
        onArt: (view, title) => setArt({ view, title }),
        onMark: (view, state) => { void mark(`part:${view.part.key}`, state, state === 'done' && view.status === 'stale' ? 'Se usa otra vez la del año pasado' : undefined) },
    }

    const upload = uploading?.view
    const servedYear = upload ? servedStart(upload.part, period).getFullYear() : year
    /* El nombre lleva el mes y el AÑO (el `month` no lo trae): cabe en los 50 que acepta la API */
    const suffix = upload ? ` · ${monthName(upload.part.month).slice(0, 3)} ${servedYear}` : ''
    const uploadName = upload ? `${`${uploading.title} · ${upload.part.label}`.slice(0, 50 - suffix.length).trimEnd()}${suffix}` : ''
    const uploadMeta = upload?.part.scope === 'col' ? { country: 'COL' } : upload?.part.scope === 'area' ? { audience: 'area' } : undefined

    return (
        <div className="grid min-w-0 grid-cols-1 gap-3.5">
            <section className="prod-hero shell-glass pulse-rise rounded-3xl">
                <div className="min-w-0">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        {pending === 0 ? <span className="prod-chip ok">Todo listo</span> : <span className="prod-chip run">Adelantando</span>}
                        <span className="prod-chip off">{data.days_left === 0 ? 'Empieza hoy' : `Faltan ${num(data.days_left)} ${data.days_left === 1 ? 'día' : 'días'}`}</span>
                    </div>
                    <h2>{monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)} {year}</h2>
                    <p className="sub">
                        <b>Pide {num(counts.total)} diseños: {num(counts.ready)} {counts.ready === 1 ? 'está' : 'están'} y {pending === 1 ? 'falta 1' : `faltan ${num(pending)}`}</b>
                        {' '}· el cierre de {previousLabel} y el en vivo de {monthLabel}
                    </p>
                    {(counts.uploaded > 0 || counts.stale > 0) && (
                        <p className="sub">
                            {[counts.missing ? `${num(counts.missing)} sin nada` : '', counts.uploaded ? `${num(counts.uploaded)} subidos que falta encender` : '', counts.stale ? `${num(counts.stale)} son los del año pasado` : ''].filter(Boolean).join(' · ')}
                        </p>
                    )}
                    {first.length > 0 && <p className="ahd-first">Empieza por: {first.join(', ')}</p>}
                </div>
                <div className="prod-ring" style={{ '--p': Math.min(100, percent ?? 0) } as CSSProperties}>
                    <div><b>{pctLabel(percent)}</b><small>listo</small></div>
                </div>
            </section>

            <div className="prod-meters">
                {ARTIFACTS.map(({ key, label }) => {
                    const format = formats[key]
                    const done = format.total > 0 && format.ready >= format.total
                    return (
                        <div key={key} className="prod-meter shell-glass pulse-rise rounded-3xl">
                            <div className="top">
                                <span className="lbl"><i className={cn('prod-fmt', FMT_ICON[key])} aria-hidden="true" />{{ image: 'Verticales', image_square: 'Cuadradas', video: 'Video' }[key] ?? label}</span>
                                <span className="pct">{pctLabel(format.total ? (100 * format.ready) / format.total : null)}</span>
                            </div>
                            <div className="num"><b>{num(format.ready)}</b> de {num(format.total)} diseños que lo llevan</div>
                            <span className={cn('prod-bar', done && 'ok')}><i className="d" style={{ width: `${format.total ? (100 * format.ready) / format.total : 0}%` }} /></span>
                        </div>
                    )
                })}
            </div>

            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-muted-foreground">
                {isRefetching || loadingTemplates ? <Loader2Icon className="size-3 animate-spin" /> : <ClockIcon className="size-3" />}
                <span>Revisado a las {clock(data.computed_at) || '—'} · se vuelve a revisar solo al subir o cambiar una plantilla</span>
            </div>

            <Block
                title={`Cierre de ${previousLabel}`}
                aside={`Se entrega los primeros días de ${monthLabel}`}
                sections={blocks.closing}
                actions={actions}
                empty={`El cierre de ${previousLabel} no pide diseños nuevos.`}
            />
            <Block
                title={`En vivo de ${monthLabel}`}
                aside="Desde el día 1"
                sections={blocks.live}
                actions={actions}
                empty={`El en vivo de ${monthLabel} no pide diseños.`}
            />
            <OtherBlock items={otherItems(data)} marking={marking} onMark={(key, state) => { void mark(key, state) }} />

            <ArtModal view={art?.view ?? null} sectionTitle={art?.title ?? ''} onClose={() => setArt(null)} />
            <NewTemplateDialog
                key={upload?.part.key ?? 'closed'}
                open={!!upload}
                onClose={() => { setUploading(null); retry() }}
                defaults={upload ? {
                    name: uploadName,
                    month: upload.part.month,
                    template_group: upload.part.section,
                    template_subgroup: upload.part.sub_section,
                    active: !upload.risky,
                    ...(uploadMeta ? { metadata: { pink_circle_months: null, ...uploadMeta } } : {}),
                } : undefined}
                lockActive={upload?.risky ? `Nace apagada: el en vivo de ${actions.currentLabel} usa este mismo apartado. Enciéndela el 1 de ${monthLabel}.` : null}
                intro={upload && (
                    <div className="ahd-intro">
                        <b>{uploading.title} · {upload.part.label}</b>
                        <span>{partWhere(upload)} · se guarda en el mes {upload.part.month} ({monthName(upload.part.month)}) de las plantillas</span>
                        <span>Formatos que pide: {ARTIFACTS.filter(({ key }) => upload.formats[key] !== 'none').map(({ label }) => label.toLowerCase()).join(', ')}. La cuadrada y el video se agregan después en su ficha.</span>
                        {upload.stale.length > 0 && <span className="warn">Sigue encendida la del año pasado: apágala cuando la nueva esté lista, o el motor seguirá tomando ésa.</span>}
                    </div>
                )}
            />
        </div>
    )
}

export default AheadBoard
