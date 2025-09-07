import crypto from "crypto";
import { BitConnection, RoomObj } from "./types";

export const random = (low: number, high: number): number => {
  return crypto.randomInt(low, high);
};

export const throwIfEmpty = (value: string | undefined) => {
  if (!value) {
    throw new Error("Value is empty");
  }
  return value;
};

export const numberToBase6 = (n: number) => {
  return n.toString(6);
};

export const throwError = (err: string) => {
  throw new Error(err);
};

export class StringifiedKeySet<T> {
  private map = new Map<string, T>();

  add(item: T): void {
    this.map.set(JSON.stringify(item), item);
  }

  has(item: T): boolean {
    return this.map.has(JSON.stringify(item));
  }

  delete(item: T): boolean {
    return this.map.delete(JSON.stringify(item));
  }

  size(): number {
    return this.map.size;
  }

  values(): T[] {
    return Array.from(this.map.values());
  }
}

export const deepEquals = (a: any, b: any): boolean => {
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

export const range = (
  start: number,
  stop: number,
  step: number = 1
): number[] => {
  return Array.from(
    { length: (stop - start) / step + 1 },
    (_, index) => start + index * step
  );
};

export const walksAlign = <T>(a: T[], b: T[]) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (!deepEquals(a[i], b[i])) {
      return false;
    }
  }
  return true;
};

export const printRoom = (room: RoomObj) => {
  console.log();
  console.log("--------------------------------");
  console.log();
  console.log(
    `Room ${room.room} Bits:${room.bits} ${
      room.isRoomBitUnique ? "unique" : "dup"
    } ${room.isStartingRoom ? "StartingRoom" : ""}`
  );
  console.log("currWalk", room.currWalk);
  console.log(
    "definingWalks",
    room.definingWalks.map((w) => w.map((w) => w.door).join(""))
  );
  console.log(
    "definingWalks",
    room.definingWalks.map((w) =>
      w.map((w) => `${w.fromBits}[${w.door}] -> ${w.toBits}`).join(", ")
    )
  );
  console.log(
    "connections",
    room.connections.map((c) => `${c.from}[${c.door}] -> ${c.to}`).join("\n")
  );

  console.log();
  console.log("--------------------------------");
  console.log();
};

export const printWalkBits = (walkBits: BitConnection[]) => {
  let x = [];
  for (const conn of walkBits) {
    x.push(`${conn.fromBits}[${conn.door}] -> ${conn.toBits}`);
  }
  // console.log(x.join("\n"));
  return x.join(`, `);
};

export const reverseString = (str: string) => {
  return str.split("").reverse().join("");
};
