import { ReactNode, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangleIcon, CheckIcon, EyeIcon, EyeOffIcon, KeyRoundIcon, Loader2Icon, LockIcon, SearchIcon, UserRoundSearchIcon } from "lucide-react";
import { toast } from "sonner";

import { API_ROUTES } from "@/constants/api";
import useRequestQuery from "@/hooks/useRequestQuery";
import { cn } from "@/lib/utils";
import { replaceRecordIdInPath } from "@/utils";
import { formatDate } from "@/utils/dates";
import { SUPPORT_ACCOUNTS_KEY, SupportAccount, SupportViewedClient, useSupportCandidates } from "./useSupportAccounts";

const inputClass = "h-10 w-full min-w-0 rounded-xl border border-border bg-card/70 px-3 text-[13.5px] outline-none transition-colors focus:border-[#6C47FF]"
const labelClass = "text-[10.5px] font-extrabold tracking-[.1em] text-muted-foreground uppercase"
const chipClass = "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold"

const COMPANY_CHIP: Record<string, string> = {
    zermat: 'bg-teal-100 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300',
    mary_kay: 'bg-pink-100 text-pink-800 dark:bg-pink-400/15 dark:text-pink-300',
}

const Note = ({ tone, icon, children }: { tone: 'amber' | 'rose' | 'muted', icon?: ReactNode, children: ReactNode }) => (
    <p className={cn('flex gap-2 rounded-xl px-3 py-2 text-[12px] font-semibold', {
        amber: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
        rose: 'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300',
        muted: 'bg-foreground/[.04] text-muted-foreground',
    }[tone])}>
        {icon && <span className="mt-0.5 shrink-0">{icon}</span>}<span className="min-w-0 break-words">{children}</span>
    </p>
)

const ActiveChip = ({ active }: { active: boolean }) => active ? null : (
    <span className={cn(chipClass, 'bg-foreground/[.06] text-muted-foreground')}>Inactiva</span>
)

/** El mensaje que manda la API al fallar (422 de su request o del servicio); nunca repite la contraseña */
const apiMessage = (exception: unknown, fallback: string) => {
    const body = exception as { message?: string, errors?: Record<string, string[]> } | undefined
    const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined
    return first || body?.message || fallback
}

/** La clienta que mira (o que se puede elegir): nombre, número y plan */
const ClientLine = ({ client }: { client: SupportViewedClient }) => (
    <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[13.5px] font-bold">{client.name}</span>
            <ActiveChip active={client.active} />
        </p>
        <p className="truncate text-[12px] text-muted-foreground tabular-nums">{client.account}{client.plan ? ` · ${client.plan}` : ''}</p>
    </div>
)

