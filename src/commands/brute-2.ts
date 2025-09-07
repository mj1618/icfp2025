import assert from "assert";
import fs from "fs";
import { exploreWalks, guess, select } from "../api";
import {
  BitConnection,
  CompleteConnection,
  PartialConnection,
  Room,
  RoomBit,
  RoomObj,
  UnfoundConnection,
} from "../types";
import {
  deepEquals,
  printRoom,
  printWalkBits,
  random,
  range,
  StringifiedKeySet,
  throwError,
} from "../util";

let roomSize: number = -1;

let startingRoomDefiningConns: BitConnection[] = [];

const bitsRange = () => range(0, 3);
const doorsRange = () => range(0, 5);
const roomsRange = () => range(0, roomSize - 1);

let connections = new StringifiedKeySet<PartialConnection>();
let allConnections = new StringifiedKeySet<PartialConnection>();

let resultSet = new StringifiedKeySet<CompleteConnection>();
let allResultSet = new StringifiedKeySet<CompleteConnection>();
let allCombined = new StringifiedKeySet<BitConnection[][]>();

const rooms: RoomObj[] = [];

const seeds = new Array(31 * 18).fill(0).map(() => random(0, 1000000));

const generateExtra = (n: number) => {
  return range(0, Math.min(n, 30))
    .map((_, i) => (seeds[i] % 6).toString())
    .join("");
};

const calcRoom = async (currWalk: string, loadedWalk: BitConnection[]) => {
  let currRoomBits =
    currWalk.length === 0
      ? (await exploreWalks(["0"]))[0][0].fromBits
      : loadedWalk[currWalk.length - 1].toBits;

  const maxWalk = roomSize * 18;
  let uniqueWalks = [];

  for (let i = 0; i < 6; i++) {
    uniqueWalks.push(
      currWalk + i.toString() + generateExtra(maxWalk - currWalk.length - 1)
    );
  }

  const combined = await exploreWalks(uniqueWalks);

  if (currWalk.length === 0) {
    rooms.push({
      room: 0,
      bits: currRoomBits,
      isStartingRoom: true,
      currWalk: "",
      definingWalks: combined.map((c) => c.slice(currWalk.length)),
      connections: [],
    });
    return;
  } else {
    let found = false;
    for (const room of rooms) {
      if (
        room.bits === currRoomBits &&
        combined
          .map((c) => c.slice(currWalk.length))
          .every((w) => room.definingWalks.some((rw) => walksAlign(w, rw)))
      ) {
        found = true;
        break;
      }
    }
    if (!found) {
      rooms.push({
        room: rooms.length,
        bits: currRoomBits,
        isStartingRoom: false,
        currWalk: currWalk,
        definingWalks: combined.map((c) => c.slice(currWalk.length)),
        connections: [],
      });
      return;
    }
  }

  return;
};

const walksAlign = <T>(a: T[], b: T[]) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (!deepEquals(a[i], b[i])) {
      return false;
    }
  }
  return true;
};

export const equalsSet = (
  a: StringifiedKeySet<string>,
  b: StringifiedKeySet<string>
) => {
  return (
    a.size() === b.size() &&
    Array.from(a.values()).every((value) => b.has(value))
  );
};

export const bitConnectionsToSet = (bitConnections: BitConnection[]) => {
  const x = new StringifiedKeySet<string>();
  for (const conn of bitConnections) {
    x.add(`${conn.fromBits}-${conn.door}-${conn.toBits}`);
  }
  return x;
};

const rotateArray = (arr: number[], n: number) => {
  return arr.map((x, i) => arr[(i + n) % arr.length]);
};

// const loadUniqueWalks = async () => {
//   let uniqueWalks = [];
//   for (let i = 0; i < 100; i++) {
//     uniqueWalks.push(
//       rotateArray(
//         range(0, 18 * roomSize - 1).map((x) => x % 6),
//         i
//       )
//     );
//   }
//   const combined = await exploreWalks(uniqueWalks.map((w) => w.join("")));
//   return uniqueWalks.map((w, i) => ({
//     walk: w.join(""),
//     combined: combined[i],
//   }));
// };

const loadUniqueWalks = async () => {
  let uniqueWalks = [];
  for (let i = 0; i < 20; i++) {
    uniqueWalks.push(range(0, 18 * roomSize - 1).map((x) => random(0, 5)));
  }
  const combined = await exploreWalks(uniqueWalks.map((w) => w.join("")));
  return uniqueWalks.map((w, i) => ({
    walk: w.join(""),
    combined: combined[i],
  }));
};

