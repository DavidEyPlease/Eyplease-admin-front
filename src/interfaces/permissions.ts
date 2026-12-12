export interface NestedModule {
    key: string
    label: string
}

export interface IPermission {
    name: string
    permission_key: PermissionKeys
    is_active: boolean
    custom_permissions: Array<NestedModule>
}

export const PermissionKeys = {
    CLIENTS: 'clients',
    CONFIGURATION: 'configurations',
    PLANS: 'plans',
    PROMOTIONS: 'promotions',
    TEMPLATES: 'templates',
    TEMPLATES_PUBLICATION: 'publication_templates',
    TASKS: 'tasks',
    PERMISSIONS: 'permissions',
    DASHBOARD: 'dashboard',
    USER_SERVICES: 'user_services',
    TRAININGS: 'trainings',
    NEWSLETTER_REPORTS: 'newsletter_reports',
    NEWSLETTER_REPORT_UPLOADS: 'newsletter_report_uploads',
    NEWSLETTER_REPORT_LIST: 'newsletter_report_list',
    PUBLISH_POSTS: 'publish_posts',
    FINANCES: 'finances',
    REPORTS_MONITOR: 'reports_monitor',
    WHATSAPP: 'whatsapp',
    WHATSAPP_CONVERSATIONS: 'whatsapp_conversations',
    WHATSAPP_TICKETS: 'whatsapp_tickets',
    WHATSAPP_TEMPLATES: 'whatsapp_templates',
    WHATSAPP_PROSPECTS: 'whatsapp_prospects',
    // Ventas: quién quiere subir de plan, regalar Eyplease+ a su unidad o llegó invitada (la app no cobra: aquí se cierra)
    SALES: 'sales',
    // Retos de las Directoras: la base de las piezas de ganadora (se mide aquí) y publicar las que esperan
    CHALLENGES: 'challenges',
    // Crecimiento: el embudo de las cuentas que se registran solas y a quién escribirle (llaves sólo del front: lo ve
    // quien ve Ventas, y la API lo cuida con `staff`)
    GROWTH_FUNNEL: 'growth_funnel',
    GROWTH_PROSPECTS: 'growth_prospects',
    GROWTH_SOCIAL: 'growth_social',
    // Banco de «Tu estrategia»: las láminas por producto (llave sólo del front: lo ve quien ve Plantillas o
    // Entrenamientos, y la API lo cuida con `staff`)
    STRATEGY_BANK: 'strategy_bank',
    // Cuentas de soporte («ver como»): a quién mira cada una y su contraseña (llave sólo del front: lo ve quien ve
    // Permisos, y la API lo cuida con `staff`)
    SUPPORT_ACCOUNTS: 'support_accounts',
} as const;

export type PermissionKeys = typeof PermissionKeys[keyof typeof PermissionKeys];


type ISubModule = {
    id: string
    name: string
    key: string
    nested_modules: Array<{ key: string, label: string }>
}

export type IModule = {
    id: string
    name: string
    key: string
    sub_modules: ISubModule[]
}

export type UIValuePermission = {
    permissible_id: string,
    permissible_type: "module" | "sub_module" | "nested_module",
    can_view: boolean
    nested_modules?: NestedModule[]
}