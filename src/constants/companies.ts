/**
 * Las empresas de venta directa con las que trabaja Eyplease+, y lo ÚNICO del panel que decide qué es de cada una.
 *
 * Hasta noviembre de 2026 todo era Mary Kay; desde el 18-nov también hay clientas de Zermat. Es el espejo de
 * `App\Support\Companies` en la API: las pantallas no preguntan «¿es Zermat?», preguntan si su empresa tiene un bloque
 * (`companyHas(company, 'portal')`). Una empresa nueva es una entrada más en `COMPANIES`, con sus bloques en «no»
 * hasta que alguien los encienda aquí a propósito.
 */
import { Country } from './countries'

export type Company = 'mary_kay' | 'zermat'

export const DEFAULT_COMPANY: Company = 'mary_kay'

/**
 * Los bloques del panel que dependen de la empresa:
 * - `portal`: usuario y contraseña de su portal (InTouch); con ella el robot baja sus reportes del mes.
 * - `network_excel`: «Actualizar red» con el Excel de su unidad que sale de InTouch.
 * - `render`: «Generar lo suyo»: el motor arma sus piezas con las plantillas.
 * - `pink_circle`: Círculo Rosa (corazones, regalo), programa de Mary Kay.
 * - `manual`: «Su grupo y sus piezas»: su grupo se carga con un CSV y sus piezas se suben terminadas, a mano.
 * - `group_portal`: «Acceso a <su portal>» (Zermat: Mi Negocio): usuario y contraseña del portal de SU empresa, con los
 *   que el robot baja su grupo. No es el de InTouch (`portal`): va aparte y la contraseña nunca regresa al panel.
 * - `unit_reports`: los números que salen de los reportes de InTouch: puntos del mes y de la unidad, «Reportes del mes»,
 *   quién pidió según el reporte de ventas y el Reto de las 5. Sin él, la ficha enseña lo que baja el robot de su portal.
 * - `linked_accounts`: «Sus cuentas»: la misma Directora con unidad en otro país (Mary Kay le da otro número allá).
 */
export type CompanyBlock = 'portal' | 'network_excel' | 'render' | 'pink_circle' | 'manual' | 'group_portal' | 'unit_reports' | 'linked_accounts'

/** Cómo nombra cada empresa a su gente (el espejo de `Companies::TERMS` de la API) */
export interface CompanyTerms {
    /** «unidad» / «grupo» */
    group: string
    /** «Su unidad» / «Su grupo» */
    yourGroup: string
    /** «consultoras» / «personas» */
    members: string
}

export interface CompanyOption {
    key: string
    label: string
}

/**
 * El color con que el PANEL distingue la empresa que se está mirando (la marca en la barra de arriba y en el menú de la
 * cuenta). Sólo el panel: la app y la web de las clientas siguen con los colores de Eyplease+ (David, 26-nov-2026).
 */
export interface CompanyColor {
    /** Puntos, franjas y fondos */
    accent: string
    /** Letra sobre fondo claro: el acento es muy claro para leerse */
    ink: string
    /** Letra sobre fondo oscuro (modo oscuro) */
    inkDark: string
}

export interface CompanyInfo {
    value: Company
    label: string
    /** Para donde no cabe el nombre */
    short: string
    /** Los países donde trabaja: el selector de país sólo enseña éstos (Zermat, sólo México) */
    countries: Country[]
    color: CompanyColor
    blocks: Record<CompanyBlock, boolean>
    /** El prefijo con que la API guarda el número de cuenta (Mary Kay, ninguno) */
    accountPrefix: string
    /** Sus rangos, de menor a mayor (`rank_key` de la API) */
    ranks: CompanyOption[]
    /** Las secciones de piezas que se suben a mano (`section_key` de la API) */
    pieceSections: CompanyOption[]
    /** El portal de su empresa del que el robot baja su grupo (bloque `group_portal`) */
    groupPortal?: { name: string, url: string }
    terms: CompanyTerms
}

