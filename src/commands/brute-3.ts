import assert from "assert";
import fs from "fs";
import { exploreWalks, guess, select } from "../api";
import {
  BitConnection,
  CompleteConnection,
  PartialConnection,
  Room,
  RoomObj,
  UnfoundConnection,
} from "../types";
import {
  deepEquals,
  printRoom,
  random,
  range,
  StringifiedKeySet,
  throwError,
} from "../util";

let roomSize: number = -1;

let startingRoomDefiningConns: BitConnection[] = [];

const bitsRange = () => range(0, roomSize - 1);
const doorsRange = () => range(0, 5);
const roomsRange = () => range(0, roomSize - 1);

let connections = new StringifiedKeySet<PartialConnection>();
let allConnections = new StringifiedKeySet<PartialConnection>();

let resultSet = new StringifiedKeySet<CompleteConnection>();
let allResultSet = new StringifiedKeySet<CompleteConnection>();
let allCombined = new StringifiedKeySet<BitConnection[][]>();

const rooms: RoomObj[] = [];

const seeds = new Array(31 * 18).fill(0).map(() => random(100, 1000000));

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

const loadUniqueWalks = async () => {
  let uniqueWalks = [];
  for (let i = 0; i < 1000; i++) {
    uniqueWalks.push(i.toString(6));
  }
  const combined = await exploreWalks(uniqueWalks);
  return uniqueWalks.map((w, i) => ({ walk: w, combined: combined[i] }));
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

  while (rooms.length < roomSize) {
    console.log("rooms.length", rooms.length);
    if (loadedWalks.length === 0) {
      loadedWalks = await loadUniqueWalks();
    }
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

const completeAfterFindingAllConnections = async () => {
  resultSet = new StringifiedKeySet<CompleteConnection>();
  allResultSet = new StringifiedKeySet<CompleteConnection>();
  const connections = new StringifiedKeySet<PartialConnection>();

  for (const conn of rooms.flatMap((r) => r.connections ?? [])) {
    connections.add(conn);
  }

  calc(false);
  let unfound = calc(true);

  if (unfound.size() === 0) {
    console.log("unfound is zero");
  } else {
    // console.log("unfound", unfound);
    console.log(
      "couldn't finish calculation, not enough connections",
      JSON.stringify(allConnections.values(), null, 2)
    );
    console.log(
      "couldn't finish calculation, not enough connections",
      JSON.stringify(unfound.values(), null, 2)
    );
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
