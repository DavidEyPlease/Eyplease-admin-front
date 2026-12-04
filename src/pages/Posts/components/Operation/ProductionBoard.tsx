import { CSSProperties, useState } from 'react'
import { ChevronDownIcon, ImageIcon } from 'lucide-react'

import {
    OperationProduction,
    ProductionNow,
    ProductionSection,
    ProductionStep,
    ProductionStepKey,
    ProductionTone,
} from '@/interfaces/operation'
import { cn } from '@/lib/utils'
import { formatNumber } from '../../page-utils'
import PinkCloseIssues from './PinkCloseIssues'
import ProductionSamplesModal from './ProductionSamples'
import './production.css'

const STEP_ORDER: ProductionStepKey[] = ['design', 'vertical', 'square', 'video', 'delivered']

const STEP_TITLES: Record<ProductionStepKey, string> = {
    design: 'Plantillas',
    vertical: 'Verticales',
    square: 'Cuadradas',
    video: 'Capas y video',
    delivered: 'Entregadas',
}

const CHIP: Record<ProductionTone, string> = { ok: 'ok', run: 'run', warn: 'warn', bad: 'bad', plain: 'off' }

const pct = (part: number, total: number) => (total > 0 ? Math.min(100, (100 * part) / total) : 0)
const pctLabel = (value: number | null) => (value === null ? '—' : `${Number.isInteger(value) ? value : value.toFixed(1)}%`)

/** El dibujito de cada formato: vertical, cuadrada, video (triángulo) y entregada (círculo). */
export const FormatIcon = ({ step }: { step: ProductionStepKey }) => {
    if (step === 'design') return null
    return <i className={cn('prod-fmt', step)} aria-hidden="true" />
}

/** La barra: lo terminado lleno; lo provisional y lo que está en fila, rayado. */
const Bar = ({ done, striped = 0, total, tone }: { done: number, striped?: number, total: number, tone?: 'ok' | 'warn' }) => (
    <span className={cn('prod-bar', tone)}>
        <i className="d" style={{ width: `${pct(done, total)}%` }} />
        {striped > 0 && <i className="p" style={{ width: `${Math.min(pct(striped, total), 100 - pct(done, total))}%` }} />}
    </span>
)

const Meter = ({ step, title, done, total, striped, hint, hintTone }: {
    step: ProductionStepKey, title: string, done: number, total: number, striped?: number, hint: string, hintTone?: 'bad' | 'warn'
}) => (
    <div className="prod-meter shell-glass pulse-rise rounded-3xl">
        <div className="top">
            <span className="lbl"><FormatIcon step={step} />{title}</span>
            <span className="pct">{pctLabel(total > 0 ? Math.round(pct(done, total)) : null)}</span>
        </div>
        <div className="num"><b>{formatNumber(done)}</b> de {formatNumber(total)} {step === 'delivered' ? 'avisadas' : step === 'video' ? 'terminados' : 'terminadas'}</div>
        <Bar done={done} striped={striped} total={total} tone={total > 0 && done >= total ? 'ok' : undefined} />
        <div className={cn('hint', hintTone)}>{hint}</div>
    </div>
)

/**
 * Cómo se ve un paso: terminado, el de ahora, detenido o esperando su turno. Un formato está detenido cuando se queda
 * atrás de donde nace (la vertical de lo publicado; la cuadrada y el video, de la vertical) y nada lo está haciendo.
 */
const stepState = (section: ProductionSection, key: ProductionStepKey, step: ProductionStep) => {
    if (step.complete) return 'done'
    if (key === 'design') return 'block'

    const working = ['running', 'agent'].includes(section.status.code)
    if (key === 'delivered') return (step.incomplete ?? 0) > 0 ? 'block' : working && section.current === key ? 'now' : step.done === 0 ? 'wait' : ''

    const moving = (step.queued ?? 0) > 0 || (step.provisional ?? 0) > 0
    const source = key === 'vertical' ? section.posts : section.steps.vertical?.done ?? section.posts
    if (!moving && step.done + (step.provisional ?? 0) < source) return 'block'
    if ((working || moving) && section.current === key) return 'now'
    return step.done === 0 && !moving ? 'wait' : ''
}

