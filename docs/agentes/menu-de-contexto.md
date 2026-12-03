# Menu de contexto

Clique com o botão direito sobre um registro compatível ou pressione **Shift+F10** ou a tecla de menu de contexto com um controle do registro em foco. Use as setas para navegar, **Enter** para executar e **Esc** para fechar. Quando há três pontinhos, eles abrem as mesmas ações.

| Tela | Onde funciona |
| --- | --- |
| Dia | Tarefas, cards de grupo, itens e subetapas, nos modos Lista, Colunas e Cartões |
| Semana | Cards de grupo, itens, subetapas e tarefas soltas. Nas soltas, concluir, abrir o Dia, acessar horário, avisos e notas |
| Mês | Chips de tarefas pendentes com as ações do menu ⋯ do Dia. Renomear, subetapas, anexos, horário e avisos abrem os controles existentes sobre a grade |
| Ano | Dias válidos com a ação **Criar tarefa**. O formulário **Nova tarefa** abre com a data da célula e permite trocá-la antes de gravar |
| Categorias | Linhas de categoria |
| Notas | Cartões da lista e cabeçalho do editor, inclusive na gaveta de notas |
| Procedimentos | Cartões da lista, cabeçalho das ações do editor e linhas de etapa, inclusive na criação |
| Notificações | Linhas de avisos agendados |
| Arquivados | Linhas de registros arquivados |
| Dados › Tempo | Linhas das sessões |

O navegador continua tratando campos editáveis, texto selecionado, links comuns e áreas sem ações. O link que cobre um cartão de Nota ou Procedimento abre o contexto desse cartão. No Mês, o clique esquerdo do chip abre o Dia e o arrasto continua disponível. Grupos, contadores de tarefas concluídas e chips atrás de **+N** são acessados pelo Dia. No Ano, o clique esquerdo abre o Dia. Ao cancelar ou criar pelo menu, o Ano continua aberto. O Cofre, os resumos do Início e de Grupos, Dados › Visão geral e Números e Backup mantêm suas interações atuais.

## Integrar outro registro

1. Chame `useMenuDeAcoes()` de `src/hooks/use-menu-de-acoes.ts` e espalhe `menu.alvo` no elemento que representa o registro. Em elementos com atalhos próprios, chame `menu.alvo.onKeyDown` antes deles e respeite `defaultPrevented`. Passe a mesma instância ao componente de ações quando ele estiver em um filho.
2. Use `MenuDeAcoes` e `ConteudoMenuDeAcoes` com os itens e submenus de `ui/dropdown-menu`. Se já houver um botão de ações, use `GatilhoMenuDeAcoes` no botão. Para acesso só por contexto, dê um nome ao conteúdo e mantenha um controle focável na superfície. Marque o controle preferido para retorno de foco com `data-retorno-menu-de-acoes`, quando houver.
3. Reuse os handlers e as confirmações da tela. Para uma ação que entrega o foco diretamente a um diálogo ou campo, preserve a lógica de `onCloseAutoFocus` existente. Nos menus que abrem só por contexto, `menu.transferirFoco` permite entregar o foco ao novo controle. Se as ações estiverem indisponíveis, desabilite o alvo pela condição do hook.
4. Use `data-link-do-menu` quando o link for a própria superfície clicável com ações, como um cartão ou dia do Ano. Em registros aninhados, a superfície mais próxima do clique determina o contexto.

O componente reutiliza a árvore do DropdownMenu do Radix. O clique direito ancora o conteúdo perto do cursor por meio de uma âncora fixa e invisível. O conteúdo usa portal e detecção de colisão com a janela. O menu fecha ao perder o contexto, navegar, rolar fora dele, redimensionar a janela ou abrir outro menu integrado. Os ouvintes de rolagem e redimensionamento só existem enquanto há menu contextual aberto.

Os testes de interação estão em [e2e/menu-de-contexto.spec.ts](../../e2e/menu-de-contexto.spec.ts). Eles verificam paridade, foco e teclado, registros aninhados, comportamento nativo, posicionamento, temas, confirmação, arquivamento e os editores de etapas, notas, avisos e sessões de tempo.

O [teste do Calendário](../../e2e/menu-contexto-calendario.spec.ts) cobre paridade com o Dia, ações na tarefa clicada, arrasto, criação no Ano, data editável, cancelamento e data bissexta.
