import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import HttpService from '@/services/http'
import { API_ROUTES } from '@/constants/api'
import { ApiResponse } from '@/interfaces/common'
import { FileTypes } from '@/interfaces/files'
import { StrategyCountry, StrategyGaps, StrategyImage, StrategyImageBody, StrategyImageSaved, StrategyImagesPage } from '@/interfaces/strategyBank'
import { getSignUploadUrl } from '@/utils/apiUtils'
import { errorText, fileSlug } from './bank.utils'

const ROUTES = API_ROUTES.STRATEGY_IMAGES
export const BANK_KEY = ['strategy-bank', 'images']
export const GAPS_KEY = (country: StrategyCountry | null) => ['strategy-bank', 'gaps', country ?? 'all']
const BATCHES_KEY = ['strategy-bank', 'batches']

/**
 * El banco ENTERO (son cientos, no miles): se pide de 200 en 200 y se filtra en la pantalla, así los filtros no esperan
 * al servidor. Las miniaturas valen 60 minutos: se vuelve a pedir cada 40.
 */
/** Por si algún renglón llega sin listas (`skus: null`): la pantalla siempre las recibe como arreglo. */
const clean = (image: StrategyImage): StrategyImage => ({ ...image, skus: image.skus ?? [] })

const fetchWholeBank = async () => {
    const pageUrl = (page: number) => `${ROUTES.LIST}?perPage=200&page=${page}&weeks=4`
    const first = await HttpService.get<ApiResponse<StrategyImagesPage>>(pageUrl(1))
    const lastPage = first.data?.last_page ?? 1
    const rest = lastPage > 1
        ? await Promise.all(Array.from({ length: lastPage - 1 }, (_, index) => HttpService.get<ApiResponse<StrategyImagesPage>>(pageUrl(index + 2))))
        : []
    return [first, ...rest].flatMap(response => response.data?.items ?? []).map(clean)
}

export const useBankImages = () => useQuery<StrategyImage[]>({
    queryKey: BANK_KEY,
    queryFn: fetchWholeBank,
    staleTime: 5 * 60_000,
    refetchInterval: 40 * 60_000,
    // El intervalo se pausa con la pestaña en segundo plano: al volver después de 40 min, se piden ligas nuevas
    refetchOnWindowFocus: query => Date.now() - query.state.dataUpdatedAt > 40 * 60_000,
})

/** `last_published_at` del tablero llega como «2026-12-08 18:00:00» en UTC y sin zona: se marca UTC para que no se lea como hora local. */
const utcIso = (value: string | null) => value && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(value) ? `${value.replace(' ', 'T')}Z` : value

const cleanGaps = (gaps: StrategyGaps): StrategyGaps => ({
    ...gaps,
    items: (gaps?.items ?? []).map(item => ({ ...item, skus: item.skus ?? [], countries: item.countries ?? [], last_published_at: utcIso(item.last_published_at) })),
})

export const useGaps = (country: StrategyCountry | null) => useQuery<StrategyGaps>({
    queryKey: GAPS_KEY(country),
    queryFn: async () => {
        const query = new URLSearchParams({ limit: '2000', ...(country ? { country } : {}) })
        const { data } = await HttpService.get<ApiResponse<StrategyGaps>>(`${ROUTES.GAPS}?${query}`)
        return cleanGaps(data)
    },
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
})

export const useBatches = () => useQuery<string[]>({
    queryKey: BATCHES_KEY,
    queryFn: async () => (await HttpService.get<ApiResponse<string[]>>(ROUTES.BATCHES)).data ?? [],
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
})

/** Rehace las existencias (la API las guarda 10 minutos). */
export const useRefreshGaps = (country: StrategyCountry | null) => {
    const queryClient = useQueryClient()
    const [refreshing, setRefreshing] = useState(false)
    const refresh = async () => {
        setRefreshing(true)
        try {
            const query = new URLSearchParams({ limit: '2000', refresh: '1', ...(country ? { country } : {}) })
            const { data } = await HttpService.get<ApiResponse<StrategyGaps>>(`${ROUTES.GAPS}?${query}`)
            queryClient.setQueryData(GAPS_KEY(country), cleanGaps(data))
            toast.success('Existencias al día')
        } catch (error) {
            toast.error(errorText(error, 'No se pudieron actualizar las existencias'))
        } finally {
            setRefreshing(false)
        }
    }
    return { refresh, refreshing }
}

