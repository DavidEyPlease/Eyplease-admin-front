import { ReactNode, useState } from "react";
import { AlertTriangleIcon, CheckCircle2Icon, ExternalLinkIcon, EyeIcon, EyeOffIcon, KeyRoundIcon, Loader2Icon, LockIcon } from "lucide-react";
import { toast } from "sonner";

import { API_ROUTES } from "@/constants/api";
import { Company, companyInfo } from "@/constants/companies";
import useRequestQuery from "@/hooks/useRequestQuery";
import { cn } from "@/lib/utils";
import { replaceRecordIdInPath } from "@/utils";
import { formatDate } from "@/utils/dates";
import { PortalAccessState, usePortalAccess } from "./usePortalAccess";

const inputClass = "h-10 w-full min-w-0 rounded-xl border border-border bg-card/70 px-3 text-[13.5px] outline-none transition-colors focus:border-[#6C47FF]"
const labelClass = "text-[10.5px] font-extrabold tracking-[.1em] text-muted-foreground uppercase"

const when = (iso: string | null) => iso ? formatDate(new Date(iso), { date: 'medium', time: 'short' }) : ''

const Note = ({ tone, icon, children }: { tone: 'amber' | 'rose' | 'emerald' | 'muted', icon?: ReactNode, children: ReactNode }) => (
    <p className={cn('mt-3 flex gap-2 rounded-xl px-3 py-2 text-[12px] font-semibold', {
        amber: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
        rose: 'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300',
        emerald: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300',
        muted: 'bg-foreground/[.04] text-muted-foreground',
    }[tone])}>
        {icon && <span className="mt-0.5 shrink-0">{icon}</span>}<span className="min-w-0 break-words">{children}</span>
    </p>
)

/** Cómo le fue al robot la última vez con este acceso */
const RobotStatus = ({ state }: { state: PortalAccessState }) => {
    const run = state.last_run
    if (state.login_rejected) {
        return <Note tone="rose" icon={<AlertTriangleIcon className="size-3.5" />}>
            {state.portal_name} no aceptó este usuario o contraseña{run ? ` (${when(run.at)})` : ''}. El robot no lo vuelve a intentar hasta que lo cambies, para no bloquear su cuenta.
        </Note>
    }
    if (!run) return <Note tone="muted">El robot todavía no ha entrado con este acceso.</Note>
    if (run.status === 'ok') {
        const people = state.summary?.people
        return <Note tone="emerald" icon={<CheckCircle2Icon className="size-3.5" />}>
            El robot entró bien el {when(run.at)}{typeof people === 'number' ? ` y bajó ${people} ${people === 1 ? 'persona' : 'personas'}` : ''}.
        </Note>
    }
    return <Note tone="amber" icon={<AlertTriangleIcon className="size-3.5" />}>
        La última vuelta del robot falló el {when(run.at)}{run.message ? `: ${run.message}` : '.'}
    </Note>
}

/**
 * «Acceso a Mi Negocio»: el usuario y la contraseña del portal de SU empresa (sólo empresas con `group_portal`, hoy
 * Zermat), con los que el robot baja su grupo solo. Lo captura el equipo aquí, nunca por chat.
 *
 * La contraseña entra y no regresa: la API la guarda cifrada y sólo contesta «guardada el … por …». Cambiarla es
 * escribirla de nuevo. No es el acceso de InTouch (ése vive en «Sus datos», sólo para Mary Kay).
 */
