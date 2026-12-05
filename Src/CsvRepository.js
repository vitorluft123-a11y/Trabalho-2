const fs = require("fs");
const path = require("path");

class CsvRepository {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.clientesPath = path.join(dataDir, "clientes.csv");
    this.registrosPath = path.join(dataDir, "registros.csv");
  }

  ensureFiles() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    if (!fs.existsSync(this.clientesPath)) {
      fs.writeFileSync(
        this.clientesPath,
        "id,nome,categoria,bloqueado,motivoBloqueio,placas\n",
        "utf8"
      );
    }
    if (!fs.existsSync(this.registrosPath)) {
      fs.writeFileSync(
        this.registrosPath,
        "id,placa,clienteId,categoria,entrada,saida,valor\n",
        "utf8"
      );
    }
  }

  loadClientes() {
    this.ensureFiles();
    const raw = fs.readFileSync(this.clientesPath, "utf8").trim();
    if (!raw) return [];

    const lines = raw.split(/\r?\n/).slice(1);
    return lines
      .filter((line) => line.trim().length > 0)
      .map((line) => {
        const [id, nome, categoria, bloqueado, motivoBloqueio, placasRaw] =
          line.split(",");
        const placas = placasRaw
          ? placasRaw
              .split(";")
              .map((p) => p.trim().toUpperCase())
              .filter(Boolean)
          : [];

        return {
          id: id.trim(),
          nome: nome.trim(),
          categoria: categoria.trim(),
          bloqueado: bloqueado.trim().toLowerCase() === "true",
          motivoBloqueio: (motivoBloqueio || "").trim(),
          placas
        };
      });
  }

  loadRegistros() {
    this.ensureFiles();
    const raw = fs.readFileSync(this.registrosPath, "utf8").trim();
    if (!raw) return [];

    const lines = raw.split(/\r?\n/).slice(1);
    return lines
      .filter((line) => line.trim().length > 0)
      .map((line) => {
        const [id, placa, clienteId, categoria, entrada, saida, valor] =
          line.split(",");
        return {
          id: id.trim(),
          placa: placa.trim().toUpperCase(),
          clienteId: (clienteId || "").trim() || null,
          categoria: categoria.trim(),
          entrada: entrada.trim(),
          saida: (saida || "").trim() || null,
          valor: Number.parseFloat(valor || "0") || 0
        };
      });
  }

  saveAll(clientesArray, registrosArray) {
    this.ensureFiles();

    const clientesHeader = "id,nome,categoria,bloqueado,motivoBloqueio,placas";
    const clientesLines = clientesArray.map((c) => {
      const placasStr = Array.from(c.placas).join(";");
      const motivoClean = (c.motivoBloqueio || "").replace(/,/g, " ");
      return [
        c.id,
        c.nome.replace(/,/g, " "),
        c.categoria,
        c.bloqueado ? "true" : "false",
        motivoClean,
        placasStr
      ].join(",");
    });

    const registrosHeader = "id,placa,clienteId,categoria,entrada,saida,valor";
    const registrosLines = registrosArray.map((r) =>
      [
        r.id,
        r.placa,
        r.clienteId || "",
        r.categoria,
        r.entrada,
        r.saida || "",
        Number(r.valor || 0).toFixed(2)
      ].join(",")
    );

    fs.writeFileSync(
      this.clientesPath,
      [clientesHeader, ...clientesLines].join("\n") + "\n",
      "utf8"
    );
    fs.writeFileSync(
      this.registrosPath,
      [registrosHeader, ...registrosLines].join("\n") + "\n",
      "utf8"
    );
  }
}

module.exports = CsvRepository;
