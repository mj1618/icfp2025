import { explore, select } from "../api";
import { numberToBase6 } from "../util";

const main = async () => {
  // const problem = process.argv[2];

  // const response = await explore({
  //   plans: [],
  // });

  // console.log(response);
  console.log(numberToBase6(Math.pow(6, 4) - 1));
};

main();