const PortalAccess = ({ clientId, company }: { clientId: string, company: Company }) => {
    const portalName = companyInfo(company).groupPortal?.name ?? 'su portal'
    const url = replaceRecordIdInPath(API_ROUTES.CLIENTS.PORTAL_ACCESS, clientId)
    const { response: state, loading, error, setData } = usePortalAccess(clientId)

    const [editing, setEditing] = useState(false)
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [formError, setFormError] = useState<string | null>(null)
    const { request, requestState } = useRequestQuery({ onError: () => undefined })
    const saving = requestState.loading

    const open = () => {
        setUsername(state?.username ?? '')
        setPassword('')
        setShowPassword(false)
        setFormError(null)
        setEditing(true)
    }

    const close = () => {
        setPassword('')
        setShowPassword(false)
        setFormError(null)
        setEditing(false)
    }

    const save = async () => {
        if (!username.trim()) { setFormError('Escribe su usuario del portal.'); return }
        if (!password) { setFormError('Escribe su contraseña del portal.'); return }
        setFormError(null)
        try {
            const result = await request<{ username: string, password: string }, PortalAccessState>('PUT', url, { username: username.trim(), password })
            if (result.success) {
                setData(result.data)
                close()
                toast.success('Acceso guardado')
            } else {
                setFormError(result.message || 'No se pudo guardar el acceso.')
            }
        } catch (exception) {
            setFormError((exception as { message?: string })?.message || 'No se pudo guardar el acceso. Intenta de nuevo.')
        }
    }

    return (
        <section className="shell-glass grid min-w-0 grid-cols-1 rounded-3xl p-5">
            <div className="flex items-center justify-between gap-2">
                <h2 className="flex min-w-0 items-center gap-2 text-[14px] font-extrabold"><KeyRoundIcon className="size-4 shrink-0 text-[#6C47FF] dark:text-[#A894FF]" /> <span className="truncate">Acceso a {portalName}</span></h2>
                {state?.portal_url && (
                    <a href={state.portal_url} target="_blank" rel="noreferrer" className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-2 text-[12px] font-bold text-muted-foreground transition-colors hover:bg-foreground/[.06] hover:text-foreground" title={`Abrir ${portalName}`}>
                        Abrir <ExternalLinkIcon className="size-3.5" />
                    </a>
                )}
            </div>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">Con él, el robot baja su grupo solo: altas, activas e inactivas, cumpleaños y rangos.</p>

            {loading && !state && <span className="mt-4 h-24 animate-pulse rounded-2xl bg-foreground/[.05]" aria-busy />}
            {error && !state && <Note tone="rose" icon={<AlertTriangleIcon className="size-3.5" />}>No se pudo leer su acceso. Recarga la página.</Note>}

            {state && editing && (
                <div className="mt-4 grid min-w-0 grid-cols-1 gap-3">
                    <label className="grid min-w-0 gap-1">
                        <span className={labelClass}>Usuario de {portalName}</span>
                        <input value={username} onChange={event => setUsername(event.target.value)} className={inputClass} autoComplete="off" spellCheck={false} autoFocus />
                    </label>
                    <label className="grid min-w-0 gap-1">
                        <span className={labelClass}>{state.saved ? 'Contraseña nueva' : 'Contraseña'}</span>
                        <div className="relative">
                            <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={event => setPassword(event.target.value)}
                                onKeyDown={event => { if (event.key === 'Enter') save() }}
                                className={cn(inputClass, 'pr-10')}
                                autoComplete="new-password"
                                spellCheck={false}
                            />
                            <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Tapar lo que escribí' : 'Ver lo que escribí'} title={showPassword ? 'Tapar lo que escribí' : 'Ver lo que escribí'} className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-muted-foreground hover:bg-foreground/[.06] hover:text-foreground">
                                {showPassword ? <EyeOffIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
                            </button>
                        </div>
                    </label>
                    <p className="flex gap-2 text-[11.5px] text-muted-foreground"><LockIcon className="mt-0.5 size-3 shrink-0" /><span>Se guarda cifrada. Después nadie la puede volver a ver, ni aquí ni en otro lado: para cambiarla se escribe de nuevo.</span></p>
                    {formError && <Note tone="rose" icon={<AlertTriangleIcon className="size-3.5" />}>{formError}</Note>}
                    <div className="flex items-center justify-end gap-2">
                        <button type="button" onClick={close} disabled={saving} className="h-10 cursor-pointer rounded-xl px-3.5 text-[13px] font-bold text-muted-foreground hover:text-foreground disabled:opacity-50">Cancelar</button>
                        <button type="button" onClick={save} disabled={saving} className="shell-cta inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-[13px] font-bold text-white disabled:cursor-default disabled:opacity-60">
                            {saving && <Loader2Icon className="size-4 animate-spin" />} Guardar
                        </button>
                    </div>
                </div>
            )}

            {state && !editing && !state.saved && (
                <>
                    <Note tone="amber" icon={<AlertTriangleIcon className="size-3.5" />}>Todavía no está. Sin él, su grupo se sigue cargando a mano.</Note>
                    <button type="button" onClick={open} className="shell-cta mt-3 inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-bold text-white">
                        <KeyRoundIcon className="size-4" /> Capturar acceso
                    </button>
                </>
            )}

            {state && !editing && state.saved && (
                <>
                    <div className="mt-2 divide-y divide-border">
                        <div className="py-2.5">
                            <p className={labelClass}>Usuario</p>
                            <p className="truncate text-[13.5px] font-semibold tabular-nums">{state.username}</p>
                        </div>
                        <div className="flex min-w-0 items-center gap-2 py-2.5">
                            <div className="min-w-0 flex-1">
                                <p className={labelClass}>Contraseña</p>
                                <p className="truncate text-[13.5px] font-semibold">Guardada el {when(state.saved_at)}</p>
                                {state.saved_by && <p className="truncate text-[11.5px] text-muted-foreground">por {state.saved_by}</p>}
                            </div>
                            <button type="button" onClick={open} className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-xl px-2.5 text-[12.5px] font-bold text-[#6C47FF] transition-colors hover:bg-[#6C47FF]/10 dark:text-[#A894FF]">
                                Cambiarlo
                            </button>
                        </div>
                    </div>
                    <RobotStatus state={state} />
                </>
            )}
        </section>
    )
}

export default PortalAccess;
