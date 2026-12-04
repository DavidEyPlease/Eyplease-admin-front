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

/**
 * Los carriles del cierre (el Cuadro de Honor de Unidad y del Área, del 1 al 7) ya salen en la Línea de producción, con su
 * «Ver el arte»: no van en «En vivo, hoy» (David, 4-dic-2026). Sus llaves en la API (PostDeliveriesService) terminan en `_cierre`.
 */
export const isClosingLane = (lane: { key: string }) => lane.key.endsWith('_cierre')
