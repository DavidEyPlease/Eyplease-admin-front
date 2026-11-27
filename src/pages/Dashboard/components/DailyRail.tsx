import { CheckIcon, ClockIcon, LoaderCircleIcon, MinusIcon, TriangleAlertIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { DailySection, DailyTodayStatus } from "@/interfaces/overview"

/**
 * Las secciones que deben salir todos los días.
 *
 * Cada una trae el calendario del mes: un cuadro por día, para ver de un
 * vistazo si el hueco es de ayer o viene de arrastre. El promedio o un "7 de
 * 13" suelto no dice dónde está el problema; el calendario sí.
 */

const STATUS_DOT: Record<DailyTodayStatus, string> = {
    ok: "bg-emerald-500",
    partial: "bg-amber-500",
    empty: "bg-slate-400",
    scheduled: "bg-slate-300",
    running: "bg-sky-500",
    missing: "bg-red-500",
}

const STATUS_LABEL: Record<DailyTodayStatus, string> = {
    ok: "Publicado hoy",
    partial: "Salió con fallas",
    empty: "Sin piezas hoy",
    scheduled: "Programado",
    running: "En curso",
    missing: "No corrió hoy",
}

const StatusIcon = ({ status }: { status: DailyTodayStatus }) => {
    if (status === "ok") return <CheckIcon className="size-3.5 text-emerald-600 dark:text-emerald-400" />
    if (status === "partial") return <CheckIcon className="size-3.5 text-amber-600 dark:text-amber-400" />
    if (status === "empty") return <MinusIcon className="size-3.5 text-muted-foreground" />
    if (status === "scheduled") return <ClockIcon className="size-3.5 text-muted-foreground" />
    if (status === "running") return <LoaderCircleIcon className="size-3.5 animate-spin text-sky-600 dark:text-sky-400" />
    return <TriangleAlertIcon className="size-3.5 text-red-600 dark:text-red-400" />
}

interface Props {
    sections: DailySection[]
    daysInMonth: number
    daysElapsed: number
}

const DailyRail = ({ sections, daysInMonth, daysElapsed }: Props) => {
    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1)

    return (
        <div className="grid min-w-0 gap-2.5">
            {sections.map((section) => {
                const covered = new Set(section.covered_days)
                const empties = new Set(section.empty_days ?? [])
                const pct = section.days_expected
                    ? Math.round((section.days_covered / section.days_expected) * 100)
                    : 100
                /* El primer día que se le exige: una sección que se encendió a medio mes (el cumpleaños de Zermat) no
                   tiene huecos antes de existir. En las de siempre es el día 1 */
                const dueToday = section.today_status !== "scheduled"
                const firstRequired = (dueToday ? daysElapsed : daysElapsed - 1) - section.days_expected + 1

                return (
                    <div
                        key={section.key}
                        className="rounded-xl border border-border bg-card p-3.5 transition hover:border-muted-foreground/40"
                    >
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            <span className="relative flex size-2.5 shrink-0">
                                {section.today_status === "ok" && (
                                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                                )}
                                <span
                                    className={cn(
                                        "relative inline-flex size-2.5 rounded-full",
                                        STATUS_DOT[section.today_status]
                                    )}
                                />
                            </span>

                            <span className="text-sm font-semibold text-foreground">{section.name}</span>

                            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                {section.scheduled_at}
                            </span>

                            <span className="ml-auto flex items-center gap-1.5 text-xs font-medium">
                                <StatusIcon status={section.today_status} />
                                <span
                                    className={cn(
                                        section.today_status === "ok" && "text-emerald-700 dark:text-emerald-300",
                                        section.today_status === "partial" && "text-amber-700 dark:text-amber-300",
                                        section.today_status === "running" && "text-sky-700 dark:text-sky-300",
                                        (section.today_status === "scheduled" || section.today_status === "empty") && "text-muted-foreground",
                                        section.today_status === "missing" && "text-red-700 dark:text-red-300"
                                    )}
                                >
                                    {section.today_status === "partial" && section.failed_today
                                        ? `Salió, con ${section.failed_today} ${section.failed_today === 1 ? "falla" : "fallas"}`
                                        : STATUS_LABEL[section.today_status]}
                                </span>
                            </span>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            {/* Calendario del mes: un cuadro por día. */}
                            <div className="flex flex-1 flex-wrap gap-[3px]">
                                {days.map((day) => {
                                    const isToday = day === daysElapsed
                                    const isFuture = day > daysElapsed
                                    const done = covered.has(day)
                                    // Corrió y no había a quién hacerle pieza: cubierto, pero no «publicado»
                                    const empty = done && empties.has(day)

                                    // Hoy, mientras no llegue su hora, no es un
                                    // hueco: pintarlo en rojo contradice el
                                    // "Programado" que dice la línea de arriba.
                                    const pending = isToday && section.today_status === "scheduled"
                                    const notYet = !done && day < firstRequired

                                    const tone =
                                        isFuture || pending || notYet
                                            ? "bg-muted"
                                            : empty
                                              ? "bg-slate-300 dark:bg-slate-600"
                                              : done
                                              ? "bg-emerald-500"
                                              : "bg-red-300 dark:bg-red-400/40"

                                    const label = isFuture
                                        ? "aún no llega"
                                        : notYet
                                          ? "todavía no se pedía"
                                        : empty
                                          ? "sin piezas: no había a quién"
                                          : done
                                          ? "publicado"
                                          : pending
                                            ? `programado para las ${section.scheduled_at}`
                                            : "sin publicar"

                                    return (
                                        <span
                                            key={day}
                                            title={`Día ${day}: ${label}`}
                                            className={cn(
                                                "size-[13px] rounded-[3px] transition",
                                                tone,
                                                isToday && "ring-2 ring-slate-900/20 ring-offset-1"
                                            )}
                                        />
                                    )
                                })}
                            </div>

                            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                                <strong className="text-foreground">{section.days_covered}</strong>/
                                {section.days_expected} días
                                {section.days_missing > 0 && (
                                    <span className="ml-1 text-red-600 dark:text-red-400">· faltan {section.days_missing}</span>
                                )}
                                <span className="ml-1.5 text-muted-foreground">({pct}%)</span>
                            </span>
                        </div>

                        {section.failed_jobs > 0 && (
                            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                                {section.failed_jobs} piezas fallaron al generarse este mes
                            </p>
                        )}
                    </div>
                )
            })}
        </div>
    )
}

export default DailyRail
