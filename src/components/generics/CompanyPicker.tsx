import { useEffect } from 'react'
import { CheckIcon } from 'lucide-react'

import { COMPANIES, Company, companyInfo } from '@/constants/companies'
import useCompanyAttention from '@/hooks/useCompanyAttention'
import { cn } from '@/lib/utils'
import useCompanyStore, { fitCountry } from '@/store/company'
import { DropdownMenuItem, DropdownMenuLabel } from '@/uishadcn/ui/dropdown-menu'

/*
 * La empresa que se mira se elige en UN lugar, el menú de la cuenta, y manda en todo el panel (David, 26-nov-2026: «en
 * perfil le damos clic y nos sale la opción de empresas… ahí sí es donde ya podemos separarlas… incluso ponerles
 * colores»). La barra de arriba dice siempre en cuál estás, con su color. Los colores son sólo del panel.
 */

const Dot = ({ company, className }: { company: Company, className?: string }) => (
    <span aria-hidden className={cn('inline-block size-2.5 shrink-0 rounded-full', className)} style={{ background: companyInfo(company).color.accent }} />
)

const Pending = ({ value }: { value: number }) => value > 0
    ? <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold tabular-nums text-white">{value > 9 ? '9+' : value}</span>
    : null

/** «Empresa: Mary Kay · Zermat» dentro del menú de la cuenta (los dos marcos lo usan). */
export const CompanyMenuSection = ({ labelClassName, itemClassName }: { labelClassName?: string, itemClassName?: string }) => {
    const { company, setCompany } = useCompanyStore()
    const attention = useCompanyAttention()

    return (
        <>
            <DropdownMenuLabel className={labelClassName}>Empresa que estás viendo</DropdownMenuLabel>
            {COMPANIES.map(option => {
                const active = option.value === company
                return (
                    <DropdownMenuItem
                        key={option.value}
                        onClick={() => setCompany(option.value)}
                        className={cn('cursor-pointer gap-2.5', itemClassName, active && 'font-bold')}
                        title={attention[option.value] ? `${option.label}: ${attention[option.value]} por atender` : `Ver lo de ${option.label}`}
                    >
                        <Dot company={option.value} />
                        <span className="flex-1">{option.label}</span>
                        {!active && <Pending value={attention[option.value]} />}
                        {active && <CheckIcon className="size-4" style={{ color: option.color.ink }} />}
                    </DropdownMenuItem>
                )
            })}
        </>
    )
}

/**
 * En qué empresa estás, siempre a la vista en la barra de arriba, con su color. No cambia nada: la empresa se elige en
 * el menú de la cuenta. Si la otra empresa tiene algo por atender, lleva un punto rojo.
 */
export const CompanyBadge = ({ className }: { className?: string }) => {
    const company = useCompanyStore(state => state.company)
    const attention = useCompanyAttention()
    const info = companyInfo(company)
    const elsewhere = COMPANIES.filter(option => option.value !== company).reduce((sum, option) => sum + attention[option.value], 0)

    return (
        <span
            title={elsewhere ? `Estás en ${info.label}. En la otra empresa hay ${elsewhere} por atender: cámbiala en el menú de tu cuenta.` : `Estás en ${info.label}. Cámbiala en el menú de tu cuenta.`}
            className={cn('company-badge relative inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-extrabold', className)}
        >
            <Dot company={company} className="size-2" />
            {info.label}
            {elsewhere > 0 && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-background bg-rose-500" />}
        </span>
    )
}

/**
 * Pone el color de la empresa en todo el panel (`data-company` y las variables `--company-*` del documento) y corrige
 * el país guardado si la empresa no trabaja ahí. Va una vez en el marco (los dos marcos).
 */
export const CompanyTheme = () => {
    const company = useCompanyStore(state => state.company)

    useEffect(() => {
        const { color } = companyInfo(company)
        const root = document.documentElement
        root.dataset.company = company
        root.style.setProperty('--company-accent', color.accent)
        root.style.setProperty('--company-ink', color.ink)
        root.style.setProperty('--company-ink-dark', color.inkDark)
        fitCountry(company)
    }, [company])

    return null
}
