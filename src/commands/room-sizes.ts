import fs from "fs";
import { explore, select } from "../api";
import { PROBLEMS } from "../const";

const binarySearch = async (
  isValid: (n: number) => Promise<boolean>,
  low: number,
  high: number
) => {
  // Find an upper bound where testFn(high) is false
  while (await isValid(high)) {
    low = high;
    high *= 2;
  }

  // Now testFn(low) is true, testFn(high) is false
  while (low < high - 1) {
    const mid = Math.floor((low + high) / 2);
    console.log(low, mid, high);
    if (await isValid(mid)) {
      low = mid;
    } else {
      high = mid;
    }
  }

  console.log("low", low);

  return low;
};

const main = async () => {
  const results: Record<string, number> = {};
  for (const problem of PROBLEMS) {
    await select({ problem });

    const found = await binarySearch(
      async (n) => {
        const response = await explore({
          plans: [new Array(n).fill("1").join("")],
        });
        return response.error == null;
      },
      0,
      18 * 5
    );

    results[problem] = found / 18;
  }

  console.log(results);
  fs.writeFileSync("problems/problems.json", JSON.stringify(results, null, 2));
};

main();
