import { CountriesKeys, Country, MenuItem, RoleKeys, UserTypeKeys } from "@/interfaces/common"
import { PermissionKeys } from "@/interfaces/permissions"
import { UserRequestStatusTypes } from "@/interfaces/requestService"
import { TaskStatusTypes } from "@/interfaces/tasks"
import { ToolSectionTypes } from "@/interfaces/tools"

export const APP_ROUTES = {
    AUTH: {
        SIGN_UP: '/auth/sign-up',
        SIGN_IN: '/auth/sign-in',
        FORGOT_PASSWORD: '/auth/forgot-password',
        FORGOT_PASSWORD_VERIFICATION_CODE: '/auth/forgot-password/verification-code',
        CHANGE_PASSWORD: '/auth/change-password',
        SUCCESS_REGISTER: '/auth/success-register',
    },
    CLIENTS: {
        LIST: '/clients',
        CREATE: '/clients/create',
        EDIT: '/clients/edit/:id',
        DETAIL: '/clients/:id',
    },
    TEMPLATES: {
        REPORTS: '/templates/reports',
        EDITOR_REPORTS: '/templates/reports/editor/:id',
        POSTS: '/templates/posts'
    },
    CONFIGURATIONS: {
        PLANS: '/configurations/plans',
        PLAN_DETAIL: '/configurations/plans/:id',
        TEMPLATE_DETAIL: '/configurations/templates/:id',
        PERMISSIONS: '/configurations/permissions',
        SUPPORT_ACCOUNTS: '/configurations/support-accounts',
    },
    HOME: {
        INITIAL: '/dashboard',
        NEWSLETTER: '/newsletter',
        PROFILE: '/profile',
        GALLERY: '/gallery',
        MY_CLIENTS: '/my-clients',
        TRAINING: '/training'
    },
    TASKS: {
        LIST: '/tasks',
        DETAIL: '/tasks/:id',
    },
    TRAININGS: {
        LIST: '/trainings',
        DETAIL: '/trainings/:id',
    },
    NEWSLETTER_REPORTS: {
        UPLOADS: '/newsletter-reports/upload',
        LIST: '/newsletter-reports/list',
    },
    POSTS: {
        DASHBOARD: '/posts',
    },
    FINANCES: {
        DASHBOARD: '/finance',
    },
    REPORTS: {
        DASHBOARD: '/reportes',
    },
    WHATSAPP: {
        INBOX: '/whatsapp',
        TICKETS: '/whatsapp/tickets',
    },
    SALES: {
        OPPORTUNITIES: '/ventas',
    },
    GROWTH: {
        FUNNEL: '/crecimiento',
        PROSPECTS: '/crecimiento/prospectos',
        SOCIAL: '/crecimiento/redes',
        WEB: '/crecimiento/web',
    },
    CHALLENGES: {
        LIST: '/retos',
        DETAIL: '/retos/:id',
    },
    STRATEGY_BANK: {
        LIST: '/tu-estrategia',
    },
}

export const SESSION_KEY = 'EyWebPleaseTokenAdm'

