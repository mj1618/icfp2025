import assert from "assert";
import fs from "fs";
import { exploreWalks, select } from "../api";
import {
  BitConnection,
  CompleteConnection,
  PartialConnection,
  RoomObj,
} from "../types";
import {
  deepEquals,
  random,
  range,
  StringifiedKeySet,
  walksAlign,
} from "../util";
import { completeAfterFindingAllConnections, testCalc } from "./final-calc";

let roomSize: number = -1;

let startingRoomDefiningConns: BitConnection[] = [];
let originalRoomSize: number;
let tries = {
  primus: 1,
  secundius: 5,
  tertius: 6,
  quartus: 12,
  quintus: 20,
  aleph: 20,
  beth: 10,
};

let problem = "primus" as "primus" | "secundius" | "tertius";
const bitsRange = () => range(0, roomSize - 1);
const doorsRange = () => range(0, 5);
const roomsRange = () => range(0, roomSize - 1);

const readFromFiles = false;

let connections = new StringifiedKeySet<PartialConnection>();
let allConnections = new StringifiedKeySet<PartialConnection>();

let resultSet = new StringifiedKeySet<CompleteConnection>();
let allResultSet = new StringifiedKeySet<CompleteConnection>();
let allCombined = new StringifiedKeySet<BitConnection[][]>();

const rooms: RoomObj[] = [];

const seeds = new Array(31 * 6).fill(0).map(() => random(0, 1000000));

const loadUniqueWalks = async () => {
  if (fs.existsSync("combs.json") && readFromFiles) {
    return JSON.parse(fs.readFileSync("combs.json", "utf8"));
  }
  let uniqueWalks = [] as string[];
  for (let i = 0; i < tries[problem]; i++) {
    uniqueWalks.push(
      range(0, 6 * roomSize - 1 - 10)
        .map((x) => random(0, 5).toString())
        .join("")
    );
  }

  const combined = await exploreWalks(uniqueWalks);
  const combs = uniqueWalks.map((w, i) => ({
    walk: w,
    combined: combined[i],
  }));

  fs.writeFileSync("combs.json", JSON.stringify(combs, null, 2));
  return combs;
};

const getUniqueWalkResponse = (
  combs: { walk: string; combined: BitConnection[] }[]
) => {
  for (let i = 0; i < Math.pow(6, 5); i++) {
    let responses = [] as BitConnection[][];
    let uniqueWalks = [] as BitConnection[][];
    const base6 = i.toString(6).split("").reverse();
    const walk = base6.map((x) => parseInt(x));

    for (const comb of combs) {
      for (let i = 0; i < comb.combined.length; i++) {
        let found = true;
        for (let j = 0; j < walk.length; j++) {
          if (
            i + j >= comb.combined.length ||
            comb.combined[i + j].door !== walk[j]
          ) {
            found = false;
            break;
          }
        }
        if (found) {
          const part = comb.combined.slice(i, i + walk.length);
          if (!responses.some((r) => deepEquals(r, part))) {
            responses.push(part);
            uniqueWalks.push(comb.combined.slice(0, i));
          }
        }
      }
    }

    assert(responses.length <= roomSize, "invalid responses length");

    console.log(responses.length, base6);
    if (responses.length === roomSize) {
      return { responses, uniqueWalks, base6 };
    }
  }
  throw new Error("couldn't find unique walk response");
  // return responses;
};

const exploreStartingRoom = async (rs: {
  responses: BitConnection[][];
  uniqueWalks: BitConnection[][];
  base6: string[];
}) => {
  const walk = rs.base6.join("");
  let combined: BitConnection[][];
  if (fs.existsSync("combs3.json") && readFromFiles) {
    combined = JSON.parse(fs.readFileSync("combs3.json", "utf8"));
  } else {
    combined = await exploreWalks([walk]);
    fs.writeFileSync("combs3.json", JSON.stringify(combined, null, 2));
  }
  return getStartingRoom(rs, combined[0]);
};