/** La hora de México de una fecha de la API, como la escriben sus notas («13:40»). */
const clock = (iso?: string | null) => iso
    ? new Date(iso).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: 'America/Mexico_City' })
    : ''

/** El ritmo de lo que está en fila, como lo midió la API: a cuántas por hora y cuándo termina, o si espera turno. */
const paceLabel = (step: ProductionStep) => {
    if (!step.queued) return ''
    if (step.per_hour && step.eta) return `${formatNumber(step.queued)} en fila · ~${formatNumber(step.per_hour)} por hora · terminan como a las ${clock(step.eta)}`
    if (step.started_at) return `${formatNumber(step.queued)} en fila · sin avance desde las ${clock(step.last_at)}`
    if (step.measured) return `${formatNumber(step.queued)} en fila · esperando turno`
    return `${formatNumber(step.queued)} en fila`
}

const StepBox = ({ section, stepKey, step }: { section: ProductionSection, stepKey: ProductionStepKey, step: ProductionStep }) => {
    const state = stepState(section, stepKey, step)
    const striped = (step.provisional ?? 0) + (step.queued ?? 0)
    const title = stepKey === 'design'
        ? (step.missing?.length ? `Faltan: ${step.missing.join(', ')}` : 'Todas las plantillas del mes están activas')
        : stepKey === 'delivered'
            ? [
                `${formatNumber(step.done)} avisadas con todos sus formatos`,
                step.incomplete ? `${formatNumber(step.incomplete)} avisadas a medias` : '',
                step.waiting ? `${formatNumber(step.waiting)} completas sin avisar` : '',
            ].filter(Boolean).join(' · ')
            : [
                `${formatNumber(step.done)} terminadas`,
                step.provisional ? `${formatNumber(step.provisional)} con arte provisional` : '',
                paceLabel(step),
            ].filter(Boolean).join(' · ')

    const batches = section.batches?.filter(batch => batch.format === stepKey) ?? []
    if (batches.length) {
        const agentBatches = batches.filter(batch => batch.source === 'agent')
        const renderBatches = batches.filter(batch => batch.source === 'render')
        if (!agentBatches.length) {
            return (
                <div className={cn('prod-step', state)} title={title}>
                    <div className="t"><FormatIcon step={stepKey} />{STEP_TITLES[stepKey]}</div>
                    <div className="c">{formatNumber(step.done)} <small>/ {formatNumber(step.total)}</small></div>
                    <small>Con formato final en la app</small>
                    <Bar done={step.done} total={step.total} striped={striped} tone={step.complete ? 'ok' : undefined} />
                    {!!step.provisional && <small>Con arte provisional · {formatNumber(step.provisional)}</small>}
                    {!!step.queued && <small className="prod-pace">{paceLabel(step)}</small>}
                    <details className="prod-batch-detail">
                        <summary>Ver corridas de generación</summary>
                        {renderBatches.map((batch, index) => <p key={index}>
                            {batch.name} · {formatNumber(batch.made)} / {formatNumber(batch.total)} generadas
                            {!!batch.failed && ` · ${formatNumber(batch.failed)} con error`}
                        </p>)}
                    </details>
                </div>
            )
        }
        const primary = agentBatches
        const total = primary.reduce((sum, batch) => sum + batch.total, 0)
        const made = primary.reduce((sum, batch) => sum + batch.made, 0)
        const reconciled = primary.every(batch => batch.publication
            && batch.publication.published + batch.publication.excluded === batch.total)
        if (reconciled) {
            const published = primary.reduce((sum, batch) => sum + batch.publication!.published, 0)
            const eligible = total - primary.reduce((sum, batch) => sum + batch.publication!.excluded, 0)
            return (
                <div className="prod-step done">
                    <div className="t"><FormatIcon step={stepKey} />{STEP_TITLES[stepKey]}</div>
                    <div className="c">{formatNumber(published)} <small>/ {formatNumber(eligible)}</small></div>
                    <small>{published ? 'Publicadas en la app según plan' : 'Sin entregas según plan'}</small>
                    <Bar done={published} total={eligible} tone="ok" />
                </div>
            )
        }
        const reviewed = agentBatches.reduce((sum, batch) => sum + (batch.reviewed ?? 0), 0)
        const finished = total > 0 && primary.every(batch => batch.made >= batch.total)
        const working = primary.some(batch => batch.made + (batch.failed ?? 0) < batch.total
            && (batch.source === 'agent' ? batch.status === 'trabajando' : batch.status === 'running'))
        return (
            <div className={cn('prod-step', finished && 'done', working && 'now')}>
                <div className="t"><FormatIcon step={stepKey} />{STEP_TITLES[stepKey]}</div>
                <div className="prod-batch">
                    <div className="c">{formatNumber(made)} <small>/ {formatNumber(total)}</small></div>
                    <small>Montadas en el servidor</small>
                    <Bar done={made} total={total} tone={total > 0 && made === total ? 'ok' : undefined} />
                    {agentBatches.length > 0 && <small title="Piezas cuyo recibo de revisión confirma la aprobación del formato.">Aprobadas tras revisión · {formatNumber(reviewed)}</small>}
                    {!!step.queued && <small className={cn('prod-pace', step.started_at && !step.per_hour && 'bad')}>{paceLabel(step)}</small>}
                </div>
                {batches.length > 1 && <details className="prod-batch-detail">
                    <summary>Ver {batches.length} lotes</summary>
                    {batches.map((batch, index) => <p key={index}>
                        {batch.name} · {formatNumber(batch.made)} / {formatNumber(batch.total)}
                        {batch.source === 'render' ? ' generadas' : ' montadas'}
                        {!!batch.failed && ` · ${formatNumber(batch.failed)} con error`}
                    </p>)}
                </details>}
                <small className="prod-catalog">En publicaciones de la sección · {formatNumber(step.done + (step.provisional ?? 0))}</small>
            </div>
        )
    }
    const designReports = stepKey === 'design' ? section.reports.filter(report => report.work === 'diseno') : []
    if (designReports.length) {
        return (
            <div className="prod-step">
                <div className="t">Plantillas</div>
                {designReports.map(report => {
                    const made = Math.min(report.total, ...Object.values(report.done))
                    return <div className="prod-batch" key={report.id}>
                        <div className="c">{formatNumber(made)} <small>de {formatNumber(report.total)}</small></div>
                        <small>{['entregado', 'aplicado'].includes(report.status) ? 'Modelos entregados' : 'Modelos preparados'}</small>
                        <Bar done={made} total={report.total} tone={made === report.total ? 'ok' : undefined} />
                    </div>
                })}
            </div>
        )
    }
    return (
        <div className={cn('prod-step', state)} title={title}>
            <div className="t"><FormatIcon step={stepKey} />{STEP_TITLES[stepKey]}</div>
            <div className="c">
                {stepKey === 'design'
                    ? <>{formatNumber(step.done)} <small>de {formatNumber(step.total)}</small></>
                    : <>{formatNumber(step.done)} <small>/ {formatNumber(step.total)}</small></>}
            </div>
            <Bar done={step.done} striped={stepKey === 'design' ? 0 : striped} total={step.total} tone={state === 'done' ? 'ok' : state === 'block' ? 'warn' : undefined} />
            {!!step.queued && <small className={cn('prod-pace', step.started_at && !step.per_hour && 'bad')}>{paceLabel(step)}</small>}
        </div>
    )
}

