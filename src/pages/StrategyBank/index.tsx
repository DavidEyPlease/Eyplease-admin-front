import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { GalleryVerticalEndIcon, ListTodoIcon, UploadIcon } from 'lucide-react'

import PageHead from '@/layouts/TopShell/PageHead'
import { isNewShell } from '@/layouts/TopShell/useNewShell'
import { cn } from '@/lib/utils'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/uishadcn/ui/tabs'
import { StrategyCountry, StrategyGapItem, StrategyImage } from '@/interfaces/strategyBank'
import { BankFilters, EMPTY_FILTERS, ProductOption, STATUS_ORDER, num, productOptions } from './bank.utils'
import { useBankActions, useBankImages, useBatches, useGaps, useRefreshGaps } from './useStrategyBank'
import GapsBoard from './components/GapsBoard'
import BankBoard from './components/BankBoard'
import VersionDialog from './components/VersionDialog'
import ProductDialog from './components/ProductDialog'
import UploadDialog from './components/UploadDialog'
import '@/pages/Hoy/hoy.css'
import './banco.css'

const TABS = [
    { value: 'producir', label: 'Qué producir', icon: <ListTodoIcon className="size-4" /> },
    { value: 'banco', label: 'El banco', icon: <GalleryVerticalEndIcon className="size-4" /> },
]

/**
 * Banco de «Tu estrategia» (7-dic-2026). Las láminas que le salen a cada clienta para ofrecer lo que tiene en existencia,
 * ahora con VARIAS versiones por producto que se cargan aquí y se renuevan cada mes con la tanda de Astra.
 * Dos trabajos: «Qué producir» (el tablero de huecos: lo que más cuentas tienen y menos versiones tiene) y «El banco»
 * (cargar la tanda, ver cada versión, compararlas, editarlas y apagarlas).
 */
