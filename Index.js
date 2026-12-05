const path = require("path");
const CsvRepository = require("./src/CsvRepository");
const ParkingSystem = require("./src/ParkingSystem");
const ConsoleInterface = require("./src/ConsoleInterface");

async function main() {
  const dataDir = path.join(__dirname, "data");
  const repository = new CsvRepository(dataDir);
  const system = new ParkingSystem(repository, 8.0); // R$ 8,00/hora para avulsos
  const ui = new ConsoleInterface(system);

  await ui.start();
}

main();
