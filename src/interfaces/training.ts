import { IBaseDBProperties } from "./common";
import { EypleaseFile } from "./files"
import { IPlan } from "./plans";

export const TrainingCategoryTypes = {
    SALES: 'sales',
    MARKETING: 'marketing',
} as const;
export type TrainingCategoryTypes = typeof TrainingCategoryTypes[keyof typeof TrainingCategoryTypes];

export interface ITrainingCategory {
    id: string
    name: string
    slug: TrainingCategoryTypes
}

export interface ITraining extends IBaseDBProperties {
    title: string
    active: boolean
    category: ITrainingCategory
    plans: IPlan[]
    files: EypleaseFile[]
    /** Página de la presentación interactiva en el CDN; null (o sin venir) = no es presentación */
    web_url?: string | null
    /** Las Directoras Elite y Área la pueden compartir con su Unidad (sólo tiene sentido con `web_url`) */
    unit_share?: boolean
    /** MEX o COL = sólo ese país; null = los dos */
    country?: string | null
}

/** Es presentación interactiva: tiene su página web. `undefined` si la API no manda el campo. */
export const isTrainingPresentation = (training: Pick<ITraining, 'web_url'>): boolean | undefined =>
    training.web_url === undefined ? undefined : !!training.web_url

export interface ITrainingUpdate {
    file_cover?: string
    title?: string
    category_id?: string
    plan_id?: string
}