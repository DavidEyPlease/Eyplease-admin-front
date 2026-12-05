import { AlertTriangleIcon, CheckIcon, ClockIcon, MinusIcon, RefreshCwIcon, CircleDotIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

export type StatusKind = 'ok' | 'bad' | 'run' | 'warn' | 'later' | 'plain'

const ICONS = { ok: CheckIcon, bad: AlertTriangleIcon, run: RefreshCwIcon, warn: CircleDotIcon, later: ClockIcon, plain: MinusIcon }
const NAMES: Record<StatusKind, string> = { ok: 'Bien', bad: 'Detenido', run: 'Haciéndose', warn: 'Falta algo', later: 'Más tarde', plain: 'Sin pendiente' }

/** La insignia de una sección o un carril: dice su ESTADO con un ícono (antes era su número en la lista y se leía como conteo). */
const StatusIcon = ({ kind }: { kind: StatusKind }) => {
    const Icon = ICONS[kind]
    return (
        <span className={cn('op-badge', kind)} role="img" aria-label={NAMES[kind]} title={NAMES[kind]}>
            <Icon className="size-4" strokeWidth={2.6} />
        </span>
    )
}

export default StatusIcon
