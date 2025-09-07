import fs from "fs";
import { explore, guess, select } from "../api";
import { random, StringifiedKeySet } from "../util";

type RoomIndex = number;
type RoomBits = number;
type Door = number;

type UnfoundConnection = {
  type: "missing" | "unmatched";
  fromBits: RoomBits;
  door: Door;
};

type PartialConnection = {
  fromBits: RoomBits;
  door: Door;
  toBits: RoomBits;
};

type CompleteConnection = {
  from: {
    room: RoomIndex;
    door: Door;
  };
  to: {
    room: RoomIndex;
    door: Door;
  };
};

let connections = new StringifiedKeySet<PartialConnection>();
let allConnections = new StringifiedKeySet<PartialConnection>();

let resultSet = new StringifiedKeySet<CompleteConnection>();
let allResultSet = new StringifiedKeySet<CompleteConnection>();

const hasConnection = (roomBits: RoomBits, door: Door) => {
  return allConnections
    .values()
    .some((c) => c.fromBits === roomBits && c.door === door);
};

const getConnection = (roomBits: RoomBits, door: Door) => {
  return allConnections
    .values()
    .find((c) => c.fromBits === roomBits && c.door === door);
};

const getResult = (roomBits: RoomBits, door: Door) => {
  return allResultSet
    .values()
    .find((r) => r.from.room === roomBits && r.from.door == door);
};

const generateWalks = async (
  roomSize: number,
  unfound: StringifiedKeySet<UnfoundConnection>
) => {
  console.log({
    resultSet,
    allResultSet,
    allConnections,
    unfound,
  });

  let walks: string[] = [];

  for (const unfoundConn of unfound
    .values()
    .filter((conn) => conn.type === "missing")) {
    let paths: [RoomBits, Door[]][] = [[0, []]];
    let found = false;
    while (paths.length > 0 && !found) {
      const [lastRoom, path] = paths.shift()!;

      if (lastRoom === unfoundConn.fromBits) {
        walks.push(path.concat(unfoundConn.door).join(""));
        console.log("found", unfoundConn);
        found = true;
        break;
      }

      const allDoors = range(0, 5);
      for (const door of allDoors) {
        if (hasConnection(lastRoom, door)) {
          const toRoom = getConnection(lastRoom, door)!.toBits;
          paths.push([toRoom, path.concat(door)]);
        }
      }
    }
  }

  console.log({
    allConnections,
    unfound,
    walks,
  });

  await exploreWalks(roomSize, walks);
};

// const maxWalk = roomSize * 18;
// let walk: Door[] = [];
// let whereAmIBits = 0;
// for (let i = 0; i < maxWalk; i++) {
//   const allDoors = range(0, 5);
//   if (allDoors.some((d) => !hasConnection(whereAmIBits, d))) {
//     walk.push(allDoors.findIndex((d) => !hasConnection(whereAmIBits, d)));
//     break;
//   } else {
//     const door = random(0, 5);
//     walk.push(door);
//     whereAmIBits = getConnection(whereAmIBits, door)?.toBits!;
//   }
// }
// let randomWalk = range(0, maxWalk - walk.length - 1).map((i) => random(0, 5));

// console.log({
//   resultSet,
//   allConnections,
//   connections,
//   walk,
//   totalWalk: walk
//     .concat(randomWalk)
//     .map((d) => d.toString())
//     .join(""),
// });

// await exploreWalks(roomSize, [
//   walk
//     .concat(randomWalk)
//     .map((d) => d.toString())
//     .join(""),
// ]);
export const initialWalks = async (roomSize: number) => {
  const maxWalk = roomSize * 18;
  let uniqueWalks = [];
  uniqueWalks.push(
    range(0, maxWalk - 1)
      .map((i) => random(0, 5))
      .join("")
  );
  await exploreWalks(roomSize, uniqueWalks);
};