const Meta = ({ section }: { section: ProductionSection }) => {
    const parts: React.ReactNode[] = [<>Previstas para entrega <b>{formatNumber(section.total)}</b></>]
    if (section.clients) parts.push(<>{formatNumber(section.clients)} clientas</>)
    if (section.makers.astra) parts.push(<>Astra <b>{formatNumber(section.makers.astra)}</b></>)
    if (section.makers.agent) parts.push(<>agente IA <b>{formatNumber(section.makers.agent)}</b></>)
    if (section.makers.template) parts.push(<>plantilla <b>{formatNumber(section.makers.template)}</b></>)
    if (section.sections.length > 1 && section.pending_by_section?.length) {
        parts.push(<>Pendientes · {section.pending_by_section.map(row => `${row.name} (${formatNumber(row.count)})`).join(', ')}</>)
    }
    if (section.when) parts.push(<>{section.when.charAt(0).toLowerCase() + section.when.slice(1)}</>)
    if (section.paused) parts.push(<>{formatNumber(section.paused)} apagadas a propósito</>)

    return (
        <div className="meta">
            {parts.map((part, index) => <span key={index}>{index > 0 && ' · '}{part}</span>)}
        </div>
    )
}

const SectionRow = ({ section, onSamples, period }: { period: string, section: ProductionSection, onSamples: (section: ProductionSection) => void }) => {
    const done = section.status.code === 'done'
    const [open, setOpen] = useState(!done)
    const active = !done && section.current !== null && ['running', 'agent', 'incomplete', 'missing'].includes(section.status.code)
    const steps = STEP_ORDER.filter(key => section.steps[key] || section.batches?.some(batch => batch.format === key))
    const privateBatches = section.batches?.filter(batch => batch.source === 'agent') ?? []
    const targets = privateBatches.reduce((sum, batch) => sum + batch.total, 0)
    const made = privateBatches.reduce((sum, batch) => sum + batch.made, 0)
    const percent = targets ? (made >= targets ? 100 : Math.min(99.9, Math.round(1000 * made / targets) / 10)) : section.percent

    return (
        <div className={cn('prod-sec', done && 'done', active && 'active', !open && 'slim')}>
            <div className="head">
                <span className="n">{done ? '✓' : section.order}</span>
                <div className="min-w-0">
                    <div className="name">
                        {section.name}
                        <span className={cn('prod-chip', CHIP[section.status.tone])}>{section.status.label}</span>
                    </div>
                    <Meta section={section} />
                </div>
                <div className="big">{pctLabel(percent)}<small>{privateBatches.length ? 'del montaje privado' : 'de la sección'}</small></div>
            </div>

            {open && (
                <>
                    <div className="prod-steps" style={{ '--cols': steps.length } as CSSProperties}>
                        {steps.map(key => <StepBox key={key} section={section} stepKey={key} step={section.steps[key] ?? {label: STEP_TITLES[key], done: 0, total: 0, complete: false}} />)}
                    </div>
                </>
            )}

            <div className="prod-sec-actions">
                {section.key === 'pink_circle' && period === '2026-11' && <PinkCloseIssues/>}
                <button type="button" className="prod-link" onClick={() => setOpen(value => !value)}>
                    <ChevronDownIcon className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
                    {open ? 'Ocultar detalle' : 'Ver detalle'}
                </button>
                <button type="button" className="prod-link" onClick={() => onSamples(section)}>
                    <ImageIcon className="size-3.5" />Ver el arte
                </button>
            </div>
        </div>
    )
}

