import { Request } from "express";
import { Role } from "@prisma/client";

export interface AuthRequest extends Request {
  userId?: string;
  role?: Role;
}