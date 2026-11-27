// Finance / Collections module types.

import { DiscountType } from "./promotion"

/** waived = Condonado: se le perdonó (p. ej. al regresar con la promoción de regreso); no es deuda ni ingreso. */
export type PaymentStatus = "paid" | "in_review" | "partial" | "overdue" | "pending" | "waived" | null

export interface MonthlyPayment {
    /** Monto esperado del periodo (precio del paquete / cuota). */
    amount: number | null
    /** Suma de abonos registrados para el periodo (pagos parciales). */
    paid?: number | null
    status: PaymentStatus
    /** Cuándo se pagó (ISO, UTC). Decide en qué mes cuenta como ingreso. */
    paidAt?: string | null
    /** Comprobante subido por el cliente (URL temporal firmada) y sus datos. */
    receiptUrl?: string | null
    referenceNumber?: string | null
    receiptUploadedAt?: string | null
    /** El porqué de un mes condonado o sin cargo («Condonado al regresar…», «Sin cargo: Regreso · 1 mes gratis»). */
    note?: string | null
}

/** Per-client applied promotion snapshot (kept in snake_case from the API). */
export interface FinanceClientPromotion {
    promotion_id: string | null
    name: string | null
    discount_type: DiscountType
    discount: number
    /** Deadline 'YYYY-MM-DD'. */
    expires_at: string
}

export interface FinanceClient {
    /** consultant_code, used as the client identifier across the panel. */
    id: string
    userId?: string
    name: string
    plan: string | null
    /** Plan gratis: no se le cobra. */
    planFree?: boolean
    /** App status: 'active' | 'inactive'. */
    appStatus: string | null
    /** Day of the month the payment is due (1-31). */
    paymentDay: number | null
    /** Día en que se dio de alta ('YYYY-MM-DD', hora de México). */
    registeredAt?: string | null
    /** Día en que termina (o terminó) su prueba gratis ('YYYY-MM-DD'); los días de prueba no se cobran. */
    trialEndsAt?: string | null
    /** Debt (>0) or credit (<0) in MXN. */
    balance: number
    /** Fixed monthly payment = the client's plan price (plans.price). */
    fixedPayment: number | null
    /** Moneda en que se le cobra (MXN, o COP en Colombia). */
    currency?: string
    /** Cuenta de otro país ligada a una de México: se le puede cobrar en pesos mexicanos. */
    canPayInMxn?: boolean
    /** Esa cuenta ya se cobra en pesos mexicanos, al precio de México. */
    paysInMxn?: boolean
    /** 'stripe' = has a stripe_id (Cashier); 'manual' = billed by the dues job. */
    billingType: "stripe" | "manual"
    /** Domiciliada cuya tarjeta Stripe SIGUE cobrando. Falso si es por fecha o si su suscripción ya murió («unpaid»). */
    cardCharging?: boolean
    /** Phone for WhatsApp. */
    phone?: string | null
    /** Applied promotion snapshot, or null when the client has none. */
    promotion: FinanceClientPromotion | null
    /** Next charge resolved by the API ('YYYY-MM-DD'): skips months paid ahead. */
    nextChargeDate: string | null
    /** Promesa de pago ('YYYY-MM-DD'): hasta ese día no escala ni le llegan recordatorios. */
    promisedUntil: string | null
    /** What that next charge will cost (plan price minus the discount in force). */
    nextChargeAmount: number | null
    /** Payments keyed by period 'YYYY-MM'. */
    payments: Record<string, MonthlyPayment>
}

export type PaymentSource = "manual" | "client" | "whatsapp_bot" | "stripe" | "import" | "system"

/** Estado de cobro que filtra la lista de Cobranza (la API conoce la composición de cada uno). */
export type CollectionStatus = "all" | "collectable" | "overdue" | "pending" | "in_review" | "paid"

export const COLLECTION_STATUS_LABELS: Record<CollectionStatus, string> = {
    /* Todas las cuentas activas, deban o no: también las de plan gratis y las altas nuevas */
    all: "Todas",
    collectable: "Por cobrar",
    overdue: "En retraso",
    pending: "Por vencer",
    in_review: "En revisión",
    paid: "Pagados",
}

export const COLLECTION_STATUS_OPTIONS = (Object.keys(COLLECTION_STATUS_LABELS) as CollectionStatus[]).map(
    (value) => ({ value, label: COLLECTION_STATUS_LABELS[value] })
)

/** Decisión del admin sobre un comprobante subido por el cliente. */
export type ReceiptDecision = "approve" | "reject"
export type PaymentMethod = "stripe" | "transfer" | "card" | "cash"

// ---- Payment methods management (Finanzas > Métodos de pago) ----

export type PaymentAccountType = "clabe" | "tarjeta"

/** A collection (transfer) account managed from the panel. */
export interface PaymentAccount {
    id: string
    bank: string
    beneficiary: string
    number: string
    numberType: PaymentAccountType
    isActive: boolean
    sortOrder: number
}

