import { SERVER_URL } from "./const";
import { ID } from "./env";
import { BitConnection, Door, RoomBit } from "./types";

export const register = async ({
  name,
  pl,
  email,
}: {
  name: string;
  pl: string;
  email: string;
}) => {
  const response = await fetch(`${SERVER_URL}/register`, {
    method: "POST",
    body: JSON.stringify({
      name,
      pl,
      email,
    }),
  });

  return response.json();
};

export const select = async ({ problem }: { problem: string }) => {
  const response = await fetch(`${SERVER_URL}/select`, {
    method: "POST",
    body: JSON.stringify({ id: ID, problemName: problem }),
  });

  if (!response.ok) {
    throw new Error(response.statusText);
  }

  return response.json();
};

let myCount = 0;

export type BitCombination = BitConnection[];

let combinationHistory: BitCombination[] = [];

export const getCombinationHistory = () => {
  return combinationHistory;
};

const removeBrackets = (walk: string) => {
  let res = "";
  for (let i = 0; i < walk.length; i++) {
    if (walk[i] === "[") {
      i += 2;
    }
    if (walk[i] !== "]") {
      res += walk[i];
    }
  }
  return res;
};

export const exploreWalks = async (walks: string[]) => {
  console.log("exploreWalks", JSON.stringify(walks, null, 2));
  const { error, results: plans } = await explore({
    plans: walks,
  });

  // console.log(JSON.stringify(plans, null, 2));

  const combined: {
    fromBits: RoomBit;
    door: RoomBit;
    toBits: RoomBit;
  }[][] = [];
  for (const [planIndex, walkStr] of walks.entries()) {
    const plan = plans[planIndex];

    const walk = removeBrackets(walkStr).split("").map(Number) as Door[];
    let combinedRow: {
      fromBits: RoomBit;
      door: RoomBit;
      toBits: RoomBit;
    }[] = [];
    for (let i = 0; i < walk.length; i++) {
      const row = {
        fromBits: plan[i],
        door: walk[i],
        toBits: plan[i + 1],
      };
      combinedRow.push(row);
    }
    combined.push(combinedRow);
  }

  combinationHistory.push(...combined);
  return combined;
};

export const explore = async ({ plans }: { plans: string[] }) => {
  const response = await fetch(`${SERVER_URL}/explore`, {
    method: "POST",
    body: JSON.stringify({ id: ID, plans }),
  });

  if (!response.ok) {
    console.error(response.statusText, await response.text());
    throw new Error(response.statusText);
  }
  const json = await response.json();
  myCount += 1 + plans.length;
  console.log("query", myCount, json.queryCount);
  // console.log(JSON.stringify(json, null, 2));
  return json as Promise<{
    error: string | null;
    results: number[][];
  }>;
};

export const guess = async ({
  map,
}: {
  map: {
    rooms: number[]; // 2-bit integers read for each room
    startingRoom: number;
    connections: {
      from: {
        room: number;
        door: number; // 0-5
      };
      to: {
        room: number;
        door: number;
      };
    }[];
  };
}) => {
  console.log("map", JSON.stringify(map, null, 2));
  const response = await fetch(`${SERVER_URL}/guess`, {
    method: "POST",
    body: JSON.stringify({ id: ID, map }),
  });

  if (!response.ok) {
    console.error(response.statusText, await response.text());
    throw new Error(response.statusText);
  }
  const json = await response.json();
  console.log(json);
  return json;
};
