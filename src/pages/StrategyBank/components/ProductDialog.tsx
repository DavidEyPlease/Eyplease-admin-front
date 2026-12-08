import { useState } from 'react'
import { PlusIcon } from 'lucide-react'

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/uishadcn/ui/dialog'
import { StrategyGapItem, StrategyImage } from '@/interfaces/strategyBank'
import { cn } from '@/lib/utils'
import { STATUS, batchLabel, dayLabel, money, num } from '../bank.utils'
import { StatusTag, UsageBars } from './parts'

interface Props {
    name: string
    versions: StrategyImage[]
    gap: StrategyGapItem | undefined
    onOpen: (image: StrategyImage) => void
    onAdd: () => void
    onClose: () => void
}

/** Las versiones de un producto lado a lado, para compararlas. Por omisión sólo las que salen (vigentes y programadas). */
const ProductDialog = ({ name, versions, gap, onOpen, onAdd, onClose }: Props) => {
    const [all, setAll] = useState(false)
    const live = versions.filter(image => image.status === 'active' || image.status === 'scheduled')
    const shown = all || live.length === 0 ? versions : live
    const hidden = versions.length - live.length
    const counts = Object.fromEntries((Object.keys(STATUS) as Array<keyof typeof STATUS>).map(status => [status, versions.filter(image => image.status === status).length]))

    return (
        <Dialog open onOpenChange={open => { if (!open) onClose() }}>
            <DialogContent className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto sm:max-w-[min(1180px,calc(100vw-2rem))]">
                <div className="grid gap-1 pr-6">
                    <p className="text-[10.5px] font-extrabold tracking-[.14em] text-[#6C47FF] uppercase dark:text-[#A894FF]">Comparar versiones</p>
                    <DialogTitle className="text-[20px] leading-tight font-extrabold tracking-tight">{name}</DialogTitle>
                    <DialogDescription className="text-[12.5px]">
                        {num(counts.active)} vigente{counts.active === 1 ? '' : 's'}
                        {counts.scheduled ? ` · ${counts.scheduled} programada${counts.scheduled === 1 ? '' : 's'}` : ''}
                        {counts.expired ? ` · ${counts.expired} vencida${counts.expired === 1 ? '' : 's'}` : ''}
                        {counts.inactive ? ` · ${counts.inactive} apagada${counts.inactive === 1 ? '' : 's'}` : ''}
                        {gap ? ` · lo tienen ${num(gap.accounts)} ${gap.accounts === 1 ? 'cuenta' : 'cuentas'} (${money(gap.value)})` : ' · hoy nadie lo tiene en existencia'}
                        {counts.active > 1 ? '. A cada clienta le toca una por semana; la nueva va primero sus primeros 14 días.' : '.'}
                    </DialogDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className="bk-btn cta sm" onClick={onAdd}><PlusIcon className="size-3.5" /> Agregar versión</button>
                    {hidden > 0 && live.length > 0 && (
                        <button type="button" className="bk-btn sm" onClick={() => setAll(value => !value)}>
                            {all ? 'Sólo las que salen' : `Ver también ${hidden} vencida${hidden === 1 ? '' : 's'} o apagada${hidden === 1 ? '' : 's'}`}
                        </button>
                    )}
                </div>

                {versions.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-[13px] text-muted-foreground">Este producto todavía no tiene ninguna versión en el banco.</p>
                ) : (
                    <div className="bk-compare">
                        {shown.map(image => (
                            <figure key={image.id} className={cn(image.status === 'inactive' && 'is-off')}>
                                <button type="button" onClick={() => onOpen(image)} aria-label={`Ver en grande y editar (${batchLabel(image.batch)})`}>
                                    <img src={image.thumbnail_url} alt="" loading="lazy" decoding="async" />
                                </button>
                                <figcaption className="grid gap-1.5">
                                    <span className="flex flex-wrap items-center gap-1.5">
                                        <StatusTag status={image.status} />
                                        {image.is_new && <span className="bk-tag new">Nueva</span>}
                                    </span>
                                    <small className="text-[11.5px] text-muted-foreground">{batchLabel(image.batch)} · {dayLabel(image.published_at, true)}{image.valid_until ? ` · hasta ${dayLabel(image.valid_until)}` : ''}</small>
                                    <UsageBars usage={image.usage} />
                                </figcaption>
                            </figure>
                        ))}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    )
}

export default ProductDialog