export const findMissingConnection = (connections: PartialConnection[]) => {
  for (const room of roomsRange()) {
    for (const door of doorsRange()) {
      if (!connections.some((c) => c.from === room && c.door === door)) {
        return {
          room,
          door,
        };
      }
    }
  }
};

const navigate = (
  walk: string,
  uniqueWalkLinks: {
    from: number;
    to: number;
  }[],
  rs: {
    responses: BitConnection[][];
    uniqueWalks: BitConnection[][];
    base6: string[];
  },
  startingRoom: number,
  fromRoom: number,
  connections: PartialConnection[]
) => {
  if (walk === "") {
    return fromRoom;
  }
  let curr = fromRoom;
  for (let i = 0; i < walk.length; i++) {
    const door = walk[i];
    if (door === ">") {
      if (!uniqueWalkLinks) {
        console.log("couldn't find link", walk);
        throw new Error("couldn't find link");
      }
      if (uniqueWalkLinks.some((link) => link.from === curr)) {
        curr = uniqueWalkLinks.find((link) => link.from === curr)!.to;
        continue;
      } else {
        console.log("couldn't find link", walk);
        throw new Error("couldn't find link");
      }
    }

    const conn = connections.find(
      (c) => c.from === curr && c.door.toString() === door
    );
    if (!conn) {
      console.log("[navigate] no connection for", curr, door);
      return undefined;
    }
    curr = conn.to;
  }
  // console.log("[navigate] returning", curr);
  return curr;
};

const allRoutesFromRoom = (
  rs: {
    responses: BitConnection[][];
    uniqueWalks: BitConnection[][];
    base6: string[];
  },
  connections: PartialConnection[],
  startingRoom: number,
  fromRoom: number
) => {
  let seen = new Set<string>();
  let results: { curr: number; walk: string }[] = [];
  let q: { curr: number; walk: string }[] = [{ curr: fromRoom, walk: "" }];
  const usedConns = [];
  console.log(connections.length);
  while (q.length > 0) {
    console.log(q);
    const { curr, walk } = q.pop()!;
    if (seen.has(curr.toString())) {
      results.push({ curr, walk });
      continue;
    }
    seen.add(curr.toString());
    const cs = connections.filter((c) => c.from === curr);
    for (const c of cs) {
      usedConns.push(c);
      q.push({
        curr: c.to,
        walk: walk + c.door,
      });
    }
  }

  return results;
};

const allRoutesToRoomFromConnections = (
  rs: {
    responses: BitConnection[][];
    uniqueWalks: BitConnection[][];
    base6: string[];
  },
  connections: PartialConnection[],
  startingRoom: number,
  fromRoom: number,
  targetRoom: number
) => {
  if (targetRoom === startingRoom) {
    return [{ curr: fromRoom, walk: "" }];
  }

  let seen = new Set<number>();
  let q: { curr: number; walk: string }[] = doorsRange().map((door) => ({
    curr: fromRoom,
    walk: door.toString(),
  }));

  let results: { curr: number; walk: string }[] = [];

  while (q.length > 0) {
    // console.log(q);
    const { curr, walk } = q.pop()!;
    if (curr === targetRoom) {
      results.push({ curr, walk });
      continue;
    }
    seen.add(curr);
    // console.log("[navigate]", { curr, walk });
    const toRoom = navigate(walk, [], rs, startingRoom, fromRoom, connections);
    if (toRoom == null) {
      console.log("[navigate] no toRoom", curr, walk);
      continue;
    }
    if (seen.has(toRoom)) {
      continue;
    }
    for (const door of doorsRange()) {
      q.push({ curr: toRoom, walk: walk + door.toString() });
    }
  }
  return results;
};