/** Payload sent to the API on create/update (snake_case, as the backend expects). */
export interface PaymentAccountPayload {
    bank: string
    beneficiary: string
    number: string
    number_type: PaymentAccountType
    is_active?: boolean
    sort_order?: number
}

/** Global collection settings (toggles + transfer instructions). */
export interface PaymentSettings {
    stripeEnabled: boolean
    transferEnabled: boolean
    transferInstructions: string
    /** Invitar a las clientas a domiciliar su tarjeta (web, al reportar una transferencia) */
    cardAutomationEnabled: boolean
}

export interface PaymentSettingsPayload {
    stripe_enabled?: boolean
    transfer_enabled?: boolean
    transfer_instructions?: string
    client_card_automation_enabled?: boolean
}

export const PAYMENT_ACCOUNT_TYPE_LABELS: Record<PaymentAccountType, string> = {
    clabe: "CLABE",
    tarjeta: "Tarjeta",
}

export const PAYMENT_ACCOUNT_TYPE_OPTIONS = (Object.keys(PAYMENT_ACCOUNT_TYPE_LABELS) as PaymentAccountType[]).map(
    (value) => ({ value, label: PAYMENT_ACCOUNT_TYPE_LABELS[value] })
)

/** One row of the payment ledger returned by GET /finance/payments. */
export interface PaymentRecord {
    id: string
    userId: string
    /** consultant_code of the payer (null if the user has no network person). */
    account: string | null
    clientName: string | null
    /** Period 'YYYY-MM' the payment covers. */
    period: string
    amount: number
    currency: string
    status: PaymentStatus
    method: PaymentMethod | null
    source: PaymentSource | null
    /** ISO datetime when it was collected (null until paid). */
    paidAt: string | null
    receiptUrl: string | null
    note: string | null
    createdAt: string | null
}

/** Display labels (UI is in Spanish; the stored values stay in English). */
export const PAYMENT_STATUS_LABELS: Record<Exclude<PaymentStatus, null>, string> = {
    paid: "Pagado",
    in_review: "En revisión",
    partial: "Parcial",
    overdue: "Vencido",
    pending: "Pendiente",
    waived: "Condonado",
}

export const PAYMENT_SOURCE_LABELS: Record<PaymentSource, string> = {
    manual: "Manual",
    client: "Cliente",
    whatsapp_bot: "WhatsApp",
    stripe: "Stripe",
    import: "Importado",
    system: "Sistema",
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
    stripe: "Stripe",
    transfer: "Transferencia",
    card: "Tarjeta",
    cash: "Efectivo",
}

export type ExpenseCategory = "tools" | "team" | "other"

export interface ExpenseItem {
    id: string
    /** Expense date in ISO format (YYYY-MM-DD). */
    date: string
    description: string
    amount: number
    category: ExpenseCategory
}

/** Payload sent to the backend on create/update. */
export interface ExpensePayload {
    date: string
    description: string
    amount: number
    category: ExpenseCategory
}

/** Display labels per category (UI is in Spanish; values stay in English). */
export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
    tools: "Herramientas",
    team: "Equipo",
    other: "Otros",
}

export const EXPENSE_CATEGORY_OPTIONS = (Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map(
    (value) => ({ value, label: EXPENSE_CATEGORY_LABELS[value] })
)

/** Aggregates returned by GET /finance/summary (computed in SQL). */
export interface SummaryMonth {
    month: number
    income: number
    overdue_total: number
    /** Todo lo que falta por entrar del mes: cuotas sin pagar (vencidas incluidas) más las de tarjeta sin cobrar. */
    pending_total: number
    /** Domiciliadas a las que Stripe aún no les cobra el mes: ya van dentro de `pending_total` (con un API viejo no vienen). */
    card_pending_total?: number
    card_pending_count?: number
    overdue_clients: number
    avg_ticket: number
    total_clients: number
}

export interface PlanDistributionItem {
    plan: string
    count: number
    revenue: number
}

export interface FinanceSummary {
    year: number
    month: number
    active_clients: number
    /** Average monthly churn rate (decimal 0-1) from client snapshots. */
    churn_rate: number
    plan_distribution: PlanDistributionItem[]
    month_summary: SummaryMonth
    months: SummaryMonth[]
}

/** One month of the income/expense balance returned by GET /finance/balance. */
export interface BalanceMonth {
    month: number
    income: number
    expense: number
    balance: number
}

export interface FinanceBalance {
    year: number
    /** La empresa de lo cobrado (desde el 26-nov-2026) */
    company?: string
    /** Los gastos son de todo Eyplease+: no se separan por empresa */
    expenses_shared?: boolean
    /** Falso en otra empresa: sus gastos van con Mary Kay y su balance es sólo lo que entra */
    expenses_included?: boolean
    year_income: number
    year_expense: number
    year_balance: number
    months: BalanceMonth[]
}
