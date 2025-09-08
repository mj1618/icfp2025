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
  if (fs.existsSync("combs.json") && readFromFiles) {
    return JSON.parse(fs.readFileSync("combs.json", "utf8"));
  }
  let uniqueWalks = [];
  for (let i = 0; i < 50; i++) {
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
  for (let i = 0; i < Math.pow(6, 4); i++) {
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

const generateWalksAllDoors = async (rs: {
  responses: BitConnection[][];
  uniqueWalks: BitConnection[][];
  base6: string[];
}) => {
  let walks: string[] = [];
  walks.push(rs.base6.join(""));
  for (const walk of rs.uniqueWalks) {
    for (const door of doorsRange()) {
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
  combined: BitConnection[][]
) => {
  const connections = [] as PartialConnection[];

  let combI = 1;
  for (let walkI = 0; walkI < rs.uniqueWalks.length; walkI++) {
    const walk = rs.uniqueWalks[walkI];
    for (const door of doorsRange()) {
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
  assert(connections.length === roomSize * 6, "invalid room size");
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

  const nTries = 4; //rs.uniqueWalks.length;

  let walks: string[] = [];
  for (let i = 0; i < nTries; i++) {
    const walk =
      rs.uniqueWalks[i].map((w) => w.door).join("") +
      repeat(rs.base6.join(""), 1000).join("");
    console.log("walk", walk);
    walks.push(walk.slice(0, roomSize * 18));
  }
  const combs = await exploreWalks(walks);

  for (let i = 0; i < rs.uniqueWalks.length; i++) {
    if (uniqueWalkLinks.length === roomSize) {
      console.log("finished early!", uniqueWalkLinks, i);
      process.exit(0);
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

export const main = async () => {
  const problem = process.argv[2];
  await select({ problem });

  const roomSizes = JSON.parse(
    fs.readFileSync("problems/problems.json", "utf8")
  );

  roomSize = roomSizes[problem] as number;

  const loadedWalks = await loadUniqueWalks();

  const rs = getUniqueWalkResponse(loadedWalks);

  console.log(rs.responses.length);
  assert(rs.responses.length === roomSize, "invalid room size");

  const combined = await generateWalksAllDoors(rs);

  const startingRoom = getStartingRoom(rs, combined[0]);

  const connections = generateConnections(rs, combined);

  const roomsBits = rs.responses.map((r) => r[0].fromBits);

  await completeAfterFindingAllConnections(
    connections,
    roomSize,
    startingRoom,
    roomsBits
  );
};

main();