const routeToRoomFromConnections = (
  rs: {
    responses: BitConnection[][];
    uniqueWalks: BitConnection[][];
    base6: string[];
  },
  connections: PartialConnection[],
  startingRoom: number,
  fromRoom: number,
  targetRoom: number
) => {
  let seen = new Set<number>();
  let q: { prevRoom: number; walk: string }[] = doorsRange().map((door) => ({
    prevRoom: fromRoom,
    walk: door.toString(),
  }));

  while (q.length > 0) {
    // console.log(q);
    const { prevRoom, walk } = q.pop()!;
    seen.add(prevRoom);

    // console.log("[navigate]", { curr, walk });
    const toRoom = navigate(walk, [], rs, startingRoom, fromRoom, connections);
    if (toRoom == null) {
      console.log("[navigate] no toRoom", prevRoom, walk);
      continue;
    }
    if (toRoom === targetRoom) {
      return walk;
    }

    if (seen.has(toRoom)) {
      continue;
    }

    for (const door of doorsRange()) {
      q.push({ prevRoom: toRoom, walk: walk + door.toString() });
    }
  }
  return undefined;
};

const routeToRoom = (
  rs: {
    responses: BitConnection[][];
    uniqueWalks: BitConnection[][];
    base6: string[];
  },
  connections: PartialConnection[],
  uniqueWalkLinks: {
    from: number;
    to: number;
  }[],
  startingRoom: number,
  missing: { room: number; door: number }
) => {
  if (missing.room === startingRoom) {
    return "";
  }

  let seen = new Set<number>();
  let q: string[] = doorsRange().map((door) => door.toString());

  while (q.length > 0) {
    const curr = q.pop()!;
    const toRoom = navigate(
      curr,
      uniqueWalkLinks,
      rs,
      startingRoom,
      startingRoom,
      connections
    );
    if (!toRoom) {
      continue;
    }
    if (toRoom === missing.room) {
      return curr;
    }
    if (seen.has(toRoom)) {
      continue;
    }
    seen.add(toRoom);
    for (const door of doorsRange()) {
      q.push(curr + door.toString());
    }
    if (uniqueWalkLinks.some((link) => link.from === toRoom)) {
      q.push(curr + ">");
    }
  }
  return undefined;
};

const generateStartingConnections = async (
  rs: {
    responses: BitConnection[][];
    uniqueWalks: BitConnection[][];
    base6: string[];
  },
  uniqueWalkLinks: {
    from: number;
    to: number;
  }[],
  startingRoom: number
) => {
  const connections = [] as PartialConnection[];
  let tries = 0;
  while (connections.length < roomSize * 6) {
    console.log("finding conns", connections.length);

    const missing = findMissingConnection(connections)!;
    const route = routeToRoom(
      rs,
      connections,
      uniqueWalkLinks,
      startingRoom,
      missing
    );
    const realRoute = route?.replaceAll(">", rs.base6.join("")) ?? "";

    let walk = realRoute;
    let currentRoom =
      route != null
        ? navigate(
            realRoute,
            uniqueWalkLinks,
            rs,
            startingRoom,
            startingRoom,
            connections
          )!
        : startingRoom;

    while (walk.length < roomSize * 6) {
      walk += random(0, 5).toString() + rs.base6.join("");
    }
    const combs = await exploreWalks([walk.slice(0, roomSize * 6 - 2)]);

    let comb = combs[0].slice((realRoute ?? "").length);
    while (true) {
      // console.log("comb!", comb, "base6", rs.base6.join(""));
      const doorEntry = comb[0];
      if (!doorEntry) {
        console.log("no door entry");
        break;
      }
      comb = comb.slice(1);
      const uniqueWalk = comb.slice(0, rs.base6.length);
      if (uniqueWalk.length !== rs.base6.length) {
        console.log(
          "unique walk length incorrect",
          uniqueWalk.length,
          rs.base6.length
        );
        break;
      }
      comb = comb.slice(rs.base6.length);
      const nextRoom = rs.responses.findIndex(
        (r) =>
          r[0].fromBits === uniqueWalk[0].fromBits && walksAlign(uniqueWalk, r)
      );
      if (nextRoom === -1) {
        console.log("can't find room");
        // throw new Error("can't find room");
        return connections;
      }

      const conn = {
        from: currentRoom,
        door: doorEntry.door,
        to: nextRoom,
      };
      console.log("checking if add conn,", conn, connections);
      if (
        !connections.some((x) => x.from === conn.from && x.door === conn.door)
      ) {
        console.log("adding con");
        connections.push(conn);
      }

      const candidateRoom = uniqueWalkLinks.find(
        (link) => link.from === nextRoom
      )?.to;
      if (!candidateRoom) {
        console.log("couldn't find candidate room", {
          nextRoom,
        });
        return connections;
      }
      currentRoom = candidateRoom;
    }
    console.log("conns", connections.length);

    if (tries++ > 0) {
      return connections;
    }
  }

  return connections;
};

