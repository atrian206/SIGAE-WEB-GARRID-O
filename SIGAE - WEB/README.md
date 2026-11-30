# SIGAE WEB — Sistema Inteligente de Gerenciamento de Atendimentos de Emergência

Simulação acadêmica de triagem, fila de prioridade e distribuição de consultas entre médicos clínicos, desenvolvida para a disciplina de **Estrutura de Dados Avançados** (Universidade de Vassouras — Engenharia de Software).

## Estrutura do Projeto

- `index.html` — Interface web principal (painel de indicadores, cadastros, fila de prioridade, atendimentos em andamento, histórico por chegada e registros encerrados).
- `style.css` — Estilização da interface.
- `estruturas.js` — Implementação própria das estruturas de dados utilizadas no sistema (`TabelaHash`, `ListaChegada` e `MinHeapIndexado`).
- `app.js` — Regras de negócio da triagem, chamadas, desempates, reclassificação, cancelamento, desfazer chamada, gestão de disponibilidade médica e cenários de teste.

## Como Executar

1. Baixe ou extraia os arquivos do projeto mantendo todos na mesma pasta.
2. Abra o arquivo `index.html` diretamente em qualquer navegador moderno (Google Chrome, Microsoft Edge, Firefox) ou utilize uma extensão como o **Live Server** no VS Code.
3. Não há necessidade de instalar dependências externas ou configurar banco de dados.

## Funcionalidades Implementadas

- **Painel Inicial:** Contadores em tempo real de pacientes por situação (`Aguardando`, `Em atendimento`, `Concluído`, `Cancelado`) e médicos (`Disponíveis` e `Ocupados`).
- **Cadastro e Triagem:** Geração automática de ID sequencial, registro de nome, chegada, classificação de risco (1 a 5) e reclassificação dinâmica sem duplicação de registros.
- **Gestão de Médicos:** Cadastro com ID automático e registro fictício, controle de disponibilidade (`Disponível`, `Em atendimento`, `Indisponível`) respeitando consultas em andamento e contabilização de consultas concluídas.
- **Fila de Prioridade e Distribuição:** Chamada automática do paciente mais urgente e escalação do médico disponível menos carregado, respeitando todos os critérios de desempate.
- **Atendimentos Simultâneos:** Acompanhamento de múltiplos atendimentos ativos com opções de **Concluir**, **Desfazer chamada** e **Cancelar** (incrementando o contador do médico apenas na conclusão).
- **Histórico e Consultas:** Busca rápida por ID via Tabela Hash, listagem cronológica por ordem de chegada e histórico de encerrados.