/** Buscar y elegir a quién mira. La lista ya viene de la API filtrada a SU empresa */
const ViewingPicker = ({ account, onClose }: { account: SupportAccount, onClose: () => void }) => {
    const queryClient = useQueryClient()
    const [typed, setTyped] = useState('')
    const [search, setSearch] = useState('')
    const [savingId, setSavingId] = useState<string | null>(null)
    const { request } = useRequestQuery({ onError: () => undefined })

    useEffect(() => {
        const timer = setTimeout(() => setSearch(typed.trim()), 300)
        return () => clearTimeout(timer)
    }, [typed])

    const { response: candidates, loading, error } = useSupportCandidates(account.id, search, true)

    const choose = async (client: SupportViewedClient) => {
        if (savingId) return
        setSavingId(client.user_id)
        try {
            const url = replaceRecordIdInPath(API_ROUTES.SUPPORT_ACCOUNTS.VIEWING, account.id)
            const result = await request<{ user_id: string }, SupportAccount>('PUT', url, { user_id: client.user_id })
            if (result.success) {
                queryClient.setQueryData<SupportAccount[]>(SUPPORT_ACCOUNTS_KEY, current => current?.map(item => item.id === account.id ? result.data : item))
                toast.success(`${account.username} ahora mira a ${client.name}`)
                onClose()
            } else {
                toast.error(result.message || 'No se pudo cambiar a quién mira.')
            }
        } catch (exception) {
            toast.error(apiMessage(exception, 'No se pudo cambiar a quién mira. Intenta de nuevo.'))
        } finally {
            setSavingId(null)
        }
    }

    return (
        <div className="grid min-w-0 grid-cols-1 gap-2">
            <label className="relative block min-w-0">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                    value={typed}
                    onChange={event => setTyped(event.target.value)}
                    placeholder="Nombre o número de cuenta"
                    className={cn(inputClass, 'pl-9')}
                    autoComplete="off"
                    spellCheck={false}
                    autoFocus
                />
            </label>

            {loading && <span className="h-28 animate-pulse rounded-2xl bg-foreground/[.05]" aria-busy />}
            {error && !loading && <Note tone="rose" icon={<AlertTriangleIcon className="size-3.5" />}>No se pudo leer la lista. Intenta de nuevo.</Note>}
            {candidates && !loading && candidates.length === 0 && (
                <Note tone="muted">{search ? `Ninguna clienta de ${account.company_name} con ficha coincide con «${search}».` : `No hay clientas de ${account.company_name} con ficha.`}</Note>
            )}
            {candidates && !loading && candidates.length > 0 && (
                <ul className="grid max-h-72 min-w-0 grid-cols-1 gap-1 overflow-y-auto rounded-2xl border border-border p-1">
                    {candidates.map(client => {
                        const current = client.user_id === account.viewing?.user_id
                        return (
                            <li key={client.user_id} className="min-w-0">
                                <button
                                    type="button"
                                    onClick={() => choose(client)}
                                    disabled={!!savingId || current}
                                    className={cn('flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-foreground/[.05] disabled:cursor-default', current && 'bg-[#6C47FF]/[.07] hover:bg-[#6C47FF]/[.07]')}
                                >
                                    <ClientLine client={client} />
                                    {current && <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-bold text-[#6C47FF] dark:text-[#A894FF]"><CheckIcon className="size-3.5" /> La que mira</span>}
                                    {savingId === client.user_id && <Loader2Icon className="size-4 shrink-0 animate-spin text-muted-foreground" />}
                                </button>
                            </li>
                        )
                    })}
                </ul>
            )}

            <div className="flex items-center justify-between gap-2">
                <p className="text-[11.5px] text-muted-foreground">Sólo salen clientas de {account.company_name} con ficha.</p>
                <button type="button" onClick={onClose} disabled={!!savingId} className="h-9 shrink-0 cursor-pointer rounded-xl px-3 text-[13px] font-bold text-muted-foreground hover:text-foreground disabled:opacity-50">Cancelar</button>
            </div>
        </div>
    )
}

const MIN_LENGTH = 10

/** Lo que pide la API (SetSupportAccountPasswordRequest), revisado antes de mandarlo */
const passwordProblem = (password: string, confirmation: string): string | null => {
    if (password.length < MIN_LENGTH) return `La contraseña debe tener al menos ${MIN_LENGTH} caracteres.`
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'La contraseña debe llevar letras y números.'
    if (password !== confirmation) return 'Las dos contraseñas no coinciden.'
    return null
}

/**
 * La contraseña con la que la cuenta de soporte entra a la app. La teclea quien está en el panel, va directo a la API
 * (que la guarda cifrada) y no se vuelve a ver: ni aquí, ni en la respuesta, ni en ningún registro.
 */
const PasswordForm = ({ account, onDone }: { account: SupportAccount, onDone: () => void }) => {
    const queryClient = useQueryClient()
    const [password, setPassword] = useState('')
    const [confirmation, setConfirmation] = useState('')
    const [show, setShow] = useState(false)
    const [formError, setFormError] = useState<string | null>(null)
    const { request, requestState } = useRequestQuery({ onError: () => undefined })
    const saving = requestState.loading

    const close = () => {
        setPassword('')
        setConfirmation('')
        setShow(false)
        setFormError(null)
        onDone()
    }

    const save = async () => {
        const problem = passwordProblem(password, confirmation)
        if (problem) { setFormError(problem); return }
        setFormError(null)
        try {
            const url = replaceRecordIdInPath(API_ROUTES.SUPPORT_ACCOUNTS.PASSWORD, account.id)
            const result = await request<{ password: string, password_confirmation: string }, SupportAccount>('PUT', url, { password, password_confirmation: confirmation })
            if (result.success) {
                queryClient.setQueryData<SupportAccount[]>(SUPPORT_ACCOUNTS_KEY, current => current?.map(item => item.id === account.id ? result.data : item))
                toast.success(`Contraseña de ${account.username} guardada`)
                close()
            } else {
                setFormError(result.message || 'No se pudo guardar la contraseña.')
            }
        } catch (exception) {
            setFormError(apiMessage(exception, 'No se pudo guardar la contraseña. Intenta de nuevo.'))
        }
    }

    const passwordInput = (value: string, onChange: (value: string) => void, autoFocus = false) => (
        <input
            type={show ? 'text' : 'password'}
            value={value}
            onChange={event => onChange(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') save() }}
            className={cn(inputClass, 'pr-10')}
            autoComplete="new-password"
            spellCheck={false}
            autoFocus={autoFocus}
        />
    )

    return (
        <div className="grid min-w-0 grid-cols-1 gap-3">
            <label className="grid min-w-0 gap-1">
                <span className={labelClass}>Contraseña nueva</span>
                <div className="relative">
                    {passwordInput(password, setPassword, true)}
                    <button type="button" onClick={() => setShow(value => !value)} aria-label={show ? 'Tapar lo que escribí' : 'Ver lo que escribí'} title={show ? 'Tapar lo que escribí' : 'Ver lo que escribí'} className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-muted-foreground hover:bg-foreground/[.06] hover:text-foreground">
                        {show ? <EyeOffIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
                    </button>
                </div>
            </label>
            <label className="grid min-w-0 gap-1">
                <span className={labelClass}>Repítela</span>
                {passwordInput(confirmation, setConfirmation)}
            </label>
            <p className="flex gap-2 text-[11.5px] text-muted-foreground">
                <LockIcon className="mt-0.5 size-3 shrink-0" />
                <span>Al menos {MIN_LENGTH} caracteres, con letras y números. Se guarda cifrada y después nadie la puede volver a ver. Al guardarla se cierran las sesiones abiertas de esta cuenta.</span>
            </p>
            {formError && <Note tone="rose" icon={<AlertTriangleIcon className="size-3.5" />}>{formError}</Note>}
            <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={close} disabled={saving} className="h-10 cursor-pointer rounded-xl px-3.5 text-[13px] font-bold text-muted-foreground hover:text-foreground disabled:opacity-50">Cancelar</button>
                <button type="button" onClick={save} disabled={saving} className="shell-cta inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-[13px] font-bold text-white disabled:cursor-default disabled:opacity-60">
                    {saving && <Loader2Icon className="size-4 animate-spin" />} Guardar
                </button>
            </div>
        </div>
    )
}

/**
 * Una cuenta de soporte («ver como»): entra a la app y la ve igual que la clienta que mira, sin poder hacer nada por
 * ella. Aquí se elige a quién mira (sólo de su empresa: la API lo vuelve a revisar) y se le pone contraseña.
 */
const SupportAccountCard = ({ account }: { account: SupportAccount }) => {
    const [mode, setMode] = useState<'idle' | 'viewing' | 'password'>('idle')

    return (
        <section className="shell-glass grid min-w-0 grid-cols-1 gap-4 rounded-3xl p-5">
            <header className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h2 className="truncate text-[15px] font-extrabold">{account.username}</h2>
                    <span className={cn(chipClass, COMPANY_CHIP[account.company] ?? 'bg-foreground/[.06] text-muted-foreground')}>{account.company_name}</span>
                    {!account.active && <span className={cn(chipClass, 'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300')}>Apagada</span>}
                </div>
                {account.name && <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">{account.name}</p>}
            </header>

            <div className="grid min-w-0 grid-cols-1 gap-2">
                <div className="flex items-center justify-between gap-2">
                    <p className={labelClass}>Mira a</p>
                    {mode !== 'viewing' && (
                        <button type="button" onClick={() => setMode('viewing')} className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-[12.5px] font-bold text-[#6C47FF] transition-colors hover:bg-[#6C47FF]/10 dark:text-[#A894FF]">
                            <UserRoundSearchIcon className="size-3.5" /> {account.viewing ? 'Cambiar' : 'Elegir clienta'}
                        </button>
                    )}
                </div>
                {mode === 'viewing' ? (
                    <ViewingPicker account={account} onClose={() => setMode('idle')} />
                ) : account.viewing ? (
                    <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-border px-3 py-2.5">
                        <ClientLine client={account.viewing} />
                    </div>
                ) : (
                    <Note tone="amber" icon={<AlertTriangleIcon className="size-3.5" />}>
                        No está mirando a nadie de {account.company_name}. Mientras tanto, la app no le enseña nada: elige a quién mira.
                    </Note>
                )}
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-2 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <p className={labelClass}>Contraseña</p>
                        <p className="text-[12.5px] text-muted-foreground">
                            {account.last_sign_in_at ? `Entró por última vez el ${formatDate(new Date(account.last_sign_in_at), { date: 'medium', time: 'short' })}` : 'Todavía no ha entrado a la app.'}
                        </p>
                    </div>
                    {mode !== 'password' && (
                        <button type="button" onClick={() => setMode('password')} className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-[12.5px] font-bold text-[#6C47FF] transition-colors hover:bg-[#6C47FF]/10 dark:text-[#A894FF]">
                            <KeyRoundIcon className="size-3.5" /> Poner contraseña
                        </button>
                    )}
                </div>
                {mode === 'password' && <PasswordForm account={account} onDone={() => setMode('idle')} />}
            </div>
        </section>
    )
}

export default SupportAccountCard;
