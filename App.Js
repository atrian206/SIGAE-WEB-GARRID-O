const RISCO_DESCRICAO = {
  1: "1 - Emergência",
  2: "2 - Muito urgente",
  3: "3 - Urgente",
  4: "4 - Pouco urgente",
  5: "5 - Não urgente",
};

function compararPacientes(a, b) {
  if (a.risco !== b.risco) return a.risco - b.risco;
  if (a.horarioChegada !== b.horarioChegada) return a.horarioChegada - b.horarioChegada;
  if (a.ordemChegada !== b.ordemChegada) return a.ordemChegada - b.ordemChegada;
  return a.id - b.id;
}

function compararMedicos(a, b) {
  if (a.consultasConcluidas !== b.consultasConcluidas) {
    return a.consultasConcluidas - b.consultasConcluidas;
  }
  if (a.ultimaAtribuicao !== b.ultimaAtribuicao) {
    return a.ultimaAtribuicao - b.ultimaAtribuicao;
  }
  return a.id - b.id;
}

function formatarDataHora(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function classeSituacao(sit) {
  return "sit-" + sit.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-");
}

class SigaeSistema {
  constructor() {
    this.resetar();
  }

  resetar() {
    this.proximoIdPaciente = 1;
    this.proximoIdMedico = 1;
    this.ordemChegadaAtual = 1;
    this.relogioAtribuicao = 1;

    this.hashPacientes = new TabelaHash(16);
    this.hashMedicos = new TabelaHash(16);
    this.listaChegada = new ListaChegada();
    this.heapPacientes = new MinHeapIndexado(compararPacientes, "posHeap");
    this.heapMedicos = new MinHeapIndexado(compararMedicos, "posHeapDisp");
    this.historicoEncerrados = [];
    this.logs = [];
  }

  registrarLog(msg) {
    const hora = new Date().toLocaleTimeString("pt-BR");
    this.logs.unshift(`[${hora}] ${msg}`);
    if (this.logs.length > 80) this.logs.pop();
  }

  registrarEncerramento(paciente, acao, medicoNome = "-") {
    this.historicoEncerrados.unshift({
      pacienteId: paciente.id,
      nome: paciente.nome,
      risco: paciente.risco,
      situacao: paciente.situacao,
      acao,
      medicoNome,
      hora: formatarDataHora(Date.now()),
    });
  }

  cadastrarPaciente(nome, risco, chegadaInput = null) {
    const nomeLimpo = (nome || "").trim();
    const riscoNum = Number(risco);
    if (!nomeLimpo) return { ok: false, msg: "Informe o nome do paciente." };
    if (![1, 2, 3, 4, 5].includes(riscoNum)) {
      return { ok: false, msg: "Classificação de risco deve ser de 1 a 5." };
    }

    let chegada = Date.now();
    if (chegadaInput !== null && String(chegadaInput).trim() !== "") {
      if (typeof chegadaInput === "number") {
        chegada = chegadaInput;
      } else {
        const parsed = Date.parse(chegadaInput);
        if (Number.isNaN(parsed)) {
          return { ok: false, msg: "Horário de chegada inválido." };
        }
        chegada = parsed;
      }
    }

    const paciente = {
      id: this.proximoIdPaciente++,
      nome: nomeLimpo,
      horarioChegada: chegada,
      ordemChegada: this.ordemChegadaAtual++,
      risco: riscoNum,
      situacao: "Aguardando",
      medicoId: null,
      ultimoMedicoNome: "-",
      horarioInicio: null,
      posHeap: -1,
      noChegada: null,
    };

    this.hashPacientes.inserir(paciente.id, paciente);
    this.listaChegada.adicionarAoFinal(paciente);
    this.heapPacientes.inserir(paciente);

    const msg = `Paciente #${paciente.id} (${paciente.nome}) cadastrado com risco ${RISCO_DESCRICAO[riscoNum]}.`;
    this.registrarLog(msg);
    return { ok: true, msg, paciente };
  }

  reclassificarPaciente(id, novoRisco) {
    const idNum = Number(id);
    const riscoNum = Number(novoRisco);
    const p = this.hashPacientes.buscar(idNum);
    if (!p) return { ok: false, msg: `Paciente #${idNum} não encontrado.` };
    if (![1, 2, 3, 4, 5].includes(riscoNum)) {
      return { ok: false, msg: "Risco inválido (use 1 a 5)." };
    }
    if (p.situacao === "Concluído" || p.situacao === "Cancelado") {
      return { ok: false, msg: `Paciente #${p.id} está ${p.situacao} e não pode ser reclassificado.` };
    }

    const riscoAnterior = p.risco;
    p.risco = riscoNum;
    if (p.situacao === "Aguardando") {
      this.heapPacientes.atualizar(p);
    }

    const msg = `Paciente #${p.id} (${p.nome}) reclassificado de ${riscoAnterior} para ${RISCO_DESCRICAO[riscoNum]}.`;
    this.registrarLog(msg);
    return { ok: true, msg };
  }

  cadastrarMedico(nome, registro) {
    const nomeLimpo = (nome || "").trim();
    const regLimpo = (registro || "").trim();
    if (!nomeLimpo || !regLimpo) {
      return { ok: false, msg: "Informe nome e registro profissional fictício do médico." };
    }

    const medico = {
      id: this.proximoIdMedico++,
      nome: nomeLimpo,
      registro: regLimpo,
      situacao: "Disponível",
      consultasConcluidas: 0,
      ultimaAtribuicao: 0,
      pacienteId: null,
      pendenteIndisponivel: false,
      posHeapDisp: -1,
    };

    this.hashMedicos.inserir(medico.id, medico);
    this.heapMedicos.inserir(medico);

    const msg = `Médico #${medico.id} (${medico.nome} - ${medico.registro}) cadastrado como Disponível.`;
    this.registrarLog(msg);
    return { ok: true, msg, medico };
  }

  alterarDisponibilidadeMedico(medicoId, novaSituacao) {
    const m = this.hashMedicos.buscar(Number(medicoId));
    if (!m) return { ok: false, msg: "Médico não encontrado." };

    if (novaSituacao === "Disponível") {
      if (m.situacao === "Em atendimento") {
        m.pendenteIndisponivel = false;
        const msg = `Médico #${m.id} está Em atendimento; voltará a Disponível ao concluir.`;
        this.registrarLog(msg);
        return { ok: true, msg };
      }
      m.pendenteIndisponivel = false;
      m.situacao = "Disponível";
      this.heapMedicos.inserir(m);
      const msg = `Médico #${m.id} (${m.nome}) agora está Disponível.`;
      this.registrarLog(msg);
      return { ok: true, msg };
    }

    if (novaSituacao === "Indisponível") {
      if (m.situacao === "Em atendimento") {
        m.pendenteIndisponivel = true;
        const msg = `Médico #${m.id} está Em atendimento; ficará Indisponível após concluir.`;
        this.registrarLog(msg);
        return { ok: true, msg };
      }
      this.heapMedicos.remover(m);
      m.situacao = "Indisponível";
      const msg = `Médico #${m.id} (${m.nome}) agora está Indisponível.`;
      this.registrarLog(msg);
      return { ok: true, msg };
    }

    return { ok: false, msg: "Situação inválida." };
  }

  chamarProximo() {
    if (this.heapPacientes.estaVazio()) {
      return { ok: false, msg: "Não há pacientes aguardando na fila." };
    }
    if (this.heapMedicos.estaVazio()) {
      const topo = this.heapPacientes.espiarTopo();
      const msg = `Nenhum médico disponível! Paciente #${topo.id} (${topo.nome}) permanece Aguardando.`;
      this.registrarLog(msg);
      return { ok: false, msg };
    }

    const paciente = this.heapPacientes.extrairMin();
    const medico = this.heapMedicos.extrairMin();

    paciente.situacao = "Em atendimento";
    paciente.medicoId = medico.id;
    paciente.ultimoMedicoNome = medico.nome;
    paciente.horarioInicio = formatarDataHora(Date.now());

    medico.situacao = "Em atendimento";
    medico.pacienteId = paciente.id;
    medico.ultimaAtribuicao = this.relogioAtribuicao++;

    const msg = `Chamado #${paciente.id} (${paciente.nome}, risco ${paciente.risco}) -> ${medico.nome}.`;
    this.registrarLog(msg);
    return { ok: true, msg };
  }

  concluirAtendimento(pacienteId) {
    const p = this.hashPacientes.buscar(Number(pacienteId));
    if (!p || p.situacao !== "Em atendimento" || p.medicoId === null) {
      return { ok: false, msg: "Atendimento em andamento não encontrado." };
    }

    const m = this.hashMedicos.buscar(p.medicoId);
    const nomeMedico = m ? m.nome : p.ultimoMedicoNome;
    p.situacao = "Concluído";
    p.medicoId = null;

    if (m) {
      m.consultasConcluidas += 1;
      m.pacienteId = null;
      if (m.pendenteIndisponivel) {
        m.pendenteIndisponivel = false;
        m.situacao = "Indisponível";
      } else {
        m.situacao = "Disponível";
        this.heapMedicos.inserir(m);
      }
    }

    this.registrarEncerramento(p, "Concluído", nomeMedico);
    const msg = `Atendimento do paciente #${p.id} (${p.nome}) concluído por ${nomeMedico}.`;
    this.registrarLog(msg);
    return { ok: true, msg };
  }

  desfazerChamada(pacienteId) {
    const p = this.hashPacientes.buscar(Number(pacienteId));
    if (!p || p.situacao !== "Em atendimento" || p.medicoId === null) {
      return { ok: false, msg: "Chamada não encontrada para desfazer." };
    }

    const m = this.hashMedicos.buscar(p.medicoId);
    p.situacao = "Aguardando";
    p.medicoId = null;
    p.ultimoMedicoNome = "-";
    p.horarioInicio = null;
    this.heapPacientes.inserir(p);

    if (m) {
      m.pacienteId = null;
      if (m.pendenteIndisponivel) {
        m.pendenteIndisponivel = false;
        m.situacao = "Indisponível";
      } else {
        m.situacao = "Disponível";
        this.heapMedicos.inserir(m);
      }
    }

    const msg = `Chamada de #${p.id} (${p.nome}) desfeita; paciente voltou para Aguardando.`;
    this.registrarLog(msg);
    return { ok: true, msg };
  }

  cancelarPaciente(pacienteId) {
    const p = this.hashPacientes.buscar(Number(pacienteId));
    if (!p) return { ok: false, msg: "Paciente não encontrado." };
    if (p.situacao === "Concluído" || p.situacao === "Cancelado") {
      return { ok: false, msg: `Paciente #${p.id} já está ${p.situacao}.` };
    }

    let nomeMedico = p.ultimoMedicoNome || "-";
    if (p.situacao === "Em atendimento" && p.medicoId !== null) {
      const m = this.hashMedicos.buscar(p.medicoId);
      if (m) {
        nomeMedico = m.nome;
        m.pacienteId = null;
        if (m.pendenteIndisponivel) {
          m.pendenteIndisponivel = false;
          m.situacao = "Indisponível";
        } else {
          m.situacao = "Disponível";
          this.heapMedicos.inserir(m);
        }
      }
    }

    this.heapPacientes.remover(p);
    p.medicoId = null;
    p.horarioInicio = null;
    p.situacao = "Cancelado";

    this.registrarEncerramento(p, "Cancelado", nomeMedico);
    const msg = `Paciente #${p.id} (${p.nome}) cancelado (sem incrementar consulta).`;
    this.registrarLog(msg);
    return { ok: true, msg };
  }

  carregarCenarioTeste() {
    this.resetar();
    this.cadastrarMedico("Dr. Arthur Menezes", "CRM-RJ 4410");
    this.cadastrarMedico("Dra. Larissa Vasconcelos", "CRM-RJ 4411");
    this.cadastrarMedico("Dr. Caio Nogueira", "CRM-RJ 4412");

    const base = Date.now() - 3600000;
    this.cadastrarPaciente("Gabrielly Ferreira", 3, base + 18 * 60000);
    this.cadastrarPaciente("Matheus Oliveira", 1, base + 32 * 60000);
    this.cadastrarPaciente("Isadora Cavalcanti", 3, base + 6 * 60000);
    this.cadastrarPaciente("Samuel Tavares", 5, base);
    this.cadastrarPaciente("Yasmin Bittencourt", 2, base + 47 * 60000);
    this.cadastrarPaciente("Henrique Peixoto", 1, base + 32 * 60000);
    this.registrarLog("Cenário inicial carregado com novos registros fictícios.");
  }

  simularCasoAdverso() {
    this.resetar();
    this.cadastrarMedico("Dra. Valentina Prado", "CRM-RJ 9001");
    this.cadastrarMedico("Dr. Enzo Magalhães", "CRM-RJ 9002");

    const nomes = [
      "Arthur Rocha", "Beatriz Melo", "Cauã Pinto", "Davi Reis",
      "Esther Luz", "Felipe Dias", "Giovanna Sá", "Heitor Cruz",
      "Julia Rios", "Kevin Paiva", "Lorena Paz", "Murilo Vaz"
    ];

    const base = Date.now();
    for (let i = 0; i < nomes.length; i++) {
      const riscoInicial = (i % 5) + 1;
      const chegada = base - (i + 1) * 60000;
      const res = this.cadastrarPaciente(nomes[i], riscoInicial, chegada);
      if (res.ok && (i + 1) % 3 === 0) {
        this.reclassificarPaciente(res.paciente.id, 1);
      }
    }
    this.registrarLog("Caso adverso executado com 12 pacientes fora de ordem e reclassificações.");
  }
}

const sistema = new SigaeSistema();

function mudarAba(nomeAba, botao) {
  document.querySelectorAll(".tab-panel").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((btn) => btn.classList.remove("active"));
  const alvo = document.getElementById(`tab-${nomeAba}`);
  if (alvo) alvo.classList.add("active");
  if (botao) botao.classList.add("active");
}

function mostrarFeedback(texto, ok = true) {
  const el = document.getElementById("feedback");
  if (!el) return;
  el.textContent = texto;
  el.className = ok ? "feedback ok" : "feedback erro";
}

function badgeRisco(risco) {
  return `<span class="badge risco-${risco}">${RISCO_DESCRICAO[risco]}</span>`;
}

function badgeSituacao(sit) {
  return `<span class="badge ${classeSituacao(sit)}">${sit}</span>`;
}

function renderizarTudo() {
  const todosPacientes = sistema.listaChegada.listarEmOrdem();
  const todosMedicos = sistema.hashMedicos.listarValores().sort((a, b) => a.id - b.id);

  const aguardando = todosPacientes.filter((p) => p.situacao === "Aguardando").length;
  const emAtendimento = todosPacientes.filter((p) => p.situacao === "Em atendimento").length;
  const concluidos = todosPacientes.filter((p) => p.situacao === "Concluído").length;
  const cancelados = todosPacientes.filter((p) => p.situacao === "Cancelado").length;
  const medDisponiveis = todosMedicos.filter((m) => m.situacao === "Disponível").length;
  const medOcupados = todosMedicos.filter((m) => m.situacao === "Em atendimento").length;

  document.getElementById("cardsPainel").innerHTML = `
    <div class="kpi-card"><span>Aguardando</span><strong>${aguardando}</strong></div>
    <div class="kpi-card"><span>Em atendimento</span><strong>${emAtendimento}</strong></div>
    <div class="kpi-card"><span>Concluídos</span><strong>${concluidos}</strong></div>
    <div class="kpi-card"><span>Cancelados</span><strong>${cancelados}</strong></div>
    <div class="kpi-card"><span>Médicos disponíveis</span><strong>${medDisponiveis}</strong></div>
    <div class="kpi-card"><span>Médicos ocupados</span><strong>${medOcupados}</strong></div>
  `;

  const filaOrdenada = [...sistema.heapPacientes.heap].sort(compararPacientes);
  const ativos = todosPacientes.filter((p) => p.situacao === "Em atendimento");

  document.getElementById("resumoFila").innerHTML = filaOrdenada.length
    ? filaOrdenada.slice(0, 5).map((p) => `
        <tr>
          <td>${p.id}</td>
          <td>${p.nome}</td>
          <td>${formatarDataHora(p.horarioChegada)}</td>
          <td>${badgeRisco(p.risco)}</td>
        </tr>`).join("")
    : `<tr><td colspan="4">Nenhum paciente aguardando.</td></tr>`;

  document.getElementById("resumoAtendimentos").innerHTML = ativos.length
    ? ativos.map((p) => {
        const m = sistema.hashMedicos.buscar(p.medicoId);
        return `
          <tr>
            <td>#${p.id} - ${p.nome}</td>
            <td>${m ? m.nome : "-"}</td>
            <td>${p.horarioInicio || "-"}</td>
            <td>
              <button class="btn-mini btn-primario" onclick="acaoConcluir(${p.id})">Concluir</button>
              <button class="btn-mini" onclick="acaoDesfazer(${p.id})">Desfazer</button>
            </td>
          </tr>`;
      }).join("")
    : `<tr><td colspan="4">Nenhum atendimento em andamento.</td></tr>`;

  document.getElementById("resumoMedicos").innerHTML = todosMedicos.length
    ? todosMedicos.map((m) => `
        <tr>
          <td>${m.id}</td>
          <td>${m.nome}</td>
          <td>${m.registro}</td>
          <td>${badgeSituacao(m.situacao)}</td>
          <td>${m.consultasConcluidas}</td>
          <td>${m.ultimaAtribuicao}</td>
        </tr>`).join("")
    : `<tr><td colspan="6">Nenhum médico cadastrado.</td></tr>`;

  const filtroEl = document.getElementById("filtroSituacao");
  const filtro = filtroEl ? filtroEl.value : "TODOS";
  const pacientesFiltrados = filtro === "TODOS"
    ? todosPacientes
    : todosPacientes.filter((p) => p.situacao === filtro);

  document.getElementById("tabelaPacientes").innerHTML = pacientesFiltrados.length
    ? pacientesFiltrados.map((p) => {
        const med = p.medicoId ? sistema.hashMedicos.buscar(p.medicoId) : null;
        const nomeMed = med ? med.nome : (p.ultimoMedicoNome && p.ultimoMedicoNome !== "-" ? p.ultimoMedicoNome : "—");
        let acoes = "—";
        if (p.situacao === "Aguardando") {
          acoes = `
            <button class="btn-mini" onclick="abrirModalReclassificar(${p.id})">Reclassificar</button>
            <button class="btn-mini" onclick="acaoCancelar(${p.id})">Cancelar</button>
          `;
        } else if (p.situacao === "Em atendimento") {
          acoes = `
            <button class="btn-mini btn-primario" onclick="acaoConcluir(${p.id})">Concluir</button>
            <button class="btn-mini" onclick="acaoCancelar(${p.id})">Cancelar</button>
          `;
        }
        return `
          <tr>
            <td>${p.id}</td>
            <td>${p.nome}</td>
            <td>${formatarDataHora(p.horarioChegada)}</td>
            <td>${badgeRisco(p.risco)}</td>
            <td>${badgeSituacao(p.situacao)}</td>
            <td>${nomeMed}</td>
            <td>${acoes}</td>
          </tr>`;
      }).join("")
    : `<tr><td colspan="7">Nenhum paciente encontrado para este filtro.</td></tr>`;

  document.getElementById("tabelaMedicos").innerHTML = todosMedicos.length
    ? todosMedicos.map((m) => `
        <tr>
          <td>${m.id}</td>
          <td>${m.nome}</td>
          <td>${m.registro}</td>
          <td>${badgeSituacao(m.situacao)}</td>
          <td>${m.consultasConcluidas}</td>
          <td>${m.ultimaAtribuicao}</td>
          <td>
            <button class="btn-mini" onclick="acaoDisp(${m.id}, 'Disponível')">Disponível</button>
            <button class="btn-mini" onclick="acaoDisp(${m.id}, 'Indisponível')">Indisponível</button>
          </td>
        </tr>`).join("")
    : `<tr><td colspan="7">Nenhum médico cadastrado.</td></tr>`;

  document.getElementById("tabelaFilaPrioridade").innerHTML = filaOrdenada.length
    ? filaOrdenada.map((p, idx) => `
        <tr>
          <td>${idx + 1}º</td>
          <td>${p.id}</td>
          <td>${p.nome}</td>
          <td>${badgeRisco(p.risco)}</td>
          <td>${formatarDataHora(p.horarioChegada)}</td>
          <td>
            <button class="btn-mini" onclick="abrirModalReclassificar(${p.id})">Reclassificar</button>
            <button class="btn-mini" onclick="acaoCancelar(${p.id})">Cancelar</button>
          </td>
        </tr>`).join("")
    : `<tr><td colspan="6">Fila de espera vazia.</td></tr>`;

  document.getElementById("tabelaAtendimentosAtivos").innerHTML = ativos.length
    ? ativos.map((p) => {
        const m = sistema.hashMedicos.buscar(p.medicoId);
        return `
          <tr>
            <td>#${p.id} - ${p.nome}</td>
            <td>${badgeRisco(p.risco)}</td>
            <td>${m ? m.nome : "-"}</td>
            <td>${p.horarioInicio || "-"}</td>
            <td>
              <button class="btn-mini btn-primario" onclick="acaoConcluir(${p.id})">Concluir</button>
              <button class="btn-mini" onclick="acaoDesfazer(${p.id})">Desfazer</button>
              <button class="btn-mini" onclick="acaoCancelar(${p.id})">Cancelar</button>
            </td>
          </tr>`;
      }).join("")
    : `<tr><td colspan="5">Nenhum atendimento ativo.</td></tr>`;

  const listaConcluidos = sistema.historicoEncerrados.filter((h) => h.acao === "Concluído");
  document.getElementById("tabelaConcluidos").innerHTML = listaConcluidos.length
    ? listaConcluidos.map((h) => `
        <tr>
          <td>${h.pacienteId}</td>
          <td>${h.nome}</td>
          <td>${badgeRisco(h.risco)}</td>
          <td>${h.medicoNome}</td>
          <td>${h.hora}</td>
        </tr>`).join("")
    : `<tr><td colspan="5">Nenhum atendimento concluído ainda.</td></tr>`;

  document.getElementById("tabelaProdutividadeMedicos").innerHTML = todosMedicos.length
    ? todosMedicos.map((m) => `
        <tr>
          <td>${m.id}</td>
          <td>${m.nome}</td>
          <td>${m.registro}</td>
          <td>${badgeSituacao(m.situacao)}</td>
          <td><strong>${m.consultasConcluidas}</strong></td>
        </tr>`).join("")
    : `<tr><td colspan="5">Nenhum médico cadastrado.</td></tr>`;

  document.getElementById("listaLogs").innerHTML = sistema.logs
    .map((l) => `<li>${l}</li>`)
    .join("");

  document.getElementById("cardsEstruturas").innerHTML = `
    <div class="kpi-card"><span>Hash Pacientes (itens/buckets)</span><strong>${sistema.hashPacientes.tamanho} / ${sistema.hashPacientes.tabela.length}</strong></div>
    <div class="kpi-card"><span>Hash Médicos (itens/buckets)</span><strong>${sistema.hashMedicos.tamanho} / ${sistema.hashMedicos.tabela.length}</strong></div>
    <div class="kpi-card"><span>Min-Heap Pacientes</span><strong>${sistema.heapPacientes.tamanho}</strong></div>
    <div class="kpi-card"><span>Min-Heap Médicos Disp.</span><strong>${sistema.heapMedicos.tamanho}</strong></div>
    <div class="kpi-card"><span>Lista Chegada (Nós)</span><strong>${sistema.listaChegada.tamanho}</strong></div>
  `;

  document.getElementById("debugHeapPacientes").innerHTML = sistema.heapPacientes.heap.length
    ? sistema.heapPacientes.heap.map((p, i) => `
        <tr>
          <td>[${i}]</td>
          <td>${p.id}</td>
          <td>${p.nome}</td>
          <td>${badgeRisco(p.risco)}</td>
          <td>${formatarDataHora(p.horarioChegada)}</td>
        </tr>`).join("")
    : `<tr><td colspan="5">Heap de pacientes vazio.</td></tr>`;

  document.getElementById("debugHeapMedicos").innerHTML = sistema.heapMedicos.heap.length
    ? sistema.heapMedicos.heap.map((m, i) => `
        <tr>
          <td>[${i}]</td>
          <td>${m.id}</td>
          <td>${m.nome}</td>
          <td>${m.consultasConcluidas}</td>
          <td>${m.ultimaAtribuicao}</td>
        </tr>`).join("")
    : `<tr><td colspan="5">Heap de médicos disponíveis vazio.</td></tr>`;
}

function acaoCadastrarPaciente(e) {
  e.preventDefault();
  const nome = document.getElementById("pacNome").value;
  const risco = document.getElementById("pacRisco").value;
  const chegada = document.getElementById("pacChegada").value;
  const res = sistema.cadastrarPaciente(nome, risco, chegada);
  mostrarFeedback(res.msg, res.ok);
  if (res.ok) {
    document.getElementById("pacNome").value = "";
    document.getElementById("pacChegada").value = "";
  }
  renderizarTudo();
}

function abrirModalReclassificar(id) {
  const p = sistema.hashPacientes.buscar(Number(id));
  if (!p) return;
  document.getElementById("modalPacienteId").value = p.id;
  document.getElementById("modalTextoPaciente").textContent = `Paciente #${p.id} — ${p.nome} (atual: ${RISCO_DESCRICAO[p.risco]})`;
  document.getElementById("modalNovoRisco").value = String(p.risco);
  document.getElementById("modalReclassificar").classList.remove("hidden");
}

function fecharModalReclassificar() {
  document.getElementById("modalReclassificar").classList.add("hidden");
}

function confirmarReclassificacao() {
  const id = document.getElementById("modalPacienteId").value;
  const novoRisco = document.getElementById("modalNovoRisco").value;
  const res = sistema.reclassificarPaciente(id, novoRisco);
  mostrarFeedback(res.msg, res.ok);
  fecharModalReclassificar();
  renderizarTudo();
}

function acaoCadastrarMedico(e) {
  e.preventDefault();
  const nome = document.getElementById("medNome").value;
  const reg = document.getElementById("medRegistro").value;
  const res = sistema.cadastrarMedico(nome, reg);
  mostrarFeedback(res.msg, res.ok);
  if (res.ok) {
    document.getElementById("medNome").value = "";
    document.getElementById("medRegistro").value = "";
  }
  renderizarTudo();
}

function acaoChamar() {
  const res = sistema.chamarProximo();
  mostrarFeedback(res.msg, res.ok);
  renderizarTudo();
}

function acaoConcluir(id) {
  if (!confirm(`Confirmar conclusão do atendimento do paciente #${id}?`)) return;
  const res = sistema.concluirAtendimento(id);
  mostrarFeedback(res.msg, res.ok);
  renderizarTudo();
}

function acaoDesfazer(id) {
  if (!confirm(`Desfazer chamada do paciente #${id}?`)) return;
  const res = sistema.desfazerChamada(id);
  mostrarFeedback(res.msg, res.ok);
  renderizarTudo();
}

function acaoCancelar(id) {
  if (!confirm(`Confirmar cancelamento do paciente #${id}?`)) return;
  const res = sistema.cancelarPaciente(id);
  mostrarFeedback(res.msg, res.ok);
  renderizarTudo();
}

function acaoDisp(id, disp) {
  const m = sistema.hashMedicos.buscar(Number(id));
  if (m && m.situacao === "Em atendimento" && disp === "Indisponível") {
    if (!confirm(`Médico #${m.id} está em atendimento. Marcar como Indisponível após concluir?`)) return;
  }
  const res = sistema.alterarDisponibilidadeMedico(id, disp);
  mostrarFeedback(res.msg, res.ok);
  renderizarTudo();
}

function acaoBuscarId() {
  const rawId = document.getElementById("buscaId").value;
  const id = Number(rawId);
  const box = document.getElementById("resultadoBusca");
  if (!rawId || Number.isNaN(id) || id <= 0) {
    box.textContent = "Informe um ID numérico válido.";
    return;
  }
  const p = sistema.hashPacientes.buscar(id);
  const m = sistema.hashMedicos.buscar(id);
  const partes = [];
  if (p) {
    partes.push(`Paciente #${p.id}: ${p.nome} | ${RISCO_DESCRICAO[p.risco]} | Situação: ${p.situacao}`);
  }
  if (m) {
    partes.push(`Médico #${m.id}: ${m.nome} (${m.registro}) | Situação: ${m.situacao} | Concluídas: ${m.consultasConcluidas}`);
  }
  box.textContent = partes.length ? partes.join("  ||  ") : "Nenhum registro encontrado para este ID.";
}

function acaoCarregarTeste() {
  if (!confirm("Recarregar o cenário padrão e limpar os dados atuais?")) return;
  sistema.carregarCenarioTeste();
  mostrarFeedback("Cenário padrão carregado.", true);
  renderizarTudo();
}

function acaoCasoAdverso() {
  if (!confirm("Executar simulação de caso adverso?")) return;
  sistema.simularCasoAdverso();
  mostrarFeedback("Simulação de caso adverso concluída.", true);
  renderizarTudo();
}

window.addEventListener("DOMContentLoaded", () => {
  sistema.carregarCenarioTeste();
  renderizarTudo();
});
