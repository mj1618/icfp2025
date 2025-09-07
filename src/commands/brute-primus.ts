import assert from "assert";
import fs from "fs";
import { explore, guess, select } from "../api";
import {
  deepEquals,
  random,
  range,
  StringifiedKeySet,
  throwError,
} from "../util";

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

  let count = 0;

  const definingConnections: {
    fromBits: RoomBit;
    door: Door;
    alts: {
      walk: BitConnection[];
      toBits: RoomBit;
    }[];
  }[] = [];

  while (count < 10) {
    let uniqueWalks = [];

    uniqueWalks.push(
      range(0, maxWalk - 1)
        .map(() => random(0, 5))
        .join("")
    );
    const combined = await exploreWalks(uniqueWalks);
    for (let walkI = 0; walkI < combined[0].length; walkI++) {
      const walk = combined[0].slice(0, walkI);
      const nextConnection = combined[0][walkI];

      const currentDefiningConn = definingConnections.find(
        (d) =>
          d.fromBits === nextConnection.fromBits &&
          d.door === nextConnection.door
      );
      if (!currentDefiningConn) {
        definingConnections.push({
          fromBits: nextConnection.fromBits,
          door: nextConnection.door,
          alts: [
            {
              walk,
              toBits: nextConnection.toBits,
            },
          ],
        });
      } else {
        const foundExistingConnection = currentDefiningConn.alts.find(
          (a) => a.toBits === nextConnection.toBits
        );
        if (foundExistingConnection) {
          if (foundExistingConnection.walk.length > walk.length) {
            foundExistingConnection.walk = walk;
          }
        } else {
          currentDefiningConn.alts.push({
            walk,
            toBits: nextConnection.toBits,
          });
        }
      }
    }

    definingConnections.sort((a, b) => b.alts.length - a.alts.length);
    let roomCount = 0;
    for (const bits of bitsRange()) {
      roomCount +=
        definingConnections.find((d) => d.fromBits === bits)?.alts.length ?? 0;
    }
    if (roomCount > roomSize) {
      console.log(JSON.stringify(definingConnections, null, 2));
      throw new Error("too many defining connection rooms");
    }
    if (roomCount === roomSize) {
      break;
    }

    console.log(
      JSON.stringify(
        definingConnections.map((d) => ({
          ...d,
          alts: d.alts.map((a) => ({
            toBits: a.toBits,
          })),
        })),
        null,
        2
      )
    );

    count++;
    console.log("looping to find more dup connections", count);
    process.exit(0);
  }

  console.log(
    JSON.stringify(
      definingConnections.map((d) => ({
        ...d,
        alts: d.alts.map((a) => ({
          toBits: a.toBits,
        })),
      })),
      null,
      2
    )
  );

  let roomIndex = 0;
  for (const bits of bitsRange()) {
    const d = definingConnections.find((d) => d.fromBits === bits)!;
    for (const alt of d.alts) {
      const definingConn = {
        fromBits: d.fromBits,
        door: d.door,
        toBits: alt.toBits,
      };
      rooms.push({
        room: roomIndex++,
        bits: bits,
        isRoomBitUnique: d.alts.length === 1,
        walkBits: alt.walk,
        isStartingRoom: startingRoomDefiningConns.some((conn) =>
          deepEquals(definingConn, conn)
        ),
        definingConnections: [definingConn],
      });
    }
  }

  rooms.sort((a, b) => a.walkBits.length - b.walkBits.length);

  // simplify paths
  for (const room of rooms) {
    const walk = room.walkBits;

    for (let i = walk.length - 1; i > 0; i--) {
      const currRoom = rooms.find(
        (r) => r.isRoomBitUnique && r.bits === walk[i].fromBits
      );
      if (currRoom && currRoom.walkBits.length < i) {
        const newWalk = [...currRoom.walkBits].concat(walk.slice(i));
        console.log("found new walk for room", room.room);
        room.walkBits = newWalk;
        break;
      }
    }
  }

  rooms.forEach(printRoom);

  process.exit(0);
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
