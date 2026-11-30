import { useMemo } from 'react'

import Spinner from '@/components/common/Spinner'
import { companyInfo } from '@/constants/companies'
import { countryInfo } from '@/constants/countries'
import { cn } from '@/lib/utils'
import { dailyDone } from '@/utils/dailyReports'
import MoneyCard from './components/MoneyCard'
import ProblemList from './components/ProblemList'
import PulseFeed from './components/PulseFeed'
import RailExtras from './components/RailExtras'
import ReportsCard from './components/ReportsCard'
import ScheduleCard from './components/ScheduleCard'
import { clock, longToday } from './lib'
import usePulse from './usePulse'
import './hoy.css'

const Kpi = ({ label, value, suffix, sub, index }: { label: string, value: number, suffix?: string, sub: string, index: number }) => (
    <div className="shell-glass pulse-rise rounded-[20px] p-4" style={{ '--i': index + 1 } as React.CSSProperties}>
        <small className="block text-[10.5px] leading-tight font-bold tracking-[.08em] text-muted-foreground uppercase">{label}</small>
        <b className="mt-2 block text-[28px] leading-none font-extrabold tracking-[-.03em] tabular-nums">{value.toLocaleString('es-MX')}{suffix && <span className="text-[15px] font-bold text-muted-foreground"> {suffix}</span>}</b>
        <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">{sub}</p>
    </div>
)

/**
 * El Inicio nuevo del panel: la torre de control contada como un feed. A la izquierda el contexto
 * (reportes y calendario de carriles, con scroll propio); al centro, lo que la plataforma HIZO hoy,
 * en orden — cada tarjeta es un hecho, no una métrica. El Copiloto lo pone el marco, a la derecha.
 *
 * No reutiliza la pantalla del Inicio de siempre (sigue intacta tras el interruptor), sólo sus datos.
 */
const HoyPage = () => {
    const { loading, country, company, machinery, hasPortal, overview, dailyReports, schedule, scheduleIsPartial, liveNews, pieces, events, problems, resolved, explained, importAt, laneNotes } = usePulse()

    const ranKeys = useMemo(() => new Set(events.filter(event => event.id.startsWith('run-')).map(event => event.id.slice(4).split('|')[0])), [events])

    if (loading || !overview) return <div className="flex justify-center py-24"><Spinner /></div>

    const today = events.filter(event => !event.carried)
    /* El titular cuenta CAUSAS, no corridas: una contraseña cambiada es 1 cosa aunque haya tumbado 8 descargas */
    const urgent = problems.filter(problem => problem.tone === 'bad').length
    const attention = problems.filter(problem => problem.tone === 'warn').length
    const verdict = urgent > 0 ? `${urgent} ${urgent === 1 ? 'cosa urgente' : 'cosas urgentes'}.` : attention > 0 ? `${attention} por atender.` : 'Todo al día.'

    const reportsDone = dailyReports.filter(dailyDone).length
    /* El robot sólo entra al portal de México: en otro país no visita a nadie */
    const robotAccounts = machinery ? dailyReports.reduce((max, report) => Math.max(max, report.usual), 0) : 0
    const runEvents = today.filter(event => event.group === 'live' || event.group === 'publishing')
    const pendingDesign = overview.service_requests.new + overview.corrections.count
    const piecesToday = pieces.reduce((sum, item) => sum + item.posts, 0)

    return (
        <div className="grid grid-cols-1 items-start gap-[18px] xl:grid-cols-[290px_minmax(0,1fr)]">
            {/* Fija y con su propio scroll: se lee sin tener que bajar todo el feed. En teléfono va DESPUÉS
                del titular: ahí lo primero es si hay algo por atender */}
            <aside className="pulse-rail order-2 grid gap-3.5 xl:order-none xl:sticky xl:top-[90px] xl:max-h-[calc(100vh-106px)] xl:overflow-y-auto xl:pr-0.5">
                {/* Los reportes del día y lo que ve el detector salen del portal de Mary Kay: otra empresa no los tiene */}
                {hasPortal && <ReportsCard reports={dailyReports} explained={explained} importAt={importAt} />}
                <ScheduleCard lanes={schedule} daily={overview.publishing.daily} ranKeys={ranKeys} partial={scheduleIsPartial} laneNotes={laneNotes} />
                <RailExtras liveNews={hasPortal ? liveNews : undefined} showNews={hasPortal} monthly={overview.publishing.monthly} clients={overview.clients} />
            </aside>

            <div className="order-1 mx-auto grid w-full max-w-[780px] min-w-0 gap-[18px] xl:order-none">
                <header className="pulse-rise">
                    {/* La empresa siempre en el antetítulo, con su color: la torre de una no se confunde con la de otra */}
                    <div className="text-[11px] font-extrabold tracking-[.14em] text-primary uppercase"><span className="company-badge rounded-full border px-2 py-0.5">{companyInfo(company).label}</span> · {countryInfo(country).label} · {longToday()} · {clock(new Date())}</div>
                    <h1 className="shell-title mt-1.5 text-[30px] leading-[1.08] font-extrabold tracking-[-.035em]">
                        Torre de control. <em className={cn(urgent > 0 && '!bg-none !text-rose-500')}>{verdict}</em>
                    </h1>
                    <p className="mt-2 max-w-[560px] text-[13.5px] leading-relaxed text-muted-foreground">
                        Arriba, lo que necesita tu atención: una tarjeta por causa, con qué pasó y qué hacer. Abajo, todo lo que la plataforma hizo hoy, en orden.
                    </p>
                    <ProblemList problems={problems} resolved={resolved} />
                </header>

                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    {hasPortal ? <>
                        <Kpi index={0} label="Reportes descargados" value={reportsDone} suffix={`/ ${dailyReports.length}`} sub="los diarios, completos" />
                        <Kpi index={1} label="Cuentas que visita el robot" value={robotAccounts} sub={machinery ? 'con derecho y contraseña' : 'sólo entra al portal de México'} />
                    </> : <>
                        {/* Sin portal no hay reportes ni robot: lo suyo son sus clientas y las piezas que les salieron hoy */}
                        <Kpi index={0} label="Clientas activas" value={overview.clients.active} sub={`de ${companyInfo(company).label}`} />
                        <Kpi index={1} label="Piezas de hoy" value={piecesToday} sub={piecesToday ? 'de sus clientas' : 'todavía ninguna hoy'} />
                    </>}
                    <Kpi index={2} label="Carriles que ya corrieron" value={runEvents.length} sub={runEvents.length ? 'publicaciones y en vivo' : 'todavía ninguno hoy'} />
                    <Kpi index={3} label="Diseño por atender" value={pendingDesign} sub={`${overview.service_requests.new} ${overview.service_requests.new === 1 ? 'nueva' : 'nuevas'} · ${overview.corrections.count} ${overview.corrections.count === 1 ? 'corrección' : 'correcciones'}`} />
                </div>

                <MoneyCard revenue={overview.revenue} />
                <PulseFeed events={events} />
            </div>
        </div>
    )
}

export default HoyPage
