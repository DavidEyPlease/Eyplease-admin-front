import { AlertTriangleIcon, EyeIcon, LockIcon } from "lucide-react";

import { PermissionKeys } from "@/interfaces/permissions";
import PageHead from "@/layouts/TopShell/PageHead";
import { isNewShell } from "@/layouts/TopShell/useNewShell";
import useAuthStore from "@/store/auth";
import SupportAccountCard from "./SupportAccountCard";
import { useSupportAccounts } from "./useSupportAccounts";

const SUB = 'Entran a la app y la ven igual que la clienta que miran: su perfil, sus piezas, sus indicadores y su boletín. No pueden hacer nada por ella, y sólo miran a clientas de su misma empresa.'

/**
 * Configuraciones › Cuentas de soporte (12-dic-2026). Las cuentas de «ver como» (EYPLEASE_DEMO, SOPORTE_ZERMAT): a quién
 * mira cada una y la contraseña con la que entra a la app. La API sólo deja tocar cuentas demo que ya miran a alguien,
 * nunca a una clienta real.
 *
 * Sólo administradores o un rol con el permiso de «Permisos»: el menú lo esconde, la API lo valida (EnsureAdminOrModule)
 * y aquí, si alguien entra por la dirección, ni se pide la lista.
 */
const ADMIN_ROLES = ['super_admin', 'admin']

const SupportAccountsPage = () => {
    const roleKey = useAuthStore(state => state.user?.role?.role_key)
    const permissions = useAuthStore(state => state.permissions)
    const canManage = ADMIN_ROLES.includes(roleKey ?? '') || permissions.some(permission => permission.permissible_key === PermissionKeys.PERMISSIONS)
    const { response: accounts, loading, error, fetchRetry } = useSupportAccounts(canManage)
    const denied = !canManage || (error as { message?: string } | null)?.message === 'Tu usuario no tiene acceso a esta sección.'

    return (
        <div className="flex min-w-0 flex-col gap-4">
            {isNewShell() ? (
                <PageHead eyebrow="Configuración · Soporte" title={<>Cuentas de soporte. <em>Sólo para mirar.</em></>} sub={SUB} />
            ) : (
                <div className="grid gap-1">
                    <div className="flex items-center gap-2.5">
                        <span className="h-7 w-1.5 rounded-full bg-brand-gradient-v" />
                        <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Cuentas de soporte</h1>
                    </div>
                    <p className="max-w-[62ch] text-[13.5px] text-muted-foreground">{SUB}</p>
                </div>
            )}

            {denied && (
                <div className="shell-glass grid min-w-0 grid-cols-1 place-items-center gap-2 rounded-3xl p-8 text-center">
                    <LockIcon className="size-6 text-muted-foreground" />
                    <p className="text-[13.5px] font-bold">Esta sección es sólo para administradores.</p>
                    <p className="max-w-[48ch] text-[12.5px] text-muted-foreground">Si necesitas cambiar a quién mira una cuenta de soporte o su contraseña, pídeselo a quien administra el panel.</p>
                </div>
            )}

            {!denied && loading && !accounts && (
                <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
                    {[0, 1].map(item => <span key={item} className="h-64 animate-pulse rounded-3xl bg-foreground/[.05]" aria-busy />)}
                </div>
            )}

            {!denied && error && !accounts && (
                <div className="shell-glass flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-rose-700 dark:text-rose-300"><AlertTriangleIcon className="size-4 shrink-0" /> No se pudieron leer las cuentas de soporte.</p>
                    <button type="button" onClick={() => fetchRetry()} className="h-9 cursor-pointer rounded-xl border border-border px-3 text-[13px] font-bold text-foreground hover:bg-foreground/[.05]">Reintentar</button>
                </div>
            )}

            {accounts && accounts.length === 0 && (
                <div className="shell-glass grid min-w-0 grid-cols-1 place-items-center gap-2 rounded-3xl p-8 text-center">
                    <EyeIcon className="size-6 text-muted-foreground" />
                    <p className="text-[13.5px] font-bold">No hay cuentas de soporte.</p>
                    <p className="max-w-[48ch] text-[12.5px] text-muted-foreground">Una cuenta de soporte es una cuenta demo que ya mira a una clienta. Se crea desde la base; aquí sólo se elige a quién mira y su contraseña.</p>
                </div>
            )}

            {accounts && accounts.length > 0 && (
                <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-2">
                    {accounts.map(account => <SupportAccountCard key={account.id} account={account} />)}
                </div>
            )}
        </div>
    )
}

export default SupportAccountsPage;
