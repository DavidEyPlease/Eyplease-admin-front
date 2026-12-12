import { useEffect, useRef } from "react"

import { Navigate, Route, Routes } from "react-router"

import MainLayout from "./layouts/MainLayout"
import SignInPage from "./pages/Auth/SignIn"
import ForgotPasswordPage from "./pages/Auth/ForgotPassword"

import useAuth from "./hooks/useAuth"
import DashboardPage from "./pages/Dashboard"
import { APP_ROUTES } from "./constants/app"
import VerificationCodePage from "./pages/Auth/VerificationCode"
import ProfilePage from "./pages/Profile"
import ResetPasswordPage from "./pages/Auth/ResetPassword"
import ClientsListPage from "./pages/Clients/List"
import PlansPage from "./pages/Configurations/Plans/List"
import PlanDetailPage from "./pages/Configurations/Plans/Detail"
import ClientDetailPage from "./pages/Clients/Detail"
import TasksPage from "./pages/Tasks"
import PermissionsPage from "./pages/Configurations/Permissions"
import TemplateDetailPage from "./pages/Templates/Detail"
import TrainingsPage from "./pages/Trainings"
import NewsletterReportUploadPage from "./pages/NewsletterReports/Upload"
import CreateClientPage from "./pages/Clients/Create"
import EditClientPage from "./pages/Clients/Edit"
import NewsletterReportListPage from "./pages/NewsletterReports/List"
import PostsPage from "./pages/Posts"
import FinancePage from "./pages/Finance"
import ReportsPage from "./pages/Reports"
import FullScreenLoader from "./components/generics/FullScreenLoader"
import PostsTemplatesPage from "./pages/Templates/Posts"
import ReportsTemplatesPage from "./pages/Templates/Reports"
import TemplateReportEditorPage from "./pages/Templates/EditorReports"
import WhatsAppInboxPage from "./pages/WhatsApp"
import WhatsAppTicketsPage from "./pages/WhatsApp/Tickets"
import SalesPage from '@/pages/Sales'
import GrowthFunnelPage from '@/pages/Growth/Funnel'
import GrowthProspectsPage from '@/pages/Growth/Prospects'
import GrowthSocialPage from '@/pages/Growth/Social'
import GrowthWebPage from '@/pages/Growth/Web'
import ChallengesPage from '@/pages/Challenges'
import ChallengeDetailPage from '@/pages/Challenges/Detail'
import StrategyBankPage from '@/pages/StrategyBank'
import SupportAccountsPage from '@/pages/Configurations/SupportAccounts'

const Router = () => {
    const { isLogged, pending: sessionLoading, getMe } = useAuth();
    const sessionRequested = useRef(false);

    useEffect(() => {
        if (sessionRequested.current) return;
        sessionRequested.current = true;
        getMe();
    }, [getMe]);

    if (sessionLoading) {
        return <FullScreenLoader label="Cargando tu sesión…" />
    }

    return (
        <Routes>
            <Route path={APP_ROUTES.AUTH.SIGN_IN} element={isLogged ? <Navigate to='/dashboard' /> : <SignInPage />} />
            <Route path={APP_ROUTES.AUTH.FORGOT_PASSWORD} element={isLogged ? <Navigate to='/dashboard' /> : <ForgotPasswordPage />} />
            <Route path={APP_ROUTES.AUTH.FORGOT_PASSWORD_VERIFICATION_CODE} element={isLogged ? <Navigate to='/dashboard' /> : <VerificationCodePage />} />
            <Route path={APP_ROUTES.AUTH.CHANGE_PASSWORD} element={isLogged ? <Navigate to='/dashboard' /> : <ResetPasswordPage />} />
            <Route element={<MainLayout />}>
                <Route path={APP_ROUTES.HOME.INITIAL} element={<DashboardPage />} />
                <Route path={APP_ROUTES.CLIENTS.LIST} element={<ClientsListPage />} />
                <Route path={APP_ROUTES.CLIENTS.DETAIL} element={<ClientDetailPage />} />
                <Route path={APP_ROUTES.CLIENTS.CREATE} element={<CreateClientPage />} />
                <Route path={APP_ROUTES.CLIENTS.EDIT} element={<EditClientPage />} />

                <Route path={APP_ROUTES.TEMPLATES.REPORTS} element={<ReportsTemplatesPage />} />
                <Route path={APP_ROUTES.TEMPLATES.POSTS} element={<PostsTemplatesPage />} />
                <Route path={APP_ROUTES.TEMPLATES.EDITOR_REPORTS} element={<TemplateReportEditorPage />} />

                <Route path={APP_ROUTES.CONFIGURATIONS.PLANS} element={<PlansPage />} />
                <Route path={APP_ROUTES.CONFIGURATIONS.PLAN_DETAIL} element={<PlanDetailPage />} />
                <Route path={APP_ROUTES.CONFIGURATIONS.TEMPLATE_DETAIL} element={<TemplateDetailPage />} />
                <Route path={APP_ROUTES.CONFIGURATIONS.PERMISSIONS} element={<PermissionsPage />} />
                <Route path={APP_ROUTES.CONFIGURATIONS.SUPPORT_ACCOUNTS} element={<SupportAccountsPage />} />
                <Route path={APP_ROUTES.TASKS.LIST} element={<TasksPage />} />
                <Route path={APP_ROUTES.TRAININGS.LIST} element={<TrainingsPage />} />
                <Route path={APP_ROUTES.NEWSLETTER_REPORTS.UPLOADS} element={<NewsletterReportUploadPage />} />
                <Route path={APP_ROUTES.NEWSLETTER_REPORTS.LIST} element={<NewsletterReportListPage />} />

                <Route path={APP_ROUTES.HOME.PROFILE} element={<ProfilePage />} />

                <Route path={APP_ROUTES.POSTS.DASHBOARD} element={<PostsPage />} />

                <Route path={APP_ROUTES.FINANCES.DASHBOARD} element={<FinancePage />} />
                <Route path={APP_ROUTES.REPORTS.DASHBOARD} element={<ReportsPage />} />

                <Route path={APP_ROUTES.WHATSAPP.INBOX} element={<WhatsAppInboxPage />} />
                <Route path={APP_ROUTES.WHATSAPP.TICKETS} element={<WhatsAppTicketsPage />} />

                <Route path={APP_ROUTES.SALES.OPPORTUNITIES} element={<SalesPage />} />
                <Route path={APP_ROUTES.GROWTH.FUNNEL} element={<GrowthFunnelPage />} />
                <Route path={APP_ROUTES.GROWTH.PROSPECTS} element={<GrowthProspectsPage />} />
                <Route path={APP_ROUTES.GROWTH.SOCIAL} element={<GrowthSocialPage />} />
                <Route path={APP_ROUTES.GROWTH.WEB} element={<GrowthWebPage />} />

                <Route path={APP_ROUTES.CHALLENGES.LIST} element={<ChallengesPage />} />
                <Route path={APP_ROUTES.CHALLENGES.DETAIL} element={<ChallengeDetailPage />} />

                <Route path={APP_ROUTES.STRATEGY_BANK.LIST} element={<StrategyBankPage />} />
            </Route>
        </Routes>
    )
}

export default Router