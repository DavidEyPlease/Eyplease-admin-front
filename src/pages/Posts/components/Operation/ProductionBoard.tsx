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
import {
    clock,
    num,
    pctLabel,
    sectionDelivered,
    sectionDeliveredPercent,
    sectionProblems,
    summaryDeliveredPercent,
} from '../../operation.utils'
import PinkCloseIssues from './PinkCloseIssues'
import ProductionSamplesModal from './ProductionSamples'
import StatusIcon, { StatusKind } from './StatusIcon'
import './production.css'

const FORMAT_STEPS: ProductionStepKey[] = ['vertical', 'square', 'video', 'delivered']

/** Las palabras del PLAN §3: Diseños · Verticales · Cuadradas · Video · Entregadas */
const STEP_TITLES: Record<ProductionStepKey, string> = {
    design: 'Diseños',
    vertical: 'Verticales',
    square: 'Cuadradas',
    video: 'Video',
    delivered: 'Entregadas',
}

const CHIP: Record<ProductionTone, string> = { ok: 'ok', run: 'run', warn: 'warn', bad: 'bad', plain: 'off' }
const KIND: Record<ProductionTone, StatusKind> = { ok: 'ok', run: 'run', warn: 'warn', bad: 'bad', plain: 'plain' }

const pct = (part: number, total: number) => (total > 0 ? Math.min(100, (100 * part) / total) : 0)

/** El dibujito de cada formato: vertical, cuadrada, video (triángulo) y entregada (círculo). */
export const FormatIcon = ({ step }: { step: ProductionStepKey }) => {
    if (step === 'design') return null
    return <i className={cn('prod-fmt', step)} aria-hidden="true" />
}

/** La barra: lo hecho lleno; lo que está en fila o por confirmar, rayado. El color lo pone quien la usa. */
const Bar = ({ done, striped = 0, total, tone }: { done: number, striped?: number, total: number, tone?: string }) => (
    <span className={cn('prod-bar', tone)}>
        <i className="d" style={{ width: `${pct(done, total)}%` }} />
        {striped > 0 && <i className="p" style={{ width: `${Math.min(pct(striped, total), 100 - pct(done, total))}%` }} />}
    </span>
)

const Meter = ({ step, title, done, total, striped, unit, hint, hintTone }: {
    step: ProductionStepKey, title: string, done: number, total: number, striped?: number, unit: string, hint: string, hintTone?: 'bad' | 'warn'
}) => (
    <div className="prod-meter shell-glass pulse-rise rounded-3xl">
        <div className="top">
            <span className="lbl"><FormatIcon step={step} />{title}</span>
            <span className="pct">{pctLabel(total > 0 ? pct(done, total) : null)}</span>
        </div>
        <div className="num"><b>{num(done)}</b> de {num(total)} {unit}</div>
        <Bar done={done} striped={striped} total={total} tone={total > 0 && done >= total ? 'ok' : undefined} />
        <div className={cn('hint', hintTone)}>{hint}</div>
    </div>
)

/** El ritmo de lo que está en fila, como lo midió la API: a cuántas por hora y cuándo termina, o si espera turno. */
const paceLabel = (step: ProductionStep) => {
    if (!step.queued) return ''
    if (step.per_hour && step.eta) return `${num(step.queued)} en fila · ~${num(step.per_hour)} por hora · terminan como a las ${clock(step.eta)}`
    if (step.started_at) return `${num(step.queued)} en fila · sin avance desde las ${clock(step.last_at)}`
    if (step.measured) return `${num(step.queued)} en fila · esperando turno`
    return `${num(step.queued)} en fila`
}