const getStartingRoom = (
  rs: {
    responses: BitConnection[][];
    uniqueWalks: BitConnection[][];
    base6: string[];
  },
  combined: BitConnection[]
) => {
  const startingWalk = combined;
  assert(
    startingWalk.length === rs.base6.length,
    "invalid starting walk length"
  );
  const startingRoom = rs.responses.findIndex(
    (r) =>
      r[0].fromBits === startingWalk[0].fromBits &&
      r[0].fromBits === 0 &&
      r.length === startingWalk.length &&
      walksAlign(startingWalk, r)
  );
  if (startingRoom === -1) {
    console.log("couldn't find starting room", {
      startingWalk,
    });
    throw new Error("couldn't find starting room");
  }
  return startingRoom;
};

export const generateConnections = (
  rs: {
    responses: BitConnection[][];
    uniqueWalks: BitConnection[][];
    base6: string[];
  },
  combined: BitConnection[][],
  existingConnections: PartialConnection[]
) => {
  const connections = [] as PartialConnection[];

  let combI = 1;
  for (let walkI = 0; walkI < rs.uniqueWalks.length; walkI++) {
    const walk = rs.uniqueWalks[walkI];
    for (const door of doorsRange()) {
      if (
        existingConnections.some((x) => x.from === walkI && x.door === door)
      ) {
        continue;
      }
      const combinedRow = combined[combI++];
      assert(
        combinedRow.length === walk.length + 1 + rs.base6.length,
        "invalid combined row length"
      );
      const destBits = combinedRow[walk.length].toBits;

      const nextRoom = rs.responses.findIndex(
        (r) =>
          r[0].fromBits === destBits &&
          walksAlign(combinedRow.slice(walk.length + 1), r)
      );
      if (nextRoom === -1) {
        console.log("couldn't find next room", {
          walk,
          door,
          destBits,
        });
        throw new Error("couldn't find next room");
      }
      connections.push({
        from: walkI,
        door,
        to: nextRoom,
      });
    }
  }

  console.log(connections.length);
  // assert(connections.length === roomSize * 6, "invalid room size");
  return connections;
};

const repeat = <T>(obj: T, n: number) => {
  return Array.from({ length: n }, () => obj);
};

