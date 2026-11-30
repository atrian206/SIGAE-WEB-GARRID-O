# Relatório de Decisões Arquiteturais e Análise de Complexidade — SIGAE WEB

## 1. Visão Geral da Arquitetura

O SIGAE WEB foi estruturado separando a camada de estruturas de dados (`estruturas.js`), a camada de regras de negócio e controle de estado (`app.js`) e a interface web (`index.html` e `style.css`). Todas as estruturas principais foram implementadas manualmente, sem uso de coleções associativas ou filas de prioridade prontas da linguagem, garantindo consistência entre os índices e evitando registros duplicados ou órfãos.

## 2. Escolha das Estruturas de Dados e Justificativas

### 2.1. Busca por Identificador (Pacientes e Médicos)
- **Estrutura escolhida:** Tabela Hash com encadeamento externo (`TabelaHash`) e redimensionamento dinâmico (fator de carga máximo de `0,75`).
- **Operações predominantes:** Inserção de novos registros, busca direta por ID durante consultas, reclassificações, conclusões, cancelamentos e atualizações de estado.
- **Complexidade assintótica:**
  - Inserção: $O(1)$ no caso médio; $O(n)$ no pior caso (quando ocorrem colisões concentradas no mesmo bucket ou durante o redimensionamento).
  - Busca: $O(1)$ no caso médio; $O(n)$ no pior caso.
  - Remoção: $O(1)$ no caso médio; $O(n)$ no pior caso.
  - Atualização: $O(1)$ no caso médio (localiza o objeto por ID e altera seus atributos diretamente).
- **Custo de manutenção:** Baixo; exige apenas o cálculo da função hash e a duplicação do vetor de buckets quando o fator de carga ultrapassa `0,75`.
- **Tratamento de empates:** Não se aplica diretamente, pois os IDs são chaves únicas geradas sequencialmente.
- **Alternativas descartadas:**
  - *Árvore Binária de Busca (BST) simples:* Descartada porque os IDs são gerados em ordem crescente (`1, 2, 3...`), o que degeneraria a árvore em uma lista encadeada com custo $O(n)$ em todas as buscas.
  - *Vetor não ordenado:* Descartado por exigir busca linear $O(n)$ a cada consulta ou atualização por ID.

### 2.2. Organização por Ordem de Chegada
- **Estrutura escolhida:** Lista Duplamente Encadeada (`ListaChegada`) com ponteiros de cabeça (`cabeca`) e cauda (`cauda`) e referência direta do nó no registro do paciente (`noChegada`).
- **Operações predominantes:** Inserção ao final na entrada do paciente e percurso sequencial para exibição do histórico cronológico.
- **Complexidade assintótica:**
  - Inserção ao final: $O(1)$ no caso médio e no pior caso.
  - Busca por posição/valor: $O(n)$.
  - Remoção (com referência ao nó): $O(1)$.
  - Percurso cronológico completo: $O(n)$.
- **Custo de manutenção:** Baixo; consiste apenas na atualização dos ponteiros `anterior` e `proximo` dos nós adjacentes.
- **Tratamento de empates:** A própria ordem de inserção na lista preserva a sequência cronológica exata de chegada, complementada pelo contador lógico `ordemChegada`.
- **Alternativas descartadas:**
  - *Array dinâmico com remoções no início/meio:* Descartado porque remover elementos intermediários exige deslocamento (*shift*) de memória em $O(n)$.

### 2.3. Prioridade dos Pacientes na Fila de Espera
- **Estrutura escolhida:** Min-Heap Binário Indexado (`MinHeapIndexado`), onde cada paciente armazena sua posição atual no array interno do heap (`posHeap`).
- **Operações predominantes:** Inserção na triagem, extração do paciente mais urgente na chamada e atualização de prioridade (`siftUp` / `siftDown`) durante reclassificações ou remoções por cancelamento.
- **Complexidade assintótica:**
  - Inserção: $O(\log n)$ no caso médio e no pior caso.
  - Consulta ao próximo prioritário (`espiarTopo`): $O(1)$.
  - Remoção do prioritário (`extrairMin`): $O(\log n)$ no caso médio e no pior caso.
  - Atualização/reclassificação e remoção por ID: $O(\log n)$ graças ao rastreamento direto de `posHeap` (evitando busca linear $O(n)$ no array do heap).
- **Custo de manutenção:** Moderado; exige manter `posHeap` sincronizado a cada troca de elementos (`_trocar`) e remover o paciente do heap ao iniciar atendimento ou cancelar, impedindo duplicidades e registros órfãos.
- **Tratamento de empates:** Definido na função `compararPacientes(a, b)`:
  1. Menor nível de risco clínico (`1 - Emergência` até `5 - Não urgente`).
  2. Menor horário/ordem de chegada (`horarioChegada` e `ordemChegada`).
  3. Menor identificador (`id`).
