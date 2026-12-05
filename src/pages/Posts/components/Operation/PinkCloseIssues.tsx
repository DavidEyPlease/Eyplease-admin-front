import { RoleKeys } from '@/interfaces/common'
import { useState } from 'react'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import Modal from '@/components/common/Modal'
import useAuth from '@/hooks/useAuth'
import useFetchQuery from '@/hooks/useFetchQuery'
import useRequestQuery from '@/hooks/useRequestQuery'
import { API_ROUTES } from '@/constants/api'
import { num } from '../../operation.utils'

type Issue = { id: string, name: string, month: number, reason: string, format: string | null, revision: string, approved?: string[], retry?: boolean, note?: string }
type Tracked = Pick<Issue, 'id' | 'name' | 'month'> & {status: string, note?: string}
const endpoint = API_ROUTES.POSTS.PINK_CLOSE_REVIEW

/** Los casos de Círculo Rosa del cierre (sólo súper admin). `closingLabel`: el mes que se cierra («noviembre»). */
export default function PinkCloseIssues({ closingLabel }: { closingLabel: string }) {
    const { user } = useAuth()
    const admin = user?.role?.role_key === RoleKeys.SUPER_ADMIN
    const [open, setOpen] = useState(false)
    const [id, setId] = useState<string | null>(null)
    const [draft, setDraft] = useState<{key: string, text: string} | null>(null)
    const [notice, setNotice] = useState('')
    const list = useFetchQuery<{cases: Issue[], delivered: number, tracking?: Tracked[]}>(endpoint, { enabled: admin, refetchInterval: open ? 15_000 : 120_000 })
    const detail = useFetchQuery<{issue: Issue, images: Record<string,string>}>(endpoint + '/' + id, { enabled: admin && !!id && open })
    const { request, requestState } = useRequestQuery({ onError: () => undefined })
    const issues = list.response?.cases ?? []
    const tracking = list.response?.tracking ?? []
    const entry = detail.response
    const draftKey = entry ? [entry.issue.id, entry.issue.revision, entry.issue.format].join('/') : ''
    const note = draft?.key === draftKey ? draft.text : entry?.issue.note ?? ''
    const close = () => { setOpen(false); setId(null); setNotice(''); setDraft(null) }
    const decide = async (action: 'approve' | 'redo') => {
        if (!entry?.issue.format || requestState.loading) return
        const { id: caseId, format, revision, name } = entry.issue
        try {
            await request('POST', endpoint + '/' + caseId + '/' + action, { revision, format, ...(action === 'redo' ? {note: note.trim()} : {}) })
            setNotice(action === 'approve'
                ? `${name} · ${format} aprobada. El agente continúa con los formatos y comprueba los datos y el plan antes de entregar.`
                : `${name} · ${format} en fila para rehacer. El agente hará otro retrato y lo revisará antes de la entrega.`)
            setDraft(null)
            setId(null)
            void list.fetchRetry()
        } catch {
            toast.error('No se pudo confirmar la decisión. Actualiza el caso para ver su estado.')
            void detail.fetchRetry()
            void list.fetchRetry()
        }
    }
    if (!admin) return null
    return <>
        {!!list.response?.delivered && <span className="text-xs self-center text-muted-foreground">Entregadas según su plan · {num(list.response.delivered)}</span>}
        {(!!issues.length || !!tracking.length || !!list.error) && <button type="button" className="prod-link" onClick={() => { setOpen(true); void list.fetchRetry() }}>
            <AlertCircle size={15}/>{list.error ? 'Consultar casos pendientes' : !issues.length ? 'Ver seguimiento' : `Revisar ${issues.length} ${issues.length === 1 ? 'caso' : 'casos'}`}
        </button>}
        <Modal open={open} onOpenChange={v=>{ if (!v) close() }} size="xxl" title="Pendientes de Círculo Rosa" description={`Cierre de ${closingLabel}`}>
            <div className="max-h-[65dvh] space-y-3 overflow-y-auto">
                {notice && <div role="status" className="rounded-xl bg-muted px-4 py-3 text-sm">{notice}</div>}
                {id ? <>
                    <button className="prod-link" onClick={()=>setId(null)}><ArrowLeft size={14}/> Volver a los casos</button>
                    {detail.loading && <p>Cargando el caso…</p>}
                    {detail.error && <p>No se pudo abrir el caso. <button className="prod-link" onClick={()=>detail.fetchRetry()}>Actualizar</button></p>}
                    {entry && !detail.error && <>
                        <h3 className="font-semibold">{entry.issue.name} · Mes {entry.issue.month}</h3><p>{entry.issue.reason}</p>
                        <div className="grid grid-cols-2 gap-3">{Object.entries(entry.images).map(([key,url])=>
                            <figure key={key}><img className="max-h-80 w-full rounded-xl object-contain" src={url} alt={key}/><figcaption>{key === 'referencia' ? 'Foto de referencia' : key.split('-')[0]}</figcaption></figure>)}</div>
                        {entry.issue.format && <label className="block text-sm font-medium">
                            Detalles para rehacer la {entry.issue.format} <span className="text-muted-foreground">(opcional)</span>
                            <textarea rows={2} maxLength={500} value={note} disabled={requestState.loading}
                                onChange={e=>setDraft({key:draftKey, text:e.target.value})}
                                placeholder="Por ejemplo, conserva los lentes de sol y oscurece los cristales como en la foto."
                                className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" />
                        </label>}
                        {entry.issue.format && <div className="flex flex-wrap items-center gap-3 py-2">
                            {!entry.issue.retry && entry.images.referencia && entry.images[entry.issue.format+'-vista'] &&
                                <button type="button" className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50" disabled={requestState.loading || (draft?.key === draftKey && !!draft.text.trim())} onClick={()=>decide('approve')}>Aprobar {entry.issue.format}</button>}
                            <button type="button" className="rounded-lg border px-4 py-2 disabled:opacity-50" disabled={requestState.loading} onClick={()=>decide('redo')}>{entry.issue.retry ? 'Reintentar corrección' : 'Pedir que se rehaga la '+entry.issue.format}</button>
                        </div>}

                    </>}
                </> : list.error ? <button className="prod-link" onClick={()=>list.fetchRetry()}>No se pudo cargar la lista. Reintentar</button> : issues.length ? issues.map(item => (
                    <article key={item.id} className="border-b py-3">
                        <h3 className="font-semibold">{item.name} · Mes {item.month}</h3>
                        <p className="text-sm text-muted-foreground">{item.reason}</p>
                        {!!item.approved?.length && <p className="text-sm">Ya aprobaste: {item.approved.join(', ')}.</p>}
                        {item.format ? (
                            <button type="button" className="prod-link mt-2" onClick={() => { setNotice(''); setId(item.id) }}>{item.retry ? 'Reintentar corrección' : 'Comparar retrato'} · {item.format}</button>
                        ) : item.reason.includes('corazones del ciclo completo') ? (
                            <p className="mt-2 text-sm">La entrega del aniversario queda pendiente. Para resolverla, verifica el total al cierre de {closingLabel} en el reporte «Corazones Virtuales de Círculo Rosa VIP Gold 12 meses» de su Directora. Puedes cerrar esta ventana.</p>
                        ) : <p className="mt-2 text-sm">La entrega queda pendiente hasta resolver el motivo indicado. Puedes cerrar esta ventana.</p>}
                    </article>
                )) : <p>{list.loading ? 'Cargando casos…' : 'No quedan casos por revisar.'}</p>}
                {!id && tracking.length > 0 && <details className="mt-4 rounded-lg border px-4 py-3">
                    <summary className="cursor-pointer font-medium">Seguimiento del agente · {tracking.length}</summary>
                    {tracking.map(item=><p key={item.id} className="border-t py-2 text-sm"><strong>{item.name}</strong> · Mes {item.month}<br/>{item.status}{item.note && <span className="block text-muted-foreground">Indicación: {item.note}</span>}</p>)}
                </details>}
            </div>
        </Modal>
    </>
}
