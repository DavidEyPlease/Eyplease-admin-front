import { useState } from "react"

import Modal from "@/components/common/Modal"
import { ITemplate } from "@/interfaces/templates"
import TemplateForm, { TemplateFormDefaults } from "../components/TemplateForm"
import UploadTemplateFiles from "../components/UploadTemplateFiles"

/**
 * Crear una plantilla, en los mismos dos pasos de siempre: sus datos y, ya creada, su arte. El formulario
 * y la subida son los de siempre; al guardar, la lista se refresca sola (el formulario invalida su llave).
 */
interface Props {
    open: boolean
    onClose: () => void
    /** Datos ya puestos (Operación → Adelantar el mes) */
    defaults?: TemplateFormDefaults
    /** Si debe nacer apagada, por qué (lo dice junto al interruptor) */
    lockActive?: string | null
    /** Lo que se le enseña arriba del formulario (qué diseño se está subiendo) */
    intro?: React.ReactNode
}

const NewTemplateDialog = ({ open, onClose, defaults, lockActive, intro }: Props) => {
    const [created, setCreated] = useState<ITemplate | null>(null)

    const close = () => {
        setCreated(null)
        onClose()
    }

    return (
        <Modal
            title={created ? `Sube el arte de «${created.name}»` : 'Nueva plantilla'}
            description={created ? 'La plantilla ya existe; falta su arte para que el motor la pueda usar.' : 'Sus datos: nombre, mes, sección y, si aplica, el subgrupo.'}
            open={open}
            size="xxl"
            onOpenChange={next => { if (!next) close() }}
        >
            {created
                ? <UploadTemplateFiles template={created} onSuccess={close} />
                : <>
                    {intro}
                    <TemplateForm defaults={defaults} lockActive={lockActive} onSuccess={setCreated} />
                </>}
        </Modal>
    )
}

export default NewTemplateDialog