- **Alternativas descartadas:**
  - *Lista ordenada por prioridade:* Descartada porque cada inserção ou reclassificação exigiria até $O(n)$ comparações/deslocamentos para manter a ordenação.
  - *Min-Heap tradicional sem índice de posição:* Descartado porque reclassificar ou cancelar um paciente específico exigiria varrer todo o heap em $O(n)$ ou usar remoção preguiçosa (*lazy deletion*), o que inflaria a estrutura com registros obsoletos.

### 2.4. Distribuição de Médicos Clínicos
- **Estrutura escolhida:** Min-Heap Binário Indexado (`MinHeapIndexado`) contendo exclusivamente médicos com situação `Disponível`, com rastreamento de índice (`posHeapDisp`).
- **Operações predominantes:** Extração do médico elegível menos sobrecarregado na chamada, reinserção após conclusão/cancelamento/desfazimento e remoção quando o médico passa a `Indisponível`.
- **Complexidade assintótica:**
  - Inserção: $O(\log m)$ no caso médio e no pior caso (onde $m$ é o número de médicos disponíveis).
  - Consulta ao médico elegível: $O(1)$.
  - Remoção do médico escolhido (`extrairMin`) ou remoção por indisponibilidade: $O(\log m)$.
  - Atualização: $O(\log m)$.
- **Custo de manutenção:** Baixo; o médico sai do heap ao entrar em `Em atendimento` ou `Indisponível`, garantindo que nenhum médico ocupado seja escalado simultaneamente.
- **Tratamento de empates:** Definido na função `compararMedicos(a, b)`:
  1. Menor número de consultas concluídas (`consultasConcluidas`).
  2. Menor valor de `ultimaAtribuicao` (médico há mais tempo sem receber paciente; médicos que nunca atenderam possuem valor `0`).
  3. Menor identificador (`id`).
- **Alternativas descartadas:**
  - *Busca linear sobre todos os médicos cadastrados:* Descartada porque exigiria filtrar disponibilidade e comparar critérios em $O(m)$ a cada chamada.

---

## 3. Consistência de Estados e Regras de Negócio

- **Integridade entre estruturas:** A `TabelaHash` atua como registro mestre de cada paciente e médico. Ao chamar um paciente, ele é extraído do `heapPacientes` e passa para `Em atendimento`, enquanto o médico escolhido é extraído do `heapMedicos` e passa para `Em atendimento`.
- **Reclassificação sem duplicidade:** Quando um paciente `Aguardando` tem seu risco alterado, o método `heapPacientes.atualizar(paciente)` reposiciona o mesmo objeto via `siftUp` ou `siftDown`, sem criar novo registro.
- **Contabilização estrita na conclusão:** O campo `consultasConcluidas` do médico é incrementado exclusivamente em `concluirAtendimento`. Em `cancelarPaciente` ou `desfazerChamada`, o médico retorna ao estado `Disponível` (ou `Indisponível`, caso houvesse alteração pendente) sem incremento no contador.
- **Ausência de médicos disponíveis:** Caso `heapMedicos` esteja vazio no momento da chamada, o paciente prioritário permanece no topo de `heapPacientes` com situação `Aguardando`.

---

## 4. Evidências de Testes e Comportamento em Caso Adverso

1. **Prioridade e desempates de pacientes:** Pacientes inseridos fora de ordem cronológica (ex.: chegada `300` antes de chegada `200`, ambos com risco `1`) são chamados respeitando primeiro o risco e, no empate, a menor chegada (`200` antes de `300`).
2. **Desempates entre médicos:** Com três médicos cadastrados com `0` consultas concluídas, a distribuição segue inicialmente a ordem de menor ID (`#1`, `#2`, `#3`). Após conclusões e novas chamadas, o sistema prioriza quem possui menos consultas concluídas e, em caso de empate, quem está há mais tempo sem receber paciente (`menor ultimaAtribuicao`).
3. **Atendimentos simultâneos e indisponibilidade:** Médicos em atendimento não entram no heap de elegíveis. Caso sejam marcados como `Indisponível` durante uma consulta, concluem o atendimento atual antes de assumirem o estado `Indisponível`.
4. **Cancelamento e desfazimento:** Testado o retorno do paciente à fila (`desfazerChamada`) e o encerramento sem atendimento (`cancelarPaciente`), confirmando manutenção do contador de consultas concluídas do médico e ausência de registros órfãos.
5. **Caso adverso simulado:** O botão **Simular caso adverso** executa inserções fora de ordem cronológica seguidas de múltiplas reclassificações sucessivas para risco `1`. Observou-se que os índices internos (`posHeap` e `posHeapDisp`) mantiveram a integridade estrutural em $O(\log n)$, sem duplicação de pacientes na fila e com redimensionamento automático da Tabela Hash ao atingir o fator de carga limite.