/** Una caja de formato: hechas de las que hay que entregar. Entregadas = completas y avisadas. */
/** `quiet`: la sección ya dice sus problemas (`problems`); la caja Entregadas no los repite. */
const StepBox = ({ stepKey, step, quiet }: { stepKey: ProductionStepKey, step: ProductionStep, quiet?: boolean }) => {
    const striped = (step.provisional ?? 0) + (step.queued ?? 0)
    const complete = step.complete || (step.total > 0 && step.done >= step.total)
    const notes = stepKey === 'delivered'
        ? quiet ? [] : [
            step.incomplete ? `${num(step.incomplete)} ${step.incomplete === 1 ? 'avisada sin estar completa' : 'avisadas sin estar completas'}` : '',
            step.waiting ? `${num(step.waiting)} ${step.waiting === 1 ? 'completa sin avisar' : 'completas sin avisar'}` : '',
        ]
        : [step.provisional ? `${num(step.provisional)} más del agente, por confirmar` : '', paceLabel(step)]
    return (
        <div className={cn('prod-step', complete && 'done')}>
            <div className="t"><FormatIcon step={stepKey} />{STEP_TITLES[stepKey]}</div>
            <div className="c">{num(step.done)} <small>de {num(step.total)}</small></div>
            <Bar done={step.done} striped={stepKey === 'delivered' ? 0 : striped} total={step.total} tone={complete ? 'ok' : undefined} />
            {notes.filter(Boolean).map(note => <small key={note} className="live-note">{note}</small>)}
        </div>
    )
}

/** Las cajas de Diseños, una por encargo y CON su nombre. Con la API de antes: el reporte de diseño o el paso del catálogo. */
const designBoxes = (section: ProductionSection) => {
    if (section.design_boxes) return section.design_boxes
    const reports = (section.reports ?? []).filter(report => report.work === 'diseno')
    if (reports.length) {
        return reports.map(report => {
            const done = Object.values(report.done ?? {}).filter((value): value is number => typeof value === 'number')
            return { name: report.assignment, ready: done.length ? Math.min(report.total, ...done) : 0, total: report.total }
        })
    }
    const design = section.steps?.design
    return design ? [{ name: design.missing?.length ? `Faltan: ${design.missing.join(', ')}` : '', ready: design.done, total: design.total }] : []
}

const DesignBox = ({ box }: { box: { name: string, ready: number, total: number } }) => {
    const complete = box.total > 0 && box.ready >= box.total
    return (
        <div className={cn('prod-step', complete ? 'done' : 'block')} title={box.name}>
            <div className="t">Diseños</div>
            <div className="c">{num(box.ready)} <small>de {num(box.total)}</small></div>
            <Bar done={box.ready} total={box.total} tone={complete ? 'ok' : 'warn'} />
            {box.name && <small className="live-note clamp">{box.name}</small>}
        </div>
    )
}

/** La línea del lote del agente: «El agente hizo 600 de 702 · 512 publicadas · 13 sin apartado». */
const LotLine = ({ section }: { section: ProductionSection }) => {
    const agentBatches = (section.batches ?? []).filter(batch => batch.source === 'agent')
    let lot = section.lot ?? null
    if (!lot && agentBatches.length) {
        // Con la API de antes: la vertical del lote (la cuadrada va igual)
        const vertical = agentBatches.filter(batch => batch.format === 'vertical')
        const rows = vertical.length ? vertical : agentBatches
        lot = { made: rows.reduce((sum, batch) => sum + batch.made, 0), total: rows.reduce((sum, batch) => sum + batch.total, 0), published: -1, unplaced: 0 }
    }
    if (!lot) return null
    // Los nombres de los lotes son internos («… tanda 2 MX», PLAN §8.10): en pantalla, «Lote 1, 2…»
    const names = [...new Set(agentBatches.map(batch => batch.name))]
    return (
        <div className="prod-lot">
            <span>
                El agente hizo <b>{num(lot.made)}</b> de {num(lot.total)}
                {lot.published >= 0 && <> · <b>{num(lot.published)}</b> publicadas</>}
                {lot.unplaced > 0 && <> · <span className="warn">{num(lot.unplaced)} sin apartado</span></>}
            </span>
            {names.length > 0 && (
                <details className="prod-batch-detail">
                    <summary>Ver el detalle del agente</summary>
                    {names.map((name, index) => {
                        const rows = agentBatches.filter(batch => batch.name === name)
                        return <p key={name}>{names.length > 1 ? `Lote ${index + 1}: ` : ''}{rows.map(batch => `${STEP_TITLES[batch.format].toLowerCase()} ${num(batch.made)} de ${num(batch.total)}`).join(' · ')}</p>
                    })}
                </details>
            )}
        </div>
    )
}

