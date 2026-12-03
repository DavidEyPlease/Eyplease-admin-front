import { OperationStatus } from '@/interfaces/operation'

/** La píldora de un carril o un motor: los mismos colores de «Qué falta» y Entregas. */
export const operationPill = (status: OperationStatus) => {
    if (status.tone === 'ok') return 'done'
    if (status.tone === 'bad') return 'bad'
    if (status.tone === 'warn') return 'day'
    if (status.code === 'working') return 'run'
    if (status.code === 'later') return 'ready'
    return 'off'
}