export const SIDEBAR_ITEMS: MenuItem[] = [
    {
        key: PermissionKeys.DASHBOARD,
        path: APP_ROUTES.HOME.INITIAL,
        label: 'Inicio',
        permissionKeys: [PermissionKeys.DASHBOARD],
        icon: 'home',
    },
    {
        key: PermissionKeys.CLIENTS,
        label: 'Clientes',
        path: APP_ROUTES.CLIENTS.LIST,
        requiredPermission: true,
        permissionKeys: [PermissionKeys.CLIENTS],
        icon: 'gallery',
    },
    {
        key: PermissionKeys.FINANCES,
        label: 'Finanzas',
        path: APP_ROUTES.FINANCES.DASHBOARD,
        requiredPermission: true,
        permissionKeys: [PermissionKeys.FINANCES],
        icon: 'finances',
    },
    {
        key: PermissionKeys.SALES,
        label: 'Ventas',
        path: APP_ROUTES.SALES.OPPORTUNITIES,
        requiredPermission: true,
        // Quien lleva clientas o finanzas también ve las oportunidades; 'sales' queda para un permiso propio en el panel
        permissionKeys: [PermissionKeys.SALES, PermissionKeys.FINANCES, PermissionKeys.CLIENTS],
        icon: 'sales',
    },
    {
        key: PermissionKeys.GROWTH_FUNNEL,
        label: 'Embudo',
        path: APP_ROUTES.GROWTH.FUNNEL,
        requiredPermission: true,
        // Lo ve quien ve Ventas: es la otra mitad del mismo trabajo
        permissionKeys: [PermissionKeys.SALES, PermissionKeys.FINANCES, PermissionKeys.CLIENTS],
        icon: 'funnel',
    },
    {
        key: PermissionKeys.GROWTH_PROSPECTS,
        label: 'Prospectos',
        path: APP_ROUTES.GROWTH.PROSPECTS,
        requiredPermission: true,
        permissionKeys: [PermissionKeys.SALES, PermissionKeys.FINANCES, PermissionKeys.CLIENTS],
        icon: 'prospects',
    },
    {
        key: PermissionKeys.GROWTH_SOCIAL,
        label: 'Redes',
        path: APP_ROUTES.GROWTH.SOCIAL,
        requiredPermission: true,
        permissionKeys: [PermissionKeys.SALES, PermissionKeys.FINANCES, PermissionKeys.CLIENTS],
        icon: 'social',
    },
    {
        key: PermissionKeys.REPORTS_MONITOR,
        label: 'Reportes',
        path: APP_ROUTES.REPORTS.DASHBOARD,
        requiredPermission: true,
        permissionKeys: [PermissionKeys.REPORTS_MONITOR],
        icon: 'reportsMonitor',
    },
    {
        key: PermissionKeys.WHATSAPP,
        label: 'WhatsApp',
        path: '',
        requiredPermission: true,
        permissionKeys: [PermissionKeys.WHATSAPP],
        icon: 'chat',
        children: [
            {
                key: PermissionKeys.WHATSAPP_CONVERSATIONS,
                label: 'Conversaciones',
                path: APP_ROUTES.WHATSAPP.INBOX,
                requiredPermission: true,
                permissionKeys: [PermissionKeys.WHATSAPP, PermissionKeys.WHATSAPP_CONVERSATIONS],
            },
            {
                key: PermissionKeys.WHATSAPP_TICKETS,
                label: 'Tickets',
                path: APP_ROUTES.WHATSAPP.TICKETS,
                requiredPermission: true,
                permissionKeys: [PermissionKeys.WHATSAPP, PermissionKeys.WHATSAPP_TICKETS],
            },
        ],
    },
    {
        key: PermissionKeys.CHALLENGES,
        label: 'Retos',
        path: APP_ROUTES.CHALLENGES.LIST,
        requiredPermission: true,
        // Lo mueve quien lleva los pedidos de diseño o las clientas; 'challenges' queda para un permiso propio
        permissionKeys: [PermissionKeys.CHALLENGES, PermissionKeys.TASKS, PermissionKeys.CLIENTS],
        icon: 'challenges',
    },
    {
        key: PermissionKeys.TRAININGS,
        label: "Entrenamientos",
        path: APP_ROUTES.TRAININGS.LIST,
        icon: 'trainings',
        requiredPermission: true,
        permissionKeys: [PermissionKeys.TRAININGS]
    },
    {
        key: PermissionKeys.STRATEGY_BANK,
        label: 'Tu estrategia',
        path: APP_ROUTES.STRATEGY_BANK.LIST,
        icon: 'strategyBank',
        requiredPermission: true,
        // Lo carga quien lleva el contenido (plantillas o entrenamientos); 'strategy_bank' queda para un permiso propio
        permissionKeys: [PermissionKeys.STRATEGY_BANK, PermissionKeys.TEMPLATES, PermissionKeys.TRAININGS],
    },
    {
        key: PermissionKeys.TASKS,
        label: 'Tareas',
        path: APP_ROUTES.TASKS.LIST,
        requiredPermission: true,
        permissionKeys: [PermissionKeys.TASKS],
        icon: 'tasks',
    },
    // {
    //     key: PermissionKeys.NEWSLETTER_REPORTS,
    //     label: "Boletines",
    //     path: '',
    //     icon: 'reportUploads',
    //     requiredPermission: true,
    //     permissionKeys: [PermissionKeys.NEWSLETTER_REPORTS],
    //     children: [
    //         {
    //             key: PermissionKeys.NEWSLETTER_REPORT_UPLOADS,
    //             label: "Cargar boletines",
    //             path: APP_ROUTES.NEWSLETTER_REPORTS.UPLOADS,
    //             requiredPermission: true,
    //             permissionKeys: [PermissionKeys.NEWSLETTER_REPORT_UPLOADS],
    //         },
    //         {
    //             key: PermissionKeys.NEWSLETTER_REPORT_LIST,
    //             label: "Reporte de cargas",
    //             path: APP_ROUTES.NEWSLETTER_REPORTS.LIST,
    //             requiredPermission: true,
    //             permissionKeys: [PermissionKeys.NEWSLETTER_REPORT_LIST],
    //         },
    //     ]
    // },
    {
        key: PermissionKeys.PUBLISH_POSTS,
        label: "Publicaciones",
        path: APP_ROUTES.POSTS.DASHBOARD,
        icon: 'posts',
        requiredPermission: true,
        permissionKeys: [PermissionKeys.PUBLISH_POSTS],
    },
    {
        key: PermissionKeys.TEMPLATES,
        label: "Plantillas",
        path: '',
        icon: 'templates',
        requiredPermission: true,
        permissionKeys: [PermissionKeys.TEMPLATES],
        children: [
            {
                key: PermissionKeys.TEMPLATES,
                label: "Reportes",
                path: APP_ROUTES.TEMPLATES.REPORTS,
                requiredPermission: true,
                permissionKeys: [PermissionKeys.TEMPLATES],
            },
            {
                key: PermissionKeys.TEMPLATES_PUBLICATION,
                label: "Publicaciones",
                path: APP_ROUTES.TEMPLATES.POSTS,
                requiredPermission: true,
                permissionKeys: [PermissionKeys.TEMPLATES_PUBLICATION],
            },
        ]
    },
    {
        key: PermissionKeys.CONFIGURATION,
        label: "Configuraciones",
        path: '',
        icon: 'settings',
        requiredPermission: true,
        permissionKeys: [PermissionKeys.CONFIGURATION],
        children: [
            {
                key: PermissionKeys.PLANS,
                label: "Planes",
                path: APP_ROUTES.CONFIGURATIONS.PLANS,
                requiredPermission: true,
                permissionKeys: [PermissionKeys.PLANS],
            },
            {
                key: PermissionKeys.PERMISSIONS,
                label: "Permisos",
                path: APP_ROUTES.CONFIGURATIONS.PERMISSIONS,
                requiredPermission: true,
                permissionKeys: [PermissionKeys.PERMISSIONS],
            },
            {
                key: PermissionKeys.SUPPORT_ACCOUNTS,
                label: "Cuentas de soporte",
                path: APP_ROUTES.CONFIGURATIONS.SUPPORT_ACCOUNTS,
                requiredPermission: true,
                permissionKeys: [PermissionKeys.PERMISSIONS],
            },
        ]
    },
]

