import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { Company, companyOf, countriesOf, DEFAULT_COMPANY } from '@/constants/companies'
import useCountryStore from '@/store/country'

type State = {
    company: Company
}

type Actions = {
    setCompany: (company: Company) => void
}

/**
 * La empresa que se está mirando en TODO el panel: Inicio, Clientas, Crecimiento, Ventas, Finanzas, Publicaciones y
 * Plantillas (desde el 26-nov-2026 ningún número de Mary Kay suma a Zermat), y por omisión los avisos masivos. Como el
 * país, se recuerda en este navegador. Mary Kay va por defecto.
 *
 * Se elige en UN solo lugar, el menú de la cuenta (David: «en perfil le damos clic y nos sale la opción de empresas»),
 * y la barra de arriba dice siempre cuál es, con su color. Al cambiar de empresa, el país se corrige si esa empresa no
 * trabaja en el que se estaba mirando (Zermat sólo está en México).
 */
/** Si la empresa no trabaja en el país que se mira, se pasa a su primer país */
export const fitCountry = (company: Company) => {
    const allowed = countriesOf(company)
    const { country, setCountry } = useCountryStore.getState()
    if (!allowed.includes(country)) setCountry(allowed[0])
}

const useCompanyStore = create<State & Actions>()(
    persist(
        (set) => ({
            company: DEFAULT_COMPANY,
            setCompany: (company) => {
                fitCountry(company)
                set({ company })
            },
        }),
        {
            name: 'eyplease-admin:company',
            /* Lo guardado se lee con `companyOf`: una empresa que ya no exista vuelve a Mary Kay */
            merge: (persisted, current) => ({ ...current, company: companyOf((persisted as Partial<State> | undefined)?.company) }),
        },
    ),
)

export default useCompanyStore
