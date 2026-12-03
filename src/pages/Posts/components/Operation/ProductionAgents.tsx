import { useState } from 'react'
import { CopyCheckIcon, CopyIcon, KeyRoundIcon } from 'lucide-react'
import { toast } from 'sonner'

import { RoleKeys } from '@/interfaces/common'
import { ProductionAgentKey } from '@/interfaces/operation'
import useAuth from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import { formatRelativeTime } from '../../page-utils'
import { useProductionAgents } from '../../usePosts'

/** Los agentes que ya conocemos; uno nuevo se da de alta con su propio nombre. */
const KNOWN = [
    { agent: 'astra', label: 'Astra' },
    { agent: 'sol', label: 'Sol' },
    { agent: 'agente-ia', label: 'Agente de piezas' },
]

const MCP_URL = 'https://api.eyplease.com.mx/mcp/produccion'

/** La llave recién creada: se ve UNA vez. Al cerrar este cuadro ya no se puede volver a ver (sólo dar otra). */
const NewKey = ({ label, value, onDone }: { label: string, value: string, onDone: () => void }) => {
    const [copied, setCopied] = useState(false)

    const copy = async () => {
        await navigator.clipboard.writeText(value)
        setCopied(true)
        toast.success('Llave copiada')
    }

    return (
        <div className="prod-key">
            <b>Llave de {label}</b>
            <p>Cópiala ahora: no se vuelve a ver. Va en la variable <code>EYPLEASE_PRODUCCION_TOKEN</code> del agente, con la guía de reporte.</p>
            <div className="prod-key-box">
                <code>{value}</code>
                <button type="button" onClick={copy} aria-label="Copiar la llave">{copied ? <CopyCheckIcon className="size-4" /> : <CopyIcon className="size-4" />}</button>
            </div>
            <button type="button" className="prod-link" onClick={onDone}>Ya la guardé</button>
        </div>
    )
}

/**
 * Quién reporta a Producción: cada agente con su llave (sólo se ve el final), cuándo la usó y su último reporte. El
 * administrador da y revoca llaves; dar otra al mismo agente revoca la anterior.
 */
const ProductionAgents = ({ agents }: { agents: ProductionAgentKey[] }) => {
    const { user } = useAuth()
    const isAdmin = user?.role?.role_key === RoleKeys.SUPER_ADMIN
    const { issue, revoke, saving } = useProductionAgents()
    const [adding, setAdding] = useState(false)
    const [agent, setAgent] = useState(KNOWN[0].agent)
    const [other, setOther] = useState('')
    const [created, setCreated] = useState<{ label: string, key: string } | null>(null)
    const [confirming, setConfirming] = useState<string | null>(null)

    const active = agents.filter(item => item.active)

    const create = async () => {
        const name = agent === 'otro' ? other.trim().toLowerCase().replace(/\s+/g, '-') : agent
        if (!name) return
        const label = KNOWN.find(item => item.agent === name)?.label ?? other.trim()
        const key = await issue(name, label)
        if (key) {
            setCreated({ label, key })
            setAdding(false)
            setOther('')
        }
    }

    return (
        <section className="prod-card shell-glass pulse-rise rounded-3xl">
            <h3 className="flex items-center gap-2">
                <KeyRoundIcon className="size-4 text-muted-foreground" />Quién reporta
                <span className="ml-auto text-[11.5px] font-semibold text-muted-foreground">{active.length} con llave</span>
            </h3>

            {agents.length === 0 && <p className="prod-empty">Ningún agente tiene llave todavía. Sin llave no puede reportar su avance aquí.</p>}

            {agents.map(item => (
                <div key={item.id} className={cn('prod-agent', !item.active && 'off')}>
                    <div className="min-w-0">
                        <b>{item.label} <small>{item.key_hint}</small></b>
                        <small>
                            {!item.active
                                ? `Revocada ${formatRelativeTime(item.revoked_at)}`
                                : item.last_report_at
                                    ? `Último reporte ${formatRelativeTime(item.last_report_at)} · ${item.reports} en total`
                                    : item.last_used_at ? `Entró ${formatRelativeTime(item.last_used_at)} · aún sin reportar` : 'Aún no la usa'}
                        </small>
                    </div>
                    {isAdmin && item.active && (
                        confirming === item.id ? (
                            <span className="flex gap-2">
                                <button type="button" className="prod-link bad" disabled={saving} onClick={async () => { await revoke(item.id); setConfirming(null) }}>Sí, revocar</button>
                                <button type="button" className="prod-link" onClick={() => setConfirming(null)}>No</button>
                            </span>
                        ) : (
                            <button type="button" className="prod-link" onClick={() => setConfirming(item.id)}>Revocar</button>
                        )
                    )}
                </div>
            ))}

            {created && <NewKey label={created.label} value={created.key} onDone={() => setCreated(null)} />}

            {isAdmin && !created && (adding ? (
                <div className="prod-add">
                    <select value={agent} onChange={event => setAgent(event.target.value)} aria-label="Agente">
                        {KNOWN.map(item => <option key={item.agent} value={item.agent}>{item.label}</option>)}
                        <option value="otro">Otro agente…</option>
                    </select>
                    {agent === 'otro' && <input value={other} onChange={event => setOther(event.target.value)} placeholder="Su nombre, p. ej. codex" maxLength={40} />}
                    <div className="flex gap-3">
                        <button type="button" className="prod-btn" disabled={saving || (agent === 'otro' && !other.trim())} onClick={create}>Crear llave</button>
                        <button type="button" className="prod-link" onClick={() => setAdding(false)}>Cancelar</button>
                    </div>
                    {agents.some(item => item.active && item.agent === agent) && <small className="prod-warn">Ya tiene llave: la nueva reemplaza a la anterior.</small>}
                </div>
            ) : (
                <button type="button" className="prod-link mt-2" onClick={() => setAdding(true)}>+ Dar llave a un agente</button>
            ))}

            <p className="prod-foot">Reportan por MCP en <code>{MCP_URL}</code> o por <code>POST /api/v1/production/reports</code>. Guía: GUIA-REPORTE-AGENTES.md</p>
        </section>
    )
}

export default ProductionAgents
