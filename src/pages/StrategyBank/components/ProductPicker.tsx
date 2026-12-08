import { useMemo, useState } from 'react'
import { ChevronsUpDownIcon, SearchIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { Popover, PopoverContent, PopoverTrigger } from '@/uishadcn/ui/popover'
import { ProductOption, num, productKeyOf, searchProducts, shortName } from '../bank.utils'

interface Props {
    value: ProductOption | null
    options: ProductOption[]
    onChange: (option: ProductOption) => void
    placeholder?: string
    className?: string
    disabled?: boolean
}

/**
 * Buscador de productos: los del tablero de huecos (con cuántas cuentas lo tienen) y los que ya están en el banco. Si no
 * aparece, se puede usar lo tecleado tal cual (la API avisa si nadie lo tiene en existencia).
 */
const ProductPicker = ({ value, options, onChange, placeholder = 'Escoge el producto', className, disabled }: Props) => {
    const [open, setOpen] = useState(false)
    const [query, setQuery] = useState('')
    const [active, setActive] = useState(0)

    const results = useMemo(() => searchProducts(productKeyOf(query), options, 40), [query, options])
    const typed = shortName(query.trim())
    const typedKey = productKeyOf(typed)
    const exact = typedKey ? options.find(option => option.key === typedKey) : undefined
    const freeOption: ProductOption | null = typed.length >= 3 && !exact
        ? { key: typedKey, name: typed, accounts: 0, versions: 0, skus: [], inStock: false }
        : null
    const all = freeOption ? [...results, freeOption] : results

    const pick = (option: ProductOption) => {
        onChange(option)
        setOpen(false)
        setQuery('')
        setActive(0)
    }

    return (
        <Popover open={open} onOpenChange={next => { setOpen(next); if (!next) setQuery('') }}>
            <PopoverTrigger asChild>
                <button type="button" className={cn('bk-pick', !value && 'empty', className)} disabled={disabled} aria-label={value ? `Producto: ${value.name}. Cambiar` : placeholder}>
                    <span>{value ? value.name : placeholder}</span>
                    <ChevronsUpDownIcon className="size-3.5 shrink-0 opacity-60" />
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(420px,calc(100vw-2rem))] p-2">
                <label className="flex items-center gap-2 rounded-[10px] border border-border px-2.5">
                    <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
                    <input
                        autoFocus
                        value={query}
                        onChange={event => { setQuery(event.target.value); setActive(0) }}
                        onKeyDown={event => {
                            if (event.key === 'ArrowDown') { event.preventDefault(); setActive(index => Math.min(all.length - 1, index + 1)) }
                            if (event.key === 'ArrowUp') { event.preventDefault(); setActive(index => Math.max(0, index - 1)) }
                            if (event.key === 'Enter' && all[active]) { event.preventDefault(); pick(all[active]) }
                        }}
                        placeholder="Busca por nombre o clave"
                        className="h-9 w-full min-w-0 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
                    />
                </label>
                <div className="mt-1.5 grid max-h-[300px] gap-0.5 overflow-y-auto" role="listbox">
                    {all.length === 0 && <p className="px-2 py-3 text-[12.5px] text-muted-foreground">Nada con ese nombre. Escribe al menos 3 letras para usarlo tal cual.</p>}
                    {all.map((option, index) => (
                        <button
                            key={option === freeOption ? `free:${option.key}` : option.key}
                            type="button"
                            role="option"
                            aria-selected={value?.key === option.key}
                            data-active={index === active}
                            onMouseEnter={() => setActive(index)}
                            onClick={() => pick(option)}
                            className="bk-opt"
                        >
                            {option === freeOption ? (
                                <>
                                    <span className="min-w-0 truncate">Usar «{option.name}» tal cual</span>
                                    <small>No está en el tablero: la API te avisa si nadie lo tiene en existencia.</small>
                                </>
                            ) : (
                                <>
                                    <span className="min-w-0 truncate font-semibold text-foreground">{option.name}</span>
                                    <span className={cn('bk-tag', option.versions === 0 ? 'hot' : option.versions === 1 ? 'warn' : 'ok')}>
                                        {option.versions === 0 ? 'sin versión' : `${option.versions} ${option.versions === 1 ? 'versión' : 'versiones'}`}
                                    </span>
                                    <small>{option.inStock ? `${num(option.accounts)} ${option.accounts === 1 ? 'cuenta lo tiene' : 'cuentas lo tienen'} en existencia` : 'Nadie lo tiene en existencia hoy'}</small>
                                </>
                            )}
                        </button>
                    ))}
                </div>
            </PopoverContent>
        </Popover>
    )
}

export default ProductPicker
