import fs from "fs";
import { explore, guess, select } from "../api";
import { random, range, StringifiedKeySet, throwError } from "../util";

type Room = number;
type RoomBit = number;
type Door = number;

type UnfoundConnection = {
  type: "missing" | "unmatched";
  from: Room;
  door: Door;
};

type BitConnection = {
  fromBits: RoomBit;
  door: Door;
  toBits: RoomBit;
};

type PartialConnection = {
  from: Room;
  door: Door;
  to: Room;
};

type CompleteConnection = {
  from: {
    room: Room;
    door: Door;
  };
  to: {
    room: Room;
    door: Door;
  };
};

let roomSize: number = -1;

let startingRoomDefiningConns: BitConnection[] = [];

const bitsRange = () => range(0, Math.min(4, roomSize) - 1);
const doorsRange = () => range(0, 5);
const roomsRange = () => range(0, roomSize - 1);

let bitConnections = new StringifiedKeySet<BitConnection>();
let connections = new StringifiedKeySet<PartialConnection>();
let allConnections = new StringifiedKeySet<PartialConnection>();

let resultSet = new StringifiedKeySet<CompleteConnection>();
let allResultSet = new StringifiedKeySet<CompleteConnection>();

let allCombined: BitConnection[][] = [];

export const exploreWalks = async (walks: string[]) => {
  const { error, results: plans } = await explore({
    plans: walks,
  });

  const combined: {
    fromBits: RoomBit;
    door: RoomBit;
    toBits: RoomBit;
  }[][] = [];
  for (const [planIndex, walkStr] of walks.entries()) {
    const plan = plans[planIndex];
    const walk = walkStr.split("").map(Number) as Door[];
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
      if (i === 0) {
        startingRoomDefiningConns.push(row);
      }
    }
    combined.push(combinedRow);
  }

  allCombined.push(...combined);
  return combined;
};

type RoomObj = {
  room: Room;
  bits: RoomBit;
  isRoomBitUnique: boolean;
  isStartingRoom: boolean;
  walkBits: BitConnection[];
  definingConnections: BitConnection[];
};
const rooms: RoomObj[] = [];

const calcrooms = async (roomSize: number) => {
  const maxWalk = roomSize * 18;

  let uniqueWalks = [];

  uniqueWalks.push(
    range(0, maxWalk - 1)
      .map(() => random(0, 5))
      .join("")
  );
  const combined = await exploreWalks(uniqueWalks);
  const nConnections = roomSize * 6;

  for (let i = 0; i <= Math.pow(3, 6); i++) {
    allConnections = new StringifiedKeySet<PartialConnection>();
    connections = new StringifiedKeySet<PartialConnection>();
    resultSet = new StringifiedKeySet<CompleteConnection>();
    allResultSet = new StringifiedKeySet<CompleteConnection>();

    const base6 = i
      .toString(3)
      .padStart(6 * 6, "0")
      .split("")
      .reverse();
    // console.log(base6);
    let connSetFromDoor = new Set<string>();

    for (const conn of combined.flat()) {
      if (connSetFromDoor.has(`${conn.fromBits}-${conn.door}`)) {
        continue;
      }
      connections.add({
        from: conn.fromBits,
        door: conn.door,
        to: conn.toBits,
      });
      connSetFromDoor.add(`${conn.fromBits}-${conn.door}`);
    }
    for (const conn of connections.values()) {
      connSetFromDoor.add(`${conn.from}-${conn.door}`);
    }

    // if (i % 10_000 === 0) {
    //   console.log("i", i, connections.size());
    // }

    let index = 0;
    for (const i of range(0, roomSize - 1)) {
      for (const j of range(0, 5)) {
        if (connSetFromDoor.has(`${i}-${j}`)) {
          continue;
        }
        // console.log("adding", i, j, Number(base6[index]));
        connections.add({
          from: i,
          door: j,
          to: Number(base6[index]),
        });
        index++;
      }
    }

    // console.log("i", i, connections.size());
    // printWalkPartialConnections(connections.values());

    // calc(false);
    let unfound = calc(true);

    if (unfound.size() === 0) {
      console.log("unfound is zero");

      let pass = true;

      const allResultSetMap = new Map<string, CompleteConnection>();
      for (const conn of allResultSet.values()) {
        allResultSetMap.set(
          `${conn.from.room}-${conn.from.door}-${conn.to.room}`,
          conn
        );
      }

      for (const conn of combined.flat()) {
        const found = allResultSetMap.get(
          `${conn.fromBits}-${conn.door}-${conn.toBits}`
        );
        if (!found) {
          pass = false;
        }
      }
      if (pass) {
        console.log("success!");
        break;
      }
    }
    // process.exit(0);
  }

  const map = {
    rooms: [0, 1, 2],
    startingRoom: 0,
    connections: resultSet.values(),
  };

  await guess({
    map,
  });
};

export const printRoom = (room: RoomObj) => {
  console.log(
    `Room ${room.room} Bits:${room.bits} ${
      room.isRoomBitUnique ? "unique" : "dup"
    }`
  );
  printWalkBits(room.walkBits);

  if (!room.isRoomBitUnique) {
    console.log("Defining Connection:");
    printWalkBits(room.definingConnections);
  }

  console.log();
};

export const printWalkPartialConnections = (walkBits: PartialConnection[]) => {
  let x = [];
  for (const conn of walkBits) {
    x.push(`${conn.from}[${conn.door}] -> ${conn.to}`);
  }
  console.log(x.join("\n"));
  return x.join(`\n`);
};

export const printWalkBits = (walkBits: BitConnection[]) => {
  let x = [];
  for (const conn of walkBits) {
    x.push(`${conn.fromBits}[${conn.door}] -> ${conn.toBits}`);
  }
  console.log(x.join("\n"));
  return x.join(`\n`);
};

export const main = async () => {
  const problem = process.argv[2];
  await select({ problem });

  const roomSizes = JSON.parse(
    fs.readFileSync("problems/problems.json", "utf8")
  );

  roomSize = roomSizes[problem] as number;

  await calcrooms(roomSize);

  await completeAfterFindingAllConnections();
};

const completeAfterFindingAllConnections = async () => {
  resultSet = new StringifiedKeySet<CompleteConnection>();
  allResultSet = new StringifiedKeySet<CompleteConnection>();
  connections = new StringifiedKeySet<PartialConnection>();
  for (const conn of allConnections.values()) {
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
