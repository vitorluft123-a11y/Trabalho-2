class ParkingSystem {
  constructor(repository, hourlyRate = 8.0) {
    this.repository = repository;
    this.hourlyRate = hourlyRate;

    // Dicionários (Map)
    this.clientesById = new Map();
    this.placaToClienteId = new Map();
    this.registrosById = new Map();
    this.patioAtivoByPlaca = new Map(); // placa -> registro de entrada aberto

    // Conjuntos (Set)
    this.placasCadastradasSet = new Set();
    this.placasBloqueadasSet = new Set();
    this.clientesBloqueadosSet = new Set();

    this.initFromStorage();
  }

  normalizePlate(plate) {
    return String(plate || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
  }

  initFromStorage() {
    const clientes = this.repository.loadClientes();
    const registros = this.repository.loadRegistros();

    for (const c of clientes) {
      const clienteObj = {
        id: c.id,
        nome: c.nome,
        categoria: c.categoria,
        bloqueado: Boolean(c.bloqueado),
        motivoBloqueio: c.motivoBloqueio || "",
        placas: new Set(c.placas.map((p) => this.normalizePlate(p)))
      };

      this.clientesById.set(clienteObj.id, clienteObj);

      if (clienteObj.bloqueado) {
        this.clientesBloqueadosSet.add(clienteObj.id);
      }

      for (const placa of clienteObj.placas) {
        if (this.placasCadastradasSet.has(placa)) {
          throw new Error(
            `Placa duplicada encontrada no CSV de clientes: ${placa}`
          );
        }
        this.placasCadastradasSet.add(placa);
        this.placaToClienteId.set(placa, clienteObj.id);

        if (clienteObj.bloqueado) {
          this.placasBloqueadasSet.add(placa);
        }
      }
    }

    for (const r of registros) {
      const placa = this.normalizePlate(r.placa);
      const regObj = {
        ...r,
        placa
      };
      this.registrosById.set(regObj.id, regObj);

      if (!regObj.saida) {
        this.patioAtivoByPlaca.set(placa, regObj);
      }
    }
  }

  save() {
    const clientesArr = Array.from(this.clientesById.values());
    const registrosArr = Array.from(this.registrosById.values());
    this.repository.saveAll(clientesArr, registrosArr);
  }

  generateId(prefix, map) {
    let counter = map.size + 1;
    let candidate = `${prefix}${String(counter).padStart(3, "0")}`;
    while (map.has(candidate)) {
      counter += 1;
      candidate = `${prefix}${String(counter).padStart(3, "0")}`;
    }
    return candidate;
  }

  cadastrarCliente({ nome, categoria, placas }) {
    if (!nome || !nome.trim()) {
      throw new Error("Nome do cliente é obrigatório.");
    }

    const placasNormalizadas = (Array.isArray(placas) ? placas : [placas])
      .map((p) => this.normalizePlate(p))
      .filter(Boolean);

    if (placasNormalizadas.length === 0) {
      throw new Error("Informe ao menos uma placa válida.");
    }

    // Verifica duplicidade no lote e no sistema usando Set
    const loteSet = new Set();
    for (const placa of placasNormalizadas) {
      if (loteSet.has(placa)) {
        throw new Error(`Placa repetida no mesmo cadastro: ${placa}`);
      }
      if (this.placasCadastradasSet.has(placa)) {
        throw new Error(`A placa ${placa} já está cadastrada no sistema.`);
      }
      loteSet.add(placa);
    }

    const id = this.generateId("C", this.clientesById);
    const cliente = {
      id,
      nome: nome.trim(),
      categoria: (categoria || "Mensalista").trim(),
      bloqueado: false,
      motivoBloqueio: "",
      placas: new Set(placasNormalizadas)
    };

    this.clientesById.set(id, cliente);
    for (const placa of cliente.placas) {
      this.placasCadastradasSet.add(placa);
      this.placaToClienteId.set(placa, id);
    }

    return cliente;
  }

  alterarBloqueioCliente(clienteId, bloquear, motivo = "") {
    const cliente = this.clientesById.get(clienteId.trim().toUpperCase());
    if (!cliente) {
      throw new Error(`Cliente ${clienteId} não encontrado.`);
    }

    cliente.bloqueado = Boolean(bloquear);
    cliente.motivoBloqueio = cliente.bloqueado
      ? motivo.trim() || "Bloqueio administrativo"
      : "";

    if (cliente.bloqueado) {
      this.clientesBloqueadosSet.add(cliente.id);
      for (const placa of cliente.placas) {
        this.placasBloqueadasSet.add(placa);
      }
    } else {
      this.clientesBloqueadosSet.delete(cliente.id);
      for (const placa of cliente.placas) {
        this.placasBloqueadasSet.delete(placa);
      }
    }

    return cliente;
  }

  registrarEntrada(placaRaw, dataHoraIso = null) {
    const placa = this.normalizePlate(placaRaw);
    if (!placa) {
      throw new Error("Placa inválida.");
    }

    if (this.patioAtivoByPlaca.has(placa)) {
      throw new Error(`Veículo de placa ${placa} já se encontra no estacionamento.`);
    }

    if (this.placasBloqueadasSet.has(placa)) {
      const cid = this.placaToClienteId.get(placa);
      const cliente = cid ? this.clientesById.get(cid) : null;
      throw new Error(
        `ENTRADA NEGADA: placa ${placa} bloqueada` +
          (cliente ? ` (Cliente: ${cliente.nome} - ${cliente.motivoBloqueio})` : "")
      );
    }

    const clienteId = this.placaToClienteId.get(placa) || null;
    const cliente = clienteId ? this.clientesById.get(clienteId) : null;

    if (cliente && this.clientesBloqueadosSet.has(cliente.id)) {
      throw new Error(
        `ENTRADA NEGADA: cliente ${cliente.nome} está bloqueado (${cliente.motivoBloqueio}).`
      );
    }

    const categoria = cliente ? cliente.categoria : "Avulso";
    const entrada = dataHoraIso || new Date().toISOString().slice(0, 19);
    const id = this.generateId("R", this.registrosById);

    const registro = {
      id,
      placa,
      clienteId,
      categoria,
      entrada,
      saida: null,
      valor: 0
    };

    this.registrosById.set(id, registro);
    this.patioAtivoByPlaca.set(placa, registro);
    return registro;
  }

  calcularCobranca(categoria, entradaIso, saidaIso) {
    if (categoria === "Mensalista" || categoria === "VIP") {
      return 0;
    }
    const inicio = new Date(entradaIso).getTime();
    const fim = new Date(saidaIso).getTime();
    if (Number.isNaN(inicio) || Number.isNaN(fim) || fim <= inicio) {
      return this.hourlyRate;
    }
    const horas = Math.ceil((fim - inicio) / (1000 * 60 * 60));
    return Number((horas * this.hourlyRate).toFixed(2));
  }

  registrarSaida(placaRaw, dataHoraIso = null) {
    const placa = this.normalizePlate(placaRaw);
    const registro = this.patioAtivoByPlaca.get(placa);
    if (!registro) {
      throw new Error(`Nenhum veículo ativo com a placa ${placa} encontrado no pátio.`);
    }

    const saida = dataHoraIso || new Date().toISOString().slice(0, 19);
    const valor = this.calcularCobranca(registro.categoria, registro.entrada, saida);

    registro.saida = saida;
    registro.valor = valor;
    this.patioAtivoByPlaca.delete(placa);

    return registro;
  }

  // --- RELATÓRIOS GERENCIAIS ---

  relatorioArrecadacao({ inicio = null, fim = null, categoria = null } = {}) {
    const dtInicio = inicio ? new Date(inicio).getTime() : -Infinity;
    const dtFim = fim ? new Date(fim).getTime() : Infinity;

    let total = 0;
    const porCategoria = new Map();

    for (const r of this.registrosById.values()) {
      if (!r.saida) continue;
      const refTime = new Date(r.saida).getTime();
      if (refTime < dtInicio || refTime > dtFim) continue;
      if (categoria && r.categoria.toLowerCase() !== categoria.toLowerCase()) {
        continue;
      }

      const val = Number(r.valor || 0);
      total += val;
      porCategoria.set(
        r.categoria,
        Number(((porCategoria.get(r.categoria) || 0) + val).toFixed(2))
      );
    }

    return {
      total: Number(total.toFixed(2)),
      porCategoria: Object.fromEntries(porCategoria)
    };
  }

  relatorioSituacaoCliente(clienteId) {
    const cliente = this.clientesById.get(clienteId.trim().toUpperCase());
    if (!cliente) {
      throw new Error(`Cliente ${clienteId} não encontrado.`);
    }

    const placas = Array.from(cliente.placas);
    const noPatio = placas.filter((p) => this.patioAtivoByPlaca.has(p));

    return {
      id: cliente.id,
      nome: cliente.nome,
      categoria: cliente.categoria,
      situacao: cliente.bloqueado ? "BLOQUEADO" : "ATIVO",
      motivoBloqueio: cliente.motivoBloqueio || "-",
      placas,
      veiculosNoPatio: noPatio
    };
  }

  relatorioRegistrosClientePeriodo(clienteId, inicio, fim) {
    const idNorm = clienteId.trim().toUpperCase();
    if (!this.clientesById.has(idNorm)) {
      throw new Error(`Cliente ${idNorm} não encontrado.`);
    }

    const dtInicio = inicio ? new Date(inicio).getTime() : -Infinity;
    const dtFim = fim ? new Date(fim).getTime() : Infinity;

    return Array.from(this.registrosById.values()).filter((r) => {
      if (r.clienteId !== idNorm) return false;
      const t = new Date(r.entrada).getTime();
      return t >= dtInicio && t <= dtFim;
    });
  }

  relatorioRegistrosNaoCadastradosPeriodo(inicio, fim) {
    const dtInicio = inicio ? new Date(inicio).getTime() : -Infinity;
    const dtFim = fim ? new Date(fim).getTime() : Infinity;

    return Array.from(this.registrosById.values()).filter((r) => {
      if (r.clienteId !== null) return false;
      const t = new Date(r.entrada).getTime();
      return t >= dtInicio && t <= dtFim;
    });
  }

  relatorioClientesImpedidos() {
    return Array.from(this.clientesBloqueadosSet)
      .map((id) => this.clientesById.get(id))
      .filter(Boolean)
      .map((c) => ({
        id: c.id,
        nome: c.nome,
        categoria: c.categoria,
        motivoBloqueio: c.motivoBloqueio,
        placasBloqueadas: Array.from(c.placas)
      }));
  }

  relatorioTop10ClientesAno(ano = new Date().getFullYear()) {
    const contagemPorCliente = new Map();

    for (const r of this.registrosById.values()) {
      if (!r.clienteId) continue;
      const dataEntrada = new Date(r.entrada);
      if (dataEntrada.getFullYear() !== Number(ano)) continue;

      contagemPorCliente.set(
        r.clienteId,
        (contagemPorCliente.get(r.clienteId) || 0) + 1
      );
    }

    return Array.from(contagemPorCliente.entries())
      .map(([clienteId, visitas]) => {
        const cliente = this.clientesById.get(clienteId);
        return {
          clienteId,
          nome: cliente ? cliente.nome : "Desconhecido",
          categoria: cliente ? cliente.categoria : "-",
          visitas
        };
      })
      .sort((a, b) => b.visitas - a.visitas)
      .slice(0, 10);
  }
}

module.exports = ParkingSystem;
