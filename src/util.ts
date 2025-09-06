import crypto from "crypto";

export const random = (low: number, high: number) => {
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
