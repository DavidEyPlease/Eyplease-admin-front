import { useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2Icon, Search, ZoomIn } from 'lucide-react'

import Modal from '@/components/common/Modal'
import { ProductionSection } from '@/interfaces/operation'
import { useProductionSamples } from '../../usePosts'

const formats: Record<string, string> = { cuadrada: 'Cuadradas', vertical: 'Verticales', portada: 'Portadas', cierre: 'Cierres' }
const normalize = (text: string) => text.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '')

interface Props {
    period: string
    section: ProductionSection | null
    onClose: () => void
}

const ProductionSamplesModal = ({ period, section, onClose }: Props) => {
    const { samples, loading, error, fetchRetry } = useProductionSamples(period, section?.key)
    const [format, setFormat] = useState('cuadrada')
    const [search, setSearch] = useState('')
    const [index, setIndex] = useState<number | null>(null)
    const items = section ? samples?.sections[section.key] ?? [] : []
    const available = Object.keys(formats).filter(key => items.some(item => (item.format ?? 'cuadrada') === key))
    const selected = available.includes(format) ? format : available[0]
    const visible = items.filter(item => (item.format ?? 'cuadrada') === selected && normalize(item.group + ' ' + item.title).includes(normalize(search.trim())))
    const current = index !== null ? visible[index] : null
    const groups = new Set(visible.map(item => item.group))
    const periodLabel = new Intl.DateTimeFormat('es-MX', {month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(period + '-01T12:00:00Z'))
    return (
        <Modal open={section !== null} onOpenChange={open => { if (!open) onClose() }}
            className="prod-gallery" size="6xl" title={section?.name ?? 'Ver el arte'}
            description={`Galería de plantillas · Cierre de ${periodLabel}`}>
            {loading && <p role="status"><Loader2Icon className="inline size-4 animate-spin" /> Cargando plantillas…</p>}
            {error && <p role="alert">No se pudo cargar el arte. <button onClick={() => fetchRetry()} className="prod-link">Reintentar</button></p>}
            {!loading && !error && !items.length && <p>Aún no hay plantillas disponibles para este cierre.</p>}
            {current && index !== null ? <div className="art-view">
                <div className="art-nav">
                    <button onClick={() => setIndex(null)}><ArrowLeft size={16} /> Galería</button>
                    <div>
                        <button aria-label="Plantilla anterior" disabled={!index} onClick={() => setIndex(index - 1)}><ChevronLeft size={18} /></button>
                        <span>{index + 1} de {visible.length}</span>
                        <button aria-label="Plantilla siguiente" disabled={index + 1 === visible.length} onClick={() => setIndex(index + 1)}><ChevronRight size={18} /></button>
                    </div>
                </div>
                <figure><img alt={current.title} src={current.image} /><figcaption>{current.title}</figcaption></figure>
            </div> : !!items.length && <>
                <div className="art-toolbar">
                    <div className="art-tabs" aria-label="Formato">{available.map(key => <button
                        key={key} aria-pressed={selected === key} onClick={() => setFormat(key)}>{formats[key]}</button>)}</div>
                    <label className="art-search"><Search size={15} /><input placeholder="Buscar plantilla" aria-label="Buscar plantilla" value={search} onChange={e => setSearch(e.target.value)} /></label>
                </div>
                <p className="art-count" aria-live="polite">{visible.length} {visible.length === 1 ? 'plantilla' : 'plantillas'}</p>
                <div className="art-scroll">
                    {!visible.length && <p>Sin resultados para «{search}».</p>}
                    {Array.from(groups).map(group => <section key={group}>
                        {groups.size > 1 && <h3>{group}</h3>}
                        <div className="art-grid">{visible.map((item, i) => item.group === group && <button type="button" key={i}
                            onClick={() => setIndex(i)} aria-label={`Ampliar ${item.title}`}>
                            <span className="art-tile"><img alt="" src={item.image} loading="lazy" /><ZoomIn size={22} /></span>
                            <span className="art-title">{item.title}</span>
                        </button>)}</div>
                    </section>)}
                </div>
            </>}
        </Modal>
    )
}
export default ProductionSamplesModal
