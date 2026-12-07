import { toast } from "sonner"
import { useEffect } from "react"

import useCustomForm from "@/hooks/useCustomForm"
import { API_ROUTES } from "@/constants/api"
import { FORM_DEFAULT_VALUES, FormType, TrainingFormSchema } from "../utils"
import useRequestQuery from "@/hooks/useRequestQuery"
import { ApiResponse } from "@/interfaces/common"
import { ITraining, isTrainingPresentation } from "@/interfaces/training"
import useAuthStore from "@/store/auth"

import { Input } from "@/uishadcn/ui/input"
import { Separator } from "@/uishadcn/ui/separator"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/uishadcn/ui/form"
import { Switch } from "@/uishadcn/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/uishadcn/ui/select"
import Button from "@/components/common/Button"
import { publishEvent } from "@/utils/events"
import { BROWSER_EVENTS } from "@/constants/browserEvents"
import PlanSelector from "@/components/generics/PlanSelector"

interface TrainingFormProps {
    item?: ITraining | null
    onSuccess?: (template: ITraining) => void;
}

const TrainingForm = ({ item, onSuccess }: TrainingFormProps) => {
    const isEdit = !!item;
    const { utilData } = useAuthStore(state => state)

    const form = useCustomForm(
        TrainingFormSchema,
        item ? { title: item.title, plan_ids: item.plans.map(i => i.id), category_id: item.category.id, unit_share: !!item.unit_share } : FORM_DEFAULT_VALUES
    );

    // Sólo una presentación (con su página web) se puede compartir con la Unidad. `undefined` = la API no
    // manda `web_url`: no se enseña el interruptor ni se manda `unit_share` (no se sabe si es presentación).
    // Uno nuevo todavía no tiene página: sale apagado con el porqué.
    const presentation = item ? isTrainingPresentation(item) : false
    const showUnitShare = presentation !== undefined

    const { request, requestState } = useRequestQuery({
        onSuccess: (response: ApiResponse<ITraining>) => {
            toast.success(`Entrenamiento guardado`);
            if (!item) form.reset();
            // La respuesta del PUT no trae los archivos (la API no los carga): se conservan los de la lista para que
            // la portada no desaparezca de la fila hasta recargar
            const data = isEdit && !response.data.files?.length ? { ...response.data, files: item?.files ?? [] } : response.data
            publishEvent(BROWSER_EVENTS.TRAININGS_LIST_UPDATED, { action: isEdit ? 'updated' : 'created', ...data });
            onSuccess?.(response.data);
        },
        onError: (error) => {
            toast.error(`Error al guardar el entrenamiento: ${error.message}`);
        }
    })

    const onSubmit = async (values: FormType) => {
        let endpoint = API_ROUTES.TRAININGS.CREATE
        if (item) {
            endpoint = API_ROUTES.TRAININGS.UPDATE.replace('{id}', item.id)
        }
        // Se mandan todos los campos del formulario (la API exige `plan_ids` y reemplaza los planes con ellos);
        // `country` y `web_url` no se mandan, así la API no los cambia. `unit_share` sólo si es presentación.
        const { unit_share, ...rest } = values
        const payload: Omit<FormType, 'unit_share'> & { unit_share?: boolean } = presentation ? { ...rest, unit_share } : rest
        await request<typeof payload, ITraining>(
            item ? 'PUT' : 'POST',
            endpoint,
            payload
        )
    }

    useEffect(() => {
        return () => {
            // Reset form and item update when component unmounts
            form.reset();
        }
    }, [])

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
                <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Titulo</FormLabel>
                            <FormControl>
                                <Input placeholder="Ingresa el titulo" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <div className="grid md:grid-cols-2 gap-4">
                    <FormField
                        control={form.control}
                        name="plan_ids"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>
                                    Plan
                                </FormLabel>
                                <PlanSelector
                                    mode="multiple"
                                    value={field.value}
                                    onChange={field.onChange}
                                />
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    <FormField
                        control={form.control}
                        name="category_id"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>
                                    Categoria de Entrenamiento
                                </FormLabel>
                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                    <FormControl className="w-full">
                                        <SelectTrigger>
                                            <SelectValue placeholder="Selecciona una categoria" />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        {utilData.training_categories.map((category) => (
                                            <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>

                {showUnitShare && (
                    <FormField
                        control={form.control}
                        name="unit_share"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-start justify-between gap-4 rounded-lg border border-border p-4">
                                <div className="space-y-1">
                                    <FormLabel>Se puede compartir con la Unidad</FormLabel>
                                    <FormDescription>
                                        {presentation
                                            ? 'Las Directoras Elite y Área podrán mandarla a sus consultoras por liga.'
                                            : item
                                                ? 'Sólo se comparten las presentaciones interactivas (las que tienen su página web), y este entrenamiento no tiene una.'
                                                : 'Sólo se comparten las presentaciones interactivas (las que tienen su página web). Uno nuevo todavía no la tiene: cuando la tenga, edítalo para marcarlo.'}
                                    </FormDescription>
                                </div>
                                <FormControl>
                                    <Switch
                                        checked={presentation ? field.value : false}
                                        onCheckedChange={field.onChange}
                                        disabled={!presentation}
                                    />
                                </FormControl>
                            </FormItem>
                        )}
                    />
                )}

                <Separator />

                <Button
                    text='Guardar'
                    type="submit"
                    color="primary"
                    rounded
                    block
                    loading={requestState.loading}
                />
            </form>
        </Form>
    )
}

export default TrainingForm