export const MAP_USER_REQUEST_STATUS = {
    [UserRequestStatusTypes.PENDING]: {
        label: 'Recibido',
        colorClass: 'tertiary-light',
        bgBorder: 'bg-tertiary-light'
    },
    [UserRequestStatusTypes.IN_PROGRESS]: {
        label: 'En proceso',
        colorClass: 'color-warning',
        bgBorder: 'bg-color-warning'
    },
    [UserRequestStatusTypes.COMPLETED]: {
        label: 'Entregado',
        colorClass: 'primary',
        bgBorder: 'bg-primary'
    },
    [UserRequestStatusTypes.PENDING_CORRECTION]: {
        label: 'En correción',
        colorClass: 'secondary',
        bgBorder: 'bg-secondary'
    }
}

export const MAP_TASK_STATUS_COLORS: Record<TaskStatusTypes, string> = {
    [TaskStatusTypes.READY_FOR_PUBLISH]: 'bg-blue-500',
    [TaskStatusTypes.UNASSIGNED]: 'bg-gray-500',
    [TaskStatusTypes.IN_PROGRESS]: 'bg-yellow-500',
    [TaskStatusTypes.READY_FOR_REVIEW]: 'bg-cyan-500',
    [TaskStatusTypes.COMPLETED]: 'bg-green-500',
    [TaskStatusTypes.PENDING_CORRECTION]: 'bg-red-500',
    [TaskStatusTypes.UPLOAD_AE_RESOURCES]: 'bg-purple-500',
    [TaskStatusTypes.PUBLISHED]: 'bg-indigo-500',
}

