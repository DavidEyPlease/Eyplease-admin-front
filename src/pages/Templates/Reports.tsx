import { useMemo } from "react"

import useTemplates from "./useTemplates"
import { companyOf } from "@/constants/companies"
import useCompanyStore from "@/store/company"
import StatsTemplates from "./components/Stats"
import TemplatesList from "./List"
import TemplatesHeader from "./components/TemplatesHeader"

const ReportsTemplatesPage = () => {
    const {
        isLoading,
        templates,
        search,
        selectedTemplate,
        setSearch,
        setSelectedTemplate,
    } = useTemplates('reports', { template_group: 'reports' })
    /* Las del boletín de la empresa que se mira (hoy todas son de Mary Kay: con Zermat no sale ninguna) */
    const company = useCompanyStore(state => state.company)
    const ofCompany = useMemo(() => (templates ?? []).filter(template => companyOf(template) === company), [templates, company])

    return (
        <div className="space-y-5">
            <TemplatesHeader
                search={search}
                onSearch={setSearch}
                selectedTemplate={selectedTemplate}
                onSelectTemplate={setSelectedTemplate}
                isReportsTemplates
            />

            <StatsTemplates />

            <TemplatesList
                templates={ofCompany}
                isLoading={isLoading}
            />
        </div>
    )
}

export default ReportsTemplatesPage
