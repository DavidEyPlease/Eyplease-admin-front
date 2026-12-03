import { useState } from 'react'
import { Loader2Icon } from 'lucide-react'

import Modal from '@/components/common/Modal'
import { ProductionSection } from '@/interfaces/operation'
import { shortDate } from '../../deliveries.utils'
import { useProductionSamples } from '../../usePosts'

interface Props {
    period: string
    section: ProductionSection | null
    onClose: () => void
}

/** El arte revisado de una sección del cierre (muestras de la revisión del mes). Se pide sólo al abrirlo: pesa. */
const ProductionSamplesModal = ({ period, section, onClose }: Props) => {
    const { samples, loading } = useProductionSamples(period, section !== null)
    const [zoom, setZoom] = useState<string | null>(null)
    const items = section ? samples?.sections[section.key] ?? [] : []
    const groups = [...new Set(items.map(item => item.group))]

    return (
        <Modal
            open={section !== null}
            onOpenChange={open => { if (!open) { setZoom(null); onClose() } }}
            title={section ? `El arte de ${section.name}` : ''}
            description={samples?.checked_at ? `Muestras revisadas el ${shortDate(samples.checked_at)}` : 'Muestras del arte del cierre'}
            size="6xl"
        >
            {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2Icon className="size-4 animate-spin" />Cargando el arte…</p>}
            {!loading && items.length === 0 && <p className="text-sm text-muted-foreground">Esta sección todavía no tiene muestras revisadas de este cierre.</p>}

            {zoom ? (
                <button type="button" className="prod-zoom" onClick={() => setZoom(null)} aria-label="Volver a las muestras">
                    <img src={zoom} alt="" />
                    <span>Toca para volver</span>
                </button>
            ) : (
                <div className="max-h-[70vh] overflow-y-auto pr-1">
                    {groups.map(group => {
                        const ofGroup = items.filter(item => item.group === group)
                        return (
                            <div key={group} className="mb-5">
                                {group && <h4 className="text-[13px] font-extrabold">{group}</h4>}
                                {ofGroup[0]?.note && <p className="mb-2 text-[12px] text-muted-foreground">{ofGroup[0].note}</p>}
                                <div className="prod-samples">
                                    {ofGroup.map((item, index) => (
                                        <figure key={index}>
                                            <button type="button" onClick={() => setZoom(item.image)} aria-label={`Ampliar ${item.title}`}>
                                                <img src={item.image} alt="" loading="lazy" />
                                            </button>
                                            <figcaption>{item.title}</figcaption>
                                        </figure>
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

export default ProductionSamplesModal
