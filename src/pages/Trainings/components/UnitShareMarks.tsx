import { ITraining, isTrainingPresentation } from "@/interfaces/training"

/** Marca discreta: si es presentación y si ya se puede compartir con la Unidad (para ver cuál falta de marcar). */
const UnitShareMarks = ({ training }: { training: ITraining }) => {
    // Sin `web_url` en la respuesta no se sabe si es presentación: no se marca nada
    if (!isTrainingPresentation(training)) return null
    const chip = "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold"
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <span className={`${chip} bg-muted text-muted-foreground`}>Presentación</span>
            {training.unit_share
                ? <span className={`${chip} bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300`}>Se comparte con la Unidad</span>
                : <span className={`${chip} bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300`}>Sin compartir con la Unidad</span>}
        </div>
    )
}

export default UnitShareMarks
