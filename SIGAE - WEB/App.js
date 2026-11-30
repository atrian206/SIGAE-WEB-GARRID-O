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
      hora: new Date().toLocaleTimeString("pt-BR"),
    });
  }

  cadastrarPaciente(nome, risco, chegadaCustom = null) {
    const nomeLimpo = (nome || "").trim();
    const riscoNum = Number(risco);
    if (!nomeLimpo) return { ok: false, msg: "Validação: informe o nome do paciente." };
    if (![1, 2, 3, 4, 5].includes(riscoNum)) {
      return { ok: false, msg: "Validação: classificação de risco deve ser de 1 a 5." };
    }

    const temChegadaCustom = chegadaCustom !== null && String(chegadaCustom).trim() !== "";
    if (temChegadaCustom && Number.isNaN(Number(chegadaCustom))) {
      return { ok: false, msg: "Validação: horário/ordem de chegada deve ser numérico." };
    }

    const chegada = temChegadaCustom ? Number(chegadaCustom) : Date.now();

    const paciente = {
      id: this.proximoIdPaciente++,
      nome: nomeLimpo,
      horarioChegada: chegada,
      ordemChegada: this.ordemChegadaAtual++,
      risco: riscoNum,
      situacao: "Aguardando",
      medicoId: null,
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
    if (!id || Number.isNaN(idNum) || idNum <= 0) {
      return { ok: false, msg: "Validação: informe um ID de paciente válido." };
    }
    const p = this.hashPacientes.buscar(idNum);
    if (!p) return { ok: false, msg: `Paciente #${idNum} não encontrado na Tabela Hash.` };
    if (![1, 2, 3, 4, 5].includes(riscoNum)) {
      return { ok: false, msg: "Validação: risco inválido (use 1 a 5)." };
    }
    if (p.situacao === "Concluído" || p.situacao === "Cancelado") {
      return { ok: false, msg: `Paciente #${p.id} está ${p.situacao} e não pode ser reclassificado.` };
    }

    const riscoAnterior = p.risco;
    p.risco = riscoNum;
    if (p.situacao === "Aguardando") {
      this.heapPacientes.atualizar(p);
    }

    const msg = `Paciente #${p.id} (${p.nome}) reclassificado de risco ${riscoAnterior} para ${RISCO_DESCRICAO[riscoNum]}.`;
    this.registrarLog(msg);
    return { ok: true, msg };
  }

  cadastrarMedico(nome, registro) {
    const nomeLimpo = (nome || "").trim();
    const regLimpo = (registro || "").trim();
    if (!nomeLimpo || !regLimpo) {
      return { ok: false, msg: "Validação: informe nome e registro profissional fictício do médico." };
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
        const msg = `Médico #${m.id} (${m.nome}) já está Em atendimento; permanecerá Disponível ao concluir.`;
        this.registrarLog(msg);
        return { ok: true, msg };
      }
      m.pendenteIndisponivel = false;
      m.situacao = "Disponível";
      this.heapMedicos.inserir(m);
      const msg = `Médico #${m.id} (${m.nome}) marcado como Disponível.`;
      this.registrarLog(msg);
      return { ok: true, msg };
    }

    if (novaSituacao === "Indisponível") {
      if (m.situacao === "Em atendimento") {
        m.pendenteIndisponivel = true;
        const msg = `Médico #${m.id} (${m.nome}) está Em atendimento; virará Indisponível após concluir a consulta atual.`;
        this.registrarLog(msg);
        return { ok: true, msg };
      }
      this.heapMedicos.remover(m);
      m.situacao = "Indisponível";
      const msg = `Médico #${m.id} (${m.nome}) marcado como Indisponível.`;
      this.registrarLog(msg);
      return { ok: true, msg };
    }

    return { ok: false, msg: "Situação inválida." };
  }

  chamarProximo() {
    if (this.heapPacientes.estaVazio()) {
      return { ok: false, msg: "Não há pacientes aguardando na fila de prioridade." };
    }
    if (this.heapMedicos.estaVazio()) {
      const topo = this.heapPacientes.espiarTopo();
      const msg = `Sem médico disponível no momento! Paciente #${topo.id} (${topo.nome}) permanece Aguardando.`;
      this.registrarLog(msg);
      return { ok: false, msg };
    }

    const paciente = this.heapPacientes.extrairMin();
    const medico = this.heapMedicos.extrairMin();

    paciente.situacao = "Em atendimento";
    paciente.medicoId = medico.id;
    paciente.horarioInicio = new Date().toLocaleTimeString("pt-BR");

    medico.situacao = "Em atendimento";
    medico.pacienteId = paciente.id;
    medico.ultimaAtribuicao = this.relogioAtribuicao++;

    const msg = `Chamado #${paciente.id} (${paciente.nome}, risco ${paciente.risco}) -> Médico #${medico.id} (${medico.nome}, atrib. #${medico.ultimaAtribuicao}).`;
    this.registrarLog(msg);
    return { ok: true, msg };
  }

  concluirAtendimento(pacienteId) {
    const p = this.hashPacientes.buscar(Number(pacienteId));
    if (!p || p.situacao !== "Em atendimento" || p.medicoId === null) {
      return { ok: false, msg: "Atendimento em andamento não encontrado para este paciente." };
    }

    const m = this.hashMedicos.buscar(p.medicoId);
    const nomeMedico = m ? `${m.nome} (#${m.id})` : "-";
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
    const nomeMedico = m ? `${m.nome} (#${m.id})` : "-";
    p.situacao = "Aguardando";
    p.medicoId = null;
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

    const msg = `Chamada do paciente #${p.id} (${p.nome}) desfeita (${nomeMedico} liberado sem incrementar consulta).`;
    this.registrarLog(msg);
    return { ok: true, msg };
  }

  cancelarPaciente(pacienteId) {
    const p = this.hashPacientes.buscar(Number(pacienteId));
    if (!p) return { ok: false, msg: "Paciente não encontrado." };
    if (p.situacao === "Concluído" || p.situacao === "Cancelado") {
      return { ok: false, msg: `Paciente #${p.id} já está ${p.situacao}.` };
    }

    let nomeMedico = "-";
    if (p.situacao === "Em atendimento" && p.medicoId !== null) {
      const m = this.hashMedicos.buscar(p.medicoId);
      if (m) {
        nomeMedico = `${m.nome} (#${m.id})`;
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
    this.cadastrarMedico("Dra. Camila Rocha", "CRM-001");
    this.cadastrarMedico("Dr. Rafael Costa", "CRM-002");
    this.cadastrarMedico("Dra. Beatriz Lima", "CRM-003");

    this.cadastrarPaciente("Carlos Silva", 3, 100);
    this.cadastrarPaciente("Mariana Alves", 1, 300);
    this.cadastrarPaciente("Lucas Santos", 1, 200);
    this.cadastrarPaciente("Fernanda Souza", 4, 150);
    this.registrarLog("Cenário padrão carregado: empates de risco 1 e 3 médicos com 0 atendimentos.");
  }

  simularCasoAdverso() {
    this.resetar();
    this.cadastrarMedico("Dr. Adverso 1", "CRM-A1");
    this.cadastrarMedico("Dr. Adverso 2", "CRM-A2");

    // Inserções com chegadas fora de ordem + múltiplas reclassificações
    for (let i = 1; i <= 12; i++) {
      const riscoInicial = (i % 5) + 1;
      const chegada = 1000 - i * 15;
      const res = this.cadastrarPaciente(`Paciente Caso ${i}`, riscoInicial, chegada);
      if (res.ok && i % 3 === 0) {
        this.reclassificarPaciente(res.paciente.id, 1);
      }
    }
    this.registrarLog("Caso adverso executado: 12 pacientes fora de ordem + reclassificações sucessivas sem duplicatas.");
  }
}

const sistema = new SigaeSistema();

function mostrarFeedback(texto, ok = true) {
  const el = document.getElementById("feedback");
  el.textContent = texto;
  el.className = ok ? "feedback ok" : "feedback erro";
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

  document.getElementById("painel").innerHTML = `
    <div class="card"><span>Aguardando</span><strong>${aguardando}</strong></div>
    <div class="card"><span>Em atendimento</span><strong>${emAtendimento}</strong></div>
    <div class="card"><span>Concluídos</span><strong>${concluidos}</strong></div>
    <div class="card"><span>Cancelados</span><strong>${cancelados}</strong></div>
    <div class="card"><span>Médicos disponíveis</span><strong>${medDisponiveis}</strong></div>
    <div class="card"><span>Médicos ocupados</span><strong>${medOcupados}</strong></div>
  `;

  document.getElementById("metricasEstruturas").textContent =
    `Hash Pacientes: ${sistema.hashPacientes.tamanho}/${sistema.hashPacientes.tabela.length} | ` +
    `Hash Médicos: ${sistema.hashMedicos.tamanho}/${sistema.hashMedicos.tabela.length} | ` +
    `Heap Pacientes: ${sistema.heapPacientes.tamanho} | ` +
    `Heap Médicos Disp.: ${sistema.heapMedicos.tamanho} | ` +
    `Lista Chegada: ${sistema.listaChegada.tamanho}`;

  const filaOrdenada = [...sistema.heapPacientes.heap].sort(compararPacientes);
  document.getElementById("listaPrioridade").innerHTML = filaOrdenada.length
    ? filaOrdenada
        .map(
          (p) =>
            `<li><strong>#${p.id} - ${p.nome}</strong> | ${RISCO_DESCRICAO[p.risco]} | Chegada: ${p.horarioChegada}</li>`
        )
        .join("")
    : "<li>Nenhum paciente aguardando.</li>";

  const ativos = todosPacientes.filter((p) => p.situacao === "Em atendimento");
  document.getElementById("listaAtendimentos").innerHTML = ativos.length
    ? ativos
        .map((p) => {
          const m = sistema.hashMedicos.buscar(p.medicoId);
          return `
            <li>
              <strong>#${p.id} - ${p.nome}</strong> (Risco ${p.risco}) com <strong>${m ? m.nome : "?"}</strong> (início: ${p.horarioInicio || "-"})
              <div class="acoes">
                <button onclick="acaoConcluir(${p.id})">Concluir</button>
                <button onclick="acaoDesfazer(${p.id})">Desfazer chamada</button>
                <button onclick="acaoCancelar(${p.id})">Cancelar</button>
              </div>
            </li>
          `;
        })
        .join("")
    : "<li>Nenhum atendimento em andamento.</li>";

  document.getElementById("listaMedicos").innerHTML = todosMedicos.length
    ? todosMedicos
        .map(
          (m) => `
          <li>
            <strong>#${m.id} - ${m.nome}</strong> (${m.registro}) — <span>${m.situacao}</span> | Concluídas: <strong>${m.consultasConcluidas}</strong> | Últ. atrib.: ${m.ultimaAtribuicao}
            <div class="acoes">
              <button onclick="acaoDisp(${m.id}, 'Disponível')">Disponível</button>
              <button onclick="acaoDisp(${m.id}, 'Indisponível')">Indisponível</button>
            </div>
          </li>
        `
        )
    : "<li>Nenhum médico cadastrado.</li>";

  document.getElementById("listaEncerrados").innerHTML = sistema.historicoEncerrados.length
    ? sistema.historicoEncerrados
        .map(
          (item) =>
            `<li><strong>#${item.pacienteId} - ${item.nome}</strong> | Risco ${item.risco} | <strong>${item.acao}</strong> | Médico: ${item.medicoNome} | Hora: ${item.hora}</li>`
        )
        .join("")
    : "<li>Nenhum atendimento concluído ou cancelado ainda.</li>";

  document.getElementById("listaChegada").innerHTML = todosPacientes.length
    ? todosPacientes
        .map(
          (p) =>
            `<li>#${p.id} - ${p.nome} | Chegada: ${p.horarioChegada} | ${RISCO_DESCRICAO[p.risco]} | <strong>${p.situacao}</strong></li>`
        )
        .join("")
    : "<li>Nenhum registro por chegada.</li>";

  document.getElementById("listaLogs").innerHTML = sistema.logs
    .map((l) => `<li>${l}</li>`)
    .join("");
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

function acaoReclassificar(e) {
  e.preventDefault();
  const id = document.getElementById("reclasId").value;
  const risco = document.getElementById("reclasRisco").value;
  const res = sistema.reclassificarPaciente(id, risco);
  mostrarFeedback(res.msg, res.ok);
  if (res.ok) {
    document.getElementById("reclasId").value = "";
  }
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
    if (!confirm(`Médico #${m.id} está em atendimento. Marcar para ficar Indisponível após concluir?`)) return;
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
    box.textContent = "Validação: digite um ID numérico positivo.";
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
  box.textContent = partes.length ? partes.join("  ||  ") : "Nenhum registro encontrado para esse ID.";
}

function acaoCarregarTeste() {
  if (!confirm("Recarregar o cenário de teste padrão e limpar o estado atual?")) return;
  sistema.carregarCenarioTeste();
  mostrarFeedback("Cenário de teste carregado.", true);
  renderizarTudo();
}

function acaoCasoAdverso() {
  if (!confirm("Executar simulação de caso adverso (inserções fora de ordem + reclassificações)?")) return;
  sistema.simularCasoAdverso();
  mostrarFeedback("Simulação de caso adverso concluída.", true);
  renderizarTudo();
}

window.addEventListener("DOMContentLoaded", () => {
  sistema.carregarCenarioTeste();
  renderizarTudo();
});
