import { guess } from "../api";
import {
  CompleteConnection,
  PartialConnection,
  Room,
  UnfoundConnection,
} from "../types";
import { range, StringifiedKeySet } from "../util";

let resultSet = new StringifiedKeySet<CompleteConnection>();
let allResultSet = new StringifiedKeySet<CompleteConnection>();
let connections = new StringifiedKeySet<PartialConnection>();
let allConnections = new StringifiedKeySet<PartialConnection>();

export const testCalc = (
  conns: PartialConnection[],
  roomSize: number,
  startingRoom: number,
  roomsBits: number[]
) => {
  resultSet = new StringifiedKeySet<CompleteConnection>();
  allResultSet = new StringifiedKeySet<CompleteConnection>();

  connections = new StringifiedKeySet<PartialConnection>();
  allConnections = new StringifiedKeySet<PartialConnection>();

  for (const conn of conns) {
    connections.add(conn);
  }

  calc(false, roomSize);
  let unfound = calc(true, roomSize);

  if (unfound.size() === 0) {
    console.log("unfound is zero");
  } else {
    console.log("unfound", unfound);
    console.log(
      "couldn't finish calculation, not enough connections",
      JSON.stringify(allConnections.values(), null, 2)
    );
    console.log(
      "couldn't finish calculation, not enough connections",
      JSON.stringify(unfound.values(), null, 2)
    );
    return false;
  }
  return true;
};
export const completeAfterFindingAllConnections = async (
  conns: PartialConnection[],
  roomSize: number,
  startingRoom: number,
  roomsBits: number[]
) => {
  resultSet = new StringifiedKeySet<CompleteConnection>();
  allResultSet = new StringifiedKeySet<CompleteConnection>();

  connections = new StringifiedKeySet<PartialConnection>();
  allConnections = new StringifiedKeySet<PartialConnection>();

  for (const conn of conns) {
    connections.add(conn);
  }

  calc(false, roomSize);
  let unfound = calc(true, roomSize);

  if (unfound.size() === 0) {
    console.log("unfound is zero");
  } else {
    console.log("unfound", unfound);
    console.log(
      "couldn't finish calculation, not enough connections",
      JSON.stringify(allConnections.values(), null, 2)
    );
    console.log(
      "couldn't finish calculation, not enough connections",
      JSON.stringify(unfound.values(), null, 2)
    );
    return false;
  }

  console.log({
    resultSet,
    allResultSet,
    allConnections,
  });

  const map = {
    rooms: roomsBits,
    startingRoom,
    connections: resultSet.values(),
  };

  const res = await guess({
    map,
  });

  return res.correct;
};

const calc = (doLoops: boolean, roomSize: number) => {
  const bitsRange = () => range(0, 3);
  const doorsRange = () => range(0, 5);
  const roomsRange = () => range(0, roomSize - 1);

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