// Flujo interno del cierre: datos del mes cerrado, vertical, cuadrada, capas, video y entrega.
// Las llaves y los reportes de agentes se administran independientemente de esta vista.
const ActivityRows = ({ items }: { items: ProductionNow[] }) => (
    <>
        {items.map((item, index) => (
            <div key={index} className="prod-now">
                <i className={cn('dot', item.tone)} aria-hidden="true" />
                <div className="min-w-0"><b>{item.title}</b><small>{item.text}</small></div>
            </div>
        ))}
    </>
)

const NowCard = ({ production }: { production: OperationProduction }) => {
    const active = production.now.filter(item => item.tone === 'run')
    const pending = production.now.filter(item => item.tone !== 'run')
    return (
        <section className="prod-card shell-glass pulse-rise rounded-3xl">
            <h3>Ahora mismo</h3>
            {active.length ? <ActivityRows items={active} /> : <p className="prod-empty">Sin actividad reciente reportada.</p>}
            {pending.length > 0 && (
                <details className="prod-pending">
                    <summary>En fila y pendientes · {formatNumber(pending.length)}</summary>
                    <ActivityRows items={pending} />
                </details>
            )}
        </section>
    )
}

const dayChips = (today: string) => {
    const date = new Date(`${today}T12:00:00`)
    const month = date.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')
    return { start: `1-${month}`, day: date.getDate() }
}

interface Props {
    production: OperationProduction
    /** El mes que se cierra («noviembre») y el que corre («diciembre») */
    closingLabel: string
    monthLabel: string
    today: string
}

/**
 * Producción del cierre (3-dic-2026, la maqueta que aprobó David): cuánto toca entregar por sección y cómo van las
 * verticales, cuadradas, videos y avisos; qué se está haciendo ahora y quién reporta. Los agentes (Astra, Sol…) reportan
 * su avance con su llave y aquí sale como provisional hasta que su arte se pega.
 */
