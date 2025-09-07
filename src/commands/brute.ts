import assert from "assert";
import fs from "fs";
import { exploreWalks, guess, select } from "../api";
import {
  BitConnection,
  CompleteConnection,
  Door,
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

const bitsRange = () => range(0, Math.min(4, roomSize) - 1);
const doorsRange = () => range(0, 5);
const roomsRange = () => range(0, roomSize - 1);

let connections = new StringifiedKeySet<PartialConnection>();
let allConnections = new StringifiedKeySet<PartialConnection>();

let resultSet = new StringifiedKeySet<CompleteConnection>();
let allResultSet = new StringifiedKeySet<CompleteConnection>();

const rooms: RoomObj[] = [];

const calcrooms = async () => {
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

  let uniqueWalks = [];

  for (let i = 0; i < 5000; i++) {
    uniqueWalks.push(
      (i % 6).toString() +
        range(0, maxWalk - 2)
          .map(() => random(0, 5))
          .join("")
    );
  }
  const combined = await exploreWalks(uniqueWalks);
  // mark starting connections
  for (const walk of combined) {
    startingRoomDefiningConns.push(walk[0]);
  }
  for (
    let combinedIndex = 0;
    combinedIndex < combined.length;
    combinedIndex++
  ) {
    for (let walkI = 0; walkI < combined[combinedIndex].length; walkI++) {
      const walk = combined[combinedIndex].slice(0, walkI);
      const nextConnection = combined[combinedIndex][walkI];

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
  if (roomCount !== roomSize) {
    console.log("roomCount", roomCount);
    console.log("roomSize", roomSize);
    console.log(
      "definingConnections",
      JSON.stringify(definingConnections, null, 2)
    );

    rooms.forEach(printRoom);
    throw new Error("roomCount !== roomSize");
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
};

export const calcAllConnections = async () => {
  let finalWalks: string[] = [];
  for (const room of rooms) {
    for (const door of doorsRange()) {
      const walk = [...room.walkBits.map((w) => w.door), door];
      // const combined = (await exploreWalks([walk.join("")]))[0];
      finalWalks.push(walk.join(""));
    }
  }
  const finalcombined = await exploreWalks(finalWalks);

  for (const room of rooms) {
    for (const door of doorsRange()) {
      // const walk = [...room.walkBits.map((w) => w.door), door];
      // const combined = (await exploreWalks([walk.join("")]))[0];
      const walk = finalWalks.shift()!;
      const combined = finalcombined.shift()!;
      const lastBitConnection = combined[combined.length - 1];
      assert(lastBitConnection.door === door, "invalid door");
      assert(lastBitConnection.fromBits === room.bits, "invalid bits");
      const destinationRooms = rooms.filter(
        (r) => r.bits === lastBitConnection.toBits
      );
      if (destinationRooms.length === 1) {
        allConnections.add({
          from: room.room,
          door,
          to: destinationRooms[0].room,
        });
      } else {
        const walks = destinationRooms.map((r) => [
          ...walk,
          r.definingConnections[0].door,
        ]);
        let isFound = false;
        const combined = await exploreWalks(walks.map((w) => w.join("")));
        for (const w of combined) {
          const lastConn = w[w.length - 1];
          assert(
            destinationRooms.some(
              (d) => lastConn.door === d.definingConnections[0]!.door,
              "invalid door dest"
            )
          );
          assert(
            destinationRooms.some(
              (d) => lastConn.toBits === d.definingConnections[0]!.toBits,
              "invalid door dest"
            )
          );
          const found = destinationRooms.find((r) =>
            deepEquals(lastConn, r.definingConnections[0])
          );
          if (found) {
            allConnections.add({
              from: room.room,
              door,
              to: found.room,
            });
            isFound = true;
            break;
          }
        }
        if (!isFound) {
          console.log("couldn't find room conn", {
            room,
            door,
            lastBitConnection,
            walks: walks.map((w) => w.join("")),
          });
          combined.map(printWalkBits);
          throw new Error("couldn't find room conn");
        }
      }
    }
  }
};

export const main = async () => {
  const problem = process.argv[2];
  await select({ problem });

  const roomSizes = JSON.parse(
    fs.readFileSync("problems/problems.json", "utf8")
  );

  roomSize = roomSizes[problem] as number;

  await calcrooms();

  await calcAllConnections();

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
