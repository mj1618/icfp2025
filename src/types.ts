export type Room = number;
export type RoomBit = number;
export type Door = number;

export type UnfoundConnection = {
  type: "missing" | "unmatched";
  from: Room;
  door: Door;
};

export type BitConnection = {
  fromBits: RoomBit;
  door: Door;
  toBits: RoomBit;
};

export type PartialConnection = {
  from: Room;
  door: Door;
  to: Room;
};

export type CompleteConnection = {
  from: {
    room: Room;
    door: Door;
  };
  to: {
    room: Room;
    door: Door;
  };
};

export type RoomObj = {
  room: Room;
  bits: RoomBit;
  isRoomBitUnique?: boolean;
  isStartingRoom: boolean;
  currWalk: string;
  definingWalks: BitConnection[][];
  connections: PartialConnection[];
};