const ProductionBoard = ({ production, closingLabel, monthLabel, today }: Props) => {
    const [samplesOf, setSamplesOf] = useState<ProductionSection | null>(null)
    const { summary } = production
    const { vertical, square, video } = summary.formats
    const { start, day } = dayChips(today)
    const batchHint = (format: 'vertical' | 'square' | 'video', fallback: string) => {
        const batches = production.sections.flatMap(section => section.batches ?? []).filter(batch => batch.source === 'agent' && batch.format === format)
        return batches.length
            ? `${formatNumber(batches.reduce((sum, batch) => sum + batch.made, 0))} de ${formatNumber(batches.reduce((sum, batch) => sum + batch.total, 0))} en montaje privado`
            : fallback
    }

    return (
        <div className="grid min-w-0 gap-3.5">
            <section className="prod-hero shell-glass pulse-rise rounded-3xl">
                <div className="min-w-0">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        {summary.complete
                            ? <span className="prod-chip ok">Cierre entregado</span>
                            : <span className="prod-chip run">En producción</span>}
                        <span className="prod-chip off">Arrancó solo el {start}</span>
                        <span className="prod-chip off">Día {day}</span>
                    </div>
                    <h2>Cierre de {closingLabel}</h2>
                    <p className="sub">
                        Hay que entregar <b>{formatNumber(summary.total)} piezas</b> en {summary.sections} secciones, cada una en{' '}
                        <b>vertical, cuadrada y video</b>. Cuando esto llegue a 100 %, la página pasa al en vivo de {monthLabel}.
                    </p>
                </div>
                <div className="prod-ring" style={{ '--p': summary.percent ?? 0 } as CSSProperties}>
                    <div><b>{pctLabel(summary.percent === null ? null : Math.round(summary.percent))}</b><small>del cierre</small></div>
                </div>
            </section>

            <div className="prod-meters">
                <Meter
                    step="vertical" title="Verticales" done={vertical.done} total={vertical.total} striped={vertical.provisional + vertical.queued}
                    hint={batchHint('vertical', vertical.provisional ? `${formatNumber(vertical.provisional)} con arte provisional (rayado)` : vertical.queued ? `${formatNumber(vertical.queued)} en fila` : 'Ninguna con arte provisional')}
                />
                <Meter
                    step="square" title="Cuadradas" done={square.done} total={square.total} striped={square.provisional + square.queued}
                    hint={batchHint('square', 'Salen del mismo arte que la vertical')}
                />
                <Meter
                    step="video" title="Videos" done={video.done} total={video.total} striped={video.provisional + video.queued}
                    hint={batchHint('video', `Nacen de la vertical final, por capas${video.queued ? ` · ${formatNumber(video.queued)} en fila` : ''}`)}
                />
                <Meter
                    step="delivered" title="Entregadas" done={summary.delivered.done} total={summary.delivered.total}
                    hint={summary.delivered.incomplete
                        ? `${formatNumber(summary.delivered.incomplete)} se avisaron antes de estar completas`
                        : summary.delivered.waiting ? `${formatNumber(summary.delivered.waiting)} completas esperan el aviso` : 'Avisadas con sus 3 formatos'}
                    hintTone={summary.delivered.incomplete ? 'bad' : undefined}
                />
            </div>

            <div className="prod-body">
                <section className="prod-board shell-glass pulse-rise min-w-0 rounded-3xl">
                    <header>
                        <h2>Línea de producción</h2>
                        <span className="aside">{summary.sections_done} de {summary.sections} secciones {summary.sections_done === 1 ? 'terminada' : 'terminadas'}</span>
                    </header>
                    <div className="prod-legend">
                        <span><i className="sw ok" />Terminado</span>
                        <span><i className="sw run" />Avanza</span>
                        <span><i className="sw striped" />Provisional / en fila</span>
                        <span><i className="sw warn" />Detenido</span>
                    </div>
                    {production.sections.map(section => <SectionRow period={production.period} key={section.key} section={section} onSamples={setSamplesOf} />)}
                </section>

                <aside className="grid content-start gap-3.5">
                    <NowCard production={production} />
                </aside>
            </div>

            <ProductionSamplesModal key={samplesOf?.key ?? 'closed'} period={production.period} section={samplesOf} onClose={() => setSamplesOf(null)} />
        </div>
    )
}

export default ProductionBoard
