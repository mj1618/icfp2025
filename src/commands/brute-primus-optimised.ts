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
import { completeAfterFindingAllConnections } from "./final-calc";

let roomSize: number = -1;

let startingRoomDefiningConns: BitConnection[] = [];

let tries = {
  primus: 1,
  secundus: 5,
  tertius: 6,
  quartus: 15,
  quintus: 20,
  aleph: 5,
  beth: 10,
};

let problem = "primus" as "primus" | "secundus" | "tertius";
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

const seeds = new Array(31 * 18).fill(0).map(() => random(0, 1000000));

const loadUniqueWalks = async () => {
  let uniqueWalks = [];
  for (let i = 0; i < tries[problem]; i++) {
    uniqueWalks.push(range(0, 18 * roomSize - 1 - 10).map((x) => random(0, 5)));
  }
  const combined = await exploreWalks(uniqueWalks.map((w) => w.join("")));
  const combs = uniqueWalks.map((w, i) => ({
    walk: w.join(""),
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
  connections: PartialConnection[]
) => {
  if (walk === "") {
    return startingRoom;
  }
  let curr = startingRoom;
  for (let i = 0; i < walk.length; i++) {
    const door = walk[i];
    if (door === ">") {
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
      return undefined;
    }
    curr = conn.to;
  }
  return curr;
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

const generateStartingConnections2 = async (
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
        ? navigate(realRoute, uniqueWalkLinks, rs, startingRoom, connections)!
        : startingRoom;

    while (walk.length < roomSize * 18) {
      walk += random(0, 5).toString() + rs.base6.join("") + rs.base6.join("");
    }
    const combs = await exploreWalks([walk.slice(0, roomSize * 18 - 2)]);

    let comb = combs[0].slice((realRoute ?? "").length);
    while (true) {
      console.log("comb!", comb, "base6", rs.base6.join(""));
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

      const candidateRoom1 = uniqueWalkLinks.find(
        (link) => link.from === nextRoom
      )?.to;
      if (!candidateRoom1) {
        console.log("couldn't find candidate room", {
          nextRoom,
        });
        return connections;
      }
      const candidateRoom2 = uniqueWalkLinks.find(
        (link) => link.from === candidateRoom1
      )?.to;
      if (!candidateRoom2) {
        console.log("couldn't find candidate room", {
          candidateRoom1,
        });
        return connections;
      }
      currentRoom = candidateRoom2;
    }
    console.log("conns", connections.length);

    if (++tries > 0) {
      return connections;
    }
  }

  return connections;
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
        ? navigate(realRoute, uniqueWalkLinks, rs, startingRoom, connections)!
        : startingRoom;

    while (walk.length < roomSize * 18) {
      walk += random(0, 5).toString() + rs.base6.join("");
    }
    const combs = await exploreWalks([walk.slice(0, roomSize * 18 - 2)]);

    let comb = combs[0].slice((realRoute ?? "").length);
    while (true) {
      console.log("comb!", comb, "base6", rs.base6.join(""));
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

    if (++tries > 0) {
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

export const generateConnections = async (
  rs: {
    responses: BitConnection[][];
    uniqueWalks: BitConnection[][];
    base6: string[];
  },
  existingConnections: PartialConnection[]
) => {
  const combined = await generateWalksAllDoors(rs, existingConnections);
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

const repeatFn = <T>(fn: () => T, n: number) => {
  return Array.from({ length: n }, fn);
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

  const conns = [] as PartialConnection[];

  const nTries = rs.uniqueWalks.length;

  let walks: string[] = [];
  for (let i = 0; i < nTries; i++) {
    const walk =
      rs.uniqueWalks[i % rs.uniqueWalks.length].map((w) => w.door).join("") +
      rs.base6.join("") +
      rs.base6.join("") +
      repeatFn(() => random(0, 5).toString() + rs.base6.join(""), 1000).join(
        ""
      );
    console.log("walk", walk);
    walks.push(walk.slice(0, roomSize * 18));
    console.log("walks trying", walks[0].length);
  }
  const combs = await exploreWalks(walks);

  for (let z = 0; z < 2; z++) {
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
        comb = comb.slice(rs.base6.length); // test link
        const nextRoom = rs.responses.findIndex(
          (r) =>
            r[0].fromBits === comb[0].fromBits &&
            walksAlign(comb.slice(0, rs.base6.length), r)
        );
        comb = comb.slice(rs.base6.length);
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

        let prevRoom = nextRoom;
        while (comb.length > rs.base6.length + 1) {
          const doorItem = comb[0];
          comb = comb.slice(1);

          if (doorItem == null) {
            console.log("no door item");
            break;
          }

          if (comb.length < rs.base6.length) {
            console.log("comb length too short", comb.length);
            break;
          }

          const nextRoom2 = rs.responses.findIndex(
            (r) =>
              r[0].fromBits === comb[0].fromBits &&
              walksAlign(comb.slice(0, rs.base6.length), r)
          );
          comb = comb.slice(rs.base6.length);
          console.log("nextRoom2", nextRoom2);
          if (uniqueWalkLinks.some((link) => link.from === prevRoom)) {
            const conn = {
              from: uniqueWalkLinks.find((link) => link.from === prevRoom)!.to,
              door: doorItem.door,
              to: nextRoom2,
            };
            if (!conns.some((c) => deepEquals(c, conn))) {
              conns.push(conn);
            }
          }
          prevRoom = nextRoom2;
        }
      }
    }
  }

  return { uniqueWalkLinks, connections: conns };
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
  problem = process.argv[2] as "primus" | "secundus" | "tertius";
  await select({ problem });

  const roomSizes = JSON.parse(
    fs.readFileSync("problems/problems.json", "utf8")
  );

  roomSize = roomSizes[problem] as number;

  const loadedWalks = await loadUniqueWalks();

  const rs = getUniqueWalkResponse(loadedWalks);

  console.log(rs.responses.length);
  assert(rs.responses.length === roomSize, "invalid room size");

  const comb = loadedWalks[0]!.combined;

  const rooms = rs.uniqueWalks.map((w) =>
    w.length > 0 ? w[w.length - 1].toBits : 0
  );

  const validConnBits = (from: number, door: number, to: number) => {
    return comb.some(
      (c) => c.fromBits === from && c.door === door && c.toBits === to
    );
  };

  const possibleTos = roomsRange()
    .map((roomI) =>
      doorsRange().map((door) =>
        roomsRange().filter((to) =>
          validConnBits(rooms[roomI], door, rooms[to])
        )
      )
    )
    .flat();

  let toggleArr = [];
  const incToggleArr = () => {
    for (let i = 0; i < toggleArr.length; i++) {
      toggleArr[i]++;
      if (toggleArr[i] === possibleTos[i].length) {
        toggleArr[i] = 0;
      } else {
        return;
      }
    }
  };
  for (const room of roomsRange()) {
    for (const door of doorsRange()) {
      toggleArr.push(0);
    }
  }

  const factorial = (n: number): number => {
    return n === 0 ? 1 : n * factorial(n - 1);
  };

  let fact = 1;
  for (const curr of possibleTos) {
    fact *= factorial(curr.length);
    console.log("fact", fact);
  }

  console.log("possibleTos", possibleTos, fact, 1);

  let count = 0;
  while (true) {
    if (count++ > fact) {
      console.log("count", count);
      break;
    }

    const conns: PartialConnection[] = [];

    for (const room of roomsRange()) {
      for (const door of doorsRange()) {
        const to = getPermutationsWithToggle(
          possibleTos[room * roomSize + door],
          toggleArr[room * roomSize + door]
        );
        conns.push({ from: room, door, to: to[0] });
      }
    }

    try {
      const res = await completeAfterFindingAllConnections(
        conns,
        roomSize,
        0,
        rooms
      );
      if (res) {
        console.log("found all connections", conns.length);
        break;
      }
    } catch (e) {}

    incToggleArr();
  }
};

function getPermutationsWithToggle<T>(arr: T[], toggle: number): T[] {
  return getPermutations(arr)[toggle % getPermutations(arr).length];
}

function getPermutations<T>(arr: T[]): T[][] {
  if (arr.length === 0) return [[]];
  const result: T[][] = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = arr.slice(0, i).concat(arr.slice(i + 1));
    for (const perm of getPermutations(rest)) {
      result.push([arr[i], ...perm]);
    }
  }
  return result;
}

main();