export const COMPANIES: CompanyInfo[] = [
    {
        value: 'mary_kay',
        label: 'Mary Kay',
        short: 'MK',
        countries: ['MEX', 'COL'],
        /* Rosa Mary Kay */
        color: { accent: '#E0559A', ink: '#B02D6E', inkDark: '#F38BBE' },
        blocks: { portal: true, network_excel: true, render: true, pink_circle: true, manual: false, group_portal: false, unit_reports: true, linked_accounts: true },
        terms: { group: 'unidad', yourGroup: 'Su unidad', members: 'consultoras' },
        accountPrefix: '',
        ranks: [],
        pieceSections: [],
    },
    {
        value: 'zermat',
        label: 'Zermat',
        short: 'ZM',
        countries: ['MEX'],
        /* El ámbar de su logo */
        color: { accent: '#D98E35', ink: '#9E5E17', inkDark: '#F0B46A' },
        blocks: { portal: false, network_excel: false, render: false, pink_circle: false, manual: true, group_portal: true, unit_reports: false, linked_accounts: false },
        terms: { group: 'grupo', yourGroup: 'Su grupo', members: 'personas' },
        groupPortal: { name: 'Mi Negocio', url: 'https://minegocio.wopzi.biz/' },
        accountPrefix: 'ZM-',
        ranks: [
            { key: 'zermat_emprendedor', label: 'Emprendedor' },
            { key: 'zermat_perla', label: 'Perla' },
            { key: 'zermat_amatista', label: 'Amatista' },
            { key: 'zermat_jade', label: 'Jade' },
            { key: 'zermat_turquesa', label: 'Turquesa' },
            { key: 'zermat_zafiro', label: 'Zafiro' },
            { key: 'zermat_rubi', label: 'Rubí' },
            { key: 'zermat_esmeralda', label: 'Esmeralda' },
            { key: 'zermat_diamante', label: 'Diamante' },
        ],
        pieceSections: [
            { key: 'zermat_welcome', label: 'Bienvenida' },
            { key: 'zermat_birthdays', label: 'Cumpleaños' },
            { key: 'zermat_comeback', label: 'Te extrañamos' },
            { key: 'zermat_rank_up', label: 'Ascenso' },
        ],
    },
]

export const COMPANY_KEYS = COMPANIES.map(item => item.value) as [Company, ...Company[]]

/** La empresa de lo que sea que la traiga (una clienta, un plan, una fila). Sin ella, o una que no conocemos: Mary Kay, que es lo que eran todas antes. */
export const companyOf = (value?: string | { company?: string | null } | null): Company => {
    const raw = typeof value === 'string' ? value : value?.company
    return COMPANIES.some(item => item.value === raw) ? raw as Company : DEFAULT_COMPANY
}

export const companyInfo = (company: Company): CompanyInfo =>
    COMPANIES.find(item => item.value === company) ?? COMPANIES[0]

/** Los países de la empresa, en el orden del selector */
export const countriesOf = (company: Company): Country[] => companyInfo(company).countries

/** ¿Este bloque del panel aplica a esa empresa? */
export const companyHas = (company: Company, block: CompanyBlock): boolean => companyInfo(company).blocks[block]

/** Las palabras de la empresa para su gente («unidad» o «grupo»…) */
export const termsOf = (company: Company): CompanyTerms => companyInfo(company).terms

/** Lo de otra empresa se marca con su nombre; lo de Mary Kay no lleva etiqueta (no ensucia lo de siempre). */
export const isDefaultCompany = (company: Company) => company === DEFAULT_COMPANY

/**
 * El número como lo guardará la API: con el prefijo de su empresa aunque lo tecleen sin él («123» y «zm-123» → «ZM-123»).
 * Igual que `Companies::codeFor` en la API.
 */
export const accountFor = (company: Company, code: string): string => {
    const prefix = companyInfo(company).accountPrefix
    const trimmed = code.trim()
    if (!prefix) return trimmed
    return trimmed.toUpperCase().startsWith(prefix) ? prefix + trimmed.slice(prefix.length) : prefix + trimmed
}