const Meta = ({ section }: { section: ProductionSection }) => {
    const parts: React.ReactNode[] = [<>Por entregar <b>{num(section.total)}</b></>]
    if (section.clients) parts.push(<>{num(section.clients)} clientas</>)
    const makers = section.makers ?? { astra: 0, agent: 0, template: 0 }
    if (makers.astra) parts.push(<>Astra <b>{num(makers.astra)}</b></>)
    if (makers.agent) parts.push(<>Agente <b>{num(makers.agent)}</b></>)
    if (makers.template) parts.push(<>Plantilla <b>{num(makers.template)}</b></>)
    if ((section.sections?.length ?? 0) > 1 && section.pending_by_section?.length) {
        parts.push(<>Faltan · {section.pending_by_section.map(row => `${row.name} (${num(row.count)})`).join(', ')}</>)
    }
    if (section.when) parts.push(<>{section.when.charAt(0).toLowerCase() + section.when.slice(1)}</>)
    if (section.paused) parts.push(<>{num(section.paused)} apagadas a propósito (no cuentan)</>)

    return (
        <div className="meta">
            {parts.map((part, index) => <span key={index}>{index > 0 && ' · '}{part}</span>)}
        </div>
    )
}

const SectionRow = ({ section, onSamples, closingLabel }: { closingLabel: string, section: ProductionSection, onSamples: (section: ProductionSection) => void }) => {
    // Todas plegadas en una línea (David, 4-dic): nombre, estado, barra de entregadas y el problema más grave
    const [open, setOpen] = useState(false)
    const status = section.status ?? { code: 'empty', tone: 'plain' as ProductionTone, label: '' }
    const done = status.code === 'done'
    const delivered = sectionDelivered(section)
    const percent = sectionDeliveredPercent(section)
    const problems = sectionProblems(section)
    const worst = problems[0]
    const steps = FORMAT_STEPS.filter(key => section.steps?.[key])
    const boxes = designBoxes(section)
    const notes = (section.notes ?? []).filter(note => !problems.some(problem => problem.text === note.text))

    return (
        <div className={cn('prod-sec', done && 'done', status.tone === 'bad' && 'bad', !open && 'slim')}>
            <div className="head">
                <StatusIcon kind={KIND[status.tone] ?? 'plain'} />
                <div className="min-w-0">
                    <div className="name">
                        <span>{section.name}</span>
                        {status.label && <span className={cn('prod-chip', CHIP[status.tone] ?? 'off')}>{status.label}</span>}
                        {status.reason && <span className={cn('prod-reason', status.tone)}>{status.reason}</span>}
                    </div>
                    <div className="prod-sec-bar">
                        <Bar done={delivered} total={section.total} tone={done ? 'ok' : CHIP[status.tone]} />
                        <span><b>{num(delivered)}</b> de {num(section.total)} entregadas</span>
                    </div>
                    {worst && <div className={cn('prod-problem', worst.tone)}>{worst.text}</div>}
                </div>
                <div className="big">{pctLabel(percent)}<small>entregado</small></div>
            </div>

            {open && (
                <div className="prod-open">
                    <Meta section={section} />
                    <div className="prod-steps" style={{ '--cols': steps.length + boxes.length } as CSSProperties}>
                        {boxes.map((box, index) => <DesignBox key={index} box={box} />)}
                        {steps.map(key => <StepBox key={key} stepKey={key} step={section.steps[key]!} quiet={problems.length > 0} />)}
                    </div>
                    <LotLine section={section} />
                    {(problems.length > 1 || notes.length > 0) && (
                        <ul className="prod-notes">
                            {problems.slice(1).map(problem => <li key={problem.text} className={problem.tone}>{problem.text}</li>)}
                            {notes.map(note => <li key={note.text} className={note.tone}>{note.text}</li>)}
                        </ul>
                    )}
                </div>
            )}

            <div className="prod-sec-actions">
                {section.key === 'pink_circle' && <PinkCloseIssues closingLabel={closingLabel} />}
                <button type="button" className="prod-link" aria-expanded={open} onClick={() => setOpen(value => !value)}>
                    <ChevronDownIcon className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
                    {open ? 'Ocultar detalle' : 'Ver detalle'}
                </button>
                <button type="button" className="prod-link" onClick={() => onSamples(section)}>
                    <ImageIcon className="size-3.5" />Ver los diseños
                </button>
            </div>
        </div>
    )
}