export const exploreWalks = async (roomSize: number, walks: string[]) => {
  const { error, results: plans } = await explore({
    plans: walks,
  });

  const combined: {
    fromBits: RoomBits;
    door: RoomBits;
    toBits: RoomBits;
  }[] = [];
  const combinedSet = new Set<string>();
  for (const [planIndex, walkStr] of walks.entries()) {
    const plan = plans[planIndex];
    const walk = walkStr.split("").map(Number) as Door[];
    for (let i = 0; i < walk.length; i++) {
      const row = {
        fromBits: plan[i],
        door: walk[i],
        toBits: plan[i + 1],
      };
      if (combinedSet.has(JSON.stringify(row))) {
        continue;
      }
      combinedSet.add(JSON.stringify(row));
      combined.push(row);
    }
  }

  console.log("combined", JSON.stringify(combined, null, 2));

  for (const conn of combined) {
    allConnections.add(conn);
  }
};

export const main = async () => {
  const problem = process.argv[2];
  await select({ problem });

  const roomSizes = JSON.parse(
    fs.readFileSync("problems/problems.json", "utf8")
  );

  const roomSize = roomSizes[problem] as number;

  await initialWalks(roomSize);

  for (let i = 0; i < Math.pow(2, roomSize * 7) - 1; i++) {
    const base6 = i
      .toString(3)
      .padStart(6 * 3, "0")
      .split("")
      .reverse();
    console.log(base6);
    for (const i of range(0, roomSize - 1)) {
      for (const j of range(0, 5)) {
        const index = i * 6 + j;
        allConnections.add({
          fromBits: i,
          door: j,
          toBits: Number(base6[index]),
        });
      }
    }

    calc(3, false);
    let unfound = calc(3, true);

    if (unfound.size() === 0) {
      console.log("unfound is zero");
    }
  }

  console.log({
    resultSet,
    allResultSet,
    allConnections,
  });

  const map = {
    rooms: range(0, roomSize - 1),
    startingRoom: 0,
    connections: resultSet.values(),
  };

  await guess({
    map,
  });
};

const calc = (roomSize: number, doLoops: boolean) => {
  let unfound = new StringifiedKeySet<UnfoundConnection>();
  for (const fromBits of range(0, roomSize - 1)) {
    for (const door of range(0, 5)) {
      if (
        allResultSet
          .values()
          .some((r) => r.from.room === fromBits && r.from.door === door)
      ) {
        continue;
      }

      const fromConn = connections
        .values()
        .find((conn) => conn.fromBits === fromBits && conn.door === door);

      if (!fromConn) {
        unfound.add({
          type: "missing",
          fromBits,
          door,
        });
      } else {
        if (fromConn.fromBits === fromConn.toBits && !doLoops) {
          continue;
        }
        let toConn = connections
          .values()
          .find(
            (conn) =>
              conn.fromBits === fromConn.toBits &&
              conn.toBits === fromConn.fromBits
          );

        if (!toConn) {
          unfound.add({
            type: "unmatched",
            fromBits: fromConn.fromBits,
            door: fromConn.door,
          });
        } else {
          connections.delete(fromConn);
          connections.delete(toConn);
          resultSet.add({
            from: {
              room: fromConn.fromBits,
              door: fromConn.door,
            },
            to: {
              room: toConn.fromBits,
              door: toConn.door,
            },
          });
          allResultSet.add({
            from: {
              room: fromConn.fromBits,
              door: fromConn.door,
            },
            to: {
              room: toConn.fromBits,
              door: toConn.door,
            },
          });
          allResultSet.add({
            from: {
              room: toConn.fromBits,
              door: toConn.door,
            },
            to: {
              room: fromConn.fromBits,
              door: fromConn.door,
            },
          });
        }
      }
    }
  }
  return unfound;
};

const deepEquals = (a: any, b: any): boolean => {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEquals(a[i], b[i])) return false;
    }
    return true;
  }

  if (typeof a === "object" && typeof b === "object") {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    for (const key of aKeys) {
      if (!b.hasOwnProperty(key)) return false;
      if (!deepEquals(a[key], b[key])) return false;
    }
    return true;
  }

  return false;
};

const range = (start: number, stop: number, step: number = 1): number[] => {
  return Array.from(
    { length: (stop - start) / step + 1 },
    (_, index) => start + index * step
  );
};

main();
