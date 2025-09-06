import { SERVER_URL } from "./const";
import { ID } from "./env";

export const register = async ({
  name,
  pl,
  email,
}: {
  name: string;
  pl: string;
  email: string;
}) => {
  const response = await fetch(`${SERVER_URL}/register`, {
    method: "POST",
    body: JSON.stringify({
      name,
      pl,
      email,
    }),
  });

  return response.json();
};

export const select = async ({ problem }: { problem: string }) => {
  const response = await fetch(`${SERVER_URL}/select`, {
    method: "POST",
    body: JSON.stringify({ id: ID, problemName: problem }),
  });

  if (!response.ok) {
    throw new Error(response.statusText);
  }

  return response.json();
};

export const explore = async ({ plans }: { plans: string[] }) => {
  const response = await fetch(`${SERVER_URL}/explore`, {
    method: "POST",
    body: JSON.stringify({ id: ID, plans }),
  });

  if (!response.ok) {
    throw new Error(response.statusText);
  }
  const json = await response.json();
  console.log(json);
  return json as Promise<{
    error: string | null;
    results: number[][];
  }>;
};

export const guess = async ({
  map,
}: {
  map: {
    rooms: number[]; // 2-bit integers read for each room
    startingRoom: number;
    connections: {
      from: {
        room: number;
        door: number; // 0-5
      };
      to: {
        room: number;
        door: number;
      };
    }[];
  };
}) => {
  console.log("map", map);
  const response = await fetch(`${SERVER_URL}/guess`, {
    method: "POST",
    body: JSON.stringify({ id: ID, map }),
  });

  if (!response.ok) {
    console.error(response.statusText, await response.text());
    throw new Error(response.statusText);
  }
  const json = await response.json();
  console.log(json);
  return json;
};