/** Rojo sólo lo detenido; lo demás con su color: avanza (violeta), espera (ámbar), te toca (magenta). */
const ActivityRows = ({ items, stopped = false }: { items: ProductionNow[], stopped?: boolean }) => (
    <>
        {items.map((item, index) => (
            <div key={index} className="prod-now">
                <i className={cn('dot', stopped ? 'bad' : item.tone === 'bad' || item.tone === 'warn' ? 'wait' : item.tone)} aria-hidden="true" />
                <div className="min-w-0">
                    <b>{item.title}</b>
                    {/* La frase viene completa de la API, con su «desde las…» (PLAN §8.9): `since` sólo ordena */}
                    <small>{item.text}</small>
                </div>
            </div>
        ))}
    </>
)

const bySince = (a: ProductionNow, b: ProductionNow) => (a.since ?? '').localeCompare(b.since ?? '')

/**
 * Ahora mismo (PLAN §8.3): lo detenido (`stopped: true`, ligado a un «roto» del vigilante) arriba, en rojo y nunca plegado;
 * lo que espera revisión o va sin avance, en ámbar y a la vista; lo que avanza; y lo demás, plegado. Con la API de antes
 * (sin `stopped`), lo de tono `bad` hace de detenido.
 */
const NowCard = ({ production }: { production: OperationProduction }) => {
    const now = production.now ?? []
    const knowsStopped = now.some(item => item.stopped !== undefined)
    const stopped = now.filter(item => (knowsStopped ? item.stopped === true : item.tone === 'bad')).sort(bySince)
    const waiting = now.filter(item => !stopped.includes(item) && (item.tone === 'bad' || item.tone === 'warn')).sort(bySince)
    const active = now.filter(item => !stopped.includes(item) && !waiting.includes(item) && item.tone === 'run')
    const pending = now.filter(item => !stopped.includes(item) && !waiting.includes(item) && !active.includes(item))
    return (
        <section className="prod-card shell-glass pulse-rise rounded-3xl">
            <h3>Ahora mismo</h3>
            {stopped.length > 0 && <div className="prod-now-stopped"><ActivityRows items={stopped} stopped /></div>}
            {waiting.length > 0 && <ActivityRows items={waiting} />}
            {active.length ? <ActivityRows items={active} /> : !stopped.length && !waiting.length && <p className="prod-empty">Nada avanzando en este momento.</p>}
            {pending.length > 0 && (
                <details className="prod-pending">
                    <summary>En fila y pendientes · {num(pending.length)}</summary>
                    <ActivityRows items={pending} />
                </details>
            )}
        </section>
    )
}

interface Props {
    production: OperationProduction
    /** El mes que se cierra («noviembre») */
    closingLabel: string
}

