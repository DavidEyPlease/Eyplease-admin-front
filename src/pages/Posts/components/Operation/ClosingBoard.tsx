import { OperationClosing } from '@/interfaces/operation'
import { shortDate, statusPill } from '../../deliveries.utils'
import { formatNumber } from '../../page-utils'
import { Designs, Makers } from './parts'

/** Lo que dice si ya salió: piezas y a cuántas se les avisó (una pieza ya se ve en la app aunque no se haya avisado). */
const Published = ({ entry }: { entry: OperationClosing }) => {
    if (!entry.published) {
        return <span className="op-none">{entry.pending_no_design > 0 ? `${formatNumber(entry.pending_no_design)} esperan diseño` : 'Nada aún'}</span>
    }

    const unnotified = entry.pieces - entry.notified

    return (
        <span className="pub-fmt">
            <span><b>{formatNumber(entry.pieces)}</b> piezas · {formatNumber(entry.clients)} clientas</span>
            {unnotified > 0
                ? <span className="ent-miss" title="Ya se ven en la app, pero no se les ha mandado el aviso">{entry.notified === 0 ? 'Sin avisar' : `${formatNumber(unnotified)} sin avisar`}</span>
                : <span>Avisadas</span>}
        </span>
    )
}

const ClosingBoard = ({ label, entries }: { label: string, entries: OperationClosing[] }) => {
    const out = entries.filter(entry => entry.published && entry.pending === 0).length

    return (
        <section className="shell-glass pulse-rise min-w-0 overflow-hidden rounded-3xl">
            <header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-[18px] py-4">
                <h2 className="text-[15px] font-extrabold tracking-tight">Cierre de {label}</h2>
                <span className="ml-auto text-[12px] text-muted-foreground">Salieron <b className="text-foreground">{out} de {entries.length}</b></span>
            </header>

            <div className="op-row closing hd">
                <span>Entrega</span>
                <span>Quién la hace</span>
                <span>Diseños</span>
                <span>Salió</span>
                <span>Estado</span>
            </div>

            {entries.map(entry => (
                <div key={entry.key} className="op-row closing">
                    <span className="pub-name">
                        <b>{entry.name}</b>
                        <small>{entry.mode === 'auto' ? entry.when : entry.ready_since ? `A mano · lista desde el ${shortDate(entry.ready_since)}` : 'A mano'}</small>
                    </span>
                    <Makers makers={entry.makers} />
                    <Designs designs={entry.designs} />
                    <Published entry={entry} />
                    <span className={`pub-pill ${statusPill(entry.status)}`}>{entry.status.label}</span>
                </div>
            ))}
        </section>
    )
}

export default ClosingBoard
