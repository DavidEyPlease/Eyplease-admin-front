import { OperationDesigns, OperationMaker } from '@/interfaces/operation'
import { cn } from '@/lib/utils'
import { formatNumber } from '../../page-utils'

/** Quién hizo las piezas: agente de IA, Astra o plantilla, con cuántas. */
export const Makers = ({ makers }: { makers: OperationMaker[] }) => {
    if (!makers.length) return <span className="op-none">Aún nada</span>

    return (
        <span className="flex flex-wrap gap-1.5">
            {makers.map(maker => (
                <span key={maker.code} className={cn('pub-chip op-mk', maker.code)} title={`${formatNumber(maker.pieces)} piezas hechas por ${maker.label}`}>
                    <i />{maker.label}<b>{formatNumber(maker.pieces)}</b>
                </span>
            ))}
        </span>
    )
}

/** Sus diseños del mes: completos, a medias o ninguno (con cuáles faltan al pasar el cursor). */
export const Designs = ({ designs }: { designs: OperationDesigns | null }) => {
    if (!designs) return <span className="op-none">Sin revisar</span>
    if (designs.state === 'none') return <span className="op-none">No lleva</span>

    const missing = designs.missing.length ? `Faltan: ${designs.missing.join(', ')}` : 'Están todos'
    if (designs.state === 'ready') return <span className="pub-tpl ok" title={missing}>Completos · {designs.total}</span>

    return (
        <span className="grid gap-0.5" title={missing}>
            <span className="pub-tpl no">{designs.state === 'missing' ? 'Ninguno' : `${designs.ready} de ${designs.total}`}</span>
            <small className="op-sub">{designs.missing.slice(0, 2).join(', ')}{designs.missing.length > 2 ? '…' : ''}</small>
        </span>
    )
}
