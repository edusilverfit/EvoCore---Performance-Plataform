declare namespace Express {
  export interface Request {
    user?: {
      id: string;
      role: string;
    };
    gym?: {
      id: string;
      name: string;
      slug: string | null;
      membershipId: string;
      role: string;
    };
  }
}