const StrategyBankPage = () => {
    const [params, setParams] = useSearchParams()
    const tab = TABS.some(item => item.value === params.get('tab')) ? params.get('tab') as string : TABS[0].value
    const onTab = (next: string) => setParams(current => { current.set('tab', next); return current }, { replace: true })

    const [country, setCountry] = useState<StrategyCountry | null>(null)
    const [filters, setFilters] = useState<BankFilters>(EMPTY_FILTERS)
    const [upload, setUpload] = useState<{ preset: ProductOption | null } | null>(null)
    const [viewing, setViewing] = useState<{ id: string, siblings: string[] } | null>(null)
    const [product, setProduct] = useState<{ key: string, name: string } | null>(null)

    const bank = useBankImages()
    const gaps = useGaps(country)
    const allGaps = useGaps(null)
    const batches = useBatches()
    const { refresh, refreshing } = useRefreshGaps(country)
    const { refreshAll } = useBankActions()

    const images = bank.data
    const byId = useMemo(() => new Map((images ?? []).map(image => [image.id, image])), [images])
    // Los productos para escoger salen del tablero de los dos países (no del filtro de país) y del banco
    const options = useMemo(() => productOptions(allGaps.data?.items ?? [], images ?? []), [allGaps.data, images])
    const batchList = batches.data ?? []

    const openImage = (image: StrategyImage, siblings: StrategyImage[]) => setViewing({ id: image.id, siblings: siblings.map(item => item.id) })
    const productVersions = useMemo(() => {
        if (!product || !images) return []
        return images.filter(image => image.product_key === product.key && (image.kind === 'product' || image.kind === 'howto'))
            .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || (b.published_at ?? '').localeCompare(a.published_at ?? ''))
    }, [product, images])

    const addFor = (key: string, name: string) => {
        const found = options.find(option => option.key === key)
        setUpload({ preset: found ?? { key, name, accounts: 0, versions: 0, skus: [], inStock: false } })
    }
    const addFromGap = (item: StrategyGapItem) => setUpload({
        preset: options.find(option => option.key === item.product_key)
            ?? { key: item.product_key, name: item.name, accounts: item.accounts, versions: item.versions, skus: item.skus, inStock: item.accounts > 0 },
    })

    const totals = allGaps.data?.totals
    const verdict = !totals ? 'Lo que falta y lo que hay.'
        : totals.without_image > 0 ? `${num(totals.without_image)} ${totals.without_image === 1 ? 'producto sin lámina' : 'productos sin lámina'}.`
        : totals.with_one > 0 ? `${num(totals.with_one)} con una sola versión.` : 'Todo tiene lámina.'
    const viewed = viewing ? byId.get(viewing.id) ?? null : null
    const siblings = viewing ? viewing.siblings.map(id => byId.get(id)).filter((image): image is StrategyImage => !!image) : []

    const uploadButton = (
        <button type="button" className="bk-btn cta" onClick={() => setUpload({ preset: null })}>
            <UploadIcon className="size-4" /> Cargar una tanda
        </button>
    )

    return (
        <div className="flex min-w-0 flex-col gap-4">
            {isNewShell() ? (
                <PageHead
                    eyebrow="Contenido · Tu estrategia"
                    title={<>Banco de Tu estrategia. <em className={cn(totals && totals.without_image === 0 && '!bg-none !text-emerald-600 dark:!text-emerald-400')}>{verdict}</em></>}
                    sub="Las láminas que le salen a cada clienta para ofrecer lo que tiene en existencia. Cada producto puede tener varias versiones: a cada quien le toca una distinta por semana y la nueva va primero."
                >
                    {uploadButton}
                </PageHead>
            ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <span className="h-7 w-1.5 rounded-full bg-brand-gradient-v" />
                        <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Tu estrategia · {verdict}</h1>
                    </div>
                    {uploadButton}
                </div>
            )}

            <Tabs value={tab} onValueChange={onTab} className="gap-4">
                <TabsList className="max-w-full justify-start overflow-x-auto">
                    {TABS.map(item => (
                        <TabsTrigger key={item.value} value={item.value}>
                            {item.icon}
                            {item.label}
                            {item.value === 'banco' && images ? <span className="ml-1 text-[11px] tabular-nums opacity-70">{num(images.length)}</span> : null}
                        </TabsTrigger>
                    ))}
                </TabsList>

                <TabsContent value="producir">
                    <GapsBoard
                        gaps={gaps.data}
                        error={gaps.error}
                        fetching={gaps.isFetching}
                        onRetry={() => gaps.refetch()}
                        country={country}
                        onCountry={setCountry}
                        onRefresh={refresh}
                        refreshing={refreshing}
                        onAdd={addFromGap}
                        onOpenProduct={(key, name) => setProduct({ key, name })}
                    />
                </TabsContent>

                <TabsContent value="banco">
                    <BankBoard
                        images={images}
                        error={bank.error}
                        fetching={bank.isFetching}
                        onRetry={() => bank.refetch()}
                        batches={batchList}
                        filters={filters}
                        onFilters={setFilters}
                        onOpen={openImage}
                        onOpenProduct={(key, name) => setProduct({ key, name })}
                        onUpload={() => setUpload({ preset: null })}
                        onAddFor={addFor}
                    />
                </TabsContent>
            </Tabs>

            {product && (
                <ProductDialog
                    name={product.name}
                    versions={productVersions}
                    gap={allGaps.data?.items.find(item => item.product_key === product.key)}
                    onOpen={image => openImage(image, productVersions)}
                    onAdd={() => { addFor(product.key, product.name); setProduct(null) }}
                    onClose={() => setProduct(null)}
                />
            )}

            {viewed && (
                <VersionDialog
                    image={viewed}
                    siblings={siblings}
                    options={options}
                    batches={batchList}
                    onNavigate={image => setViewing(current => current ? { ...current, id: image.id } : current)}
                    onClose={() => setViewing(null)}
                />
            )}

            {upload && (
                <UploadDialog
                    preset={upload.preset}
                    options={options}
                    batches={batchList}
                    onClose={uploaded => {
                        setUpload(null)
                        if (uploaded > 0) {
                            refreshAll()
                            onTab('banco')
                        }
                    }}
                />
            )}
        </div>
    )
}

export default StrategyBankPage