const connectRoomsToPostUniqueWalk = async (rs: {
  responses: BitConnection[][];
  uniqueWalks: BitConnection[][];
  base6: string[];
}) => {
  const uniqueWalkLinks: {
    from: number;
    to: number;
  }[] = [];

  const nTries = rs.uniqueWalks.length;

  let walks: string[] = [];
  for (let i = 0; i < nTries; i++) {
    const walk =
      rs.uniqueWalks[i].map((w) => w.door).join("") +
      repeat(rs.base6.join(""), 1000).join("");
    console.log("walk", walk);
    walks.push(walk.slice(0, roomSize * 6));
  }
  const combs = await exploreWalks(walks);

  for (let i = 0; i < nTries; i++) {
    if (uniqueWalkLinks.length === roomSize) {
      console.log("finished early!", uniqueWalkLinks, i);
      // process.exit(0);
    }

    const walk = walks[i];
    const initialWalk = rs.uniqueWalks[i];

    let comb = combs[i].slice(initialWalk.length);

    while (comb.length > 2 * rs.base6.length) {
      const currRoom = rs.responses.findIndex(
        (r) =>
          r[0].fromBits === comb[0].fromBits &&
          walksAlign(comb.slice(0, rs.base6.length), r)
      );
      comb = comb.slice(rs.base6.length);
      const nextRoom = rs.responses.findIndex(
        (r) =>
          r[0].fromBits === comb[0].fromBits &&
          walksAlign(comb.slice(0, rs.base6.length), r)
      );
      if (currRoom === -1 || nextRoom === -1) {
        console.log("couldn't find next room", {
          walk,
        });
        throw new Error("couldn't find next room");
      }
      const candidate = {
        from: currRoom,
        to: nextRoom,
      };
      if (!uniqueWalkLinks.some((link) => deepEquals(link, candidate))) {
        uniqueWalkLinks.push(candidate);
      }
    }
  }

  return uniqueWalkLinks;
};
const generateWalksAllDoors = async (
  rs: {
    responses: BitConnection[][];
    uniqueWalks: BitConnection[][];
    base6: string[];
  },
  existingConnections: PartialConnection[]
) => {
  let walks: string[] = [];
  walks.push(rs.base6.join(""));
  for (const [i, walk] of rs.uniqueWalks.entries()) {
    for (const door of doorsRange()) {
      if (existingConnections.some((x) => x.from === i && x.door === door)) {
        continue;
      }
      walks.push(
        walk.map((w) => w.door).join("") + door.toString() + rs.base6.join("")
      );
    }
  }

  let combined: BitConnection[][];
  if (fs.existsSync("combs2.json") && readFromFiles) {
    combined = JSON.parse(fs.readFileSync("combs2.json", "utf8"));
  } else {
    combined = await exploreWalks(walks);
    fs.writeFileSync("combs2.json", JSON.stringify(combined, null, 2));
  }

  return combined;
};