export const MAP_TASK_TYPES_COLORS: Record<string, string> = {
    tools: 'bg-teal-500',
    trainings: 'bg-indigo-500',
    'user-service-request': 'bg-purple-500',
}

export const USER_TYPE_LIST = [
    { label: 'Sistema', value: UserTypeKeys.SYSTEM },
    { label: 'Cliente', value: UserTypeKeys.CLIENT },
    { label: 'Diseñador', value: UserTypeKeys.DESIGNER },
]

export const ROLE_LIST = [
    { label: 'Administrador', value: RoleKeys.SUPER_ADMIN, userType: UserTypeKeys.SYSTEM },
    // { label: 'Cliente', value: RoleKeys.CLIENT, userType: UserTypeKeys.CLIENT },
    { label: 'Diseñador', value: RoleKeys.DESIGNER, userType: UserTypeKeys.DESIGNER },
]

export const MONTHS_OPTIONS = [
    { label: 'Enero', value: '01' },
    { label: 'Febrero', value: '02' },
    { label: 'Marzo', value: '03' },
    { label: 'Abril', value: '04' },
    { label: 'Mayo', value: '05' },
    { label: 'Junio', value: '06' },
    { label: 'Julio', value: '07' },
    { label: 'Agosto', value: '08' },
    { label: 'Septiembre', value: '09' },
    { label: 'Octubre', value: '10' },
    { label: 'Noviembre', value: '11' },
    { label: 'Diciembre', value: '12' },
]

export const TOOLS_TYPES = [
    { label: 'Entérate Ya', value: ToolSectionTypes.STAY_INFORMED },
    // Mismos nombres que ve la clienta en la biblioteca: el rename se habia hecho solo alla.
    { label: 'Publicación de Redes Sociales', value: ToolSectionTypes.LEARN },
    { label: 'Historia en Redes Sociales', value: ToolSectionTypes.EXPLAIN },
    { label: 'Propuestas', value: ToolSectionTypes.PROPOSALS },
    { label: 'Productos', value: ToolSectionTypes.PRODUCTS },
    { label: 'Inicia', value: ToolSectionTypes.GET_STARTED },
]

export const COUNTRIES_LIST = [
    { label: 'México', value: CountriesKeys.MX },
    { label: 'Estados Unidos', value: CountriesKeys.US },
    { label: 'Colombia', value: CountriesKeys.CO },
]

export const COUNTRIES: Country[] = [
    { code: 'MX', name: 'México', dial: '+52', flag: '🇲🇽' },
    { code: 'CO', name: 'Colombia', dial: '+57', flag: '🇨🇴' },
    { code: 'US', name: 'Estados Unidos', dial: '+1', flag: '🇺🇸' },
    { code: 'AR', name: 'Argentina', dial: '+54', flag: '🇦🇷' },
    { code: 'CL', name: 'Chile', dial: '+56', flag: '🇨🇱' },
    { code: 'PE', name: 'Perú', dial: '+51', flag: '🇵🇪' },
    { code: 'EC', name: 'Ecuador', dial: '+593', flag: '🇪🇨' },
    { code: 'ES', name: 'España', dial: '+34', flag: '🇪🇸' },
]

export const DEFAULT_COUNTRY_CODE = 'MX'