/**
 * Editar, apagar y encender. La respuesta trae la lámina sin su uso ni el conteo de su producto: se mezcla con lo que ya
 * había y después se vuelven a pedir el banco y el tablero (por si cambió cuántas versiones vigentes tiene el producto).
 */
export const useBankActions = () => {
    const queryClient = useQueryClient()
    const [busy, setBusy] = useState<string>('')

    const merge = (image: StrategyImage) => {
        queryClient.setQueryData<StrategyImage[]>(BANK_KEY, current => current?.map(item => item.id === image.id
            ? { ...item, ...clean(image), usage: item.usage, product_versions: item.product_versions }
            : item))
    }
    const refreshAll = () => {
        queryClient.invalidateQueries({ queryKey: BANK_KEY })
        queryClient.invalidateQueries({ queryKey: ['strategy-bank', 'gaps'] })
        queryClient.invalidateQueries({ queryKey: BATCHES_KEY })
    }

    const update = async (id: string, body: StrategyImageBody): Promise<StrategyImageSaved | null> => {
        setBusy(id)
        try {
            const { data } = await HttpService.put<ApiResponse<StrategyImageSaved>>(ROUTES.DETAIL.replace('{id}', id), body)
            merge(data.image)
            refreshAll()
            return data
        } catch (error) {
            toast.error(errorText(error, 'No se pudo guardar'))
            return null
        } finally {
            setBusy('')
        }
    }

    const turnOff = async (id: string) => {
        setBusy(id)
        try {
            // HttpService.delete devuelve el Response tal cual (no el JSON): se lee aquí
            const response = await HttpService.delete<Response>(ROUTES.DETAIL.replace('{id}', id))
            const body = await response.json().catch(() => null) as ApiResponse<StrategyImage | StrategyImageSaved> | null
            const data = body?.data ?? null
            const image = data && 'image' in data ? data.image : data as StrategyImage | null
            if (image) merge(image)
            refreshAll()
            toast.success('Apagada: ya no les sale a las clientas. Puedes volver a encenderla.')
            return true
        } catch (error) {
            toast.error(errorText(error, 'No se pudo apagar'))
            return false
        } finally {
            setBusy('')
        }
    }

    const turnOn = async (id: string) => {
        const saved = await update(id, { active: true })
        if (saved) toast.success(saved.image.status === 'active' ? 'Encendida: ya les sale a las clientas' : 'Encendida')
        return !!saved
    }

    return { busy, update, turnOff, turnOn, refreshAll }
}

/* ── La subida de una imagen: liga firmada → PUT a S3 con avance → alta en el banco ──────────────────────────── */

const putWithProgress = (url: string, file: File, onProgress: (fraction: number) => void) => new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
    xhr.upload.onprogress = event => { if (event.lengthComputable) onProgress(event.loaded / event.total) }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('No se pudo subir la imagen')))
    xhr.onerror = () => reject(new Error('Se cortó la conexión al subir la imagen'))
    xhr.send(file)
})

/** Sube el archivo a `private/strategy-library/<tanda>/` con un nombre que no choca y lo da de alta. */
export const uploadStrategyImage = async (file: File, body: Omit<StrategyImageBody, 'file_uri'>, onProgress: (fraction: number) => void) => {
    // Por el tipo (sólo se cargan JPG, PNG o WebP), no por el nombre: un archivo sin punto daba su nombre entero como extensión
    const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>)[file.type] ?? 'jpg'
    const folder = fileSlug(body.batch || 'sin-tanda')
    const random = Math.random().toString(36).slice(2, 8)
    const { url, key } = await getSignUploadUrl({
        fileName: `private/strategy-library/${folder}/${fileSlug(file.name)}-${random}.${extension}`,
        fileType: FileTypes.STRATEGY_IMAGE,
        disk: 'private',
    })
    await putWithProgress(url, file, onProgress)
    const { data } = await HttpService.post<ApiResponse<StrategyImageSaved>>(ROUTES.LIST, { ...body, file_uri: key })
    return data
}
