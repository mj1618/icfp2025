import dotenv from "dotenv";
import { throwIfEmpty } from "./util";

dotenv.config();

export const ID = throwIfEmpty(process.env.ID);
