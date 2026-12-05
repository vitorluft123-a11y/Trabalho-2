const readline = require("readline/promises");
const { stdin: input, stdout: output } = require("process");

class ConsoleInterface {
  constructor(system) {
    this.system = system;
    this.rl = readline.createInterface({ input, output });
  }

  async start() {
    console.log("=== SISTEMA DE ESTACIONAMENTO - FASE 2 ===");

    let running = true;
    while (running) {
      this.printMenu();
      const option = (await this.rl.question("Escolha uma opção: ")).trim();

      try {
        switch (option) {
          case "1":
            await this.handleCadastrarCliente();
            break;
          case "2":
            await this.handleBloqueio();
            break;
          case "3":
            await this.handleEntrada();
            break;
          case "4":
            await this.handleSaida();
            break;
          case "5":
            await this.handleRelatorios();
            break;
          case "6":
            this.system.save();
            console.log("Dados salvos nos arquivos CSV com sucesso.");
            break;
          case "0":
            this.system.save();
            console.log("Dados salvos. Encerrando sistema...");
            running = false;
            break;
          default:
            console.log("Opção inválida.");
        }
      } catch (err) {
        console.log(`Erro: ${err.message}`);
      }
    }

    this.rl.close();
  }

  printMenu() {
    console.log("\n--- MENU PRINCIPAL ---");
    console.log("1. Cadastrar cliente e veículos");
    console.log("2. Bloquear / Desbloquear cliente");
    console.log("3. Registrar entrada de veículo");
    console.log("4. Registrar saída de veículo");
    console.log("5. Consultas e relatórios gerenciais");
    console.log("6. Salvar dados em CSV agora");
    console.log("0. Salvar e sair");
  }

  async handleCadastrarCliente() {
    const nome = await this.rl.question("Nome do cliente: ");
    const categoria = await this.rl.question(
      "Categoria (Mensalista / VIP): "
    );
    const placasInput = await this.rl.question(
      "Placas separadas por vírgula (ex: ABC1D23, XYZ9A87): "
    );
    const placas = placasInput.split(",");

    const cliente = this.system.cadastrarCliente({ nome, categoria, placas });
    console.log(
      `Cliente cadastrado: [${cliente.id}] ${cliente.nome} | Placas: ${Array.from(
        cliente.placas
      ).join(", ")}`
    );
  }

  async handleBloqueio() {
    const id = await this.rl.question("ID do cliente (ex: C001): ");
    const acao = (
      await this.rl.question("Bloquear (B) ou Desbloquear (D)? ")
    )
      .trim()
      .toUpperCase();

    if (acao === "B") {
      const motivo = await this.rl.question("Motivo do bloqueio: ");
      const c = this.system.alterarBloqueioCliente(id, true, motivo);
      console.log(`Cliente ${c.nome} BLOQUEADO (${c.motivoBloqueio}).`);
    } else if (acao === "D") {
      const c = this.system.alterarBloqueioCliente(id, false, "");
      console.log(`Cliente ${c.nome} DESBLOQUEADO.`);
    } else {
      console.log("Ação inválida.");
    }
  }

  async handleEntrada() {
    const placa = await this.rl.question("Placa do veículo: ");
    const dataHora = await this.rl.question(
      "Data/hora ISO (vazio para agora, ex: 2026-11-26T18:00:00): "
    );
    const reg = this.system.registrarEntrada(placa, dataHora.trim() || null);
    console.log(
      `Entrada registrada: [${reg.id}] Placa ${reg.placa} | Categoria: ${reg.categoria} | Entrada: ${reg.entrada}`
    );
  }

  async handleSaida() {
    const placa = await this.rl.question("Placa do veículo: ");
    const dataHora = await this.rl.question(
      "Data/hora ISO (vazio para agora, ex: 2026-11-26T20:00:00): "
    );
    const reg = this.system.registrarSaida(placa, dataHora.trim() || null);
    console.log(
      `Saída registrada: [${reg.id}] Placa ${reg.placa} | Saída: ${reg.saida} | Valor: R$ ${reg.valor.toFixed(
        2
      )}`
    );
  }

  async handleRelatorios() {
    console.log("\n--- RELATÓRIOS GERENCIAIS ---");
    console.log("1. Valor total arrecadado (período e/ou categoria)");
    console.log("2. Situação de um cliente cadastrado");
    console.log("3. Registros de cliente cadastrado por período");
    console.log("4. Registros de cliente não cadastrado por período");
    console.log("5. Clientes impedidos de entrar");
    console.log("6. Top 10 clientes mais frequentes do ano");

    const sub = (await this.rl.question("Escolha o relatório: ")).trim();

    switch (sub) {
      case "1": {
        const inicio = (await this.rl.question("Data inicial (ou vazio): ")).trim() || null;
        const fim = (await this.rl.question("Data final (ou vazio): ")).trim() || null;
        const categoria = (await this.rl.question("Categoria (ou vazio): ")).trim() || null;
        const res = this.system.relatorioArrecadacao({ inicio, fim, categoria });
        console.log(`Total arrecadado: R$ ${res.total.toFixed(2)}`);
        console.log("Por categoria:", res.porCategoria);
        break;
      }
      case "2": {
        const id = await this.rl.question("ID do cliente: ");
        console.log(this.system.relatorioSituacaoCliente(id));
        break;
      }
      case "3": {
        const id = await this.rl.question("ID do cliente: ");
        const inicio = (await this.rl.question("Data inicial (ou vazio): ")).trim() || null;
        const fim = (await this.rl.question("Data final (ou vazio): ")).trim() || null;
        console.table(this.system.relatorioRegistrosClientePeriodo(id, inicio, fim));
        break;
      }
      case "4": {
        const inicio = (await this.rl.question("Data inicial (ou vazio): ")).trim() || null;
        const fim = (await this.rl.question("Data final (ou vazio): ")).trim() || null;
        console.table(this.system.relatorioRegistrosNaoCadastradosPeriodo(inicio, fim));
        break;
      }
      case "5": {
        const impedidos = this.system.relatorioClientesImpedidos();
        if (impedidos.length === 0) {
          console.log("Nenhum cliente bloqueado no momento.");
        } else {
          console.table(impedidos);
        }
        break;
      }
      case "6": {
        const anoInput = (await this.rl.question("Ano (vazio para atual): ")).trim();
        const ano = anoInput ? Number(anoInput) : new Date().getFullYear();
        console.table(this.system.relatorioTop10ClientesAno(ano));
        break;
      }
      default:
        console.log("Relatório inválido.");
    }
  }
}

module.exports = ConsoleInterface;
