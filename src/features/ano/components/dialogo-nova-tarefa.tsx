import { useId, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { EscolhaDoDia } from '@/components/escolha-do-dia'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { DataLocal } from '@/db/types'
import { NovaTarefa } from '@/features/dia/components/nova-tarefa'
import { deDataLocal } from '@/lib/datas'

interface DialogoNovaTarefaProps {
  dataInicial: DataLocal
  hoje: DataLocal
  onFechar: () => void
  onRestaurarFoco: () => void
}

export function DialogoNovaTarefa({
  dataInicial,
  hoje,
  onFechar,
  onRestaurarFoco,
}: DialogoNovaTarefaProps) {
  const [data, setData] = useState(dataInicial)
  const idFormulario = useId()
  const diaPorExtenso = format(deDataLocal(data), "d 'de' MMMM 'de' yyyy", { locale: ptBR })

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent
        onCloseAutoFocus={(evento) => {
          evento.preventDefault()
          onRestaurarFoco()
        }}
      >
        <DialogHeader>
          <DialogTitle>Criar tarefa</DialogTitle>
          <DialogDescription>{diaPorExtenso}</DialogDescription>
        </DialogHeader>
        <NovaTarefa data={data} idFormulario={idFormulario} onCriada={onFechar} />
        <EscolhaDoDia data={data} hoje={hoje} onEscolher={setData} />
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancelar
            </Button>
          </DialogClose>
          <Button type="submit" form={idFormulario}>
            Criar tarefa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