export const main = async () => {
  problem = process.argv[2] as "primus" | "secundius" | "tertius";
  await select({ problem });

  const roomSizes = JSON.parse(
    fs.readFileSync("problems/problems.json", "utf8")
  );

  roomSize = roomSizes[problem] as number;

  const loadedWalks = await loadUniqueWalks();

  const rs = getUniqueWalkResponse(loadedWalks);

  console.log(rs.responses.length);
  assert(rs.responses.length === roomSize, "invalid room size");

  const uniqueWalkLinks = await connectRoomsToPostUniqueWalk(rs);

  const startingRoom = await exploreStartingRoom(rs);
  // const existingConnections: any = [];

  const existingConnections = await generateStartingConnections(
    rs,
    uniqueWalkLinks,
    startingRoom
  );
  // await generateStartingConnections(
  //   rs,
  //   uniqueWalkLinks,
  //   startingRoom
  // );

  // const startingRoom = getStartingRoom(rs, combined[0]);

  const combined1 = await generateWalksAllDoors(rs, existingConnections);
  const connections = generateConnections(rs, combined1, existingConnections);
  console.log("correct", connections);

  console.log("correct", connections);
  // console.log("test", testConnections);

  const roomsBits = [
    ...rs.responses.map((r) => r[0].fromBits),
    ...rs.responses.map((r) => r[0].fromBits),
  ];

  console.log(
    "found all connections",
    [...existingConnections, ...connections].length,
    existingConnections.length
  );
  const allConnections = [...existingConnections, ...connections];

  originalRoomSize = 6;
  roomSize = 12;

  let newConnections: PartialConnection[] = [];
  for (const c of allConnections) {
    newConnections.push(c);
    newConnections.push({
      from: c.from + 6,
      door: c.door,
      to: c.to + 6,
    });
  }

  while (
    testCalc(newConnections, roomSize, startingRoom, roomsBits) === false
  ) {
    for (const c of newConnections) {
      if (c.from === c.to && Math.random() < 0.5) {
        c.to = (c.to + 6) % roomSize;
      }
    }
  }

  let nTries = 0;
  let maxTries = 1;
  nTries = maxTries;

  // while (nTries++ < maxTries) {
  //   let alls = [] as {
  //     postWalk: string;
  //     preWalk: string;
  //     fullWalk: string;
  //     modRoomBitsOrig: number;
  //     modRoomBits: number;
  //     fromRoom: number;
  //   }[];
  //   let walks = [] as string[];

  //   console.log("newConnections", newConnections);

  //   for (const room of range(0, 5)) {
  //     let walk = routeToRoomFromConnections(
  //       rs,
  //       newConnections,
  //       startingRoom,
  //       startingRoom,
  //       room
  //     );

  //     if (walk == null) {
  //       console.log("couldn't find walk", room, startingRoom);
  //       continue;
  //     }

  //     for (const door1 of doorsRange()) {
  //       const postWalk = door1.toString();
  //       const fullWalk =
  //         walk + `[${((roomsBits[room] + 1) % 4).toString()}]` + postWalk;
  //       walks.push(fullWalk.slice(0, roomSize * 6 - 1));
  //       alls.push({
  //         postWalk: postWalk,
  //         preWalk: walk,
  //         fullWalk: fullWalk.slice(0, roomSize * 6 - 10),
  //         modRoomBitsOrig: roomsBits[room],
  //         modRoomBits: (roomsBits[room] + 1) % 4,
  //         fromRoom: room,
  //       });
  //     }
  //   }

  //   const combs = await exploreWalks(walks);

  //   console.log("sucess walks");

  //   for (const a of alls) {
  //     const comb = combs.shift()!; // (await exploreWalks([a.fullWalk]))[0];

  //     let currRoom = a.fromRoom;
  //     for (const [i, c] of comb.slice(a.preWalk.length).entries()) {
  //       // assert(a.postWalk.length === 2, "post walk is 2");
  //       assert(
  //         i < a.postWalk.length,
  //         "invalid index: " + i + " " + a.postWalk.length
  //       );
  //       const conn = newConnections.find(
  //         (conn) =>
  //           conn.from === currRoom && conn.door.toString() === a.postWalk[i]
  //       )!;
  //       if (!conn) {
  //         console.log(newConnections);
  //         console.log("couldn't find conn", {
  //           currRoom,
  //           door: a.postWalk[i],
  //           awalk: a.postWalk,
  //           i,
  //           comb,
  //         });
  //         throw new Error("couldn't find conn");
  //       }
  //       let foundTo = conn.to;
  //       if (
  //         a.modRoomBits !== c.toBits &&
  //         a.fromRoom === conn.to
  //       ) {
  //         console.log("fixing conn", conn);
  //         newConnections = newConnections.filter((c) => !deepEquals(c, conn));
  //         newConnections.push({
  //           from: currRoom,
  //           door: conn.door,
  //           to: (conn.to + 6) % roomSize,
  //         });
  //         foundTo = (conn.to + 6) % roomSize;

  //         const opposite = newConnections.find(
  //           (c) => c.from === (currRoom + 6) % roomSize && c.door === conn.door
  //         );
  //         if (opposite) {
  //           opposite.to = conn.to;
  //         }
  //       } else if (a.fromRoom === conn.to) {
  //         console.log("fixing conn2", conn);
  //         newConnections = newConnections.filter((c) => !deepEquals(c, conn));
  //         newConnections.push({
  //           from: currRoom,
  //           door: conn.door,
  //           to: conn.to % roomSize,
  //         });
  //         foundTo = conn.to;

  //         const opposite = newConnections.find(
  //           (c) => c.from === currRoom && c.door === conn.door
  //         );
  //         if (opposite) {
  //           opposite.to = (conn.to + 6) % roomSize;
  //         }
  //       }

  //       currRoom = foundTo;
  //       break;
  //     }
  //   }

  if (newConnections.some((c) => c.from === c.to)) {
    console.log("has loops");
  } else {
    console.log("no loops");
  }

  //   if (nTries >= maxTries) {
  //     try {
  //       const res = await completeAfterFindingAllConnections(
  //         newConnections,
  //         roomSize,
  //         startingRoom,
  //         roomsBits
  //       );

  //       if (res) {
  //         console.log("success?");
  //         process.exit(0);
  //       }
  //     } catch (e) {
  //       console.log("error", e);
  //     }
  //   }
  // }
  const res = await completeAfterFindingAllConnections(
    newConnections,
    roomSize,
    startingRoom,
    roomsBits
  );

  console.log("newConnections", newConnections);
  process.exit(1);
};

main();
