import ButtonBack from "@/components/generics/ButtonBack";
import { DarkModeSelector } from "@/components/generics/DarkModeSelector";
import { SIDEBAR_ITEMS } from "@/constants/app";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/uishadcn/ui/breadcrumb";
import { Separator } from "@/uishadcn/ui/separator";
import { SidebarInset, SidebarTrigger } from "@/uishadcn/ui/sidebar";
import NotificationCenter from "@/components/notifications/NotificationCenter";
import { CompanyBadge } from "@/components/generics/CompanyPicker";
import { useHeaderActions } from "@/providers/HeaderActionsProvider";
import NetworkPeopleSearch from "@/components/generics/NetworkPeopleSearch";
import useAuth from "@/hooks/useAuth";
import { RoleKeys } from "@/interfaces/common";

interface Props {
    children: React.ReactNode;
    page: string;
}

const ContentContainer = ({ children, page }: Props) => {
    const labelPage = SIDEBAR_ITEMS.find(item => item.path === page)?.label;
    const { headerActions } = useHeaderActions();
    const { user } = useAuth()

    return (
        <SidebarInset className="min-w-0">
            <header className="relative flex h-16 shrink-0 items-center gap-2 px-4 bg-white dark:bg-background w-full">
                {/* La franja del color de la empresa que se mira */}
                <span aria-hidden className="company-stripe pointer-events-none absolute inset-x-0 top-0 h-[3px]" />
                <div className="flex flex-1 items-center gap-2">
                    <SidebarTrigger className="-ml-1" />
                    <Separator
                        orientation="vertical"
                        className="mr-2 data-[orientation=vertical]:h-4"
                    />
                    <Breadcrumb>
                        <BreadcrumbList>
                            <BreadcrumbItem>
                                <ButtonBack />
                            </BreadcrumbItem>
                            <BreadcrumbItem className="hidden md:block">
                                <BreadcrumbLink href="#">
                                    Eyplease
                                </BreadcrumbLink>
                            </BreadcrumbItem>
                            <BreadcrumbSeparator className="hidden md:block" />
                            <BreadcrumbItem>
                                <BreadcrumbPage>{labelPage || ''}</BreadcrumbPage>
                            </BreadcrumbItem>
                        </BreadcrumbList>
                    </Breadcrumb>
                </div>
                {user?.role?.role_key === RoleKeys.SUPER_ADMIN && (
                    <NetworkPeopleSearch />
                )}
                {headerActions && (
                    <div className="flex items-center gap-2">
                        {headerActions}
                    </div>
                )}
                <div className="ml-auto flex items-center gap-1 px-3">
                    {/* En qué empresa estás; se cambia en el menú de tu cuenta (abajo a la izquierda) */}
                    <CompanyBadge className="mr-1" />
                    {user?.role?.role_key === RoleKeys.SUPER_ADMIN && <NotificationCenter />}
                    <DarkModeSelector />
                </div>
            </header>
            <div className="relative min-h-screen min-w-0 bg-gray-50 dark:bg-background">
                {children}
            </div>
        </SidebarInset>
    )
}

export default ContentContainer;