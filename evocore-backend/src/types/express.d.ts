import "express";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: string;
        sessionId?: string;
      };
      tenant?: {
        gymId: string;
      };
    }
  }
}

export {};