/**
 * El cierre por sección (4-dic-2026): un solo número, lo ENTREGADO (completo y avisado). Cada sección en una línea; al
 * abrirla, sus diseños, sus formatos, lo que hizo el agente y sus notas.
 */
const ProductionBoard = ({ production, closingLabel }: Props) => {
    const [samplesOf, setSamplesOf] = useState<ProductionSection | null>(null)
    const { summary } = production
    const formats = summary.formats ?? {}
    const zero = { done: 0, provisional: 0, queued: 0, total: summary.total ?? 0 }
    const vertical = formats.vertical ?? zero
    const square = formats.square ?? zero
    const video = formats.video ?? zero
    const delivered = summary.delivered ?? { done: 0, incomplete: 0, waiting: 0, total: summary.total ?? 0 }
    const percent = summaryDeliveredPercent(summary)
    const sections = production.sections ?? []
    const formatHint = (format: typeof vertical, fallback: string) => format.queued
        ? `${num(format.queued)} en fila`
        : format.provisional ? `${num(format.provisional)} más del agente, por confirmar (rayado)` : fallback

    return (
        <div className="grid min-w-0 grid-cols-1 gap-3.5">
            <section className="prod-hero shell-glass pulse-rise rounded-3xl">
                <div className="min-w-0">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        {summary.complete
                            ? <span className="prod-chip ok">Entregado</span>
                            : <span className="prod-chip run">Entregándose</span>}
                    </div>
                    <h2>Cierre de {closingLabel}</h2>
                    <p className="sub" title="Entregada = con vertical, cuadrada y video, y avisada a la clienta">
                        <b>{num(delivered.done)} de {num(summary.total)} piezas entregadas</b> · completas y avisadas
                    </p>
                    {delivered.incomplete > 0 && (
                        <p className="prod-hero-warn">{num(delivered.incomplete)} {delivered.incomplete === 1 ? 'se avisó sin estar completa' : 'se avisaron sin estar completas'}</p>
                    )}
                </div>
                <div className="prod-ring" style={{ '--p': Math.min(100, percent ?? 0) } as CSSProperties}>
                    <div><b>{pctLabel(percent)}</b><small>entregado</small></div>
                </div>
            </section>

            <div className="prod-meters">
                <Meter step="vertical" title="Verticales" unit="hechas" done={vertical.done} total={vertical.total}
                    striped={vertical.provisional + vertical.queued} hint={formatHint(vertical, 'Con su imagen')} />
                <Meter step="square" title="Cuadradas" unit="hechas" done={square.done} total={square.total}
                    striped={square.provisional + square.queued} hint={formatHint(square, 'Salen del mismo diseño que la vertical')} />
                <Meter step="video" title="Video" unit="con video" done={video.done} total={video.total}
                    striped={video.provisional + video.queued} hint={formatHint(video, 'Se arma de la vertical')} />
            </div>

            <div className="prod-body">
                <section className="prod-board shell-glass pulse-rise min-w-0 rounded-3xl">
                    <header>
                        <h2>Por sección</h2>
                        <span className="aside">{summary.sections_done} de {summary.sections} {summary.sections === 1 ? 'sección entregada' : 'secciones entregadas'}</span>
                    </header>
                    <div className="prod-legend">
                        <span><StatusIcon kind="ok" />Entregada</span>
                        <span><StatusIcon kind="run" />Haciéndose</span>
                        <span><StatusIcon kind="warn" />Falta algo</span>
                        <span><StatusIcon kind="bad" />Detenida</span>
                    </div>
                    {sections.map(section => <SectionRow key={section.key} closingLabel={closingLabel} section={section} onSamples={setSamplesOf} />)}
                </section>

                <aside className="grid min-w-0 content-start gap-3.5">
                    <NowCard production={production} />
                </aside>
            </div>

            <ProductionSamplesModal key={samplesOf?.key ?? 'closed'} period={production.period} section={samplesOf} onClose={() => setSamplesOf(null)} />
        </div>
    )
}

export default ProductionBoard
