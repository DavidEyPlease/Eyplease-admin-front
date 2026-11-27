import { Outlet, useLocation, useNavigate } from "react-router";
import { APP_ROUTES, SESSION_KEY } from "@/constants/app";
import { SidebarInset, SidebarProvider } from "@/uishadcn/ui/sidebar";
import { AppSidebar } from "@/uishadcn/app-sidebar";
import ContentContainer from "./Sidebar/components/ContentContainer";
import { useEffect, useState } from "react";
import UploadToastProgress from "@/components/generics/UploadToastProgress";
import { HeaderActionsProvider } from "@/providers/HeaderActionsProvider";
import TopShell from "./TopShell";
import { isNewShell } from "./TopShell/useNewShell";
import useNewVersion from "@/hooks/useNewVersion";
import { CompanyTheme } from "@/components/generics/CompanyPicker";

const MainLayout = () => {
    const navigate = useNavigate();
    const location = useLocation()

    const token = localStorage.getItem(SESSION_KEY);

    if (!token) {
        navigate(APP_ROUTES.AUTH.SIGN_IN);
    }

    /* Avisa si se publicó una versión nueva mientras esta pestaña seguía abierta */
    useNewVersion()

    const [animationKey, setAnimationKey] = useState(0)

    useEffect(() => {
        setAnimationKey((prev) => prev + 1)
    }, [location.pathname])

    return (
        <section className='flex'>
            <HeaderActionsProvider>
                {/* El marco nuevo se enciende por persona (`?nuevo=1`). Sólo cambia el marco: las páginas
                    entran por el mismo Outlet en los dos. */}
                {isNewShell() ? <TopShell /> : (
                <SidebarProvider
                // style={
                //     {
                //         "--sidebar-width": "19rem",
                //     } as React.CSSProperties
                // }
                >
                    <AppSidebar />
                    <SidebarInset className="min-w-0">
                        <ContentContainer page={location.pathname}>
                            <div key={animationKey} className="animate-fade flex flex-col flex-1 gap-4 p-4">
                                <Outlet />
                            </div>
                        </ContentContainer>
                    </SidebarInset>
                </SidebarProvider>
                )}

                <UploadToastProgress />
                {/* El color de la empresa que se mira y su país, para los dos marcos */}
                <CompanyTheme />
            </HeaderActionsProvider>
        </section>
    )
}

export default MainLayout