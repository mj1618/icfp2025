import fs from "fs";
import { select } from "../api";
import { ID } from "../env";

const main = async () => {
  const firstArg = process.argv[2];
  const response = await select({ problem: firstArg });
  console.log(response);
};

main();
