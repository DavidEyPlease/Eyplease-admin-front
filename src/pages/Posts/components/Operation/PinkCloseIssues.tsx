import { RoleKeys } from '@/interfaces/common'
import { useState } from 'react'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import Modal from '@/components/common/Modal'
import useAuth from '@/hooks/useAuth'
import useFetchQuery from '@/hooks/useFetchQuery'
import useRequestQuery from '@/hooks/useRequestQuery'
import { API_ROUTES } from '@/constants/api'

type Issue = { id: string, name: string, month: number, reason: string, format: string | null, revision: string }
const endpoint = API_ROUTES.POSTS.PINK_CLOSE_REVIEW

export default function PinkCloseIssues() {
    const { user } = useAuth()
    const admin = user?.role?.role_key === RoleKeys.SUPER_ADMIN
    const [open, setOpen] = useState(false)
    const [id, setId] = useState<string | null>(null)
    const list = useFetchQuery<{cases: Issue[], delivered: number}>(endpoint, { enabled: admin, refetchInterval: 120_000 })
    const detail = useFetchQuery<{issue: Issue, images: Record<string,string>}>(endpoint + '/' + id, { enabled: admin && !!id && open })
    const { request, requestState } = useRequestQuery({ onError: () => undefined })
    const issues = list.response?.cases ?? []
    const entry = detail.response
    const close = () => { setOpen(false); setId(null) }
    const approve = async () => {
        if (!entry?.issue.format) return
        try {
            await request('POST', endpoint + '/' + entry.issue.id + '/approve', { revision: entry.issue.revision, format: entry.issue.format })
            toast.success('Formato aprobado. El servidor volverá a comprobar los datos y el plan.')
            setId(null)
            await list.fetchRetry()
        } catch {
            toast.error('No se pudo aprobar. Actualiza el caso antes de reintentar.')
            await detail.fetchRetry()
        }
    }
    if (!admin) return null
    return <>
        {!!list.response?.delivered && <span className="text-xs self-center text-muted-foreground">En la app según plan · {list.response.delivered}</span>}
        {(!!issues.length || !!list.error) && <button type="button" className="prod-link" onClick={() => { setOpen(true); void list.fetchRetry() }}>
            <AlertCircle size={15}/>{list.error ? 'Consultar casos pendientes' : `Revisar ${issues.length} ${issues.length === 1 ? 'caso' : 'casos'}`}
        </button>}
        <Modal open={open} onOpenChange={v=>{ if (!v) close() }} size="xxl" title="Pendientes de Círculo Rosa" description="Cierre de noviembre">
            <div className="max-h-[65dvh] space-y-3 overflow-y-auto">
                {id ? <>
                    <button className="prod-link" onClick={()=>setId(null)}><ArrowLeft size={14}/> Volver a los casos</button>
                    {detail.loading && <p>Cargando el caso…</p>}
                    {detail.error && <p>No se pudo abrir el caso. <button className="prod-link" onClick={()=>detail.fetchRetry()}>Actualizar</button></p>}
                    {entry && <>
                        <h3 className="font-semibold">{entry.issue.name} · Mes {entry.issue.month}</h3><p>{entry.issue.reason}</p>
                        <div className="grid grid-cols-2 gap-3">{Object.entries(entry.images).map(([key,url])=>
                            <figure key={key}><img className="max-h-80 w-full rounded-xl object-contain" src={url} alt={key}/><figcaption>{key === 'referencia' ? 'Foto de referencia' : key.split('-')[0]}</figcaption></figure>)}</div>
                        {entry.issue.format && <button className="prod-link" disabled={requestState.loading} onClick={approve}>Aprobar retrato · {entry.issue.format}</button>}
                    </>}
                </> : list.error ? <button className="prod-link" onClick={()=>list.fetchRetry()}>No se pudo cargar la lista. Reintentar</button> : issues.length ? issues.map(item => (
                    <article key={item.id} className="border-b py-3">
                        <h3 className="font-semibold">{item.name} · Mes {item.month}</h3>
                        <p className="text-sm text-muted-foreground">{item.reason}</p>
                        {item.format ? (
                            <button type="button" className="prod-link mt-2" onClick={() => setId(item.id)}>Comparar retrato · {item.format}</button>
                        ) : item.reason.includes('corazones del ciclo completo') ? (
                            <p className="mt-2 text-sm">La entrega del aniversario queda pendiente. Para resolverla, verifica el total al cierre de noviembre en el reporte «Corazones Virtuales de Círculo Rosa VIP Gold 12 meses» de su Directora. Puedes cerrar esta ventana.</p>
                        ) : <p className="mt-2 text-sm">La entrega queda pendiente hasta resolver el motivo indicado. Puedes cerrar esta ventana.</p>}
                    </article>
                )) : <p>{list.loading ? 'Cargando casos…' : 'No quedan casos por revisar.'}</p>}
            </div>
        </Modal>
    </>
}
