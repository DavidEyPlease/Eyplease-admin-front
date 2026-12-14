import { countriesOf } from '@/constants/companies'
import { COUNTRIES, Country } from '@/constants/countries'
import useFetchQuery from '@/hooks/useFetchQuery'
import { cn } from '@/lib/utils'
import useCompanyStore from '@/store/company'
import useCountryStore from '@/store/country'

interface CountryAttention {
    country: Country
    attention: number
}

/**
 * «México | Colombia» para TODO el panel. El país que no se está mirando no esconde trabajo: si
 * tiene algo por atender (archivos rechazados hoy, solicitudes sin asignar, correcciones), su botón
 * lleva un punto rojo con cuántos.
 *
 * Sólo los países de la empresa que se mira (Zermat trabaja sólo en México: ahí no aparece Colombia), y el punto rojo
 * cuenta lo de esa empresa.
 */
const CountrySwitch = ({ className }: { className?: string }) => {
    const { country, setCountry } = useCountryStore()
    const company = useCompanyStore(state => state.company)
    const allowed = countriesOf(company)
    const options = COUNTRIES.filter(option => allowed.includes(option.value))
    const { response } = useFetchQuery<CountryAttention[]>('/overview/attention', {
        queryParams: { company },
        customQueryKey: ['admin', 'country-attention', company],
        staleTime: 60_000,
        refetchInterval: 120_000,
    })
    const attentionOf = (value: Country) => (Array.isArray(response) ? response.find(item => item.country === value)?.attention ?? 0 : 0)

    return (
        <div role="group" aria-label="País" className={cn('inline-flex shrink-0 items-center rounded-full border border-border bg-card/70 p-0.5 backdrop-blur', className)}>
            {options.map(option => {
                const active = option.value === country
                const pending = active ? 0 : attentionOf(option.value)
                return (
                    <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCountry(option.value)}
                        title={pending ? `${option.label}: ${pending} por atender` : `Ver ${option.label}`}
                        className={cn(
                            'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-bold transition',
                            active ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <span className="hidden 2xl:inline">{option.label}</span>
                        <span className="2xl:hidden">{option.short}</span>
                        {pending > 0 && (
                            <span className="grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9.5px] leading-none font-extrabold text-white tabular-nums">
                                {pending > 9 ? '9+' : pending}
                            </span>
                        )}
                    </button>
                )
            })}
        </div>
    )
}

export default CountrySwitch