export const main = async () => {
  const problem = process.argv[2];
  await select({ problem });

  const roomSizes = JSON.parse(
    fs.readFileSync("problems/problems.json", "utf8")
  );

  roomSize = roomSizes[problem] as number;

  await calcRoom("", []);

  let loadedWalks: { walk: string; combined: BitConnection[] }[] = [];

  loadedWalks = await loadUniqueWalks();

  let roomPossibilities: {
    bits: RoomBit;
    walk: string;
    postCombined: BitConnection[];
  }[] = [];

  for (const loaded of loadedWalks) {
    for (let i = 1; i < Math.round(loaded.combined.length / 2); i++) {
      roomPossibilities.push({
        bits: loaded.combined[i].fromBits,
        walk: loaded.walk.slice(0, i),
        postCombined: loaded.combined.slice(i),
      });
    }
  }

  // for (const room of roomPossibilities) {
  //   const combined = await exploreWalks([room.walk]);
  //   console.log("room", room.walk, "combined", combined);
  //   assert(combined[0].length === room.walk.length, "invalid walk length");
  //   assert(
  //     combined[0][combined[0].length - 1].toBits === room.bits,
  //     "invalid bits"
  //   );
  // }

  // process.exit(0);

  let allDivergent: {
    bits: RoomBit;
    divergent: {
      bits: RoomBit;
      walk: string;
      postCombined: BitConnection[];
    }[];
  }[] = [];

  let roomsCount = 0;
  for (const bits of bitsRange()) {
    const roomPossibilitiesForBits = roomPossibilities.filter(
      (p) => p.bits === bits
    );
    let count = 0;

    for (let j = 0; j < roomPossibilitiesForBits.length; j++) {
      const dRow: {
        bits: RoomBit;
        walk: string;
        postCombined: BitConnection[];
      }[] = [roomPossibilitiesForBits[j]];
      for (let i = 0; i < roomPossibilitiesForBits.length; i++) {
        if (i === j) {
          continue;
        }
        if (
          dRow.every((test) =>
            pathsDiverge(
              roomPossibilitiesForBits[i].postCombined,
              test.postCombined
            )
          )
        ) {
          dRow.push(roomPossibilitiesForBits[i]);
        }
      }
      // count = Math.max(count, divergent.length);
      if (dRow.length > count) {
        count = dRow.length;
        allDivergent = allDivergent.filter((d) => d.bits !== bits);
        allDivergent.push({
          bits,
          divergent: dRow,
        });
      }
    }

    roomsCount += count;
  }

  console.log("found n rooms", roomsCount);

  console.log(JSON.stringify(allDivergent, null, 2));

  let room = 0;
  let rooms = [] as any;
  for (const bits of bitsRange()) {
    const d = allDivergent.find((d) => d.bits === bits)!;

    for (let dI = 0; dI < d.divergent.length; dI++) {
      const divergent = d.divergent[dI];
      const pathIdentifier = firstDiverge(
        divergent.postCombined,
        d.divergent.filter((x, i) => i !== dI).map((x) => x.postCombined)
      );

      rooms.push({
        room,
        bits,
        pathIdentifier,
        isStartingRoom: false,
        connections: [] as any[],
        // postCombined: printWalkBits(divergent.postCombined.slice(0, 10)),
        // pathIdentifierStr: printWalkBits(pathIdentifier),
        // pathIdentifierWalk: pathIdentifier.map((x) => x.door).join(""),
        getToRoomWalk: divergent.walk + "",
      });

      // testing
      // const combined = await exploreWalks([divergent.walk]);

      // assert(
      //   combined[0].length === divergent.walk.length,
      //   "invalid walk length"
      // );
      // assert(
      //   combined[0][divergent.walk.length - 1].toBits === bits,
      //   "invalid bits"
      // );

      room++;
    }
  }

  // console.log(JSON.stringify(rooms, null, 2));
  // console.log(rooms.length);

  // for (const room of rooms) {
  //   const combined = await exploreWalks([room.getToRoomWalk]);
  //   assert(
  //     combined[0].length === room.getToRoomWalk.length,
  //     "invalid walk length"
  //   );
  //   assert(
  //     combined[0][combined[0].length - 1].toBits === room.bits,
  //     "invalid bits"
  //   );
  // }

  // process.exit(0);
  if (rooms.length !== roomSize) {
    throw new Error("invalid room size");
  }

  const randWalk = range(0, 150)
    .map((_, i) => (seeds[i] % 6).toString())
    .join("");

  let walks = [] as any[];

  for (const room of rooms) {
    console.log(
      "rand walk for room",
      room.room,
      room.getToRoomWalk + " " + randWalk
    );
    walks.push(room.getToRoomWalk + randWalk);
  }

  const combined = await exploreWalks(walks);

  for (const roomI of roomsRange()) {
    const room = rooms[roomI];
    room.definingWalk = combined[roomI].slice(room.getToRoomWalk.length);

    console.log(
      "room",
      room.room,
      "bits",
      room.bits,
      "definingWalk",
      printWalkBits(room.definingWalk)
    );
  }

  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      if (walksAlign(rooms[i].definingWalk, rooms[j].definingWalk)) {
        console.log("rooms", rooms[i].room, rooms[j].room);
        throw new Error("rooms have same defining walk");
      }
    }
  }

  let calcDoorWalks = [] as any[];

  for (const roomI of roomsRange()) {
    const room = rooms[roomI];
    for (const door of doorsRange()) {
      calcDoorWalks.push(room.getToRoomWalk + door.toString() + randWalk);
    }
  }
  const calcDoorCombined = await exploreWalks(calcDoorWalks);

  let combI = 0;
  for (const roomI of roomsRange()) {
    const room = rooms[roomI];
    for (const door of doorsRange()) {
      const comb = calcDoorCombined[combI++];
      // const comb = (
      //   await exploreWalks([room.getToRoomWalk + door.toString() + randWalk])
      // )[0];
      assert(
        comb.length === room.getToRoomWalk.length + 1 + randWalk.length,
        "invalid walk length"
      );
      assert(
        comb[room.getToRoomWalk.length - 1].toBits === room.bits,
        "invalid bits"
      );
      const destRooms = rooms.filter(
        (r: any) =>
          r.bits === comb[room.getToRoomWalk.length + 1].fromBits &&
          walksAlign(r.definingWalk, comb.slice(room.getToRoomWalk.length + 1))
      );
      if (destRooms.length === 0) {
        console.log("couldn't find dest room", {
          room,
          door,
          comb: printWalkBits(comb),
        });
        throw new Error("couldn't find dest room");
      }

      if (destRooms.length > 1) {
        console.log("multiple dest rooms", {
          room,
          door,
          comb: printWalkBits(comb),
          destRooms: destRooms.map((r: any) => r.room),
        });
        throw new Error("multiple dest rooms");
      }
      const destRoom = destRooms[0];
      if (destRoom) {
        connections.add({
          from: room.room,
          door,
          to: destRoom.room,
        });

        room.connections.push({
          from: room.room,
          door,
          to: destRoom.room,
        });
      } else {
        console.log(
          JSON.stringify(
            rooms.map((r: any) => ({
              room: r.room,
              bits: r.bits,
              definingWalk: printWalkBits(r.definingWalk),
              getToRoomWalk: r.getToRoomWalk,
            })),
            null,
            2
          )
        );
        console.log("roomI", roomI);
        console.log("door", door);
        console.log(printWalkBits(comb));
        console.log(randWalk);
        throw new Error("couldn't find dest room");
      }
    }
  }

  const startingRoomWalkComb = (await exploreWalks([randWalk]))[0];
  const startingRoom = rooms.find(
    (r: any) =>
      r.bits === startingRoomWalkComb[0].fromBits &&
      walksAlign(r.definingWalk, startingRoomWalkComb)
  );
  if (!startingRoom) {
    console.log(printWalkBits(startingRoomWalkComb));
    throw new Error("couldn't find starting room");
  }

  startingRoom.isStartingRoom = true;

  await completeAfterFindingAllConnections(rooms);

  process.exit(0);

  while (rooms.length < roomSize) {
    const { walk, combined } = loadedWalks.shift()!;
    await calcRoom(walk, combined);
  }

  // rooms.map(printRoom);
  const maxWalk = roomSize * 18;

  for (const room of roomsRange()) {
    for (const door of doorsRange()) {
      const walk = rooms[room].currWalk + door.toString();

      const lastBits = (await exploreWalks([walk]))[0][walk.length - 1].toBits;

      let uniqueWalks = [];
      for (const i of doorsRange()) {
        uniqueWalks.push(
          walk + i.toString() + generateExtra(maxWalk - walk.length - 1)
        );
      }
      const combined = await exploreWalks(uniqueWalks);

      const nextRoom = rooms.find(
        (r) =>
          r.bits === lastBits &&
          combined
            .map((c) => c.slice(walk.length))
            .every((w) => r.definingWalks.some((rw) => walksAlign(w, rw)))
      );

      if (nextRoom) {
        connections.add({
          from: room,
          door,
          to: nextRoom.room,
        });
        if (!rooms[room].connections) {
          rooms[room].connections = [];
        }
        rooms[room].connections.push({
          from: room,
          door,
          to: nextRoom.room,
        });
      } else {
        rooms.map(printRoom);
        console.log("couldn't find next room", {
          room,
          door,
          lastBits,
          walk1: walk,
          walk: walk + generateExtra(maxWalk - walk.length - 1),
          combined: combined
            .map((c) => c.slice(walk.length))[0]
            .map((w) => `${w.fromBits}[${w.door}] -> ${w.toBits}`)
            .join(", "),
        });

        throw new Error("couldn't find next room");
      }
    }
  }

  assert(rooms.length === roomSize, "invalid room size");

  rooms.map(printRoom);

  await completeAfterFindingAllConnections();
};

