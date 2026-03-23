import { useRegisterSW } from "virtual:pwa-register/react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

export function PwaUpdateDialog() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onOfflineReady() {
      toast.success("Приложение готово к офлайн-работе")
    },
  })

  return (
    <AlertDialog open={needRefresh} onOpenChange={setNeedRefresh}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Доступно обновление</AlertDialogTitle>
          <AlertDialogDescription>
            Новая версия приложения готова к установке. Обновить сейчас?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Позже</AlertDialogCancel>
          <AlertDialogAction onClick={() => updateServiceWorker(true)}>
            Обновить
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