const firstDiverge = (a: BitConnection[], lsOrig: BitConnection[][]) => {
  let ls = [...lsOrig];
  for (let i = 0; i < a.length; i++) {
    assert(
      ls.every((x) => i < x.length),
      "invalid firstDiverge index"
    );
    ls = ls.filter((x) => x[i].toBits === a[i].toBits);
    if (ls.length === 0) {
      return a.slice(0, i + 1);
    }
  }
  throw Error("diverge not found");
};

const pathsDiverge = (a: BitConnection[], b: BitConnection[]) => {
  if (a.length === 0 || b.length === 0) {
    return false;
  }
  assert(a[0].fromBits === b[0].fromBits, "starting bits differ");
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i].door !== b[i].door) {
      return false;
    }
    // assert(a[i].fromBits !== b[i].fromBits, "bits differ");
    if (a[i].toBits !== b[i].toBits) {
      return true;
    }
  }
  return false;
};

const arePathsEqual = (a: BitConnection[], b: BitConnection[]) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (deepEquals(a[i], b[i])) {
      continue;
    } else {
      return false;
    }
  }
  return true;
};

const completeAfterFindingAllConnections = async (rooms: any[]) => {
  resultSet = new StringifiedKeySet<CompleteConnection>();
  allResultSet = new StringifiedKeySet<CompleteConnection>();
  // const connections = new StringifiedKeySet<PartialConnection>();

  // for (const conn of rooms.flatMap((r) => r.connections ?? [])) {
  //   connections.add(conn);
  // }

  console.log("nc", connections.size());
  console.log(JSON.stringify(connections.values(), null, 2));

  calc(false);
  let unfound = calc(true);

  if (unfound.size() === 0) {
    console.log("unfound is zero");
  } else {
    // console.log("unfound", unfound);
    console.log("couldn't finish calculation, not enough connections", {
      unfound: unfound,
      resultSet: resultSet.size(),
      allResultSet,
      allConnections,
    });
    return;
  }

  console.log({
    resultSet,
    allResultSet,
    allConnections,
  });
  rooms.sort((a, b) => a.room - b.room);
  const map = {
    rooms: rooms.map((r) => r.bits),
    startingRoom:
      rooms.find((r) => r.isStartingRoom)?.room ??
      throwError("no starting room"),
    connections: resultSet.values(),
  };

  await guess({
    map,
  });
};

const calc = (doLoops: boolean) => {
  let unfound = new StringifiedKeySet<UnfoundConnection>();
  for (const from of roomsRange() as Room[]) {
    for (const door of doorsRange()) {
      if (
        allResultSet
          .values()
          .some((r) => r.from.room === from && r.from.door === door)
      ) {
        continue;
      }

      const fromConn = connections
        .values()
        .find((conn) => conn.from === from && conn.door === door);

      if (!fromConn) {
        unfound.add({
          type: "missing",
          from: from,
          door,
        });
      } else {
        if (fromConn.from === fromConn.to && !doLoops) {
          continue;
        } else if (fromConn.to === fromConn.from) {
          connections.delete(fromConn);
          resultSet.add({
            from: {
              room: fromConn.from,
              door: fromConn.door,
            },
            to: {
              room: fromConn.from,
              door: fromConn.door,
            },
          });
          allResultSet.add({
            from: {
              room: fromConn.from,
              door: fromConn.door,
            },
            to: {
              room: fromConn.from,
              door: fromConn.door,
            },
          });
        } else {
          let toConn = connections
            .values()
            .find(
              (conn) => conn.from === fromConn.to && conn.to === fromConn.from
            );

          if (!toConn) {
            unfound.add({
              type: "unmatched",
              from: fromConn.from,
              door: fromConn.door,
            });
          } else {
            connections.delete(fromConn);
            connections.delete(toConn);
            resultSet.add({
              from: {
                room: fromConn.from,
                door: fromConn.door,
              },
              to: {
                room: toConn.from,
                door: toConn.door,
              },
            });
            allResultSet.add({
              from: {
                room: fromConn.from,
                door: fromConn.door,
              },
              to: {
                room: toConn.from,
                door: toConn.door,
              },
            });
            allResultSet.add({
              from: {
                room: toConn.from,
                door: toConn.door,
              },
              to: {
                room: fromConn.from,
                door: fromConn.door,
              },
            });
          }
        }
      }
    }
  }
  return unfound;
};

main();
